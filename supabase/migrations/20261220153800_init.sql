create extension if not exists pgcrypto;

do $$ begin
  create type public.staff_role as enum ('owner', 'cashier');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.wallet_platform as enum ('google', 'apple', 'web_fallback');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.stamp_event_type as enum ('stamp', 'undo', 'reward_claim');
exception when duplicate_object then null;
end $$;

create table if not exists public.merchants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  business_name text not null,
  brand_color text not null default '#2855d9',
  logo_url text,
  stamps_required integer not null default 10 check (stamps_required > 0),
  reward_label text not null default 'Récompense',
  google_class_id text,
  apple_pass_type_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.staff_users (
  user_id uuid not null references auth.users(id) on delete cascade,
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  role public.staff_role not null default 'cashier',
  created_at timestamptz not null default now(),
  primary key (user_id, merchant_id)
);

create table if not exists public.loyalty_cards (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  postal_code text not null,
  qr_token uuid not null unique default gen_random_uuid(),
  wallet_platform public.wallet_platform not null default 'web_fallback',
  google_object_id text unique,
  apple_serial_number text unique,
  current_stamps integer not null default 0 check (current_stamps >= 0),
  total_rewards_claimed integer not null default 0 check (total_rewards_claimed >= 0),
  last_stamped_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.stamp_events (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.loyalty_cards(id) on delete cascade,
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  staff_id uuid references auth.users(id) on delete set null,
  delta integer not null,
  event_type public.stamp_event_type not null,
  created_at timestamptz not null default now()
);

create index if not exists loyalty_cards_merchant_name_postal_idx
  on public.loyalty_cards (merchant_id, lower(last_name), lower(first_name), postal_code);
create index if not exists stamp_events_merchant_created_at_idx
  on public.stamp_events (merchant_id, created_at desc);
create index if not exists stamp_events_card_created_at_idx
  on public.stamp_events (card_id, created_at desc);

alter table public.merchants enable row level security;
alter table public.staff_users enable row level security;
alter table public.loyalty_cards enable row level security;
alter table public.stamp_events enable row level security;

drop policy if exists "Staff can read their merchant" on public.merchants;
create policy "Staff can read their merchant"
  on public.merchants for select to authenticated
  using (exists (
    select 1 from public.staff_users staff
    where staff.merchant_id = merchants.id and staff.user_id = auth.uid()
  ));

drop policy if exists "Staff can read their own membership" on public.staff_users;
create policy "Staff can read their own membership"
  on public.staff_users for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Staff can read cards from their merchant" on public.loyalty_cards;
create policy "Staff can read cards from their merchant"
  on public.loyalty_cards for select to authenticated
  using (exists (
    select 1 from public.staff_users staff
    where staff.merchant_id = loyalty_cards.merchant_id and staff.user_id = auth.uid()
  ));

drop policy if exists "Staff can read events from their merchant" on public.stamp_events;
create policy "Staff can read events from their merchant"
  on public.stamp_events for select to authenticated
  using (exists (
    select 1 from public.staff_users staff
    where staff.merchant_id = stamp_events.merchant_id and staff.user_id = auth.uid()
  ));

create or replace function public.apply_loyalty_event(
  p_card_id uuid,
  p_staff_id uuid,
  p_event_type public.stamp_event_type
)
returns setof public.loyalty_cards
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_card public.loyalty_cards;
  required_stamps integer;
  next_stamps integer;
  next_rewards integer;
  event_delta integer;
begin
  if p_event_type is null then
    raise exception 'INVALID_EVENT_TYPE';
  end if;

  select cards.* into target_card
  from public.loyalty_cards cards
  where cards.id = p_card_id
  for update;

  if not found then
    raise exception 'CARD_NOT_FOUND';
  end if;

  if not exists (
    select 1 from public.staff_users staff
    where staff.user_id = p_staff_id and staff.merchant_id = target_card.merchant_id
  ) then
    raise exception 'STAFF_FORBIDDEN';
  end if;

  select merchants.stamps_required into required_stamps
  from public.merchants merchants
  where merchants.id = target_card.merchant_id;

  next_stamps := target_card.current_stamps;
  next_rewards := target_card.total_rewards_claimed;

  if p_event_type = 'stamp' then
    if target_card.current_stamps >= required_stamps then
      raise exception 'REWARD_REQUIRED';
    end if;
    if target_card.last_stamped_at > now() - interval '60 seconds' then
      raise exception 'DUPLICATE_STAMP';
    end if;
    next_stamps := target_card.current_stamps + 1;
    event_delta := 1;
  elsif p_event_type = 'undo' then
    if target_card.current_stamps <= 0 then
      raise exception 'NO_STAMP_TO_UNDO';
    end if;
    next_stamps := target_card.current_stamps - 1;
    event_delta := -1;
  else
    if target_card.current_stamps < required_stamps then
      raise exception 'REWARD_NOT_READY';
    end if;
    next_stamps := 0;
    next_rewards := target_card.total_rewards_claimed + 1;
    event_delta := -target_card.current_stamps;
  end if;

  update public.loyalty_cards as cards
  set current_stamps = next_stamps,
      total_rewards_claimed = next_rewards,
      last_stamped_at = case
        when p_event_type = 'stamp' then now()
        else last_stamped_at
      end
  where cards.id = target_card.id
  returning * into target_card;

  insert into public.stamp_events (card_id, merchant_id, staff_id, delta, event_type)
  values (target_card.id, target_card.merchant_id, p_staff_id, event_delta, p_event_type);

  return next target_card;
end;
$$;

revoke all on function public.apply_loyalty_event(uuid, uuid, public.stamp_event_type) from public, anon, authenticated;
grant execute on function public.apply_loyalty_event(uuid, uuid, public.stamp_event_type) to service_role;

-- Example test merchant for the Supabase SQL Editor:
-- insert into public.merchants (slug, business_name, brand_color, stamps_required, reward_label)
-- values ('cafe-demo', 'Café Demo Walty', '#2855d9', 10, 'Un café offert')
-- on conflict (slug) do nothing;
