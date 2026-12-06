import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useSuperAdmin } from "@/contexts/SuperAdminContext";

const BACKEND = import.meta.env.VITE_SUPABASE_URL;

export default function SuperAdminLogin() {
  const nav = useNavigate();
  const { login } = useSuperAdmin();
  const [email, setEmail] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function verify(method: "secret" | "google" | "magic-link-request", emailVal: string, secretVal?: string, accessToken?: string) {
    setBusy(true); setErr(null);
    try {
      const r = await fetch(`${BACKEND}/functions/v1/backend-api/super-admin-verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ method, email: emailVal, secret: secretVal, access_token: accessToken, redirect_to: `${window.location.origin}/super-admin/login` }),
      });
      const data = await r.json();
      if (!r.ok || !data.ok) throw new Error(data.error || "Login failed");
      if (method === "magic-link-request") { setErr("✉️ Magic link পাঠানো হয়েছে — ইমেইল চেক করুন"); return; }
      login({ email: data.email, masterSecret: data.master_secret, loggedInAt: Date.now() });
      nav("/super-admin/app/chats");
    } catch (e: any) {
      setErr(`লগইন যাচাই করা যায়নি: ${e?.message || "আবার চেষ্টা করুন।"}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/super-admin/login` },
    });
    if (error) { setErr(`Google দিয়ে লগইন শুরু করা যায়নি: ${error.message}`); setBusy(false); }
    // After redirect, useEffect below handles session
  }

  // After Google redirect: pick up Supabase session and verify with access_token
  useState(() => {
    supabase.auth.getSession().then(({ data }) => {
      const userEmail = data.session?.user?.email;
      const accessToken = data.session?.access_token;
      if (userEmail && accessToken && !err) verify("google", userEmail, undefined, accessToken);
    });
  });

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-bold">🔐 Super Admin Login</h1>
          <p className="text-sm text-zinc-400">শুধু অনুমোদিত ইমেইল প্রবেশ করতে পারবে</p>
        </div>

        <div className="space-y-3 border border-zinc-800 rounded-xl p-5">
          <button
            onClick={handleGoogle}
            disabled={busy}
            className="google-signin-button inline-flex min-h-11 w-full items-center justify-center gap-[10px] rounded-lg border px-3 py-2.5 transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
            </svg>
            <span className="google-signin-label">Sign in with Google</span>
          </button>

          <div className="text-center text-xs text-zinc-600 my-2">— OR —</div>

          <input
            type="email"
            placeholder="Super Admin Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm focus:outline-none focus:border-amber-700"
          />
          <input
            type="password"
            placeholder="SUPER_ADMIN_MASTER_SECRET"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm focus:outline-none focus:border-amber-700"
          />
          <button
            onClick={() => verify("secret", email, secret)}
            disabled={busy || !email || !secret}
            className="w-full py-2.5 rounded-lg bg-amber-700 hover:bg-amber-600 transition font-medium disabled:opacity-50"
          >
            {busy ? "Verifying..." : "Login with Secret"}
          </button>
          <button
            onClick={() => verify("magic-link-request", email)}
            disabled={busy || !email}
            className="w-full py-2 rounded-lg border border-amber-700/60 text-amber-300 hover:bg-amber-900/20 transition text-sm disabled:opacity-50"
          >
            ✉️ Magic Link পাঠাও (ইমেইলে)
          </button>

          {err && <div className="text-sm text-red-400 text-center">{err}</div>}
        </div>

        <div className="text-center">
          <a href="/" className="text-xs text-zinc-500 hover:text-zinc-300">← Back to Status</a>
        </div>
      </div>
    </main>
  );
}
