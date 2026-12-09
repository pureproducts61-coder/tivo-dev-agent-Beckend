/**
 * TIVO — In-memory virtual bundler (Master Vision V2 / V5 live preview).
 * Inlines a project's local CSS/JS into index.html and injects a console
 * bridge that posts real logs/errors to the parent (TIVO_SANDBOX_LOG).
 * No network bundling, no fabricated output: missing index.html ⇒ honest error.
 */
export interface SandboxFile { path: string; content: string }
export interface BundleResult { ok: boolean; html: string; error?: string; inlined: string[]; missing: string[] }
export type SandboxLogLevel = "log" | "info" | "warn" | "error" | "ready";
export interface SandboxLog { level: SandboxLogLevel; text: string; ts: number }

export function isTrustedPreviewSource(
  source: MessageEventSource | null,
  frame: Window | null,
): boolean {
  return frame !== null && source === frame;
}

export function parseSandboxLog(data: unknown): SandboxLog | null {
  if (!data || typeof data !== "object") return null;
  const message = data as Record<string, unknown>;
  const levels: SandboxLogLevel[] = ["log", "info", "warn", "error", "ready"];
  if (
    message.type !== "TIVO_SANDBOX_LOG" ||
    typeof message.level !== "string" ||
    !levels.includes(message.level as SandboxLogLevel) ||
    typeof message.text !== "string" ||
    typeof message.ts !== "number" ||
    !Number.isFinite(message.ts)
  ) return null;

  return {
    level: message.level as SandboxLogLevel,
    text: message.text.slice(0, 2000),
    ts: message.ts,
  };
}

const norm = (p: string) => p.replace(/^\.?\//, "").replace(/^\/+/, "");

const BRIDGE = `<script>(function(){var P=function(l,a){try{parent.postMessage({type:"TIVO_SANDBOX_LOG",level:l,text:Array.prototype.map.call(a,function(x){try{return typeof x==="string"?x:JSON.stringify(x)}catch(e){return String(x)}}).join(" "),ts:Date.now()},"*")}catch(e){}};["log","info","warn","error"].forEach(function(l){var o=console[l];console[l]=function(){P(l,arguments);o&&o.apply(console,arguments)}});window.addEventListener("error",function(e){P("error",[(e.message||"Error")+(e.lineno?" @"+e.lineno:"")])});window.addEventListener("unhandledrejection",function(e){P("error",["Unhandled: "+(e.reason&&e.reason.message||e.reason)])});window.addEventListener("load",function(){P("ready",["loaded"])})})();</script>`;

export function bundleProject(files: SandboxFile[]): BundleResult {
  const map = new Map(files.map((f) => [norm(f.path), f.content]));
  const entry = map.get("index.html") ?? [...map.entries()].find(([p]) => p.endsWith("/index.html"))?.[1];
  const inlined: string[] = [];
  const missing: string[] = [];
  if (entry == null) return { ok: false, html: "", error: "index.html পাওয়া যায়নি", inlined, missing };

  let html = entry.replace(/<link\b[^>]*href=["']([^"']+\.css)["'][^>]*>/gi, (tag, href) => {
    if (/^(https?:)?\/\//.test(href)) return tag;
    const c = map.get(norm(href));
    if (c == null) { missing.push(href); return tag; }
    inlined.push(href);
    return `<style data-src="${href}">\n${c}\n</style>`;
  });
  html = html.replace(/<script\b([^>]*)src=["']([^"']+)["']([^>]*)><\/script>/gi, (tag, a, src, b) => {
    if (/^(https?:)?\/\//.test(src)) return tag;
    const c = map.get(norm(src));
    if (c == null) { missing.push(src); return tag; }
    inlined.push(src);
    const attrs = `${a} ${b}`.replace(/\s+/g, " ").trim();
    return `<script ${attrs} data-src="${src}">\n${c.replace(/<\/script/gi, "<\\/script")}\n</script>`;
  });
  html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + BRIDGE) : BRIDGE + html;
  return { ok: true, html, inlined, missing };
}
