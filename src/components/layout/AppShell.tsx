import { ReactNode, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  MessageSquare, FolderKanban, CheckSquare, History, Hammer, Activity as ActivityIcon, Cpu,
  Bell, Settings as SettingsIcon, Menu, LogOut, PanelLeftClose, PanelLeft, Trash2,
} from "lucide-react";
import { useSuperAdmin } from "@/contexts/SuperAdminContext";
import { useAlerts } from "@/hooks/useAlerts";
import { SettingsSheet } from "./SettingsSheet";
import { Petals } from "./Petals";
import { LivePreviewDrawer } from "@/components/preview/LivePreviewDrawer";
import type { SandboxFile } from "@/lib/tivo/sandboxRunner";
import { projectBackendCall } from "@/lib/projectActions";

const BACKEND = import.meta.env.VITE_SUPABASE_URL;
const PREVIEWABLE_FILE = /\.(?:html?|css|m?js|json)$/i;

async function loadProjectPreviewFiles(projectId: string, masterSecret: string): Promise<SandboxFile[]> {
  const result = await projectBackendCall(
    masterSecret,
    "project-manager",
    `get?id=${encodeURIComponent(projectId)}`,
    null,
    "GET",
  );
  const rows = Array.isArray(result?.project?.files) ? result.project.files : [];
  const candidates = rows.filter((file: any) =>
    typeof file?.path === "string" && PREVIEWABLE_FILE.test(file.path),
  );
  const origin = BACKEND ? new URL(BACKEND).origin : "";
  if (!origin) throw new Error("প্রজেক্ট ফাইলের ঠিকানা পাওয়া যায়নি।");

  const loaded: SandboxFile[] = [];
  for (let offset = 0; offset < candidates.length; offset += 8) {
    const batch = candidates.slice(offset, offset + 8);
    const results = await Promise.all(batch.map(async (file: any): Promise<SandboxFile | null> => {
      try {
        if (typeof file.content === "string") return { path: file.path, content: file.content };
        if (typeof file.url !== "string") return null;
        const signedUrl = new URL(file.url);
        if (signedUrl.origin !== origin) return null;
        const response = await fetch(signedUrl.toString());
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        if (response.url && new URL(response.url).origin !== origin) return null;
        return { path: file.path, content: await response.text() };
      } catch {
        return null;
      }
    }));
    loaded.push(...results.filter((file): file is SandboxFile => file !== null));
  }

  if (!loaded.some((file) => /(^|\/)index\.html?$/i.test(file.path))) {
    throw new Error("প্রজেক্টের index.html পড়া যায়নি বা ফাইলটি নেই।");
  }
  return loaded;
}

// Single source of truth — no duplicate "Tools" section.
// Legacy Dashboard / Debug / AI Workspace are reachable from the Settings gear.
// "System" removed — reachable from the Settings (⚙️) gear only.
const NAV_PRIMARY = [
  { to: "/super-admin/app/chats", icon: MessageSquare, label: "Chat" },
  { to: "/super-admin/app/conversations", icon: History, label: "Chat History" },
  { to: "/super-admin/app/projects", icon: FolderKanban, label: "Projects" },
  { to: "/super-admin/app/builds", icon: Hammer, label: "Builds" },
  { to: "/super-admin/app/activity", icon: ActivityIcon, label: "Activity" },
  { to: "/super-admin/app/approvals", icon: CheckSquare, label: "Approvals" },
];

/** Opens the canonical Settings sheet on a given section (no duplicate screens). */
function openSettings(section: string) {
  window.dispatchEvent(new CustomEvent("tivo:open-settings", { detail: section }));
}

const NAV_SETTINGS = [
  { icon: Cpu, label: "AI Models", section: "ai" },
  { icon: SettingsIcon, label: "Settings", section: "general" },
];

function SidebarItem({ to, icon: Icon, label, collapsed }: any) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `group flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm transition ${
          isActive
            ? "bg-amber-500/10 text-amber-300 ring-1 ring-amber-500/20"
            : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
        }`
      }
      title={collapsed ? label : undefined}
    >
      <Icon className="w-4 h-4 shrink-0" />
      {!collapsed && <span className="truncate">{label}</span>}
    </NavLink>
  );
}

function DesktopSidebar({ collapsed, setCollapsed }: { collapsed: boolean; setCollapsed: (v: boolean) => void }) {
  const { logout, session } = useSuperAdmin();
  const nav = useNavigate();
  return (
    <aside
      className={`hidden md:flex sticky top-0 h-screen flex-col bg-zinc-950 border-r border-zinc-900 transition-all duration-200 ${
        collapsed ? "w-[68px]" : "w-64"
      }`}
    >
      <div className="flex items-center justify-end px-2 h-14 border-b border-zinc-900">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="w-8 h-8 rounded-md hover:bg-zinc-900 text-zinc-400 hover:text-amber-400 flex items-center justify-center"
          aria-label="Toggle sidebar"
        >
          {collapsed ? <PanelLeft className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-4">
        <div className="space-y-0.5">
          {!collapsed && <div className="px-2 pt-1 pb-1 text-[10px] uppercase tracking-widest text-zinc-600">Workspace</div>}
          {NAV_PRIMARY.map((i) => (
            <SidebarItem key={i.to} {...i} collapsed={collapsed} />
          ))}
        </div>
        <div className="space-y-0.5">
          {!collapsed && <div className="px-2 pb-1 text-[10px] uppercase tracking-widest text-zinc-600">Configure</div>}
          {NAV_SETTINGS.map((i) => (
            <button
              key={i.section}
              onClick={() => openSettings(i.section)}
              title={collapsed ? i.label : undefined}
              className="w-full group flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
            >
              <i.icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{i.label}</span>}
            </button>
          ))}
        </div>
        {/* Legacy tools moved into Settings gear — no duplicates here. */}
      </div>

      <div className="border-t border-zinc-900 p-2">
        {!collapsed && session?.email && (
          <div className="px-2 py-1.5 text-[11px] text-zinc-500 truncate">{session.email}</div>
        )}
        <button
          onClick={() => {
            logout();
            nav("/super-admin/login");
          }}
          className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm text-red-400 hover:bg-red-950/20"
          title={collapsed ? "Logout" : undefined}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </aside>
  );
}

function MobileDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { logout, session } = useSuperAdmin();
  const nav = useNavigate();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 md:hidden" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <aside
        onClick={(e) => e.stopPropagation()}
        className="absolute left-0 top-0 h-full w-72 bg-zinc-950 border-r border-zinc-900 flex flex-col animate-fade-in"
      >
        <div className="flex items-center px-3 h-14 border-b border-zinc-900">
          <div className="min-w-0 flex-1">
            <div className="tivo-wordmark text-sm">TIVO</div>
            <div className="text-[10px] text-zinc-500 truncate">{session?.email}</div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-4">
          <div>
            <div className="px-2 pb-1 text-[10px] uppercase tracking-widest text-zinc-600">Workspace</div>
            {NAV_PRIMARY.map((i) => (
              <NavLink
                key={i.to}
                to={i.to}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm ${
                    isActive ? "bg-amber-500/10 text-amber-300" : "text-zinc-300 hover:bg-zinc-900"
                  }`
                }
              >
                <i.icon className="w-4 h-4" />
                {i.label}
              </NavLink>
            ))}
          </div>
          <div>
            <div className="px-2 pb-1 text-[10px] uppercase tracking-widest text-zinc-600">Configure</div>
            {NAV_SETTINGS.map((i) => (
              <button
                key={i.section}
                onClick={() => { onClose(); openSettings(i.section); }}
                className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm text-zinc-300 hover:bg-zinc-900"
              >
                <i.icon className="w-4 h-4" />
                {i.label}
              </button>
            ))}
          </div>
          {/* Legacy tools moved into Settings gear — no duplicates here. */}
        </div>
        <div className="border-t border-zinc-900 p-2">
          <button
            onClick={() => {
              logout();
              nav("/super-admin/login");
            }}
            className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-sm text-red-400 hover:bg-red-950/20"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>
    </div>
  );
}

function AlertsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { alerts, markAllRead, deleteAlert, deleteAll } = useAlerts();
  const nav = useNavigate();

  function handleAlertClick(a: any) {
    const draft = a.action_prompt || a.prompt || a.message || a.title || "";
    if (draft) {
      try { sessionStorage.setItem("tivo_input_draft", draft); } catch {}
      window.dispatchEvent(new CustomEvent("tivo:input-draft", { detail: draft }));
    }
    onClose();
    nav("/super-admin/app/chats");
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <aside
        onClick={(e) => e.stopPropagation()}
        className="absolute right-0 top-0 h-full w-80 max-w-[92vw] bg-zinc-950 border-l border-zinc-900 flex flex-col animate-fade-in"
      >
        <div className="flex items-center justify-between px-4 h-14 border-b border-zinc-900">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <Bell className="w-4 h-4 text-amber-400" /> Alerts
          </h2>
          <div className="flex items-center gap-2">
            <button onClick={markAllRead} className="text-[11px] text-amber-400 hover:underline">
              Mark all read
            </button>
            <button
              onClick={() => { if (confirm("সব notification মুছে ফেলবে?")) deleteAll(); }}
              className="text-[11px] text-red-400 hover:underline"
            >
              Clear all
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {alerts.length === 0 && <p className="text-xs text-zinc-500 text-center py-10">No alerts yet</p>}
          {alerts.map((a) => (
            <div
              key={a.id}
              className={`group relative rounded-lg border text-xs transition hover:border-amber-700/60 ${
                a.level === "critical"
                  ? "bg-red-950/30 border-red-800"
                  : a.level === "warning"
                  ? "bg-amber-950/30 border-amber-800"
                  : "bg-zinc-900 border-zinc-800"
              }`}
            >
              <button
                onClick={() => handleAlertClick(a)}
                className="w-full text-left p-3 pr-9"
              >
                <div className="font-semibold">{a.title}</div>
                {a.message && <div className="text-zinc-400 mt-1">{a.message}</div>}
                <div className="text-zinc-600 mt-1 flex items-center justify-between">
                  <span>{new Date(a.created_at).toLocaleString()}</span>
                  <span className="text-amber-400/70">Open in chat →</span>
                </div>
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); deleteAlert(a.id); }}
                className="absolute top-2 right-2 p-1 rounded-md text-zinc-500 hover:text-red-400 hover:bg-red-950/40 opacity-0 group-hover:opacity-100 transition"
                aria-label="Delete notification"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}


export function AppShell({ children }: { children?: ReactNode }) {
  const { session } = useSuperAdmin();
  const nav = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState("general");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTitle, setPreviewTitle] = useState("Live Preview");
  const [previewFiles, setPreviewFiles] = useState<SandboxFile[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | undefined>();
  const previewRequestRef = useRef(0);

  useEffect(() => {
    const h = (e: Event) => {
      setSettingsSection(String((e as CustomEvent).detail || "general"));
      setSettingsOpen(true);
    };
    window.addEventListener("tivo:open-settings", h);
    return () => window.removeEventListener("tivo:open-settings", h);
  }, []);

  useEffect(() => {
    const handlePreview = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string; title?: string }>).detail;
      const projectId = typeof detail?.projectId === "string" ? detail.projectId : "";
      const requestId = ++previewRequestRef.current;
      setPreviewOpen(true);
      setPreviewTitle(detail?.title || "Live Preview");
      setPreviewFiles([]);
      setPreviewError(undefined);
      if (!projectId) {
        setPreviewLoading(false);
        setPreviewError("প্রিভিউয়ের জন্য কোনো প্রজেক্ট বেছে নেওয়া হয়নি।");
        return;
      }
      if (!session?.masterSecret) {
        setPreviewLoading(false);
        setPreviewError("প্রিভিউ খুলতে অ্যাডমিন লগইন প্রয়োজন।");
        return;
      }

      setPreviewLoading(true);
      void loadProjectPreviewFiles(projectId, session.masterSecret)
        .then((files) => {
          if (requestId === previewRequestRef.current) setPreviewFiles(files);
        })
        .catch((error: unknown) => {
          if (requestId !== previewRequestRef.current) return;
          setPreviewError(error instanceof Error ? error.message : "প্রজেক্ট ফাইল পড়া যায়নি।");
        })
        .finally(() => {
          if (requestId === previewRequestRef.current) setPreviewLoading(false);
        });
    };
    window.addEventListener("tivo:open-preview", handlePreview);
    return () => window.removeEventListener("tivo:open-preview", handlePreview);
  }, [session?.masterSecret]);

  function closePreview() {
    previewRequestRef.current += 1;
    setPreviewOpen(false);
    setPreviewLoading(false);
  }
  const { unreadCount } = useAlerts();

  if (!session) {
    nav("/super-admin/login");
    return null;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex">
      <DesktopSidebar collapsed={collapsed} setCollapsed={setCollapsed} />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-zinc-950/90 backdrop-blur-xl border-b border-zinc-900 relative overflow-hidden">
          <Petals count={12} />
          <div className="flex items-center justify-between px-3 sm:px-5 h-14 gap-2 relative">
            <div className="flex items-center gap-1 min-w-0 flex-1">
              <button
                onClick={() => setDrawer(true)}
                className="p-2 rounded-lg hover:bg-zinc-900 md:hidden"
                aria-label="Menu"
              >
                <Menu className="w-5 h-5" />
              </button>
            </div>

            {/* Centered golden animated wordmark */}
            <h1 className="tivo-wordmark absolute left-1/2 -translate-x-1/2 text-[13px] sm:text-base whitespace-nowrap pointer-events-none select-none">
              TIVO DEV AGENT
            </h1>

            <div className="flex items-center gap-1 flex-1 justify-end">
              <button
                onClick={() => setAlertsOpen(true)}
                className="relative p-2 rounded-lg hover:bg-zinc-900"
                aria-label="Alerts"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-[9px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => { setSettingsSection("general"); setSettingsOpen(true); }}
                className="p-2 rounded-lg hover:bg-zinc-900"
                aria-label="Settings"
              >
                <SettingsIcon className="w-5 h-5" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-hidden flex flex-col">{children ?? <Outlet />}</main>
      </div>

      <MobileDrawer open={drawer} onClose={() => setDrawer(false)} />
      <AlertsPanel open={alertsOpen} onClose={() => setAlertsOpen(false)} />
      <SettingsSheet open={settingsOpen} section={settingsSection} onClose={() => setSettingsOpen(false)} />
      <LivePreviewDrawer
        open={previewOpen}
        onClose={closePreview}
        title={previewTitle}
        files={previewFiles}
        loading={previewLoading}
        error={previewError}
      />
    </div>
  );
}
