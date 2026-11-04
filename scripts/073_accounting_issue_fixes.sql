-- Editable manual debtor/creditor rows for event program reports.
ALTER TABLE public.member_attendance
  ADD COLUMN IF NOT EXISTS attendee_category TEXT
  CHECK (attendee_category IN ('Men', 'Women', 'Children'));

CREATE TABLE IF NOT EXISTS public.program_outstanding_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('debtor', 'creditor')),
  party_name TEXT NOT NULL,
  amount NUMERIC(15,2) NOT NULL CHECK (amount > 0),
  note TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_program_outstanding_event_kind
  ON public.program_outstanding_entries(org_id, event_id, kind, created_at DESC);

ALTER TABLE public.program_outstanding_entries ENABLE ROW LEVEL SECURITY;

-- There are intentionally no direct client policies. These rows are managed by
-- authenticated, access-checked server actions using the service role and org_id.
