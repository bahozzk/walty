import { AppShell } from "@/components/AppShell";
import { CashierDashboard } from "@/components/CashierDashboard";
import { InlineToast } from "@/components/UiPrimitives";
import { fr } from "@/lib/i18n";

const hasSupabaseConfiguration = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

export default function ProPage() {
  if (!hasSupabaseConfiguration) {
    return (
      <AppShell area="cashier" subtitle={fr.brand.legalName} title={fr.cashier.title}>
        <InlineToast message={fr.cashier.supabaseNotConfigured} tone="warning" />
      </AppShell>
    );
  }

  return <CashierDashboard />;
}
