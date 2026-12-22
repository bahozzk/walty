-- Additive migration for platform admin merchant billing / payment tracking.
-- Do NOT execute directly against live DB without explicit approval.
-- RLS enabled: restricted to platform admins (and service_role via bypass).

create table if not exists public.merchant_payments (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'pending' check (status in ('pending', 'paid', 'overdue', 'refunded', 'cancelled')),
  period_start date,
  period_end date,
  paid_at timestamptz,
  reference text,
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_merchant_payments_merchant_id
  on public.merchant_payments (merchant_id);

create index if not exists idx_merchant_payments_status_created
  on public.merchant_payments (status, created_at desc);

create index if not exists idx_merchant_payments_created_by
  on public.merchant_payments (created_by);

drop trigger if exists set_merchant_payments_updated_at on public.merchant_payments;
create trigger set_merchant_payments_updated_at
  before update on public.merchant_payments
  for each row
  execute function public.set_updated_at();

alter table public.merchant_payments enable row level security;

revoke all on table public.merchant_payments from anon;
revoke all on table public.merchant_payments from authenticated;
grant select, insert, update, delete on table public.merchant_payments to authenticated;
grant all on table public.merchant_payments to service_role;

drop policy if exists "Platform admins can manage merchant payments" on public.merchant_payments;
create policy "Platform admins can manage merchant payments"
  on public.merchant_payments
  for all
  to authenticated
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));
