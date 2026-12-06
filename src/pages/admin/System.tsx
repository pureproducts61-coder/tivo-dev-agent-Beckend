import { useCallback, useEffect, useState } from "react";

const BACKEND = import.meta.env.VITE_SUPABASE_URL;

interface SystemHealth {
  status?: string;
  version?: string;
  database?: string;
  storage?: string;
  ai_gateway?: string;
}

export default function System() {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${BACKEND}/functions/v1/backend-api/health`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error("স্বাস্থ্য-তথ্য পাওয়া যায়নি।");
      setHealth(data);
    } catch (e) {
      setHealth(null);
      setError(e instanceof Error ? e.message : "স্বাস্থ্য-তথ্য পাওয়া যায়নি।");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const services = [
    ["Database", health?.database],
    ["File storage", health?.storage],
    ["AI Gateway", health?.ai_gateway],
  ] as const;

  function statusClass(status?: string) {
    if (!status) return "text-zinc-500";
    if (["online", "connected", "configured", "ok"].includes(status.toLowerCase())) return "text-emerald-400";
    if (["degraded", "degraded_no_db"].includes(status.toLowerCase())) return "text-amber-400";
    return "text-red-400";
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4">
      <section className="mx-auto max-w-2xl space-y-5">
        <header className="flex items-start justify-between gap-3 border-b border-zinc-800 pb-4">
          <div>
            <h1 className="text-lg font-bold">System status</h1>
            <p className="mt-1 text-xs text-zinc-500">সেবা-স্বাস্থ্য পরীক্ষা থেকে পাওয়া সর্বশেষ তথ্য</p>
          </div>
          <button onClick={() => void refresh()} disabled={loading} className="min-h-10 shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 px-3 text-xs text-zinc-200 hover:border-amber-700 disabled:opacity-50">
            {loading ? "যাচাই হচ্ছে…" : "আবার যাচাই"}
          </button>
        </header>

        <div className="divide-y divide-zinc-800">
          {services.map(([label, status]) => (
            <div key={label} className="flex min-h-14 items-center justify-between gap-4 py-3">
              <span className="text-sm text-zinc-300">{label}</span>
              <span className={`text-xs font-medium ${statusClass(status)}`}>{loading ? "যাচাই হচ্ছে…" : status || "তথ্য নেই"}</span>
            </div>
          ))}
        </div>

        <div className="border-t border-zinc-800 pt-4 text-xs text-zinc-500">
          <p>সিস্টেম: {health?.status || (loading ? "যাচাই হচ্ছে…" : error ? "অপ্রাপ্য" : "তথ্য নেই")}</p>
          {health?.version && <p className="mt-1">Backend version: {health.version}</p>}
          {error && <p className="mt-2 text-red-400" role="alert">{error}</p>}
        </div>
      </section>
    </div>
  );
}

