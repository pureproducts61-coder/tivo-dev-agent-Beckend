import { useEffect, useMemo, useRef, useState } from "react";
import { X, RefreshCw, ExternalLink, Smartphone, Tablet, Monitor, Terminal } from "lucide-react";
import { bundleProject, isTrustedPreviewSource, parseSandboxLog, type SandboxFile } from "@/lib/tivo/sandboxRunner";

type Log = { level: string; text: string; ts: number };
const SIZES = { mobile: 375, tablet: 768, desktop: 0 } as const;

export function LivePreviewDrawer({
  open, onClose, title, files, loading = false, error,
}: { open: boolean; onClose: () => void; title?: string; files: SandboxFile[]; loading?: boolean; error?: string }) {
  const [size, setSize] = useState<keyof typeof SIZES>("desktop");
  const [nonce, setNonce] = useState(0);
  const [logs, setLogs] = useState<Log[]>([]);
  const [showConsole, setShowConsole] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const bundle = useMemo(() => bundleProject(files), [files]);

  useEffect(() => { setLogs([]); }, [nonce, files]);
  useEffect(() => {
    if (!open) return;
    const h = (e: MessageEvent) => {
      const frame = iframeRef.current?.contentWindow ?? null;
      if (!isTrustedPreviewSource(e.source, frame)) return;
      const log = parseSandboxLog(e.data);
      if (log) setLogs((current) => [...current.slice(-199), log]);
    };
    window.addEventListener("message", h);
    return () => window.removeEventListener("message", h);
  }, [open]);

  if (!open) return null;
  const errors = logs.filter((l) => l.level === "error").length;
  const ready = logs.some((l) => l.level === "ready");

  function openTab() {
    const url = URL.createObjectURL(new Blob([bundle.html], { type: "text/html" }));
    window.open(url, "_blank", "noopener");
  }

  const tb = "w-10 h-10 md:w-8 md:h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-amber-300 hover:bg-zinc-900";
  return (
    <div className="fixed inset-0 z-50 flex flex-col md:items-end" role="dialog" aria-label="Live preview">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <section className="relative mt-auto md:mt-0 h-[92vh] md:h-full w-full md:w-[60vw] bg-zinc-950 border-t md:border-t-0 md:border-l border-zinc-800 rounded-t-2xl md:rounded-none flex flex-col animate-fade-in">
        <header className="flex items-center gap-1 px-2 h-14 border-b border-zinc-900 shrink-0">
          <div className="min-w-0 flex-1 px-1">
            <div className="text-sm font-semibold truncate">👁️ {title || "Live preview"}</div>
            <div className={`text-[10px] ${errors ? "text-red-400" : ready ? "text-emerald-400" : "text-zinc-500"}`}>
              {loading ? "ফাইল লোড হচ্ছে…" : error ? "ফাইল লোড করা যায়নি" : !bundle.ok ? "চালানো যায়নি" : errors ? `${errors}টি সমস্যা` : ready ? "ঠিকঠাক চলছে" : "লোড হচ্ছে…"}
            </div>
          </div>
          <div className="hidden sm:flex items-center">
            <button className={tb} onClick={() => setSize("mobile")} aria-label="Mobile"><Smartphone className={`w-4 h-4 ${size === "mobile" ? "text-amber-300" : ""}`} /></button>
            <button className={tb} onClick={() => setSize("tablet")} aria-label="Tablet"><Tablet className={`w-4 h-4 ${size === "tablet" ? "text-amber-300" : ""}`} /></button>
            <button className={tb} onClick={() => setSize("desktop")} aria-label="Desktop"><Monitor className={`w-4 h-4 ${size === "desktop" ? "text-amber-300" : ""}`} /></button>
          </div>
          <button className={tb} onClick={() => setNonce((n) => n + 1)} aria-label="Refresh"><RefreshCw className="w-4 h-4" /></button>
          {bundle.ok && <button className={tb} onClick={openTab} aria-label="Open in new tab"><ExternalLink className="w-4 h-4" /></button>}
          <button className={tb} onClick={onClose} aria-label="Close"><X className="w-5 h-5" /></button>
        </header>

        <div className="flex-1 min-h-0 bg-zinc-900 flex justify-center overflow-auto">
          {loading ? (
            <div className="m-auto p-6 text-center text-sm text-zinc-400">প্রজেক্টের ফাইল পড়া হচ্ছে…</div>
          ) : error ? (
            <div className="m-auto max-w-md p-6 text-center text-sm text-red-300">{error}</div>
          ) : bundle.ok ? (
            <iframe
              ref={iframeRef}
              key={nonce}
              title="TIVO preview"
              srcDoc={bundle.html}
              sandbox="allow-scripts allow-forms allow-modals"
              className="h-full bg-white"
              style={{ width: SIZES[size] ? `${SIZES[size]}px` : "100%", maxWidth: "100%" }}
            />
          ) : (
            <div className="m-auto p-6 text-center text-sm text-zinc-400">⚠️ {bundle.error}<br />প্রজেক্টে index.html থাকলে তবেই প্রিভিউ দেখা যাবে।</div>
          )}
        </div>

        <div className="border-t border-zinc-900 shrink-0">
          <button onClick={() => setShowConsole((v) => !v)} className="w-full h-11 px-3 flex items-center gap-2 text-xs text-zinc-400">
            <Terminal className="w-4 h-4" /> Console
            <span className={`ml-auto px-2 py-0.5 rounded-full ${errors ? "bg-red-900/50 text-red-300" : "bg-emerald-900/30 text-emerald-300"}`}>
              {loading ? "Loading" : error || !bundle.ok ? "Unavailable" : errors ? `${errors} error` : ready ? "Healthy" : "Waiting"}
            </span>
          </button>
          {showConsole && (
            <div className="max-h-48 overflow-y-auto px-3 pb-3 font-mono text-[11px] space-y-0.5">
              {bundle.missing.length > 0 && <div className="text-amber-400">missing: {bundle.missing.join(", ")}</div>}
              {logs.length === 0 && <div className="text-zinc-600">কোনো লগ নেই</div>}
              {logs.map((l, i) => (
                <div key={i} className={l.level === "error" ? "text-red-400" : l.level === "warn" ? "text-amber-300" : "text-zinc-400"}>
                  [{l.level}] {l.text}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
