import { Store } from "lucide-react";
import { OwnerDashboard } from "@/components/OwnerDashboard";
import { fr } from "@/lib/i18n";

const hasSupabaseConfiguration = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

export default function OwnerPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-5 py-8 sm:px-8">
      <header className="mb-9 flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-blue-700 text-white">
          <Store aria-hidden="true" size={21} />
        </span>
        <div>
          <h1 className="text-2xl font-semibold">{fr.owner.title}</h1>
          <p className="text-sm text-slate-500">{fr.brand.legalName}</p>
        </div>
      </header>
      {hasSupabaseConfiguration ? (
        <OwnerDashboard />
      ) : (
        <p className="card-surface text-sm leading-6 text-slate-600" role="status">
          {fr.cashier.supabaseNotConfigured}
        </p>
      )}
    </main>
  );
}
