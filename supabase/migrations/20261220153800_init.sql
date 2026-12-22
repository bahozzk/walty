-- Reconciled baseline schema documentation matching the live Supabase `public` schema.
-- Read-only snapshot taken from live project `walty` (no DDL was pushed or executed in Step 2.2).
-- Original legacy migration (staff_users / apply_loyalty_event) has been superseded in the live DB.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  is_platform_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.merchants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null,
  category text,
  status text not null default 'active' check (status in ('draft', 'active', 'paused', 'archived')),
  logo_url text,
  primary_color text not null default '#111827' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  accent_color text not null default '#F59E0B' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  text_color text not null default '#FFFFFF' check (text_color ~ '^#[0-9A-Fa-f]{6}$'),
  stamp_target integer not null default 10 check (stamp_target >= 2 and stamp_target <= 50),
  reward_title text not null default '1 produit offert',
  reward_description text,
  address text,
  city text,
  postal_code text,
  country text not null default 'FR',
  phone text,
  website_url text,
  google_review_url text,
  google_wallet_class_id text unique,
  apple_pass_type_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.merchant_secrets (
  merchant_id uuid primary key references public.merchants(id) on delete cascade,
  qr_secret text not null default replace(((gen_random_uuid())::text || (gen_random_uuid())::text), '-', ''),
  rotated_at timestamptz not null default now()
);

create table if not exists public.merchant_members (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'cashier')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (merchant_id, user_id)
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  display_name text,
  email text unique,
  phone text,
  locale text not null default 'fr',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create table if not exists public.passkey_credentials (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  credential_id text not null unique,
  public_key text not null,
  counter bigint not null default 0 check (counter >= 0),
  device_type text,
  backed_up boolean not null default false,
  transports text[],
  friendly_name text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists public.webauthn_challenges (
  id uuid primary key default gen_random_uuid(),
  challenge text not null unique,
  customer_id uuid references public.customers(id) on delete cascade,
  purpose text not null check (purpose in ('register', 'authenticate')),
  rp_id text,
  metadata jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null default (now() + interval '5 minutes'),
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.customer_sessions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null default (now() + interval '90 days'),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists public.loyalty_cards (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default replace(((gen_random_uuid())::text || (gen_random_uuid())::text), '-', ''),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  stamps_count integer not null default 0 check (stamps_count >= 0),
  total_stamps_lifetime integer not null default 0 check (total_stamps_lifetime >= 0),
  rewards_available integer not null default 0 check (rewards_available >= 0),
  rewards_redeemed integer not null default 0 check (rewards_redeemed >= 0),
  status text not null default 'active' check (status in ('active', 'blocked', 'archived')),
  google_wallet_object_id text unique,
  apple_wallet_serial_number text unique,
  apple_wallet_auth_token text,
  last_visit_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stamp_events (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.loyalty_cards(id) on delete cascade,
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  actor_user_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (event_type in ('card_created', 'stamp_add', 'stamp_remove', 'reward_earned', 'reward_redeem', 'adjustment')),
  stamps_delta integer not null default 0,
  rewards_delta integer not null default 0,
  stamps_after integer not null check (stamps_after >= 0),
  rewards_after integer not null check (rewards_after >= 0),
  note text,
  source text not null default 'web' check (source in ('web', 'pos_scan', 'qr_self', 'admin', 'wallet')),
  idempotency_key text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.apple_wallet_registrations (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.loyalty_cards(id) on delete cascade,
  device_library_identifier text not null,
  pass_type_identifier text not null,
  serial_number text not null,
  push_token text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (device_library_identifier, pass_type_identifier, serial_number)
);

-- Indexes
create index if not exists idx_apple_wallet_registrations_card_id on public.apple_wallet_registrations (card_id);
create index if not exists idx_customer_sessions_customer_id on public.customer_sessions (customer_id);
create index if not exists idx_customer_sessions_expires_at on public.customer_sessions (expires_at);
create index if not exists idx_loyalty_cards_customer_id on public.loyalty_cards (customer_id);
create unique index if not exists idx_loyalty_cards_merchant_customer on public.loyalty_cards (merchant_id, customer_id) where customer_id is not null;
create index if not exists idx_loyalty_cards_merchant_id on public.loyalty_cards (merchant_id);
create index if not exists idx_merchant_members_user_id on public.merchant_members (user_id);
create index if not exists idx_merchants_status on public.merchants (status);
create index if not exists idx_passkey_credentials_customer_id on public.passkey_credentials (customer_id);
create index if not exists idx_stamp_events_card_created on public.stamp_events (card_id, created_at desc);
create index if not exists idx_stamp_events_merchant_created on public.stamp_events (merchant_id, created_at desc);
create index if not exists idx_webauthn_challenges_customer_id on public.webauthn_challenges (customer_id);
create index if not exists idx_webauthn_challenges_expires_at on public.webauthn_challenges (expires_at);

-- Row Level Security (enabled on all 11 tables; server-only tables have NO anon/authenticated policies)
alter table public.profiles enable row level security;
alter table public.merchants enable row level security;
alter table public.merchant_secrets enable row level security;
alter table public.merchant_members enable row level security;
alter table public.customers enable row level security;
alter table public.passkey_credentials enable row level security;
alter table public.webauthn_challenges enable row level security;
alter table public.customer_sessions enable row level security;
alter table public.loyalty_cards enable row level security;
alter table public.stamp_events enable row level security;
alter table public.apple_wallet_registrations enable row level security;

-- Helper functions & RPCs already live in public schema:
--   public.is_platform_admin() -> boolean
--   public.is_merchant_member(p_merchant_id uuid, p_roles text[]) -> boolean
--   public.apply_stamp_event(p_card_id uuid, p_event_type text, p_amount integer, p_note text, p_source text, p_idempotency_key text) -> jsonb
--   public.cleanup_expired_auth_records() -> jsonb
--   public.handle_new_auth_user() -> trigger
--   public.handle_new_merchant() -> trigger
--   public.set_updated_at() -> trigger
