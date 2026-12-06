import { Link } from "react-router-dom";

export default function HybridSettings() {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 px-4 py-6">
      <div className="max-w-md mx-auto space-y-5">
        <h1 className="text-xl font-bold">Credential settings moved</h1>
        <p className="text-sm leading-relaxed text-zinc-400">
          পুরনো আলাদা ফর্মটি বন্ধ করা হয়েছে, যাতে API key ও runtime setting একাধিক জায়গায় না থাকে। এখন একমাত্র Credential Vault পেতে TIVO-তে ফিরে Settings → Credentials খুলুন।
        </p>
        <Link to="/super-admin/app/chats" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 px-4 text-sm text-zinc-200 hover:border-amber-700">
          TIVO-তে ফিরে যান
        </Link>
      </div>
    </main>
  );
}
