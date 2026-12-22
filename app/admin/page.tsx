import { AppShell } from "@/components/AppShell";
import { AdminDashboard } from "@/components/AdminDashboard";
import { InlineToast } from "@/components/UiPrimitives";
import { fr } from "@/lib/i18n";

const hasSupabaseConfiguration = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

export default function AdminPage() {
  if (!hasSupabaseConfiguration) {
    return (
      <AppShell area="admin" subtitle={fr.brand.legalName} title={fr.admin.title}>
        <InlineToast message={fr.cashier.supabaseNotConfigured} tone="warning" />
      </AppShell>
    );
  }

  return <AdminDashboard />;
}
