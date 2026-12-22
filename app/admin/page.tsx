import { ShieldCheck } from "lucide-react";
import { AdminDashboard } from "@/components/AdminDashboard";
import { fr } from "@/lib/i18n";

const hasSupabaseConfiguration = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

export default function AdminPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-5 py-8 sm:px-8">
      <header className="mb-9 flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-slate-900 text-white">
          <ShieldCheck aria-hidden="true" size={21} />
        </span>
        <div>
          <h1 className="text-2xl font-semibold">{fr.admin.title}</h1>
          <p className="text-sm text-slate-500">{fr.brand.legalName}</p>
        </div>
      </header>
      {hasSupabaseConfiguration ? (
        <AdminDashboard />
      ) : (
        <p className="card-surface text-sm leading-6 text-slate-600" role="status">
          {fr.cashier.supabaseNotConfigured}
        </p>
      )}
    </main>
  );
}
