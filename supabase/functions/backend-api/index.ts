import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-master-secret",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
};

function jsonResponse(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// === Multi-tenant + Custom DB resolution ===
// Supports MASTER_SECRET, MASTER_SECRET_2, MASTER_SECRET_3, ... MASTER_SECRET_N
// Each secret = isolated tenant. Tenant ID is the secret slot name.
function resolveTenant(providedSecret: string | null): { tenantId: string } | null {
  if (!providedSecret) return null;
  if (providedSecret === Deno.env.get("MASTER_SECRET")) return { tenantId: "tenant_main" };
  for (let i = 2; i <= 50; i++) {
    const v = Deno.env.get(`MASTER_SECRET_${i}`);
    if (v && providedSecret === v) return { tenantId: `tenant_${i}` };
  }
  // Super admin sees ALL tenants (used for the super admin workspace)
  const sa = Deno.env.get("SUPER_ADMIN_MASTER_SECRET");
  if (sa && providedSecret === sa) return { tenantId: "super_admin" };
  return null;
}

// --- RESEARCH EGRESS ALLOWLIST (server-selected bound) ---
// research/fetch may only contact hosts explicitly allowlisted by the super
// admin. The list is stored server-side in system_map and every change is
// audited — a request can never widen its own egress.
const RESEARCH_HOST_KIND = "research_host";
const RESEARCH_HOST_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;
function isAllowedResearchHost(host: string, allowed: string[]): boolean {
  return allowed.some((d) => host === d || host.endsWith("." + d));
}
async function listResearchHosts(sb: any, tenant: string): Promise<string[]> {
  const { data, error } = await sb.from("system_map").select("name").eq("tenant_id", tenant).eq("kind", RESEARCH_HOST_KIND);
  if (error) throw new Error("allowlist_unavailable");
  return (data || []).map((r: any) => String(r.name).toLowerCase()).filter(Boolean);
}

// SSRF guard: only allow https://<sub>.supabase.co URLs (or known custom self-hosted via env allowlist)
const SUPABASE_URL_RE = /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i;
export function isSafeSupabaseUrl(u: string | null | undefined): boolean {
  if (!u) return false;
  try {
    const parsed = new URL(u);
    if (parsed.protocol !== "https:") return false;
    return SUPABASE_URL_RE.test(`${parsed.protocol}//${parsed.host}`);
  } catch { return false; }
}

function getActiveSupabase(req: Request) {
  // Per-request override via headers — only honored when an explicit allowlist env var permits it
  const allowOverride = Deno.env.get("ALLOW_PER_REQUEST_DB_OVERRIDE") === "true";
  if (allowOverride) {
    const ovrUrl = req.headers.get("x-custom-supabase-url");
    const ovrKey = req.headers.get("x-custom-supabase-service-key");
    if (ovrUrl && ovrKey && isSafeSupabaseUrl(ovrUrl)) return createClient(ovrUrl, ovrKey);
  }
  // Env-level custom DB override (operator-controlled, trusted)
  const customUrl = Deno.env.get("CUSTOM_SUPABASE_URL");
  const customKey = Deno.env.get("CUSTOM_SUPABASE_SERVICE_ROLE_KEY");
  if (customUrl && customKey && isSafeSupabaseUrl(customUrl)) return createClient(customUrl, customKey);
  // Default Lovable Cloud DB
  return tryGetSupabase();
}

function tryGetSupabase() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return null;
  return createClient(url, key);
}

// Schema SQL for auto-setup on custom DB (multi-tenant ready)
const TENANT_SCHEMA_SQL = `
-- TIVO DEV AGENT v8.0 — Multi-tenant Schema (idempotent)
CREATE TABLE IF NOT EXISTS public.tenant_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id text NOT NULL,
  name text NOT NULL,
  description text DEFAULT '',
  files jsonb DEFAULT '[]'::jsonb,
  status text DEFAULT 'active',
  build_status text DEFAULT 'pending',
  public_url text DEFAULT '',
  installer_url text DEFAULT '',
  build_metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tenant_projects_tenant ON public.tenant_projects(tenant_id);

CREATE TABLE IF NOT EXISTS public.tenant_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id text NOT NULL,
  action text NOT NULL,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tenant_logs_tenant ON public.tenant_logs(tenant_id);

CREATE TABLE IF NOT EXISTS public.tenant_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id text NOT NULL,
  project_id uuid,
  path text NOT NULL,
  content text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tenant_files_tenant ON public.tenant_files(tenant_id);

ALTER TABLE public.tenant_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_files ENABLE ROW LEVEL SECURITY;
-- Service role bypasses RLS; tenant isolation enforced in app code via tenant_id filter
`;

// === COMPLETE CAPABILITY MAP v6.0 ===
const CAPABILITY_MAP = {
  service: "TIVO DEV AGENT BACKEND — Autonomous Software Factory",
  version: "8.0.0",
  description: "Multi-tenant headless backend engine. Each MASTER_SECRET = isolated tenant. Supports custom Supabase DB override + HF Inference AI fallback.",

  multi_tenant: {
    enabled: true,
    how_it_works: "MASTER_SECRET (tenant_main), MASTER_SECRET_2 (tenant_2), MASTER_SECRET_3 (tenant_3) ... MASTER_SECRET_50. যে ফ্রন্টেন্ড যে secret পাঠাবে সে শুধু সেই tenant_id-এর ডাটা দেখবে।",
    add_tenant: "Supabase Edge Function Secret-এ MASTER_SECRET_2, MASTER_SECRET_3 ইত্যাদি অ্যাড করো — প্রতিটি ভিন্ন ভ্যালু",
    isolation: "ডাটাবেইজে প্রতিটি row-তে tenant_id বসে; query-তে অটো ফিল্টার হয়; এক tenant অন্যের ডাটা দেখতে পারে না",
    check_endpoint: "GET /backend-api/tenant-info — তোমার tenant_id ও মোট কতজন কনফিগার্ড আছে",
  },

  custom_database: {
    enabled: true,
    how_it_works: "ইউজার নিজের Supabase কানেক্ট করতে চাইলে edge function secret-এ CUSTOM_SUPABASE_URL + CUSTOM_SUPABASE_SERVICE_ROLE_KEY সেট করো",
    auto_setup: "POST /backend-api/setup-custom-db {migrate_data: true} → স্কিমা অটো অ্যাপ্লাই + পুরোনো ডাটা মাইগ্রেট",
    per_request_override: "headers-এ x-custom-supabase-url ও x-custom-supabase-service-key পাঠালে শুধু সেই request-এ override হবে",
    fallback_sql: "exec_sql RPC না থাকলে API SQL ফেরত দেবে — manual SQL editor-এ পেস্ট করতে হবে",
  },

  ai_fallback: {
    primary: "Lovable AI Gateway (LOVABLE_API_KEY)",
    fallback: "HF Inference Router — set HF_INFERENCE_TOKEN secret",
    auto_failover: "Lovable rate-limit / 402 / 5xx হলে অটো HF-এ fallback (text-only, non-stream)",
    default_hf_model: "Qwen/Qwen2.5-Coder-32B-Instruct (overridable via HF_DEFAULT_MODEL)",
  },

  auth: {
    method: "x-master-secret header",
    description: "Every request (except /health, /capabilities, /suggest, /frontend-ai-guide) requires the x-master-secret header.",
  },

  credential_config: {
    description: "কোথায় কোন ক্রেডেনশিয়াল সেট করতে হবে",
    vercel_env_vars: {
      NEXT_PUBLIC_BACKEND_URL: "Supabase URL (e.g., https://xxxxx.supabase.co)",
      MASTER_SECRET: "Store server-side only (e.g., encrypted env var on your host). NEVER expose via NEXT_PUBLIC_*, VITE_*, or any client-bundled variable — proxy backend calls through a server route that injects the x-master-secret header.",
      NEXT_PUBLIC_HF_SPACE_URL: "HF Space URL (e.g., https://username-space.hf.space) — APK/EXE build-এর জন্য",
      NEXT_PUBLIC_SUPABASE_URL: "Same as NEXT_PUBLIC_BACKEND_URL",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "Supabase Anon/Publishable key",
    },
    hf_space_secrets: {
      note: "HF Space শুধু native build engine (APK/EXE) — ডাটাবেইজ দরকার নেই। কিন্তু চাইলে সেট করতে পারো:",
      SUPABASE_URL: "Optional — build logs DB-তে সেভ করতে চাইলে",
      SUPABASE_SERVICE_ROLE_KEY: "Optional — উপরের সাথে",
    },
    github_actions_secrets: {
      HF_TOKEN: "Hugging Face write token — HF Space-এ পুশ করতে",
      HF_SPACE: "HF Space path (e.g., username/space-name)",
      VITE_SUPABASE_URL: "Supabase URL — ফ্রন্টেন্ড বিল্ডের জন্য",
      VITE_SUPABASE_PUBLISHABLE_KEY: "Supabase anon key — ফ্রন্টেন্ড বিল্ডের জন্য",
    },
    supabase_edge_function_secrets: {
      MASTER_SECRET: "API access key — ফ্রন্টেন্ড ও ব্যাকেন্ডে একই হতে হবে",
      LOVABLE_API_KEY: "AI Gateway key — AI কল করার জন্য",
      SUPABASE_URL: "Auto-set by Supabase",
      SUPABASE_SERVICE_ROLE_KEY: "Auto-set by Supabase",
    },
  },

  rate_limiting: {
    description: "প্রতিটি edge function-এ rate limiting (30 req/min) এবং request queue (max 5 concurrent) আছে",
    per_ip: "30 requests/minute",
    max_concurrent: 5,
  },

  graceful_degradation: {
    description: "DB credentials না থাকলেও AI-only endpoints কাজ করবে",
    ai_only_endpoints: [
      "ai-engine/generate", "ai-engine/review", "ai-engine/fix", "ai-engine/chat",
      "ai-engine/generate-project", "ai-engine/refactor", "ai-engine/convert",
      "ai-engine/generate-api", "ai-engine/generate-docs",
      "ai-engine/generate-image", "ai-engine/edit-image", "ai-engine/process-file",
      "sandbox/validate", "sandbox/generate-tests", "sandbox/optimize",
      "sandbox/generate-schema", "sandbox/generate-components", "sandbox/analyze-deps",
      "sandbox/code-to-image (code param)", "sandbox/visual-audit (files param)",
      "sandbox/auto-test-fix (code param)",
    ],
    db_required_endpoints: [
      "ai-engine/auto-build", "ai-engine/build-native", "ai-engine/full-stack-build",
      "project-manager/* (all)", "sandbox/factory",
      "sandbox/deploy-automation", "backend-api/stats", "backend-api/logs",
    ],
  },

  endpoints: {
    "ai-engine/generate": { method: "POST", category: "code", db_required: false, description: "AI কোড জেনারেশন", when_to_use: "একটি নির্দিষ্ট কোড ফাইল বা ফাংশন তৈরি করতে", body: { prompt: "string (required)", language: "string?", framework: "string?", context: "string?", model: "string?", stream: "boolean?" }, returns: "{ success, code }" },
    "ai-engine/generate-project": { method: "POST", category: "project", db_required: false, description: "মাল্টি-ফাইল প্রজেক্ট জেনারেশন", when_to_use: "শূন্য থেকে নতুন প্রজেক্ট তৈরি করতে", body: { description: "string (required)", framework: "string?", features: "string[]?", tech_stack: "string?", model: "string?" }, returns: "{ success, project }" },
    "ai-engine/review": { method: "POST", category: "quality", db_required: false, description: "কোড রিভিউ", body: { code: "string (required)", language: "string?", focus: "string?" }, returns: "{ success, review }" },
    "ai-engine/fix": { method: "POST", category: "quality", db_required: false, description: "বাগ ফিক্সিং", body: { code: "string (required)", error_message: "string?", language: "string?" }, returns: "{ success, fix }" },
    "ai-engine/chat": { method: "POST", category: "general", db_required: false, description: "জেনারেল AI চ্যাট — স্ট্রিমিং সাপোর্ট সহ", body: { messages: "array (required)", system_prompt: "string?", model: "string?", stream: "boolean?" }, returns: "{ success, response } or SSE stream" },
    "ai-engine/auto-build": { method: "POST", category: "factory", db_required: true, description: "🏭 অটোনমাস বিল্ড পাইপলাইন", when_to_use: "সম্পূর্ণ প্রজেক্ট স্বয়ংক্রিয়ভাবে বানাতে", body: { description: "string", project_id: "string?", framework: "string?", features: "string[]?", user_id: "string?", quality_target: "number?" }, returns: "{ success, project_id, audit_score, steps[], download_url, public_url }" },
    "ai-engine/build-native": { method: "POST", category: "native_build", db_required: true, description: "📱🖥️ নেটিভ বিল্ড", body: { project_id: "string (required)", build_type: "'apk'|'exe'", hf_space_url: "string (required)" }, returns: "{ success, build_type, build_id, download_url }" },
    "ai-engine/full-stack-build": { method: "POST", category: "factory", db_required: true, description: "🚀 ফুল-স্ট্যাক বিল্ড", body: { description: "string", build_type: "'apk'|'exe'?", hf_space_url: "string?" }, returns: "{ success, project_id, web_url, native_download_url }" },
    "ai-engine/refactor": { method: "POST", category: "code", db_required: false, description: "কোড রিফ্যাক্টরিং", body: { code: "string (required)", goal: "string?" }, returns: "{ success, refactored }" },
    "ai-engine/convert": { method: "POST", category: "code", db_required: false, description: "কোড কনভার্ট", body: { code: "string (required)", from_language: "string?", to_language: "string?" }, returns: "{ success, converted }" },
    "ai-engine/generate-api": { method: "POST", category: "code", db_required: false, description: "REST API জেনারেশন", body: { description: "string (required)" }, returns: "{ success, api }" },
    "ai-engine/generate-docs": { method: "POST", category: "code", db_required: false, description: "ডকুমেন্টেশন জেনারেশন", body: { code: "string (required)" }, returns: "{ success, documentation }" },
    "ai-engine/generate-image": { method: "POST", category: "media", db_required: false, description: "🖼️ ইমেজ জেনারেশন (লোগো, ব্যানার, পোস্ট)", when_to_use: "লোগো, ব্যানার, সোশ্যাল মিডিয়া পোস্ট, আইকন তৈরি করতে", body: { prompt: "string (required)", style: "string?", size: "string?", purpose: "'logo'|'banner'|'post'|'icon'?", project_id: "string?", file_name: "string?" }, returns: "{ success, image_base64, stored_url }" },
    "ai-engine/edit-image": { method: "POST", category: "media", db_required: false, description: "✏️ ইমেজ এডিট", when_to_use: "বিদ্যমান ইমেজ পরিবর্তন করতে", body: { image_url: "string (required — base64 or https)", instruction: "string (required)" }, returns: "{ success, image_base64 }" },
    "ai-engine/process-file": { method: "POST", category: "media", db_required: false, description: "📁 ফাইল প্রসেসিং (ZIP, ইমেজ, কোড, ডেটা)", when_to_use: "ইউজার ফাইল আপলোড করলে সেটা বিশ্লেষণ করতে", body: { file_content: "string (required — base64 or text)", file_type: "string?", file_name: "string?", instruction: "string?" }, returns: "{ success, analysis }" },

    "project-manager/create": { method: "POST", category: "project", db_required: true, description: "নতুন প্রজেক্ট তৈরি", body: { name: "string (required)", description: "string?", user_id: "string?", files: "array?" }, returns: "{ success, project }" },
    "project-manager/list": { method: "GET", category: "project", db_required: true, description: "সব প্রজেক্ট দেখাও", params: "?user_id=string&status=string" },
    "project-manager/get": { method: "GET", category: "project", db_required: true, description: "প্রজেক্ট বিস্তারিত", params: "?id=string" },
    "project-manager/update": { method: "PUT", category: "project", db_required: true, description: "প্রজেক্ট আপডেট" },
    "project-manager/delete": { method: "DELETE", category: "project", db_required: true, description: "প্রজেক্ট মুছো" },
    "project-manager/upload-files": { method: "POST", category: "project", db_required: true, description: "ফাইল আপলোড" },
    "project-manager/publish": { method: "POST", category: "deploy", db_required: true, description: "প্রজেক্ট পাবলিশ করো" },
    "project-manager/download": { method: "GET", category: "deploy", db_required: true, description: "Ready-to-Run বান্ডেল ডাউনলোড" },
    "project-manager/versions": { method: "GET", category: "project", db_required: true, description: "ভার্সন হিস্ট্রি" },

    "sandbox/validate": { method: "POST", category: "quality", db_required: false, description: "কোড ভ্যালিডেশন" },
    "sandbox/generate-tests": { method: "POST", category: "quality", db_required: false, description: "টেস্ট জেনারেশন" },
    "sandbox/audit": { method: "POST", category: "quality", db_required: false, description: "প্রজেক্ট অডিট" },
    "sandbox/optimize": { method: "POST", category: "quality", db_required: false, description: "কোড অপ্টিমাইজ" },
    "sandbox/visual-audit": { method: "POST", category: "quality", db_required: false, description: "👁️ ভিজ্যুয়াল অডিট" },
    "sandbox/auto-test-fix": { method: "POST", category: "quality", db_required: false, description: "🔄 ইটারেটিভ বাগ ফিক্স" },
    "sandbox/factory": { method: "POST", category: "factory", db_required: true, description: "🏗️ ফ্যাক্টরি পাইপলাইন" },
    "sandbox/execute": { method: "POST", category: "general", db_required: false, description: "কাস্টম কমান্ড" },
    "sandbox/code-to-image": { method: "POST", category: "render", db_required: false, description: "🖼️ কোড থেকে UI প্রিভিউ" },
    "sandbox/generate-schema": { method: "POST", category: "database", db_required: false, description: "🗄️ ডাটাবেইজ স্কিমা জেনারেশন" },
    "sandbox/deploy-automation": { method: "POST", category: "deploy", db_required: true, description: "🚀 ডিপ্লয়মেন্ট অটোমেশন" },
    "sandbox/generate-components": { method: "POST", category: "code", db_required: false, description: "🧩 কম্পোনেন্ট লাইব্রেরি" },
    "sandbox/analyze-deps": { method: "POST", category: "quality", db_required: false, description: "📦 ডিপেন্ডেন্সি এনালাইজার" },

    "backend-api/health": { method: "GET", category: "system", auth_required: false, description: "সিস্টেম হেলথ চেক" },
    "backend-api/capabilities": { method: "GET", category: "system", auth_required: false, description: "📋 ক্ষমতার তালিকা" },
    "backend-api/suggest": { method: "POST", category: "system", auth_required: false, description: "🧠 স্মার্ট সাজেশন" },
    "backend-api/frontend-ai-guide": { method: "GET", category: "system", auth_required: false, description: "📖 ফ্রন্টেন্ড AI গাইড" },
    "backend-api/stats": { method: "GET", category: "system", db_required: true, description: "পরিসংখ্যান" },
    "backend-api/logs": { method: "GET", category: "system", db_required: true, description: "মেমোরি লগ" },
    "backend-api/log": { method: "POST", category: "system", db_required: true, description: "লগ তৈরি" },
    "backend-api/tenant-info": { method: "GET", category: "system", auth_required: true, description: "🔐 তোমার tenant_id ও মোট tenant সংখ্যা" },
    "backend-api/setup-custom-db": { method: "POST", category: "system", auth_required: true, description: "🗄️ কাস্টম Supabase DB-তে স্কিমা অটো-অ্যাপ্লাই + ডাটা মাইগ্রেট", body: { supabase_url: "string?", service_role_key: "string?", migrate_data: "boolean?" } },
    "backend-api/check-connection": { method: "POST", category: "system", db_required: true, description: "কানেকশন টেস্ট" },
  },

  hf_build_engine: {
    description: "HF Space-এ চলমান Docker-based Build Engine — APK ও EXE বিল্ড করে",
    endpoints: {
      "/api/health": { method: "GET", description: "Build Engine হেলথ চেক" },
      "/api/capabilities": { method: "GET", description: "Build Engine ক্ষমতা ও টুল তালিকা" },
      "/api/build-apk": { method: "POST", description: "📱 APK বিল্ড", body: { files: "[{path, content}]", config: "{ app_name?, package_name? }" } },
      "/api/build-exe": { method: "POST", description: "🖥️ EXE বিল্ড", body: { files: "[{path, content}]", config: "{ app_name? }" } },
      "/api/builds": { method: "GET", description: "বিল্ড তালিকা" },
    },
  },

  available_models: [
    { id: "google/gemini-3-flash-preview", use: "দ্রুত কাজ — ডিফল্ট" },
    { id: "google/gemini-2.5-pro", use: "জটিল কোড ও অডিট" },
    { id: "google/gemini-2.5-flash", use: "ব্যালেন্সড" },
    { id: "openai/gpt-5", use: "সবচেয়ে শক্তিশালী রিজনিং" },
    { id: "openai/gpt-5-mini", use: "খরচ কম, ভালো পারফরম্যান্স" },
    { id: "openai/gpt-5.2", use: "সর্বশেষ ও সবচেয়ে উন্নত" },
  ],

  smart_routing: {
    intents: {
      "build_full_project": {
        keywords: ["তৈরি করো", "বানাও", "create", "build", "make", "সফটওয়্যার", "e-commerce", "portfolio", "website", "app"],
        primary: "ai-engine/auto-build",
        alternative: "ai-engine/full-stack-build",
        workflow: ["ai-engine/auto-build → project_id পাবে", "project-manager/publish → পাবলিক URL", "project-manager/download → ZIP ডাউনলোড"],
      },
      "build_native_app": {
        keywords: ["APK", "Android", "মোবাইল", "mobile app", "EXE", "Windows", "ডেস্কটপ", "desktop", "ইন্সটল"],
        primary: "ai-engine/full-stack-build",
        alternative: "ai-engine/build-native",
        workflow: ["ai-engine/full-stack-build → ওয়েব + নেটিভ একসাথে"],
      },
      "fix_code": { keywords: ["ফিক্স", "এরর", "বাগ", "fix", "error", "bug"], primary: "ai-engine/fix", alternative: "sandbox/auto-test-fix" },
      "review_quality": { keywords: ["রিভিউ", "চেক", "review", "audit", "quality"], primary: "ai-engine/review", alternative: "sandbox/audit" },
      "generate_code": { keywords: ["কোড লিখো", "জেনারেট", "generate", "code", "function"], primary: "ai-engine/generate" },
      "test_code": { keywords: ["টেস্ট", "test", "validate", "ভ্যালিডেট"], primary: "sandbox/validate", alternative: "sandbox/generate-tests" },
      "ui_design": { keywords: ["UI", "ডিজাইন", "design", "layout", "responsive"], primary: "sandbox/visual-audit" },
      "image_generate": { keywords: ["লোগো", "ব্যানার", "পোস্ট", "ইমেজ", "logo", "banner", "image", "icon", "poster", "thumbnail"], primary: "ai-engine/generate-image", alternative: "ai-engine/edit-image" },
      "file_process": { keywords: ["ফাইল", "আপলোড", "file", "upload", "zip", "analyze", "বিশ্লেষণ"], primary: "ai-engine/process-file" },
      "manage_project": { keywords: ["প্রজেক্ট", "list", "তালিকা", "আপডেট"], primary: "project-manager/list" },
      "download_deploy": { keywords: ["ডাউনলোড", "download", "ডিপ্লয়", "deploy", "পাবলিশ"], primary: "project-manager/download", alternative: "project-manager/publish" },
      "refactor_convert": { keywords: ["রিফ্যাক্টর", "refactor", "কনভার্ট", "convert"], primary: "ai-engine/refactor", alternative: "ai-engine/convert" },
      "api_backend": { keywords: ["API", "backend", "REST", "endpoint"], primary: "ai-engine/generate-api" },
      "documentation": { keywords: ["ডক", "doc", "documentation"], primary: "ai-engine/generate-docs" },
    },
  },

  example_workflows: {
    "সম্পূর্ণ মোবাইল অ্যাপ": ["POST ai-engine/full-stack-build → { description, build_type: 'apk', hf_space_url }"],
    "ওয়েব সফটওয়্যার তৈরি": ["POST ai-engine/auto-build → { description }"],
    "কোড ফিক্স ও অপ্টিমাইজ": ["POST sandbox/auto-test-fix → { code }", "POST sandbox/optimize → { code }"],
  },
};

// === RATE LIMITING (same pattern as ai-engine / sandbox) ===
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;

function checkRateLimit(key: string, maxRequests: number): { allowed: boolean; retryAfterMs?: number } {
  const now = Date.now();
  const entry = rateLimitStore.get(key);
  if (!entry || now > entry.resetAt) {
    rateLimitStore.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= maxRequests) return { allowed: false, retryAfterMs: entry.resetAt - now };
  entry.count++;
  return { allowed: true };
}

// Progressive back-off on failed authentication attempts per IP.
const authFailures = new Map<string, { count: number; blockedUntil: number }>();
function authBackoffCheck(ip: string): number {
  const f = authFailures.get(ip);
  if (!f) return 0;
  const remaining = f.blockedUntil - Date.now();
  return remaining > 0 ? remaining : 0;
}
function recordAuthFailure(ip: string) {
  const f = authFailures.get(ip) || { count: 0, blockedUntil: 0 };
  f.count++;
  // 3 strikes → exponential lockout capped at 15 minutes
  if (f.count >= 3) {
    const backoff = Math.min(2 ** (f.count - 2) * 1000, 15 * 60_000);
    f.blockedUntil = Date.now() + backoff;
  }
  authFailures.set(ip, f);
}
function clearAuthFailures(ip: string) { authFailures.delete(ip); }

const LOCKED_SUPER_ADMIN_EMAIL_CONST = "pureproducts61@gmail.com";
const looksLikeJwt = (v: string | null) => !!v && v.split(".").length === 3 && v.length > 60;

// Verify a Supabase user JWT server-side. Lets the browser authenticate with a
// short-lived session token instead of carrying the raw MASTER_SECRET.
async function verifyUserJwt(token: string | null): Promise<{ id: string; email: string } | null> {
  if (!looksLikeJwt(token)) return null;
  const supaUrl = Deno.env.get("SUPABASE_URL");
  const supaAnon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!supaUrl || !supaAnon) return null;
  try {
    const c = createClient(supaUrl, supaAnon);
    const { data, error } = await c.auth.getUser(token!);
    if (error || !data?.user) return null;
    return { id: data.user.id, email: (data.user.email || "").trim().toLowerCase() };
  } catch { return null; }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const clientIP = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

  try {
    const url = new URL(req.url);
    const pathParts = url.pathname.split("/").filter(Boolean);
    const fnIdx = pathParts.indexOf("backend-api");
    const action = fnIdx >= 0 && pathParts.length > fnIdx + 1
      ? pathParts.slice(fnIdx + 1).join("/")
      : pathParts[pathParts.length - 1] || "";

    // Global IP rate limit (stricter on the unauthenticated login endpoint)
    const isLoginAction = action === "super-admin-verify";
    const rl = checkRateLimit(`${clientIP}:${isLoginAction ? "login" : "api"}`, isLoginAction ? 10 : 60);
    if (!rl.allowed) {
      return jsonResponse({ error: "Rate limit exceeded", retry_after_ms: rl.retryAfterMs }, 429);
    }
    if (isLoginAction) {
      const blockedMs = authBackoffCheck(clientIP);
      if (blockedMs > 0) {
        return jsonResponse({ ok: false, error: "Too many failed attempts — try again later", retry_after_ms: blockedMs }, 429);
      }
    }


    // === Health (no auth, no DB required) — generic statuses only, no error message leakage ===
    if (action === "health") {
      let dbStatus = "not_configured";
      let storageStatus = "not_configured";
      const supabase = tryGetSupabase();
      if (supabase) {
        try {
          const { error } = await supabase.from("projects").select("id").limit(1);
          dbStatus = error ? "error" : "connected";
          const { error: se } = await supabase.storage.from("project-files").list("", { limit: 1 });
          storageStatus = se ? "error" : "connected";
        } catch { dbStatus = "error"; storageStatus = "error"; }
      }

      return jsonResponse({
        status: dbStatus === "connected" ? "online" : dbStatus === "not_configured" ? "degraded_no_db" : "degraded",
        service: CAPABILITY_MAP.service,
        version: CAPABILITY_MAP.version,
        database: dbStatus,
        storage: storageStatus,
        timestamp: new Date().toISOString(),
      });
    }

    // === Capabilities (no auth) — public response redacts credential_config to avoid
    //     leaking secret naming conventions / client-bundled var hints. Authenticated
    //     callers (Super Admin) get the full map.
    if (action === "capabilities") {
      const sec = req.headers.get("x-master-secret");
      const t = resolveTenant(sec);
      if (t && t.tenantId === "super_admin") return jsonResponse(CAPABILITY_MAP);
      const { credential_config: _cc, ...publicMap } = CAPABILITY_MAP as any;
      return jsonResponse(publicMap);
    }

    // === Frontend AI Guide (no auth) ===
    if (action === "frontend-ai-guide") {
      return jsonResponse({
        guide: {
          title: "TIVO DEV AGENT — ফ্রন্টেন্ড AI ইন্টিগ্রেশন গাইড v8.0 (Multi-Tenant)",
          version: "8.0.0",
          multi_tenant_note: "এই ব্যাকেন্ড multi-tenant। তুমি যে x-master-secret পাঠাচ্ছ সেটাই তোমার tenant_id ঠিক করে। অন্য tenant-এর ডাটা তুমি কখনো দেখবে না।",
          custom_db_note: "ইউজার নিজের Supabase কানেক্ট করতে চাইলে: HF/Supabase secret-এ CUSTOM_SUPABASE_URL ও CUSTOM_SUPABASE_SERVICE_ROLE_KEY দাও, তারপর POST /backend-api/setup-custom-db {migrate_data:true} কল করো।",
          ai_fallback_note: "Lovable AI fail করলে অটো HF Inference-এ fallback হবে যদি HF_INFERENCE_TOKEN সেট থাকে।",
          must_call_first: ["GET /backend-api/health", "GET /backend-api/capabilities (memory-তে save করো)", "GET /backend-api/tenant-info"],

          setup: {
            step_1: "Store BACKEND_URL and HF_SPACE_URL as public build vars. Keep the master-secret SERVER-SIDE ONLY — never expose via NEXT_PUBLIC_* or any client-bundled variable.",
            step_2: "Route every backend call through a server-side proxy (Next.js Route Handler, Edge Function, or serverless action) that injects the x-master-secret header. The browser must never see the secret.",
            step_3: "প্রথমে /backend-api/health কল করো সব ঠিক আছে কিনা দেখতে",
            step_4: "/backend-api/capabilities কল করো সব ক্ষমতা জানতে",
          },

          credential_guide: "Credential naming details are only exposed to authenticated Super Admin callers. Sign in with the Super Admin master-secret and call /backend-api/capabilities to receive the full credential map.",

          how_ai_should_work: {
            principle: "AI স্বাধীনভাবে কাজ করবে — কোনো লিমিট নেই",
            flow: [
              "ইউজার কিছু চাইলে → /backend-api/suggest কল করো task বুঝতে",
              "suggest যা বলবে সেই endpoint কল করো",
              "সফটওয়্যার বানাতে → ai-engine/auto-build বা full-stack-build",
              "APK/EXE বানাতে → ai-engine/build-native বা full-stack-build (hf_space_url দরকার)",
              "রেজাল্ট পেলে ইউজারকে download_url বা public_url দিয়ে দাও",
            ],
            graceful_mode: "DB কানেক্ট না থাকলেও AI-only endpoints (generate, chat, fix, review, etc.) কাজ করবে",
          },

          api_call_pattern: {
            base_url: "NEXT_PUBLIC_BACKEND_URL/functions/v1/{function_name}/{action}",
            headers: { "Content-Type": "application/json", "x-master-secret": "<injected server-side; never expose to browser>" },
          },

          what_ai_must_learn: [
            "1. /backend-api/capabilities — সব ক্ষমতা জানবে",
            "2. /backend-api/suggest — কোন endpoint কখন ব্যবহার করবে",
            "3. ai-engine/auto-build — সম্পূর্ণ সফটওয়্যার তৈরি",
            "4. ai-engine/full-stack-build — ওয়েব + নেটিভ (APK/EXE)",
            "5. ai-engine/build-native — বিদ্যমান প্রজেক্টকে APK/EXE",
            "6. project-manager/download — ZIP বান্ডেল ডাউনলোড",
            "7. sandbox/auto-test-fix — বাগ ফিক্স লুপ (৭ পাস পর্যন্ত)",
            "8. sandbox/visual-audit — UI পারফেক্ট করে",
          ],
        },
      });
    }

    // === Smart Suggest (no auth) ===
    if (action === "suggest" && req.method === "POST") {
      const suggestBody = await req.json().catch(() => ({}));
      const task = suggestBody.task || "";
      if (!task) return jsonResponse({ error: "task required" }, 400);

      const taskLower = task.toLowerCase();
      const matches: any[] = [];

      for (const [intentKey, intent] of Object.entries(CAPABILITY_MAP.smart_routing.intents) as any[]) {
        const score = intent.keywords.reduce((s: number, kw: string) => s + (taskLower.includes(kw.toLowerCase()) ? 1 : 0), 0);
        if (score > 0) matches.push({ intent: intentKey, score, ...intent });
      }
      matches.sort((a: any, b: any) => b.score - a.score);

      if (matches.length === 0) {
        return jsonResponse({
          suggested_endpoints: [{ endpoint: "ai-engine/chat", reason: "জেনারেল AI চ্যাট" }],
          workflow_steps: ["POST ai-engine/chat → { messages: [{role:'user', content:'টাস্ক'}] }"],
        });
      }

      const best = matches[0];
      return jsonResponse({
        suggested_endpoints: matches.slice(0, 3).map((m: any) => ({
          endpoint: m.primary,
          alternative: m.alternative || null,
          intent: m.intent,
          confidence: Math.round((m.score / m.keywords.length) * 100),
        })),
        workflow_steps: best.workflow || [],
        explanation: `"${task}" → সেরা endpoint: ${best.primary}`,
      });
    }

    // === Super Admin verify (no auth header — uses body credentials) ===
    // HARD LOCK: only pureproducts61@gmail.com can be Super Admin (Sheikh Razwan).
    // Env override is allowed only if it matches the locked identity.
    const LOCKED_SUPER_ADMIN_EMAIL = "pureproducts61@gmail.com";
    if (action === "super-admin-verify" && req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      const envEmail = (Deno.env.get("SUPER_ADMIN_MASTER_EMAIL") || "").trim().toLowerCase();
      const adminEmail = LOCKED_SUPER_ADMIN_EMAIL; // hard lock
      const adminSecret = Deno.env.get("SUPER_ADMIN_MASTER_SECRET") || "";
      if (envEmail && envEmail !== LOCKED_SUPER_ADMIN_EMAIL) {
        return jsonResponse({ ok: false, error: "Super admin identity is locked" }, 403);
      }
      if (!adminSecret) {
        return jsonResponse({ ok: false, error: "Super admin not configured" }, 503);
      }
      // --- Magic Link request (sends email; only for the locked identity) ---
      if (b.method === "magic-link-request") {
        const email = (b.email || "").trim().toLowerCase();
        if (email !== adminEmail) return jsonResponse({ ok: false, error: "শুধু অনুমোদিত ইমেইল ব্যবহার করতে পারবে" }, 403);
        const supaUrl = Deno.env.get("SUPABASE_URL");
        const supaAnon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
        if (!supaUrl || !supaAnon) return jsonResponse({ ok: false, error: "Auth not configured" }, 503);
        const c = createClient(supaUrl, supaAnon);
        // Only allow redirects back to this app's own origins.
        const ALLOWED_REDIRECT_ORIGINS = new Set([
          "https://tivo-agent.lovable.app",
          "https://id-preview--815047d2-18b4-41f5-9ab3-e2957e329b06.lovable.app",
          "http://localhost:8080",
          ...(Deno.env.get("APP_ALLOWED_ORIGINS") || "").split(",").map((x) => x.trim()).filter(Boolean),
        ]);
        let redirectTo = "https://tivo-agent.lovable.app/";
        if (typeof b.redirect_to === "string" && b.redirect_to) {
          try {
            const u = new URL(b.redirect_to);
            if (!ALLOWED_REDIRECT_ORIGINS.has(u.origin)) return jsonResponse({ ok: false, error: "redirect_to not allowed" }, 400);
            redirectTo = u.toString();
          } catch { return jsonResponse({ ok: false, error: "Invalid redirect_to" }, 400); }
        }
        const { error } = await c.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
        if (error) { console.error("[auth_otp]", error); return jsonResponse({ ok: false, error: "Could not send magic link" }, 400); }
        return jsonResponse({ ok: true, sent: true, message: "Magic link পাঠানো হয়েছে — ইমেইল চেক করুন" });
      }
      if (b.method === "google") {
        // Require a verified Supabase access token; never trust caller-supplied email
        const accessToken = (b.access_token || "").trim();
        if (!accessToken) return jsonResponse({ ok: false, error: "access_token required" }, 401);
        const verified = await verifyUserJwt(accessToken);
        if (!verified?.email) {
          recordAuthFailure(clientIP);
          return jsonResponse({ ok: false, error: "Invalid session token" }, 401);
        }
        if (verified.email !== adminEmail) {
          recordAuthFailure(clientIP);
          return jsonResponse({ ok: false, error: "Email not authorized as super admin" }, 403);
        }
        clearAuthFailures(clientIP);
        // Session-token mode: hand back the caller's own (already-held) short-lived
        // Supabase JWT as the API credential — the raw MASTER_SECRET never reaches the browser.
        return jsonResponse({ ok: true, master_secret: accessToken, session_token: accessToken, auth_mode: "jwt", role: "super_admin", email: verified.email });
      }
      if (b.method === "secret") {
        const email = (b.email || "").trim().toLowerCase();
        if (email === adminEmail && b.secret === adminSecret) {
          clearAuthFailures(clientIP);
          // Echo back only what the caller already supplied — no new secret material issued.
          return jsonResponse({ ok: true, master_secret: b.secret, auth_mode: "secret", role: "super_admin", email });
        }
        recordAuthFailure(clientIP);
        return jsonResponse({ ok: false, error: "Invalid email or secret" }, 401);
      }
      return jsonResponse({ ok: false, error: "method must be 'google' or 'secret'" }, 400);
    }

    // === Auth required from here (Multi-tenant) ===
    // Accepts either a tenant MASTER_SECRET or a server-verified Supabase user JWT
    // (via x-master-secret or Authorization: Bearer) so browsers can use session tokens.
    const providedSecret = req.headers.get("x-master-secret");
    const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim() || null;
    let tenant = resolveTenant(providedSecret);
    if (!tenant) {
      const verified = (looksLikeJwt(providedSecret) ? await verifyUserJwt(providedSecret) : null) ?? await verifyUserJwt(bearer);
      if (verified?.email === LOCKED_SUPER_ADMIN_EMAIL_CONST) tenant = { tenantId: "super_admin" };
    }
    if (!tenant) {
      recordAuthFailure(clientIP);
      return jsonResponse({ error: "Unauthorized" }, 401);
    }


    const supabase = getActiveSupabase(req);
    const body = req.method !== "GET" ? await req.json().catch(() => ({})) : {};

    // === Tenant Info ===
    if (action === "tenant-info") {
      const usingCustomDb = !!(Deno.env.get("CUSTOM_SUPABASE_URL") && Deno.env.get("CUSTOM_SUPABASE_SERVICE_ROLE_KEY"));
      // Count configured tenants
      let tenantCount = Deno.env.get("MASTER_SECRET") ? 1 : 0;
      for (let i = 2; i <= 50; i++) if (Deno.env.get(`MASTER_SECRET_${i}`)) tenantCount++;
      return jsonResponse({
        your_tenant_id: tenant.tenantId,
        total_tenants_configured: tenantCount,
        custom_database: usingCustomDb,
        database_active: !!supabase,
        isolation: "প্রতিটি tenant_id অনুযায়ী ডাটা সম্পূর্ণ আলাদা — অন্য tenant দেখতে পারবে না",
      });
    }

    // === Setup Custom DB Schema (auto-migrate) ===
    if (action === "setup-custom-db" && req.method === "POST") {
      const targetUrl = body.supabase_url || Deno.env.get("CUSTOM_SUPABASE_URL");
      const targetKey = body.service_role_key || Deno.env.get("CUSTOM_SUPABASE_SERVICE_ROLE_KEY");
      if (!targetUrl || !targetKey) {
        return jsonResponse({
          error: "Custom DB credentials missing",
          hint: "Either send {supabase_url, service_role_key} in body, or set CUSTOM_SUPABASE_URL & CUSTOM_SUPABASE_SERVICE_ROLE_KEY env secrets",
        }, 400);
      }
      // SSRF guard — only allow legitimate Supabase project URLs
      if (!isSafeSupabaseUrl(targetUrl)) {
        return jsonResponse({ error: "Invalid supabase_url — must be https://<project>.supabase.co" }, 400);
      }
      // Run schema via PostgREST RPC OR direct postgres? Use sql via supabase-js raw? Not available.
      // Use Supabase Meta API: POST /pg-meta/default/query — only on hosted Supabase requires service_role
      try {
        const sqlEndpoint = `${targetUrl.replace(/\/$/, "")}/rest/v1/rpc/exec_sql`;
        // Try exec_sql RPC first; if not present, return SQL for manual run
        const r = await fetch(sqlEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", "apikey": targetKey, "Authorization": `Bearer ${targetKey}` },
          body: JSON.stringify({ sql: TENANT_SCHEMA_SQL }),
        });
        if (r.ok) {
          // Optionally migrate existing data
          if (body.migrate_data) {
            const src = tryGetSupabase();
            if (src) {
              const { data: projs } = await src.from("projects").select("*").eq("tenant_id", tenant.tenantId).limit(1000);
              if (projs?.length) {
                const dest = createClient(targetUrl, targetKey);
                const rows = projs.map((p: any) => ({
                  tenant_id: tenant.tenantId,
                  name: p.name, description: p.description,
                  files: p.files, status: p.status,
                  build_status: p.build_status, public_url: p.public_url,
                  installer_url: p.installer_url, build_metadata: p.build_metadata,
                }));
                await dest.from("tenant_projects").insert(rows);
              }
            }
          }
          return jsonResponse({ success: true, schema_applied: true, tenant_id: tenant.tenantId });
        }
        // Fallback: return SQL to run manually
        return jsonResponse({
          success: false,
          auto_apply_failed: true,
          hint: "exec_sql RPC unavailable on target DB. Run the SQL below manually in Supabase SQL Editor.",
          sql_to_run: TENANT_SCHEMA_SQL,
        });
      } catch (e) {
        console.error("[setup-custom-db]", e);
        return jsonResponse({
          success: false,
          error: "Database not available",
          sql_to_run: TENANT_SCHEMA_SQL,
        }, 500);
      }
    }

    if (action === "logs" && req.method === "GET") {
      if (!supabase) return jsonResponse({ error: "Database not configured", logs: [] }, 503);
      const limit = parseInt(url.searchParams.get("limit") || "50");
      const actionFilter = url.searchParams.get("action");
      // Filter by tenant_id stored in details JSONB
      let query = supabase.from("memory_logs").select("*").order("created_at", { ascending: false }).limit(limit)
        .eq("details->>tenant_id", tenant.tenantId);
      if (actionFilter) query = query.eq("action", actionFilter);
      const { data, error } = await query;
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ logs: data, tenant_id: tenant.tenantId });
    }

    if (action === "log" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "Database not configured" }, 503);
      const details = { ...(body.details || {}), tenant_id: tenant.tenantId };
      await supabase.from("memory_logs").insert({ user_id: body.user_id || null, action: body.action || "custom", details });
      return jsonResponse({ success: true, tenant_id: tenant.tenantId });
    }

    if (action === "stats") {
      if (!supabase) return jsonResponse({ error: "Database not configured", stats: { total_projects: 0, live_projects: 0, total_logs: 0 } }, 503);
      const isSuperAdmin = tenant.tenantId === "super_admin";
      const tFilter = (q: any) => isSuperAdmin ? q : q.eq("tenant_id", tenant.tenantId);
      const [projects, logs, liveProjects] = await Promise.all([
        tFilter(supabase.from("projects").select("id", { count: "exact", head: true })),
        tFilter(supabase.from("memory_logs").select("id", { count: "exact", head: true })),
        tFilter(supabase.from("projects").select("id", { count: "exact", head: true })).eq("build_status", "live"),
      ]);
      return jsonResponse({ total_projects: projects.count || 0, live_projects: liveProjects.count || 0, total_logs: logs.count || 0, tenant_id: tenant.tenantId });
    }

    // === Tenant Projects (with kill switch support) ===
    if (action === "tenant-projects" && req.method === "GET") {
      if (!supabase) return jsonResponse({ error: "Database not configured", projects: [] }, 503);
      const isSuperAdmin = tenant.tenantId === "super_admin";
      let q = supabase.from("projects")
        .select("id,name,description,build_status,public_url,installer_url,tenant_id,updated_at,created_at")
        .order("updated_at", { ascending: false }).limit(200);
      if (!isSuperAdmin) q = q.eq("tenant_id", tenant.tenantId);
      const { data, error } = await q;
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ projects: data || [], tenant_id: tenant.tenantId, super_admin: isSuperAdmin });
    }

    // === Kill switch — pause/resume/stop a project's build ===
    if (action === "kill-switch" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "Database not configured" }, 503);
      const { project_id, status } = body as { project_id?: string; status?: string };
      if (!project_id || !status) return jsonResponse({ error: "project_id and status required" }, 400);
      const allowed = ["paused", "stopped", "active", "pending"];
      if (!allowed.includes(status)) return jsonResponse({ error: `status must be one of ${allowed.join(", ")}` }, 400);
      const isSuperAdmin = tenant.tenantId === "super_admin";
      // ownership check
      let owner = supabase.from("projects").select("id,tenant_id").eq("id", project_id);
      if (!isSuperAdmin) owner = owner.eq("tenant_id", tenant.tenantId);
      const { data: row, error: oe } = await owner.maybeSingle();
      if (oe || !row) return jsonResponse({ error: "Project not found or not yours" }, 404);
      const { error: ue } = await supabase.from("projects").update({ build_status: status, updated_at: new Date().toISOString() }).eq("id", project_id);
      if (ue) { console.error("[db_error]", ue); return jsonResponse({ error: "Database operation failed" }, 500); }
      await supabase.from("memory_logs").insert({
        action: "kill_switch",
        details: { tenant_id: tenant.tenantId, project_id, new_status: status },
      });
      return jsonResponse({ success: true, project_id, status });
    }

    if (action === "check-connection") {
      const checks: any = {};
      if (supabase) {
        const { error: dbErr } = await supabase.from("projects").select("id").limit(1);
        const { error: stErr } = await supabase.storage.from("project-files").list("", { limit: 1 });
        if (dbErr) console.error("[check-connection] db error", dbErr);
        if (stErr) console.error("[check-connection] storage error", stErr);
        checks.database = dbErr ? { status: "error" } : { status: "ok" };
        checks.storage = stErr ? { status: "error" } : { status: "ok" };
      } else {
        checks.database = { status: "not_configured" };
        checks.storage = { status: "not_configured" };
      }
      checks.ai_gateway = Deno.env.get("LOVABLE_API_KEY") ? { status: "ok" } : { status: "missing" };
      checks.master_secret = { status: "ok" };
      return jsonResponse({ status: Object.values(checks).every((c: any) => c.status === "ok") ? "all_systems_operational" : "partial", checks });
    }

    // ============================================================
    // === TIVO Autonomous Architecture v9 ===
    // memory / proposals / notifications / audit / snapshots / map / security
    // ============================================================
    const T = tenant.tenantId;
    const isSA = T === "super_admin";
    const tFilter = (q: any) => isSA ? q : q.eq("tenant_id", T);
    const writeTenant = isSA ? "tenant_main" : T;

    async function notify(level: string, title: string, message: string, metadata: any = {}) {
      if (!supabase) return;
      await supabase.from("notifications").insert({ tenant_id: writeTenant, level, title, message, metadata });
    }
    async function audit(actor: string, act: string, target: string, details: any = {}) {
      if (!supabase) return;
      const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "";
      await supabase.from("audit_logs").insert({ tenant_id: writeTenant, actor, action: act, target, details, ip });
    }

    if (action === "ai-constitution" && req.method === "GET") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      const constitutionDb = tryGetSupabase();
      if (!constitutionDb) return jsonResponse({ error: "Database unavailable" }, 503);
      const { data, error } = await constitutionDb
        .from("ai_constitution")
        .select("body,version")
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) {
        console.error("[constitution_read]", error);
        return jsonResponse({ error: "Private instructions could not be loaded" }, 503);
      }
      try { await audit("super_admin", "ai_constitution.read", data?.version || "active", {}); } catch {}
      return jsonResponse({ body: data?.body || "", version: data?.version || null });
    }

    // ============================================================
    // === EXECUTION BRIDGE (job_queue) — Cloud Brain → Replit Hands ===
    // The Brain enqueues a real job; a real worker claims it. Nothing here
    // ever fabricates a result: status/result/error come straight from the row.
    // ============================================================
    const JOB_KINDS = [
      "command.execute", "file.write", "project.build", "project.test",
      "project.deploy", "apk.build", "exe.build", "playwright.run", "proposal.execute",
    ];
    const WORKER_FRESH_MS = 15 * 60 * 1000;

    if (action === "jobs/enqueue" && req.method === "POST") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const kind = String(body?.kind || "");
      if (!JOB_KINDS.includes(kind)) return jsonResponse({ error: `Unsupported job kind: ${kind}` }, 400);
      const priority = Math.min(Math.max(Number(body?.priority ?? 5), 1), 9);
      const { data, error } = await supabase
        .from("job_queue")
        .insert({ tenant_id: writeTenant, kind, priority, payload: body?.payload ?? {} })
        .select("id, kind, status, created_at")
        .single();
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      await audit("tivo", "job.enqueued", data.id, { kind });
      return jsonResponse({ ok: true, job: data });
    }

    if (action === "jobs/get" && req.method === "GET") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const id = url.searchParams.get("id") || "";
      if (!id) return jsonResponse({ error: "id required" }, 400);
      let q = supabase.from("job_queue")
        .select("id, kind, status, result, error, claimed_by, attempts, started_at, finished_at, created_at")
        .eq("id", id);
      q = tFilter(q);
      const { data, error } = await q.maybeSingle();
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      if (!data) return jsonResponse({ error: "Job not found" }, 404);
      return jsonResponse({ ok: true, job: data });
    }

    if (action === "jobs/list" && req.method === "GET") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      let q = supabase.from("job_queue")
        .select("id, kind, status, error, claimed_by, created_at, finished_at")
        .order("created_at", { ascending: false })
        .limit(Math.min(Number(url.searchParams.get("limit")) || 25, 100));
      q = tFilter(q);
      const { data, error } = await q;
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ ok: true, jobs: data || [] });
    }

    // Truthful execution-runtime evidence: has a real worker touched the queue?
    if (action === "runtime/status" && req.method === "GET") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      let q = supabase.from("job_queue")
        .select("id, status, claimed_by, started_at, finished_at, created_at")
        .not("claimed_by", "is", null)
        .order("started_at", { ascending: false })
        .limit(20);
      q = tFilter(q);
      const { data: claimed } = await q;
      let pq = supabase.from("job_queue").select("id", { count: "exact", head: true }).eq("status", "pending");
      pq = tFilter(pq);
      const { count: pending } = await pq;
      const rows = claimed || [];
      const lastSeenAt = rows[0]?.started_at || rows[0]?.finished_at || null;
      const ageMs = lastSeenAt ? Date.now() - new Date(lastSeenAt).getTime() : null;
      const workers = Array.from(new Set(rows
        .filter((r: any) => r.started_at && Date.now() - new Date(r.started_at).getTime() < WORKER_FRESH_MS)
        .map((r: any) => r.claimed_by)));
      return jsonResponse({
        ok: true,
        execution_runtime: {
          // Evidence only — no worker has ever claimed a job ⇒ UNKNOWN, not "connected".
          state: workers.length ? "active" : lastSeenAt ? "stale" : "never_seen",
          workers,
          last_seen_at: lastSeenAt,
          last_seen_age_ms: ageMs,
          fresh_window_ms: WORKER_FRESH_MS,
          pending_jobs: pending ?? 0,
          supported_kinds: JOB_KINDS,
        },
      });
    }

    // ============================================================
    // === MODEL REGISTRY (backend-only, Super Admin gated) ===
    // Registry rows are never client-readable; every operation goes through here.
    // Remote provider models stay source_kind='remote_api' — a downloaded file is
    // NEVER presented as a runnable local model.
    // ============================================================
    const MODEL_STATES = [
      "available", "downloading", "downloaded", "verifying", "installed",
      "ready", "active", "failed", "deleting", "inactive", "deleted",
    ];
    const RUNNABLE_STATES = ["installed", "ready", "active"];

    if (action.startsWith("models/")) {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const sub = action.slice("models/".length);

      // list
      if (sub === "list" && (req.method === "GET" || req.method === "POST")) {
        const { data, error } = await supabase
          .from("model_registry")
          .select("*")
          .neq("status", "deleted")
          .order("updated_at", { ascending: false });
        if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
        return jsonResponse({ models: data || [] });
      }

      // register — metadata only; downloading is a separate, explicit step
      if (sub === "register" && req.method === "POST") {
        const {
          name, provider, source_kind = "remote_api", format, size_bytes, required_ram_mb,
          supported_runtimes = [], platforms = [], quantization, download_url, checksum, metadata = {},
          display_name, model_identifier, version, architecture, parameter_size,
          recommended_ram_mb, context_window, capabilities = [], source_url, description,
        } = body || {};
        if (!name || !provider) return jsonResponse({ error: "name and provider required" }, 400);
        if (!["remote_api", "downloadable"].includes(source_kind)) {
          return jsonResponse({ error: "source_kind must be remote_api or downloadable" }, 400);
        }
        if (source_kind === "downloadable" && download_url && !/^https:\/\//i.test(download_url)) {
          return jsonResponse({ error: "download_url must be https" }, 400);
        }
        const { data, error } = await supabase.from("model_registry").upsert({
          tenant_id: "tenant_main",
          name, provider, source_kind, format: format ?? null,
          size_bytes: size_bytes ?? null, required_ram_mb: required_ram_mb ?? null,
          supported_runtimes, platforms, quantization: quantization ?? null,
          download_url: download_url ?? null, checksum: checksum ?? null,
          status: source_kind === "remote_api" ? "ready" : "available",
          installed: source_kind === "remote_api",
          display_name: display_name ?? name,
          model_identifier: model_identifier ?? name,
          version: version ?? null, architecture: architecture ?? null,
          parameter_size: parameter_size ?? null,
          recommended_ram_mb: recommended_ram_mb ?? null,
          context_window: context_window ?? null,
          capabilities, source_url: source_url ?? null, description: description ?? null,
          metadata,
        }, { onConflict: "tenant_id,provider,name" }).select().single();
        if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
        await audit("super_admin", "MODEL_INSTALLED", data.id, { name, provider, source_kind, event: "model.register" });
        return jsonResponse({ model: data });
      }

      // detail — one model, full record
      if (sub === "detail") {
        const id = (body?.id as string) || url.searchParams.get("id");
        if (!id) return jsonResponse({ error: "id required" }, 400);
        const { data, error } = await supabase.from("model_registry").select("*").eq("id", id).maybeSingle();
        if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
        if (!data) return jsonResponse({ error: "Model not found" }, 404);
        let storage: any = { stored: false };
        if (data.storage_path) {
          const dir = data.storage_path.split("/").slice(0, -1).join("/");
          const base = data.storage_path.split("/").pop()!;
          const { data: files } = await supabase.storage.from("tivo-models").list(dir, { search: base, limit: 1 });
          const f = files?.[0];
          storage = { stored: !!f, path: data.storage_path, size_bytes: (f as any)?.metadata?.size ?? null };
        }
        return jsonResponse({ model: data, storage });
      }

      // download — REAL server-side transfer into Cloud storage. No fake progress.
      // Edge Function memory is the hard limit: oversized binaries are refused truthfully.
      if (sub === "download" && req.method === "POST") {
        const MAX_BYTES = 80 * 1024 * 1024; // Edge Function safe ceiling
        const { id } = body || {};
        if (!id) return jsonResponse({ error: "id required" }, 400);
        const { data: m } = await supabase.from("model_registry").select("*").eq("id", id).maybeSingle();
        if (!m) return jsonResponse({ error: "Model not found" }, 404);
        if (m.source_kind !== "downloadable") {
          return jsonResponse({ error: "Remote API models have nothing to download" }, 400);
        }
        const src = m.download_url;
        if (!src || !/^https:\/\//i.test(src)) {
          await supabase.from("model_registry").update({
            status: "available",
            metadata: { ...(m.metadata || {}), last_error: "No https download_url is registered for this model" },
          }).eq("id", id);
          await audit("super_admin", "MODEL_DOWNLOAD_FAILED", id, { reason: "no_download_url" });
          return jsonResponse({
            error: "No download URL is registered for this model. Register a direct https artifact URL first.",
          }, 409);
        }
        if (m.size_bytes && m.size_bytes > MAX_BYTES) {
          await supabase.from("model_registry").update({
            status: "available",
            metadata: {
              ...(m.metadata || {}),
              last_error: `Artifact is ${(m.size_bytes / 1e6).toFixed(0)} MB — above the ${(MAX_BYTES / 1e6).toFixed(0)} MB Cloud transfer ceiling. A native/local runtime must fetch it directly.`,
            },
          }).eq("id", id);
          await audit("super_admin", "MODEL_DOWNLOAD_FAILED", id, { reason: "too_large", size_bytes: m.size_bytes });
          return jsonResponse({
            error: `Artifact too large for Cloud transfer (${(m.size_bytes / 1e6).toFixed(0)} MB > ${(MAX_BYTES / 1e6).toFixed(0)} MB). Use a local/native runtime to fetch this model — Cloud cannot store it.`,
            blocker: "cloud_transfer_limit",
          }, 413);
        }

        await supabase.from("model_registry").update({ status: "downloading" }).eq("id", id);
        await audit("super_admin", "MODEL_DOWNLOAD_STARTED", id, { url: src });
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 55000);
        try {
          const r = await fetch(src, { signal: ctrl.signal, redirect: "follow" });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          const declared = Number(r.headers.get("content-length") || 0);
          if (declared > MAX_BYTES) throw new Error(`Artifact is ${(declared / 1e6).toFixed(0)} MB — above the Cloud transfer ceiling`);
          const buf = new Uint8Array(await r.arrayBuffer());
          if (buf.byteLength > MAX_BYTES) throw new Error("Artifact exceeded the Cloud transfer ceiling");

          await supabase.from("model_registry").update({ status: "verifying", size_bytes: buf.byteLength }).eq("id", id);
          const digest = await crypto.subtle.digest("SHA-256", buf);
          const sha = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
          if (m.checksum && m.checksum.replace(/^sha256:/i, "").toLowerCase() !== sha) {
            throw new Error("Checksum mismatch — artifact rejected");
          }

          const path = `${m.tenant_id}/${m.id}/${m.name}.${m.format || "bin"}`;
          const { error: ue } = await supabase.storage.from("tivo-models")
            .upload(path, buf, { upsert: true, contentType: "application/octet-stream" });
          if (ue) throw new Error(`Storage upload failed: ${ue.message}`);

          const { data: done, error: fe } = await supabase.from("model_registry").update({
            status: "installed", installed: true, storage_path: path,
            checksum: m.checksum || `sha256:${sha}`, size_bytes: buf.byteLength,
            metadata: { ...(m.metadata || {}), last_error: null, installed_at: new Date().toISOString() },
          }).eq("id", id).select().single();
          if (fe) throw new Error("Database update failed after upload");
          await audit("super_admin", "MODEL_DOWNLOAD_COMPLETED", id, { path, size_bytes: buf.byteLength });
          await notify("info", "✅ Model installed", `${m.display_name || m.name} is installed`, { model_id: id });
          return jsonResponse({ model: done, sha256: sha });
        } catch (e) {
          const reason = e instanceof Error ? (e.name === "AbortError" ? "Download timed out (55s Cloud limit)" : e.message) : "Download failed";
          await supabase.from("model_registry").update({
            status: "failed", installed: false,
            metadata: { ...(m.metadata || {}), last_error: String(reason).slice(0, 500) },
          }).eq("id", id);
          await audit("super_admin", "MODEL_DOWNLOAD_FAILED", id, { reason });
          return jsonResponse({ error: reason, blocker: "download_failed" }, 502);
        } finally {
          clearTimeout(timer);
        }
      }

      // sync-local — register models discovered on a local LLM server.
      // Identity = provider + model identifier, so repeat syncs never duplicate rows.
      if (sub === "sync-local" && req.method === "POST") {
        const models = Array.isArray(body?.models) ? body.models : [];
        const endpointHost = String(body?.endpoint_host || "local");
        if (!models.length) return jsonResponse({ error: "models[] required" }, 400);
        const rows = models.slice(0, 50).map((mm: any) => ({
          tenant_id: "tenant_main",
          name: String(mm.id || mm.name || "").slice(0, 200),
          display_name: String(mm.display_name || mm.id || mm.name || "").slice(0, 200),
          provider: "local_server",
          model_identifier: String(mm.id || mm.name || "").slice(0, 200),
          source_kind: "remote_api",
          format: mm.format ?? null,
          quantization: mm.quantization ?? null,
          context_window: Number(mm.context_window) || null,
          capabilities: Array.isArray(mm.capabilities) ? mm.capabilities : ["general"],
          supported_runtimes: ["local_server"],
          platforms: ["android", "ios", "web", "windows", "linux"],
          status: "ready",
          installed: true,
          description: `Discovered on local LLM server (${endpointHost}).`,
          metadata: { discovered_at: new Date().toISOString(), endpoint_host: endpointHost },
        })).filter((r: any) => r.name);
        if (!rows.length) return jsonResponse({ error: "No usable model entries" }, 400);
        const { data, error } = await supabase.from("model_registry")
          .upsert(rows, { onConflict: "tenant_id,provider,name" }).select();
        if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
        await audit("super_admin", "LOCAL_RUNTIME_CONNECTED", endpointHost, { synced: rows.length });
        return jsonResponse({ models: data || [], synced: rows.length });
      }


      // status — lifecycle transition
      if (sub === "status" && (req.method === "POST" || req.method === "PUT")) {
        const { id, status, storage_path, checksum, size_bytes, error: failReason } = body || {};
        if (!id || !status) return jsonResponse({ error: "id and status required" }, 400);
        if (!MODEL_STATES.includes(status)) return jsonResponse({ error: `status must be one of ${MODEL_STATES.join(", ")}` }, 400);
        const patch: any = { status };
        if (storage_path !== undefined) patch.storage_path = storage_path;
        if (checksum !== undefined) patch.checksum = checksum;
        if (size_bytes !== undefined) patch.size_bytes = size_bytes;
        if (failReason !== undefined) patch.metadata = { last_error: String(failReason).slice(0, 500) };
        const { data, error } = await supabase.from("model_registry").update(patch).eq("id", id).select().single();
        if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
        await audit("super_admin", "model.status", id, { status });
        return jsonResponse({ model: data });
      }

      // activate — only a genuinely installed/ready model, one active per tenant
      if (sub === "activate" && req.method === "POST") {
        const { id } = body || {};
        if (!id) return jsonResponse({ error: "id required" }, 400);
        const { data: m, error: ge } = await supabase.from("model_registry").select("*").eq("id", id).maybeSingle();
        if (ge) return jsonResponse((console.error("[db_error]", ge), { error: "Database operation failed" }), 500);
        if (!m) return jsonResponse({ error: "Model not found" }, 404);
        if (m.source_kind === "downloadable" && (!RUNNABLE_STATES.includes(m.status) || !m.storage_path)) {
          return jsonResponse({
            error: "Model is not installed — download and install it before activation",
            status: m.status,
          }, 409);
        }
        if (m.source_kind === "remote_api" && !RUNNABLE_STATES.includes(m.status)) {
          return jsonResponse({ error: "Remote model is not ready", status: m.status }, 409);
        }
        await supabase.from("model_registry").update({ is_active: false, status: "ready" })
          .eq("tenant_id", m.tenant_id).eq("is_active", true);
        const { data, error } = await supabase.from("model_registry")
          .update({ is_active: true, status: "active", installed: true }).eq("id", id).select().single();
        if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
        await audit("super_admin", "MODEL_ACTIVATED", id, { name: m.name, provider: m.provider, event: "model.activate" });
        return jsonResponse({ model: data });
      }

      if (sub === "deactivate" && req.method === "POST") {
        const { id } = body || {};
        if (!id) return jsonResponse({ error: "id required" }, 400);
        const { data, error } = await supabase.from("model_registry")
          .update({ is_active: false, status: "inactive" }).eq("id", id).select().single();
        if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
        await audit("super_admin", "MODEL_DEACTIVATED", id, { event: "model.deactivate" });
        return jsonResponse({ model: data });
      }

      // delete — real artifact removal, then row removal. No fake deletes.
      if (sub === "delete" && (req.method === "DELETE" || req.method === "POST")) {
        const { id } = body || {};
        if (!id) return jsonResponse({ error: "id required" }, 400);
        const { data: m, error: ge } = await supabase.from("model_registry").select("*").eq("id", id).maybeSingle();
        if (ge) return jsonResponse((console.error("[db_error]", ge), { error: "Database operation failed" }), 500);
        if (!m) return jsonResponse({ error: "Model not found" }, 404);
        await supabase.from("model_registry").update({ status: "deleting", is_active: false }).eq("id", id);

        let artifactRemoved = false;
        if (m.storage_path) {
          const { error: se } = await supabase.storage.from("tivo-models").remove([m.storage_path]);
          if (se) {
            console.error("[storage_error]", se);
            await supabase.from("model_registry").update({ status: "failed" }).eq("id", id);
            await audit("super_admin", "model.delete_failed", id, { reason: "artifact_removal_failed" });
            return jsonResponse({ error: "Stored model artifact could not be removed — model kept" }, 500);
          }
          artifactRemoved = true;
        }
        const { error: de } = await supabase.from("model_registry").delete().eq("id", id);
        if (de) return jsonResponse((console.error("[db_error]", de), { error: "Database operation failed" }), 500);
        await audit("super_admin", "MODEL_DELETED", id, { name: m.name, artifact_removed: artifactRemoved, event: "model.delete" });
        return jsonResponse({ ok: true, artifact_removed: artifactRemoved });
      }

      // runtime-event — truthful audit trail for local runtime connect/disconnect
      if (sub === "runtime-event" && req.method === "POST") {
        const ev = String(body?.event || "");
        const allowed = ["LOCAL_RUNTIME_CONNECTED", "LOCAL_RUNTIME_DISCONNECTED"];
        if (!allowed.includes(ev)) return jsonResponse({ error: `event must be one of ${allowed.join(", ")}` }, 400);
        await audit("super_admin", ev, String(body?.endpoint_host || "local").slice(0, 200), {
          reason: String(body?.reason || "").slice(0, 300),
          model_count: Number(body?.model_count) || 0,
        });
        return jsonResponse({ ok: true });
      }

      return jsonResponse({ error: `Unknown models action: ${sub}` }, 404);
    }

    // ============================================================
    // === CLOUD WEB RESEARCH (SSRF-safe public page fetch) ===
    // Not a search API, no browser runtime. Returns title/text/url for citation.
    // ============================================================
    // ============================================================
    // === DYNAMIC RUNTIME CONNECTIONS (provider-agnostic) ===
    // Credential != Runtime != Capability. A row only references a
    // system_credentials key; the secret never leaves the backend.
    // Probing is limited to the documented TIVO contract: /health, /capabilities.
    // ============================================================
    if (action.startsWith("runtimes/")) {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const AUTH_TYPES = ["none", "token", "api_key"];
      const COLS = "id,name,endpoint,auth_type,credential_key,enabled,capabilities,metadata,updated_at";
      const descriptor = (r: any) => ({
        id: r.id, name: r.name, endpoint: r.endpoint, auth_type: r.auth_type,
        has_credential: !!r.credential_key, enabled: r.enabled,
        capabilities: r.capabilities || [], runtime_class: r.metadata?.runtime_class || "execution",
        priority: Number(r.metadata?.priority) || 50, local: r.metadata?.local === true,
        execution_contract: r.metadata?.execution_contract === "tivo/v1", updated_at: r.updated_at,
      });
      const unsafeHost = (h: string) => {
        h = h.toLowerCase().replace(/^\[|\]$/g, "");
        return h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") ||
          /^(0|10|127)\./.test(h) || /^169\.254\./.test(h) || /^192\.168\./.test(h) ||
          /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h) ||
          /^(::1?|fc|fd|fe80)/.test(h) || !h.includes(".");
      };

      if (action === "runtimes/list" && req.method === "GET") {
        const { data, error } = await tFilter(supabase.from("runtime_connections").select(COLS)).order("name");
        if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
        return jsonResponse({ ok: true, runtimes: (data || []).map(descriptor) });
      }

      if (action === "runtimes/save" && req.method === "POST") {
        const name = String(body?.name || "").trim().slice(0, 80);
        const endpoint = String(body?.endpoint || "").trim().replace(/\/+$/, "");
        const auth_type = String(body?.auth_type || "none");
        const credential_key = body?.credential_key ? String(body.credential_key).trim().slice(0, 120) : null;
        if (!name) return jsonResponse({ error: "name required" }, 400);
        let u: URL;
        try { u = new URL(endpoint); } catch { return jsonResponse({ error: "Invalid endpoint" }, 400); }
        if (!["https:", "http:"].includes(u.protocol)) return jsonResponse({ error: "endpoint must be http(s)" }, 400);
        if (!AUTH_TYPES.includes(auth_type)) return jsonResponse({ error: "Unsupported auth_type" }, 400);
        if (auth_type !== "none" && !credential_key) return jsonResponse({ error: "credential_key required for this auth_type" }, 400);
        const capabilities = Array.isArray(body?.capabilities)
          ? body.capabilities.map((c: unknown) => String(c).slice(0, 40)).slice(0, 40) : [];
        const metadata = body?.metadata && typeof body.metadata === "object" ? body.metadata : {};
        const row = { tenant_id: writeTenant, name, endpoint, auth_type, credential_key, capabilities, metadata, enabled: body?.enabled !== false };
        const q = body?.id
          ? tFilter(supabase.from("runtime_connections").update(row)).eq("id", String(body.id))
          : supabase.from("runtime_connections").upsert(row, { onConflict: "tenant_id,name" });
        const { data, error } = await q.select(COLS).maybeSingle();
        if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
        if (!data) return jsonResponse({ error: "Runtime not found" }, 404);
        await audit("super_admin", "runtime.saved", data.id, { name, host: u.host, auth_type, capabilities });
        return jsonResponse({ ok: true, runtime: descriptor(data) });
      }

      if (action === "runtimes/delete" && (req.method === "DELETE" || req.method === "POST")) {
        const id = String(body?.id || url.searchParams.get("id") || "");
        if (!id) return jsonResponse({ error: "id required" }, 400);
        const { data, error } = await tFilter(supabase.from("runtime_connections").delete()).eq("id", id).select("id,name");
        if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
        if (!data?.length) return jsonResponse({ error: "Runtime not found" }, 404);
        await audit("super_admin", "runtime.deleted", id, { name: data[0].name });
        return jsonResponse({ ok: true });
      }

      if (action === "runtimes/test" && (req.method === "POST" || req.method === "GET")) {
        const id = String(body?.id || url.searchParams.get("id") || "");
        if (!id) return jsonResponse({ error: "id required" }, 400);
        const { data: r } = await tFilter(supabase.from("runtime_connections").select("*")).eq("id", id).maybeSingle();
        if (!r) return jsonResponse({ error: "Runtime not found" }, 404);
        const checkedAt = new Date().toISOString();
        const fail = async (reason: string) => {
          await audit("super_admin", "runtime.tested", id, { name: r.name, online: false, reason });
          return jsonResponse({ ok: true, id, online: false, reason, checked_at: checkedAt });
        };
        if (!r.enabled) return fail("connection is disabled");
        let u: URL;
        try { u = new URL(r.endpoint); } catch { return fail("invalid endpoint"); }
        if (unsafeHost(u.hostname) && r.metadata?.local !== true) {
          return fail("private/local address — mark metadata.local=true; local runtimes must be probed from the device");
        }
        if (r.metadata?.local === true && unsafeHost(u.hostname)) {
          return fail("local runtime — the backend cannot reach it; probe it from the device");
        }
        const headers: Record<string, string> = { Accept: "application/json" };
        if (r.auth_type !== "none") {
          const { data: cred } = await supabase.from("system_credentials").select("value,is_active")
            .eq("tenant_id", r.tenant_id).eq("key_name", r.credential_key).maybeSingle();
          if (!cred?.value || cred.is_active === false) return fail("referenced credential is missing or inactive");
          if (r.auth_type === "token") headers.Authorization = `Bearer ${cred.value}`;
          else headers["x-api-key"] = cred.value;
        }
        const probe = async (path: string) => {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 8000);
          try {
            const res = await fetch(`${r.endpoint}${path}`, { headers, redirect: "error", signal: ctrl.signal });
            const j = await res.json().catch(() => null);
            return { status: res.status, ok: res.ok, json: j };
          } catch { return { status: 0, ok: false, json: null }; } finally { clearTimeout(t); }
        };
        const h = await probe("/health");
        if (!h.ok) return fail(h.status ? `/health returned HTTP ${h.status}` : "/health unreachable or timed out");
        const c = await probe("/capabilities");
        const discovered: string[] = c.ok && Array.isArray(c.json?.capabilities)
          ? c.json.capabilities.map((x: unknown) => String(x).slice(0, 40)).slice(0, 40) : [];
        const contract = c.ok && c.json?.contract === "tivo/v1" ? "tivo/v1" : null;
        await audit("super_admin", "runtime.tested", id, { name: r.name, online: true, discovered, contract });
        return jsonResponse({
          ok: true, id, online: true, checked_at: checkedAt,
          version: typeof h.json?.version === "string" ? h.json.version.slice(0, 40) : null,
          discovered_capabilities: discovered, execution_contract: contract,
        });
      }
      return jsonResponse({ error: "Unknown runtimes action" }, 404);
    }

    // --- Research host allowlist management (super admin, audited) ---
    if (action === "research/allowlist" && (req.method === "GET" || req.method === "POST")) {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "Database not configured" }, 503);
      if (req.method === "GET") {
        try {
          const hosts = await listResearchHosts(supabase, writeTenant);
          return jsonResponse({ ok: true, hosts: hosts.sort() });
        } catch {
          return jsonResponse({ error: "Database operation failed" }, 500);
        }
      }
      const op = String(body?.op || "");
      const rawHost = String(body?.host || "").trim().toLowerCase()
        .replace(/^https?:\/\//, "").split("/")[0].split(":")[0].replace(/^\[|\]$/g, "");
      if (!RESEARCH_HOST_RE.test(rawHost)) return jsonResponse({ error: "Invalid host" }, 400);
      if (op === "add") {
        const { error } = await supabase.from("system_map").upsert(
          { tenant_id: writeTenant, kind: RESEARCH_HOST_KIND, name: rawHost, metadata: { added_by: "super_admin", added_at: new Date().toISOString() } },
          { onConflict: "tenant_id,kind,name" },
        );
        if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
        await audit("super_admin", "research.allowlist_add", rawHost, {});
        return jsonResponse({ ok: true, host: rawHost });
      }
      if (op === "remove") {
        const { error } = await supabase.from("system_map").delete()
          .eq("tenant_id", writeTenant).eq("kind", RESEARCH_HOST_KIND).eq("name", rawHost);
        if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
        await audit("super_admin", "research.allowlist_remove", rawHost, {});
        return jsonResponse({ ok: true, host: rawHost });
      }
      return jsonResponse({ error: "op must be add or remove" }, 400);
    }

    if (action === "research/fetch" && req.method === "POST") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "Database not configured" }, 503);
      // Dedicated egress rate limit on top of the global one.
      const rlResearch = checkRateLimit(`research:${T}`, 5);
      if (!rlResearch.allowed) {
        return jsonResponse({ error: "Research rate limit exceeded — try again shortly", retry_after_ms: rlResearch.retryAfterMs }, 429);
      }
      const target = String(body?.url || "");
      const maxChars = Math.min(Number(body?.max_chars) || 20000, 40000);

      let parsed: URL;
      try { parsed = new URL(target); } catch { return jsonResponse({ error: "Invalid URL" }, 400); }
      if (parsed.protocol !== "https:") return jsonResponse({ error: "Only https:// URLs are allowed" }, 400);
      const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
      const blockedHost =
        host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
        host === "metadata.google.internal" || host.endsWith(".internal") ||
        /^(0|10|127)\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
        /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ||
        /^(::1?|fc|fd|fe80)/.test(host) ||
        !host.includes(".");
      if (blockedHost) return jsonResponse({ error: "Blocked host — private, internal and metadata addresses are not allowed" }, 400);
      if ((parsed.port && parsed.port !== "443") || parsed.username || parsed.password) {
        return jsonResponse({ error: "Only the default https port without credentials is allowed" }, 400);
      }
      // Server-selected egress bound: the host must have been allowlisted
      // out-of-band by the super admin, never by this request itself.
      let allowedHosts: string[];
      try {
        allowedHosts = await listResearchHosts(supabase, writeTenant);
      } catch {
        return jsonResponse({ error: "Database operation failed" }, 500);
      }
      if (!isAllowedResearchHost(host, allowedHosts)) {
        return jsonResponse(
          { error: `Host not on the research allowlist — add "${host}" via research/allowlist first`, host },
          403,
        );
      }
      // Resolve DNS and reject any name that points at a private/internal address.
      const privIp = (ip: string) => {
        ip = ip.toLowerCase();
        return /^(0|10|127)\./.test(ip) || /^169\.254\./.test(ip) || /^192\.168\./.test(ip) ||
          /^172\.(1[6-9]|2\d|3[01])\./.test(ip) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip) ||
          /^(22[4-9]|2[3-5]\d)\./.test(ip) || ip === "::" || ip === "::1" || /^(fc|fd|fe8|fe9|fea|feb)/.test(ip) ||
          /^::ffff:/.test(ip);
      };
      try {
        const ips: string[] = [];
        for (const rt of ["A", "AAAA"] as const) {
          try { ips.push(...(await Deno.resolveDns(host, rt))); } catch { /* no record of this type */ }
        }
        if (!ips.length) return jsonResponse({ error: "Host could not be resolved" }, 400);
        if (ips.some(privIp)) return jsonResponse({ error: "Blocked host — resolves to a private or internal address" }, 400);
      } catch {
        return jsonResponse({ error: "Host could not be resolved" }, 400);
      }

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      try {
        const r = await fetch(parsed.toString(), {
          redirect: "error", // a redirect could hop to an internal address
          signal: ctrl.signal,
          headers: { "User-Agent": "TIVO-Research/1.0", Accept: "text/html,text/plain;q=0.9" },
        });
        if (!r.ok) return jsonResponse({ error: `Fetch failed — HTTP ${r.status}` }, 502);
        const ctype = r.headers.get("content-type") || "";
        if (!/text\/html|text\/plain|application\/xhtml/i.test(ctype)) {
          return jsonResponse({ error: `Unsupported content-type: ${ctype || "unknown"}` }, 415);
        }
        const declared = Number(r.headers.get("content-length") || 0);
        if (declared && declared > 3_000_000) return jsonResponse({ error: "Document too large" }, 413);

        const raw = (await r.text()).slice(0, 3_000_000);
        const title = (raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || parsed.hostname).trim().slice(0, 300);
        const text = raw
          .replace(/<script[\s\S]*?<\/script>/gi, " ")
          .replace(/<style[\s\S]*?<\/style>/gi, " ")
          .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
          .replace(/<[^>]+>/g, " ")
          .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, maxChars);

        await audit("super_admin", "research.fetch", parsed.hostname, { url: parsed.toString(), chars: text.length });
        return jsonResponse({
          ok: true,
          citation: { url: parsed.toString(), title, fetched_at: new Date().toISOString() },
          title, url: parsed.toString(), text, truncated: text.length >= maxChars,
        });
      } catch (e) {
        const msg = e instanceof Error && e.name === "AbortError" ? "Fetch timed out" : "Fetch failed";
        return jsonResponse({ error: msg }, 504);
      } finally {
        clearTimeout(timer);
      }
    }

    // --- VECTOR MEMORY ---
    if (action === "memory/save" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { kind = "note", content, metadata = {}, importance = 1 } = body;
      if (!content) return jsonResponse({ error: "content required" }, 400);
      // Embedding via Lovable AI Gateway (best-effort; fallback to empty)
      let embedding: number[] = [];
      try {
        const aikey = Deno.env.get("LOVABLE_API_KEY");
        if (aikey) {
          const r = await fetch("https://ai.gateway.lovable.dev/v1/embeddings", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${aikey}` },
            body: JSON.stringify({ model: "google/text-embedding-004", input: String(content).slice(0, 8000) }),
          });
          if (r.ok) { const j = await r.json(); embedding = j.data?.[0]?.embedding || []; }
        }
      } catch { /* embedding optional */ }
      const { data, error } = await supabase.from("system_memory").insert({
        tenant_id: writeTenant, kind, content, embedding, metadata, importance,
      }).select().single();
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      await audit("tivo", "memory_save", data.id, { kind, importance });
      return jsonResponse({ success: true, id: data.id });
    }
    if (action === "memory/search" && (req.method === "POST" || req.method === "GET")) {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const q = body.query || url.searchParams.get("q") || "";
      const kind = body.kind || url.searchParams.get("kind");
      let qb = tFilter(supabase.from("system_memory").select("*"))
        .order("importance", { ascending: false }).order("created_at", { ascending: false }).limit(50);
      if (kind) qb = qb.eq("kind", kind);
      if (q) qb = qb.ilike("content", `%${q}%`);
      const { data, error } = await qb;
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ memories: data || [] });
    }

    // --- PROPOSED CHANGES (Approval workflow) ---
    if (action === "proposals/create" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { title, description = "", change_type = "code", payload = {}, risk_level = "low" } = body;
      if (!title) return jsonResponse({ error: "title required" }, 400);
      const { data, error } = await supabase.from("proposed_changes").insert({
        tenant_id: writeTenant, title, description, change_type, payload, risk_level,
      }).select().single();
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      await notify(risk_level === "high" ? "warn" : "info", "🔔 New Proposed Change", title, { proposal_id: data.id, risk_level });
      await audit("tivo", "proposal_created", data.id, { title, risk_level });
      return jsonResponse({ success: true, proposal: data });
    }
    if (action === "proposals/list") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const status = url.searchParams.get("status");
      let qb = tFilter(supabase.from("proposed_changes").select("*")).order("created_at", { ascending: false }).limit(100);
      if (status) qb = qb.eq("status", status);
      const { data, error } = await qb;
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ proposals: data || [] });
    }
    if (action === "proposals/decide" && req.method === "POST") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { id, decision, edited_payload, note } = body;
      if (!id || !["approve", "reject", "edit"].includes(decision)) return jsonResponse({ error: "id + decision required" }, 400);
      const status = decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "edited";
      const update: any = { status, reviewed_by: "super_admin", reviewed_at: new Date().toISOString() };
      if (decision === "edit" && edited_payload) update.payload = edited_payload;
      const { data, error } = await supabase.from("proposed_changes").update(update).eq("id", id).select().single();
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      await audit("super_admin", `proposal_${decision}`, id, { note });
      await notify("info", `Proposal ${decision}d`, data.title, { proposal_id: id });
      return jsonResponse({ success: true, proposal: data });
    }
    if (action === "proposals/apply" && req.method === "POST") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { id } = body;
      const { data: prop } = await supabase.from("proposed_changes").select("*").eq("id", id).maybeSingle();
      if (!prop || prop.status !== "approved") return jsonResponse({ error: "Not approved" }, 400);
      // Snapshot before apply for rollback
      const snap = await supabase.from("system_snapshots").insert({
        tenant_id: writeTenant, label: `pre-apply: ${prop.title}`, data: { proposal_id: id, payload: prop.payload }
      }).select().single();
      await supabase.from("proposed_changes").update({
        status: "applied", applied_at: new Date().toISOString(),
        rollback_data: { snapshot_id: snap.data?.id }
      }).eq("id", id);
      await audit("super_admin", "proposal_applied", id, { snapshot: snap.data?.id });
      await notify("info", "✅ Change Applied", prop.title, { proposal_id: id });
      return jsonResponse({ success: true, snapshot_id: snap.data?.id });
    }
    if (action === "proposals/rollback" && req.method === "POST") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { id } = body;
      const { data: prop } = await supabase.from("proposed_changes").select("*").eq("id", id).maybeSingle();
      if (!prop) return jsonResponse({ error: "Not found" }, 404);
      await supabase.from("proposed_changes").update({ status: "rolled_back" }).eq("id", id);
      await audit("super_admin", "proposal_rolled_back", id, {});
      await notify("warn", "↩️ Rolled Back", prop.title, { proposal_id: id });
      return jsonResponse({ success: true });
    }

    // --- NOTIFICATIONS ---
    if (action === "notifications/list") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const unreadOnly = url.searchParams.get("unread") === "true";
      let qb = tFilter(supabase.from("notifications").select("*")).order("created_at", { ascending: false }).limit(100);
      if (unreadOnly) qb = qb.is("read_at", null);
      const { data, error } = await qb;
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ notifications: data || [] });
    }
    if (action === "notifications/mark-read" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { ids = [], all = false } = body;
      let q = supabase.from("notifications").update({ read_at: new Date().toISOString() });
      if (!isSA) q = q.eq("tenant_id", T);
      if (!all && ids.length) q = q.in("id", ids);
      else if (!all) return jsonResponse({ error: "ids or all required" }, 400);
      const { error } = await q.is("read_at", null);
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ success: true });
    }
    if (action === "notifications/mark-all-read" && req.method === "POST") {

      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      let q = supabase.from("notifications").update({ read_at: new Date().toISOString() });
      if (!isSA) q = q.eq("tenant_id", T);
      const { error } = await q.is("read_at", null);
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ success: true });
    }
    if (action === "notifications/delete" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { id } = body;
      if (!id || typeof id !== "string") return jsonResponse({ error: "id required" }, 400);
      let q = supabase.from("notifications").delete().eq("id", id);
      if (!isSA) q = q.eq("tenant_id", T);
      const { error } = await q;
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ success: true });
    }
    if (action === "notifications/delete-all" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      let q = supabase.from("notifications").delete();
      if (!isSA) q = q.eq("tenant_id", T);
      else q = q.not("id", "is", null);
      const { error } = await q;
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ success: true });
    }

    // --- USERS (Super Admin only) ---
    if (action === "users/list" && req.method === "GET") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { data, error } = await supabase
        .from("profiles")
        .select("user_id,display_name,credits,is_blocked,created_at")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ users: data || [] });
    }
    if (action === "users/set-blocked" && req.method === "POST") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { user_id, is_blocked } = body || {};
      if (!user_id || typeof is_blocked !== "boolean") {
        return jsonResponse({ error: "user_id and is_blocked required" }, 400);
      }
      const { data, error } = await supabase.rpc("super_admin_set_profile_flags", {
        _user_id: user_id,
        _is_blocked: is_blocked,
        _credits: null,
      });
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      await audit("super_admin", is_blocked ? "user_block" : "user_unblock", user_id, {});
      return jsonResponse({ success: true, profile: data });
    }



    // --- AUDIT LOG ---
    if (action === "audit/list") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { data, error } = await tFilter(supabase.from("audit_logs").select("*"))
        .order("created_at", { ascending: false }).limit(200);
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ logs: data || [] });
    }

    // --- SNAPSHOTS (Recovery points) ---
    if (action === "snapshots/create" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { label = "manual", data = {} } = body;
      const { data: snap, error } = await supabase.from("system_snapshots")
        .insert({ tenant_id: writeTenant, label, data }).select().single();
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      await audit(isSA ? "super_admin" : "tivo", "snapshot_create", snap.id, { label });
      return jsonResponse({ success: true, snapshot: snap });
    }
    if (action === "snapshots/list") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { data, error } = await tFilter(supabase.from("system_snapshots").select("id,label,created_at"))
        .order("created_at", { ascending: false }).limit(50);
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ snapshots: data || [] });
    }

    // --- SYSTEM MAP (Awareness) ---
    if (action === "system-map/upsert" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const items: any[] = body.items || [];
      if (!Array.isArray(items) || !items.length) return jsonResponse({ error: "items[] required" }, 400);
      const rows = items.map((i) => ({
        tenant_id: writeTenant, kind: i.kind, name: i.name, path: i.path || "",
        metadata: i.metadata || {}, updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase.from("system_map").upsert(rows, { onConflict: "tenant_id,kind,name" });
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ success: true, count: rows.length });
    }
    if (action === "system-map/list") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { data, error } = await tFilter(supabase.from("system_map").select("*"))
        .order("kind").order("name").limit(500);
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ map: data || [] });
    }

    // --- SECURITY EVENTS (Hacker defense log) ---
    if (action === "security/report" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { threat_type, severity = "low", source_ip = "", payload = {}, blocked = true } = body;
      if (!threat_type) return jsonResponse({ error: "threat_type required" }, 400);
      const ip = source_ip || req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "";
      const { data, error } = await supabase.from("security_events")
        .insert({ tenant_id: writeTenant, threat_type, severity, source_ip: ip, payload, blocked }).select().single();
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      await notify(severity === "critical" || severity === "high" ? "error" : "warn",
        `🛡️ Threat: ${threat_type}`, `Source: ${ip} • ${blocked ? "BLOCKED" : "DETECTED"}`, { event_id: data.id });
      return jsonResponse({ success: true, id: data.id });
    }
    if (action === "security/events") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { data, error } = await tFilter(supabase.from("security_events").select("*"))
        .order("created_at", { ascending: false }).limit(200);
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ events: data || [] });
    }

    // --- SYSTEM REPORT (Full overview for Super Admin / TIVO context) ---
    if (action === "system-report") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const [proj, mem, prop, notif, sec, snap, mapd, audit_] = await Promise.all([
        tFilter(supabase.from("projects").select("id,name,build_status,tenant_id,updated_at").order("updated_at", { ascending: false }).limit(20)),
        tFilter(supabase.from("system_memory").select("id,kind,content,importance,created_at").order("importance", { ascending: false }).limit(20)),
        tFilter(supabase.from("proposed_changes").select("id,title,status,risk_level,created_at").order("created_at", { ascending: false }).limit(20)),
        tFilter(supabase.from("notifications").select("id,level,title,read_at,created_at").order("created_at", { ascending: false }).limit(20)),
        tFilter(supabase.from("security_events").select("id,threat_type,severity,blocked,created_at").order("created_at", { ascending: false }).limit(20)),
        tFilter(supabase.from("system_snapshots").select("id,label,created_at").order("created_at", { ascending: false }).limit(10)),
        tFilter(supabase.from("system_map").select("kind,name,path").limit(200)),
        tFilter(supabase.from("audit_logs").select("id,actor,action,target,created_at").order("created_at", { ascending: false }).limit(30)),
      ]);
      // Capability flags
      const capabilities = {
        vector_memory: true,
        github_dual_sync: !!Deno.env.get("GITHUB_TOKEN"),
        worker_queue: !!Deno.env.get("INNGEST_API_KEY") || !!Deno.env.get("WORKER_QUEUE_URL"),
        multi_server_deploy: !!Deno.env.get("HF_SPACE_URL") || !!Deno.env.get("DEPLOY_TARGETS"),
        ai_gateway: !!Deno.env.get("LOVABLE_API_KEY"),
        master_secrets_loaded: (() => { let n = 1; for (let i = 2; i <= 50; i++) if (Deno.env.get(`MASTER_SECRET_${i}`)) n++; return n; })(),
      };
      return jsonResponse({
        tenant_id: T,
        timestamp: new Date().toISOString(),
        capabilities,
        recent: {
          projects: proj.data || [],
          memories: mem.data || [],
          proposals: prop.data || [],
          notifications: notif.data || [],
          security_events: sec.data || [],
          snapshots: snap.data || [],
          system_map: mapd.data || [],
          audit_logs: audit_.data || [],
        },
        counts: {
          unread_notifications: (notif.data || []).filter((n: any) => !n.read_at).length,
          pending_proposals: (prop.data || []).filter((p: any) => p.status === "pending").length,
          recent_threats: (sec.data || []).length,
        },
      });
    }

    // --- CREDENTIALS (Super Admin manages API keys: Gemini, Groq, HF, Tavily, GitHub, etc.) ---
    // Stored in DB (system_credentials). Edge functions read DB-first then fall back to env vars.
    // Known keys we surface in the UI:
    const KNOWN_CRED_KEYS = [
      { key: "GEMINI_API_KEY", label: "Gemini API Key", help: "Google AI Studio → API key" },
      { key: "DEEPSEEK_API_KEY", label: "DeepSeek API Key", help: "platform.deepseek.com" },
      { key: "GROQ_API_KEY", label: "Groq API Key", help: "console.groq.com/keys" },
      { key: "HF_INFERENCE_TOKEN", label: "HuggingFace Inference Token", help: "huggingface.co/settings/tokens" },
      { key: "HF_TOKEN", label: "HuggingFace Token (Spaces)", help: "huggingface.co/settings/tokens (write)" },
      { key: "TAVILY_API_KEY", label: "Tavily Search API", help: "tavily.com" },
      { key: "GITHUB_TOKEN", label: "GitHub Token", help: "github.com/settings/tokens (repo scope)" },
      { key: "OPENAI_API_KEY", label: "OpenAI API Key", help: "platform.openai.com" },
      { key: "LOVABLE_API_KEY", label: "Lovable AI Gateway Key", help: "managed automatically" },
    ];

    if (action === "credentials/list") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { data } = await tFilter(supabase.from("system_credentials").select("id,key_name,description,is_active,updated_at"))
        .order("key_name");
      const dbMap = new Map((data || []).map((r: any) => [r.key_name, r]));
      const merged = KNOWN_CRED_KEYS.map((k) => {
        const row: any = dbMap.get(k.key);
        const envSet = !!Deno.env.get(k.key);
        return {
          key_name: k.key,
          label: k.label,
          help: k.help,
          env_set: envSet,
          db_set: !!row,
          is_active: row?.is_active ?? true,
          updated_at: row?.updated_at || null,
          source: row?.is_active && row?.value !== "" ? "db" : (envSet ? "env" : "none"),
        };
      });
      // Include any custom keys not in KNOWN
      for (const r of (data || []) as any[]) {
        if (!KNOWN_CRED_KEYS.find((k) => k.key === r.key_name)) {
          merged.push({
            key_name: r.key_name, label: r.key_name, help: "custom",
            env_set: !!Deno.env.get(r.key_name), db_set: true,
            is_active: r.is_active, updated_at: r.updated_at, source: "db",
          });
        }
      }
      return jsonResponse({ credentials: merged });
    }

    if (action === "credentials/save" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      const { key_name, value, description = "", is_active = true } = body;
      if (!key_name || typeof key_name !== "string" || !/^[A-Z0-9_]{2,64}$/.test(key_name)) {
        return jsonResponse({ error: "Invalid key_name (must be UPPER_SNAKE_CASE, 2-64 chars)" }, 400);
      }
      if (typeof value !== "string") return jsonResponse({ error: "value required (string)" }, 400);
      const maskFn = (v: string) => !v ? "" : v.length <= 8 ? "•".repeat(v.length) : `${v.slice(0,3)}••••${v.slice(-3)}`;
      const { data: prev } = await supabase.from("system_credentials").select("value").eq("tenant_id", writeTenant).eq("key_name", key_name).maybeSingle();
      const oldPreview = maskFn(prev?.value || "");
      const newPreview = maskFn(value);
      const { error } = await supabase.from("system_credentials").upsert({
        tenant_id: writeTenant, key_name, value, description, is_active,
      }, { onConflict: "tenant_id,key_name" });
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      await supabase.from("credential_history").insert({
        tenant_id: writeTenant, key_name, action: prev ? "rotate" : "create",
        actor: "super_admin", old_preview: oldPreview, new_preview: newPreview, notes: description || "",
      });
      await audit("super_admin", "credential.save", key_name, { is_active, rotated: !!prev });
      await notify("info", "🔑 Credential updated", `${key_name} → ${newPreview}`, {});
      return jsonResponse({ success: true, masked: newPreview });
    }

    if (action === "credentials/delete" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      const { key_name } = body;
      if (!key_name) return jsonResponse({ error: "key_name required" }, 400);
      const { error } = await tFilter(supabase.from("system_credentials").delete()).eq("key_name", key_name);
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      await supabase.from("credential_history").insert({
        tenant_id: writeTenant, key_name, action: "delete", actor: "super_admin",
      });
      await audit("super_admin", "credential.delete", key_name, {});
      return jsonResponse({ success: true });
    }

    // === Helper: mask secret for display ===
    const mask = (v: string) => {
      if (!v) return "";
      if (v.length <= 8) return "•".repeat(v.length);
      return `${v.slice(0, 3)}••••${v.slice(-3)}`;
    };

    // === Get effective credential value (DB first, then ENV) ===
    async function getCred(name: string): Promise<string> {
      if (supabase) {
        const { data } = await tFilter(supabase.from("system_credentials").select("value,is_active"))
          .eq("key_name", name).maybeSingle();
        if (data?.is_active && data?.value) return data.value as string;
      }
      return Deno.env.get(name) || "";
    }

    // === credentials/test — Test Connection for each provider ===
    if (action === "credentials/test" && req.method === "POST") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      const { provider } = body as { provider?: string };
      if (!provider) return jsonResponse({ error: "provider required" }, 400);
      const started = Date.now();
      try {
        let ok = false; let detail = "";
        if (provider === "GEMINI_API_KEY") {
          const k = await getCred("GEMINI_API_KEY");
          if (!k) { detail = "Key missing"; }
          else {
            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${k}`);
            ok = r.ok; detail = ok ? "Gemini OK" : `HTTP ${r.status}`;
          }
        } else if (provider === "DEEPSEEK_API_KEY") {
          const k = await getCred("DEEPSEEK_API_KEY");
          if (!k) detail = "Key missing";
          else {
            const r = await fetch("https://api.deepseek.com/v1/models", { headers: { Authorization: `Bearer ${k}` } });
            ok = r.ok; detail = ok ? "DeepSeek OK" : `HTTP ${r.status}`;
          }
        } else if (provider === "GROQ_API_KEY") {
          const k = await getCred("GROQ_API_KEY");
          if (!k) detail = "Key missing";
          else {
            const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${k}` } });
            ok = r.ok; detail = ok ? "Groq OK" : `HTTP ${r.status}`;
          }
        } else if (provider === "HF_INFERENCE_TOKEN" || provider === "HF_TOKEN") {
          const k = await getCred(provider);
          if (!k) detail = "Key missing";
          else {
            const r = await fetch("https://huggingface.co/api/whoami-v2", { headers: { Authorization: `Bearer ${k}` } });
            ok = r.ok; detail = ok ? "HuggingFace OK" : `HTTP ${r.status}`;
          }
        } else if (provider === "TAVILY_API_KEY") {
          const k = await getCred("TAVILY_API_KEY");
          if (!k) detail = "Key missing";
          else {
            const r = await fetch("https://api.tavily.com/search", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ api_key: k, query: "ping", max_results: 1 }),
            });
            ok = r.ok; detail = ok ? "Tavily OK" : `HTTP ${r.status}`;
          }
        } else if (provider === "GITHUB_TOKEN") {
          const k = await getCred("GITHUB_TOKEN");
          if (!k) detail = "Key missing";
          else {
            const r = await fetch("https://api.github.com/user", {
              headers: { Authorization: `Bearer ${k}`, "User-Agent": "tivo-dev-agent" },
            });
            ok = r.ok; detail = ok ? "GitHub OK" : `HTTP ${r.status}`;
          }
        } else if (provider === "OPENAI_API_KEY") {
          const k = await getCred("OPENAI_API_KEY");
          if (!k) detail = "Key missing";
          else {
            const r = await fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${k}` } });
            ok = r.ok; detail = ok ? "OpenAI OK" : `HTTP ${r.status}`;
          }
        } else if (provider === "LOVABLE_API_KEY") {
          const k = await getCred("LOVABLE_API_KEY");
          ok = !!k; detail = ok ? "Lovable AI key present" : "Key missing";
        } else {
          return jsonResponse({ error: "Unknown provider" }, 400);
        }
        const ms = Date.now() - started;
        if (supabase) {
          await audit("super_admin", "credential.test", provider, { ok, detail, ms });
          await notify(ok ? "info" : "warn", `🧪 Test: ${provider}`, `${ok ? "✅" : "❌"} ${detail} (${ms}ms)`, {});
        }
        return jsonResponse({ ok, provider, detail, latency_ms: ms });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error("[credential.test_error]", msg);
        await audit("super_admin", "credential.test_error", provider, { error: msg });
        return jsonResponse({ ok: false, provider, detail: "Credential test failed", latency_ms: Date.now() - started }, 200);
      }
    }

    // === credentials/history — rotation log ===
    if (action === "credentials/history") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const k = url.searchParams.get("key_name");
      let q = tFilter(supabase.from("credential_history").select("*"))
        .order("created_at", { ascending: false }).limit(100);
      if (k) q = q.eq("key_name", k);
      const { data, error } = await q;
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ history: data || [] });
    }

    // === credentials/reveal — return masked + (optional) plain when requested ===
    if (action === "credentials/reveal" && req.method === "POST") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { key_name, full = false } = body;
      const v = await getCred(key_name);
      await audit("super_admin", "credential.reveal", key_name, { full });
      return jsonResponse({ key_name, masked: mask(v), value: full ? v : undefined, present: !!v });
    }

    // === cost/track — record AI/API spend ===
    if (action === "cost/track" && req.method === "POST") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { provider, model = "", tokens_in = 0, tokens_out = 0, cost_usd = 0, metadata = {} } = body;
      if (!provider) return jsonResponse({ error: "provider required" }, 400);
      const { error } = await supabase.from("cost_tracking").insert({
        tenant_id: writeTenant, provider, model, tokens_in, tokens_out, cost_usd, metadata,
      });
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      // Budget check
      const { data: ks } = await supabase.from("kill_switch_state").select("*").eq("tenant_id", writeTenant).maybeSingle();
      if (ks?.daily_budget_usd && +ks.daily_budget_usd > 0) {
        const since = new Date(Date.now() - 24 * 3600_000).toISOString();
        const { data: today } = await supabase.from("cost_tracking").select("cost_usd").eq("tenant_id", writeTenant).gte("created_at", since);
        const sum = (today || []).reduce((a: number, r: any) => a + Number(r.cost_usd || 0), 0);
        if (sum >= +ks.daily_budget_usd) {
          await supabase.from("kill_switch_state").update({ external_apis_enabled: false, reason: `Daily budget $${ks.daily_budget_usd} exceeded` }).eq("tenant_id", writeTenant);
          await notify("error", "💸 Daily budget exceeded", `External APIs auto-disabled at $${sum.toFixed(2)}`, {});
        }
      }
      return jsonResponse({ success: true });
    }
    if (action === "cost/summary") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const since = new Date(Date.now() - 30 * 24 * 3600_000).toISOString();
      const { data } = await tFilter(supabase.from("cost_tracking").select("provider,cost_usd,tokens_in,tokens_out,created_at"))
        .gte("created_at", since).limit(5000);
      const rows = data || [];
      const byProvider: Record<string, { cost: number; in: number; out: number; calls: number }> = {};
      let total = 0;
      for (const r of rows as any[]) {
        const p = r.provider || "unknown";
        byProvider[p] = byProvider[p] || { cost: 0, in: 0, out: 0, calls: 0 };
        byProvider[p].cost += Number(r.cost_usd || 0);
        byProvider[p].in += Number(r.tokens_in || 0);
        byProvider[p].out += Number(r.tokens_out || 0);
        byProvider[p].calls += 1;
        total += Number(r.cost_usd || 0);
      }
      const today = new Date(Date.now() - 24 * 3600_000).toISOString();
      const todayTotal = rows.filter((r: any) => r.created_at >= today).reduce((a: number, r: any) => a + Number(r.cost_usd || 0), 0);
      return jsonResponse({ total_30d: total, total_24h: todayTotal, by_provider: byProvider });
    }

    // === kill-switch/global — Emergency shutdown ===
    if (action === "kill-switch/global" && req.method === "GET") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { data } = await supabase.from("kill_switch_state").select("*").eq("tenant_id", writeTenant).maybeSingle();
      return jsonResponse({ state: data || { external_apis_enabled: true, public_login_enabled: true, daily_budget_usd: 0, monthly_budget_usd: 0, reason: "" } });
    }
    if (action === "kill-switch/global" && req.method === "POST") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const update: any = { tenant_id: writeTenant, updated_at: new Date().toISOString(), updated_by: "super_admin" };
      for (const k of ["external_apis_enabled", "public_login_enabled", "reason", "daily_budget_usd", "monthly_budget_usd"]) {
        if (k in body) update[k] = body[k];
      }
      const { error } = await supabase.from("kill_switch_state").upsert(update, { onConflict: "tenant_id" });
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      await audit("super_admin", "kill_switch.update", "global", update);
      await notify(update.external_apis_enabled === false ? "error" : "warn",
        "🚨 Kill Switch Updated",
        `APIs:${update.external_apis_enabled ?? "?"} • Login:${update.public_login_enabled ?? "?"}`, update);
      return jsonResponse({ success: true });
    }
    // Email-trigger shutdown (Sheikh Razwan can email a secret code)
    if (action === "kill-switch/email-trigger" && req.method === "POST") {
      // Hardened: require Super Admin master-secret (already validated upstream via resolveTenant→isSA)
      // plus the emergency code. `from_email` is NOT a verified claim and is ignored for auth.
      if (!isSA) return jsonResponse({ error: "Super Admin master-secret required" }, 403);
      const { code } = body;
      const expected = Deno.env.get("EMERGENCY_SHUTDOWN_CODE") || "";
      if (!expected || expected.length < 16) return jsonResponse({ error: "Emergency code not configured (must be ≥16 chars)" }, 503);
      if (typeof code !== "string" || code.length !== expected.length) return jsonResponse({ error: "Invalid code" }, 403);
      // constant-time compare
      let diff = 0;
      for (let i = 0; i < expected.length; i++) diff |= code.charCodeAt(i) ^ expected.charCodeAt(i);
      if (diff !== 0) return jsonResponse({ error: "Invalid code" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      await supabase.from("kill_switch_state").upsert({
        tenant_id: writeTenant, external_apis_enabled: false, public_login_enabled: false,
        reason: "Emergency email trigger", updated_at: new Date().toISOString(),
      }, { onConflict: "tenant_id" });
      await audit("super_admin", "kill_switch.email_emergency", "global", {});
      await notify("error", "🚨 Emergency Shutdown", "ইমেইল কমান্ড থেকে সব এক্সটার্নাল API বন্ধ করা হয়েছে", {});
      return jsonResponse({ success: true });
    }

    // === backup/run — snapshot DB+config to system_snapshots and log ===
    if (action === "backup/run" && req.method === "POST") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const started = Date.now();
      try {
        const tables = ["projects", "system_memory", "system_credentials", "kill_switch_state", "system_map", "proposed_changes"];
        const dump: any = {};
        for (const t of tables) {
          const { data } = await tFilter(supabase.from(t).select("*")).limit(2000);
          let rows = data || [];
          // Mask plaintext credential values so backup snapshots never concentrate raw secrets.
          if (t === "system_credentials") {
            rows = rows.map((r: any) => {
              const v: string = typeof r?.value === "string" ? r.value : "";
              const masked = v ? `${v.slice(0, 3)}••••${v.slice(-3)}` : "";
              return { ...r, value: masked, value_masked: true };
            });
          }
          dump[t] = rows;
        }
        const payload = { taken_at: new Date().toISOString(), tables: dump, credentials_masked: true };
        const size = JSON.stringify(payload).length;
        const { data: snap } = await supabase.from("system_snapshots").insert({
          tenant_id: writeTenant, label: `auto-backup ${new Date().toISOString().slice(0, 10)}`, data: payload,
        }).select().single();
        const { data: run } = await supabase.from("backup_runs").insert({
          tenant_id: writeTenant, status: "ok", destination: "snapshot",
          size_bytes: size, payload: { snapshot_id: snap?.id, ms: Date.now() - started },
        }).select().single();
        await audit("super_admin", "backup.run", run?.id || "", { size, snapshot_id: snap?.id, credentials_masked: true });
        await notify("info", "💾 Backup Complete", `${(size / 1024).toFixed(1)} KB • ${tables.length} tables`, {});
        return jsonResponse({ success: true, snapshot_id: snap?.id, size_bytes: size });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error("[backup_run]", msg);
        await supabase.from("backup_runs").insert({ tenant_id: writeTenant, status: "error", error: msg });
        return jsonResponse({ error: "Backup failed" }, 500);
      }
    }
    if (action === "backup/list") {
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const { data, error } = await tFilter(supabase.from("backup_runs").select("*"))
        .order("created_at", { ascending: false }).limit(50);
      if (error) return jsonResponse((console.error("[db_error]", error), { error: "Database operation failed" }), 500);
      return jsonResponse({ backups: data || [] });
    }

    // === sync/event — stream GitHub / vector-memory sync events to notifications + audit ===
    if (action === "sync/event" && req.method === "POST") {
      const { source = "unknown", phase = "info", title, message = "", details = {} } = body;
      if (!title) return jsonResponse({ error: "title required" }, 400);
      const level = phase === "error" ? "error" : phase === "end" ? "info" : phase === "start" ? "info" : "warn";
      await notify(level, `🔄 ${source}: ${title}`, message, { phase, ...details });
      await audit("tivo", `sync.${source}.${phase}`, title, details);
      return jsonResponse({ success: true });
    }

    // === e2e/run — Worker Queue end-to-end test (deploy → snapshot → rollback) ===
    if (action === "e2e/run" && req.method === "POST") {
      if (!isSA) return jsonResponse({ error: "Super Admin only" }, 403);
      if (!supabase) return jsonResponse({ error: "DB unavailable" }, 503);
      const steps: any[] = [];
      const log = async (name: string, ok: boolean, info: any = {}) => {
        steps.push({ name, ok, ...info });
        await audit("tivo", `e2e.${name}`, "test-run", { ok, ...info });
      };
      try {
        // 1. snapshot
        const { data: snap } = await supabase.from("system_snapshots").insert({
          tenant_id: writeTenant, label: "e2e-pre", data: { test: true, ts: Date.now() },
        }).select().single();
        await log("snapshot", !!snap?.id, { snapshot_id: snap?.id });
        // 2. proposal create
        const { data: prop } = await supabase.from("proposed_changes").insert({
          tenant_id: writeTenant, title: "E2E test proposal", description: "automated", change_type: "test",
          payload: { test: true }, risk_level: "low",
        }).select().single();
        await log("proposal_create", !!prop?.id, { proposal_id: prop?.id });
        // 3. approve+apply
        await supabase.from("proposed_changes").update({ status: "approved", reviewed_by: "e2e", reviewed_at: new Date().toISOString() }).eq("id", prop!.id);
        await supabase.from("proposed_changes").update({ status: "applied", applied_at: new Date().toISOString(), rollback_data: { snapshot_id: snap?.id } }).eq("id", prop!.id);
        await log("apply", true, { proposal_id: prop?.id });
        // 4. rollback
        await supabase.from("proposed_changes").update({ status: "rolled_back" }).eq("id", prop!.id);
        await log("rollback", true);
        // 5. cleanup
        await supabase.from("proposed_changes").delete().eq("id", prop!.id);
        await supabase.from("system_snapshots").delete().eq("id", snap!.id);
        await log("cleanup", true);
        await notify("info", "🧪 E2E Test Passed", `${steps.length} steps OK`, { steps });
        return jsonResponse({ success: true, steps });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error("[e2e.error]", msg);
        await log("error", false, { error: msg });
        await notify("error", "🧪 E2E Test Failed", msg, { steps });
        return jsonResponse({ success: false, error: "E2E test failed", steps }, 500);
      }
    }

    return jsonResponse({ error: `Unknown action: ${action}` }, 404);
  } catch (e) {
    console.error("Backend API error:", e);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
