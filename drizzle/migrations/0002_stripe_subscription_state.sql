CREATE TABLE public.workspace_billing (
  workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  stripe_customer_id text,
  stripe_subscription_id text UNIQUE,
  stripe_subscription_status text,
  stripe_current_period_end timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.workspace_billing ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workspace_billing FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.workspace_billing TO service_role;
