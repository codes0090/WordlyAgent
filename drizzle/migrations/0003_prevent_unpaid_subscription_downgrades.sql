CREATE OR REPLACE FUNCTION public.set_workspace_plan(p_workspace_id uuid, p_plan text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE current_plan text; target_price integer;
BEGIN
  IF COALESCE(public.my_role(p_workspace_id), '') <> 'owner' THEN RAISE EXCEPTION 'Only the workspace owner can change the plan.'; END IF;
  SELECT w.plan INTO current_plan FROM public.workspaces w WHERE w.id = p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Workspace not found.'; END IF;
  SELECT price_cents INTO target_price FROM public.plans WHERE id = p_plan;
  IF NOT FOUND THEN RAISE EXCEPTION 'Unknown plan.'; END IF;
  IF p_plan <> current_plan AND target_price > 0 THEN
    RAISE EXCEPTION 'PAYMENT_REQUIRED: Paid plan upgrades are unavailable until checkout is completed.';
  END IF;
  IF current_plan = 'pro' AND p_plan = 'free' AND EXISTS (
    SELECT 1 FROM public.workspace_billing
    WHERE workspace_id = p_workspace_id AND stripe_subscription_status IN ('active','trialing')
  ) THEN
    RAISE EXCEPTION 'Cancel the subscription in the Stripe billing portal before switching to Free.';
  END IF;
  UPDATE public.workspaces SET plan = p_plan WHERE id = p_workspace_id;
END $$;
