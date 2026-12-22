-- Step 7 additive migration (NO destructive DDL)
-- Safe to run multiple times (IF NOT EXISTS guards).

-- 1. Custom stamp icon key for merchants
ALTER TABLE public.merchants
  ADD COLUMN IF NOT EXISTS stamp_icon text NOT NULL DEFAULT 'check';

-- 2. Support requests table (owners submit branding/reward/color change requests)
CREATE TABLE IF NOT EXISTS public.support_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid REFERENCES public.merchants(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'other',
  subject text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.support_requests ENABLE ROW LEVEL SECURITY;

-- Service role bypasses RLS automatically.
-- Platform admins can read and manage all support requests.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'support_requests'
      AND policyname = 'Owners can insert own merchant support requests'
  ) THEN
    CREATE POLICY "Owners can insert own merchant support requests"
      ON public.support_requests
      FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'support_requests'
      AND policyname = 'Users can read own support requests'
  ) THEN
    CREATE POLICY "Users can read own support requests"
      ON public.support_requests
      FOR SELECT
      TO authenticated
      USING (auth.uid() = user_id);
  END IF;
END $$;

-- 3. Performance indexes (non-destructive)
CREATE INDEX IF NOT EXISTS idx_loyalty_cards_merchant_last_visit
  ON public.loyalty_cards (merchant_id, last_visit_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_stamp_events_card_created
  ON public.stamp_events (card_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_customers_display_name_lower
  ON public.customers (lower(display_name));

CREATE INDEX IF NOT EXISTS idx_support_requests_created
  ON public.support_requests (created_at DESC);
