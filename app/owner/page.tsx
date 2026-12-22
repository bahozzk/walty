import { AppShell } from "@/components/AppShell";
import { OwnerDashboard } from "@/components/OwnerDashboard";
import { InlineToast } from "@/components/UiPrimitives";
import { fr } from "@/lib/i18n";

const hasSupabaseConfiguration = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

export default function OwnerPage() {
  if (!hasSupabaseConfiguration) {
    return (
      <AppShell area="owner" subtitle={fr.brand.legalName} title={fr.owner.title}>
        <InlineToast message={fr.cashier.supabaseNotConfigured} tone="warning" />
      </AppShell>
    );
  }

  return <OwnerDashboard />;
}
