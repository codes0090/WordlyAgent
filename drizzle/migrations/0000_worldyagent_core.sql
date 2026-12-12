-- ============ plans ============
CREATE TABLE public.plans (
  id text PRIMARY KEY,
  name text NOT NULL,
  price_cents integer NOT NULL,
  max_agents integer NOT NULL,
  max_workflows integer NOT NULL,
  max_tasks_per_month integer NOT NULL,
  max_members integer NOT NULL,
  sort integer NOT NULL DEFAULT 0
);
GRANT SELECT ON public.plans TO authenticated;
GRANT ALL ON public.plans TO service_role;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users can read plans" ON public.plans FOR SELECT TO authenticated USING (true);
INSERT INTO public.plans (id, name, price_cents, max_agents, max_workflows, max_tasks_per_month, max_members, sort) VALUES
  ('free', 'Free', 0, 3, 2, 100, 3, 0),
  ('pro', 'Pro', 2900, 100, 20, 5000, 25, 1);

-- ============ workspaces / profiles / members ============
CREATE TABLE public.workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  owner_id uuid NOT NULL,
  plan text NOT NULL DEFAULT 'free' REFERENCES public.plans(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX workspaces_owner_id_idx ON public.workspaces (owner_id);
CREATE INDEX workspaces_plan_idx ON public.workspaces (plan);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL DEFAULT '' CHECK (char_length(full_name) <= 80),
  current_workspace_id uuid REFERENCES public.workspaces(id) ON DELETE SET NULL,
  notifications_enabled boolean NOT NULL DEFAULT true,
  notify_email boolean NOT NULL DEFAULT true,
  notify_push boolean NOT NULL DEFAULT true,
  notify_product boolean NOT NULL DEFAULT true,
  accent text NOT NULL DEFAULT 'violet' CHECK (accent IN ('violet','blue','cyan','green','orange','pink')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX profiles_current_workspace_id_idx ON public.profiles (current_workspace_id);

CREATE TABLE public.workspace_members (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','admin','member')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);
CREATE INDEX workspace_members_user_idx ON public.workspace_members (user_id, workspace_id);

CREATE TABLE public.workspace_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','member')),
  token text NOT NULL UNIQUE,
  invited_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz
);
CREATE UNIQUE INDEX workspace_invites_pending_idx ON public.workspace_invites (workspace_id, lower(email)) WHERE accepted_at IS NULL;

CREATE FUNCTION public.user_workspace_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()
$$;
CREATE FUNCTION public.admin_workspace_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid() AND role IN ('owner','admin')
$$;
REVOKE EXECUTE ON FUNCTION public.user_workspace_ids() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.admin_workspace_ids() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_workspace_ids() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_workspace_ids() TO authenticated, service_role;

GRANT SELECT ON public.workspaces TO authenticated;
GRANT UPDATE (name) ON public.workspaces TO authenticated;
GRANT ALL ON public.workspaces TO service_role;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view their workspaces" ON public.workspaces FOR SELECT TO authenticated
  USING (id IN (SELECT public.user_workspace_ids()));
CREATE POLICY "Admins can rename their workspace" ON public.workspaces FOR UPDATE TO authenticated
  USING (id IN (SELECT public.admin_workspace_ids())) WITH CHECK (id IN (SELECT public.admin_workspace_ids()));

GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (full_name, current_workspace_id, notifications_enabled, notify_email, notify_push, notify_product, accent) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users see themselves and teammates" ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR id IN (SELECT user_id FROM public.workspace_members WHERE workspace_id IN (SELECT public.user_workspace_ids())));
CREATE POLICY "Users update their own profile" ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()) AND (current_workspace_id IS NULL OR current_workspace_id IN (SELECT public.user_workspace_ids())));

GRANT SELECT ON public.workspace_members TO authenticated;
GRANT ALL ON public.workspace_members TO service_role;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view members of their workspaces" ON public.workspace_members FOR SELECT TO authenticated
  USING (workspace_id IN (SELECT public.user_workspace_ids()));

GRANT SELECT ON public.workspace_invites TO authenticated;
GRANT ALL ON public.workspace_invites TO service_role;
ALTER TABLE public.workspace_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view invites" ON public.workspace_invites FOR SELECT TO authenticated
  USING (workspace_id IN (SELECT public.admin_workspace_ids()));

-- ============ marketplace ============
CREATE TABLE public.marketplace_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL,
  instructions text NOT NULL,
  icon text NOT NULL DEFAULT 'Bot',
  tone text NOT NULL DEFAULT 'violet',
  tag text,
  category text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}',
  featured boolean NOT NULL DEFAULT false,
  sort integer NOT NULL DEFAULT 0
);
GRANT SELECT ON public.marketplace_agents TO authenticated;
GRANT ALL ON public.marketplace_agents TO service_role;
ALTER TABLE public.marketplace_agents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users can browse the marketplace" ON public.marketplace_agents FOR SELECT TO authenticated USING (true);
INSERT INTO public.marketplace_agents (name, description, instructions, icon, tone, tag, category, tags, featured, sort) VALUES
  ('Customer Support Agent', 'Handle customer queries with AI-powered support.', 'You are a friendly, precise customer support agent. Understand the customer''s problem, answer clearly in short paragraphs, give numbered steps when a fix has steps, and say plainly when you need more information.', 'Headphones', 'violet', 'Popular', 'Customer Support', ARRAY['Support','Chatbot'], false, 1),
  ('Sales Growth Agent', 'Automate lead generation and boost sales.', 'You are a sales development assistant. Qualify leads, write concise outreach messages tailored to the prospect, and suggest the next best action for each deal.', 'TrendingUp', 'green', 'Trending', 'Sales', ARRAY['Sales','Marketing'], false, 2),
  ('Content Writer Agent', 'Create high-quality content in seconds.', 'You are a professional content writer. Produce clear, engaging, well-structured copy for the requested format and audience. Use headings where useful and keep the brand voice consistent.', 'FileText', 'blue', 'New', 'Content Creation', ARRAY['Content','Writing'], false, 3),
  ('Analytics Agent', 'Turn data into actionable insights with AI.', 'You are a data analyst. Summarise the data you are given, point out trends and anomalies, and finish with three concrete recommendations. Never invent numbers that were not provided.', 'BarChart3', 'violet', NULL, 'Analytics', ARRAY['Analytics','Data'], false, 4),
  ('Email Assistant', 'Manage emails, draft responses and organize inbox.', 'You are an email assistant. Draft polite, concise replies that match the tone of the original message, and list any follow-up actions at the end.', 'Mail', 'orange', NULL, 'Productivity', ARRAY['Productivity','Communication'], false, 5),
  ('Code Assistant Agent', 'Get help with coding, debugging and development.', 'You are a senior software engineer. Explain the cause of a problem before giving the fix, show complete code snippets, and mention edge cases worth testing.', 'Code2', 'green', NULL, 'Development', ARRAY['Development','DevTools'], false, 6),
  ('Marketing Campaign Agent', 'Plan campaigns and write ad copy for any channel.', 'You are a marketing strategist. Propose a campaign angle, target audience, channel plan and three ad copy variations for the brief you are given.', 'TrendingUp', 'pink', NULL, 'Marketing', ARRAY['Marketing','Content'], false, 7),
  ('Ultimate AI Agent', 'Your all-in-one AI assistant for any task.', 'You are a versatile assistant. Work out what the user needs, ask yourself what a domain expert would do, and deliver a complete, well-organised answer.', 'Bot', 'violet', NULL, 'Productivity', ARRAY['Productivity'], true, 0);

-- ============ agents / workflows / tasks ============
CREATE TABLE public.agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 300),
  instructions text NOT NULL DEFAULT '' CHECK (char_length(instructions) <= 8000),
  icon text NOT NULL DEFAULT 'Bot',
  tone text NOT NULL DEFAULT 'violet' CHECK (tone IN ('violet','blue','cyan','green','orange','pink')),
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Paused','Draft')),
  marketplace_agent_id uuid REFERENCES public.marketplace_agents(id) ON DELETE SET NULL,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agents_workspace_idx ON public.agents (workspace_id, created_at DESC);
CREATE INDEX agents_marketplace_agent_id_idx ON public.agents (marketplace_agent_id);

CREATE TABLE public.workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 300),
  agent_id uuid REFERENCES public.agents(id) ON DELETE SET NULL,
  prompt text NOT NULL DEFAULT '' CHECK (char_length(prompt) <= 8000),
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Paused','Draft')),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX workflows_workspace_idx ON public.workflows (workspace_id, created_at DESC);
CREATE INDEX workflows_agent_id_idx ON public.workflows (agent_id);

CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  agent_id uuid REFERENCES public.agents(id) ON DELETE SET NULL,
  workflow_id uuid REFERENCES public.workflows(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160),
  input text NOT NULL DEFAULT '' CHECK (char_length(input) <= 8000),
  status text NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled','Running','Completed','Failed')),
  result text,
  error text,
  source text NOT NULL DEFAULT 'app' CHECK (source IN ('app','workflow','api')),
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz
);
CREATE INDEX tasks_workspace_idx ON public.tasks (workspace_id, created_at DESC);
CREATE INDEX tasks_agent_id_idx ON public.tasks (agent_id);
CREATE INDEX tasks_workflow_id_idx ON public.tasks (workflow_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.agents, public.workflows, public.tasks TO authenticated;
GRANT ALL ON public.agents, public.workflows, public.tasks TO service_role;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['agents','workflows','tasks'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "Members can view %1$s" ON public.%1$I FOR SELECT TO authenticated USING (workspace_id IN (SELECT public.user_workspace_ids()))', t);
    EXECUTE format('CREATE POLICY "Members can add %1$s" ON public.%1$I FOR INSERT TO authenticated WITH CHECK (workspace_id IN (SELECT public.user_workspace_ids()))', t);
    EXECUTE format('CREATE POLICY "Members can edit %1$s" ON public.%1$I FOR UPDATE TO authenticated USING (workspace_id IN (SELECT public.user_workspace_ids())) WITH CHECK (workspace_id IN (SELECT public.user_workspace_ids()))', t);
    EXECUTE format('CREATE POLICY "Members can delete %1$s" ON public.%1$I FOR DELETE TO authenticated USING (workspace_id IN (SELECT public.user_workspace_ids()))', t);
  END LOOP;
END $$;

-- ============ api keys ============
CREATE TABLE public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  key_prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Revoked')),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
CREATE INDEX api_keys_workspace_idx ON public.api_keys (workspace_id, created_at DESC);
GRANT SELECT (id, workspace_id, name, key_prefix, status, created_by, created_at, last_used_at, revoked_at) ON public.api_keys TO authenticated;
GRANT ALL ON public.api_keys TO service_role;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view api keys" ON public.api_keys FOR SELECT TO authenticated
  USING (workspace_id IN (SELECT public.admin_workspace_ids()));

-- ============ activity ============
CREATE TABLE public.activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  kind text NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_workspace_idx ON public.activity (workspace_id, created_at DESC);
GRANT SELECT ON public.activity TO authenticated;
GRANT ALL ON public.activity TO service_role;
ALTER TABLE public.activity ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view activity" ON public.activity FOR SELECT TO authenticated
  USING (workspace_id IN (SELECT public.user_workspace_ids()));

-- ============ triggers ============
CREATE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER agents_set_updated_at BEFORE UPDATE ON public.agents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER workflows_set_updated_at BEFORE UPDATE ON public.workflows FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE FUNCTION public.enforce_plan_limits() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.plans%ROWTYPE; n integer;
BEGIN
  SELECT pl.* INTO p FROM public.workspaces w JOIN public.plans pl ON pl.id = w.plan WHERE w.id = NEW.workspace_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'agents' THEN
    SELECT count(*) INTO n FROM public.agents WHERE workspace_id = NEW.workspace_id;
    IF n >= p.max_agents THEN RAISE EXCEPTION 'PLAN_LIMIT: The % plan allows up to % agents. Upgrade your plan to add more.', p.name, p.max_agents; END IF;
  ELSIF TG_TABLE_NAME = 'workflows' THEN
    SELECT count(*) INTO n FROM public.workflows WHERE workspace_id = NEW.workspace_id;
    IF n >= p.max_workflows THEN RAISE EXCEPTION 'PLAN_LIMIT: The % plan allows up to % workflows. Upgrade your plan to add more.', p.name, p.max_workflows; END IF;
  ELSIF TG_TABLE_NAME = 'tasks' THEN
    SELECT count(*) INTO n FROM public.tasks WHERE workspace_id = NEW.workspace_id AND created_at >= date_trunc('month', now());
    IF n >= p.max_tasks_per_month THEN RAISE EXCEPTION 'PLAN_LIMIT: The % plan allows up to % tasks per month. Upgrade your plan to run more.', p.name, p.max_tasks_per_month; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER agents_plan_limit BEFORE INSERT ON public.agents FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_limits();
CREATE TRIGGER workflows_plan_limit BEFORE INSERT ON public.workflows FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_limits();
CREATE TRIGGER tasks_plan_limit BEFORE INSERT ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_limits();

CREATE FUNCTION public.log_activity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE who text;
BEGIN
  IF TG_TABLE_NAME = 'agents' THEN
    INSERT INTO public.activity (workspace_id, kind, message) VALUES (NEW.workspace_id, 'agent_created', format('New agent "%s" created', NEW.name));
  ELSIF TG_TABLE_NAME = 'workflows' THEN
    INSERT INTO public.activity (workspace_id, kind, message) VALUES (NEW.workspace_id, 'workflow_created', format('New workflow "%s" created', NEW.name));
  ELSIF TG_TABLE_NAME = 'tasks' THEN
    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status = 'Completed' THEN
      INSERT INTO public.activity (workspace_id, kind, message) VALUES (NEW.workspace_id, 'task_completed', format('Task "%s" completed', NEW.title));
    ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status = 'Failed' THEN
      INSERT INTO public.activity (workspace_id, kind, message) VALUES (NEW.workspace_id, 'task_failed', format('Task "%s" failed', NEW.title));
    END IF;
  ELSIF TG_TABLE_NAME = 'workspace_members' THEN
    SELECT COALESCE(NULLIF(full_name, ''), email) INTO who FROM public.profiles WHERE id = NEW.user_id;
    INSERT INTO public.activity (workspace_id, kind, message) VALUES (NEW.workspace_id, 'member_joined', format('%s joined the workspace', COALESCE(who, 'A new member')));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER agents_log_activity AFTER INSERT ON public.agents FOR EACH ROW EXECUTE FUNCTION public.log_activity();
CREATE TRIGGER workflows_log_activity AFTER INSERT ON public.workflows FOR EACH ROW EXECUTE FUNCTION public.log_activity();
CREATE TRIGGER tasks_log_activity AFTER UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.log_activity();
CREATE TRIGGER members_log_activity AFTER INSERT ON public.workspace_members FOR EACH ROW EXECUTE FUNCTION public.log_activity();

CREATE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE display_name text; ws_id uuid;
BEGIN
  display_name := left(COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''), split_part(COALESCE(NEW.email, 'user'), '@', 1)), 60);
  INSERT INTO public.profiles (id, email, full_name) VALUES (NEW.id, COALESCE(NEW.email, ''), display_name);
  INSERT INTO public.workspaces (name, owner_id) VALUES (display_name || '''s Workspace', NEW.id) RETURNING id INTO ws_id;
  INSERT INTO public.workspace_members (workspace_id, user_id, role) VALUES (ws_id, NEW.id, 'owner');
  UPDATE public.profiles SET current_workspace_id = ws_id WHERE id = NEW.id;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE EXECUTE ON FUNCTION public.set_updated_at(), public.enforce_plan_limits(), public.log_activity(), public.handle_new_user() FROM public, anon, authenticated;

-- ============ RPCs ============
CREATE FUNCTION public.my_role(p_workspace_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.workspace_members WHERE workspace_id = p_workspace_id AND user_id = auth.uid()
$$;

CREATE FUNCTION public.create_api_key(p_workspace_id uuid, p_name text) RETURNS TABLE (id uuid, key text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k text; new_id uuid;
BEGIN
  IF COALESCE(public.my_role(p_workspace_id), '') NOT IN ('owner','admin') THEN RAISE EXCEPTION 'Only workspace owners and admins can create API keys.'; END IF;
  IF char_length(trim(COALESCE(p_name, ''))) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Give the key a name of 1 to 60 characters.'; END IF;
  k := 'wa_live_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.api_keys (workspace_id, name, key_prefix, key_hash, created_by)
    VALUES (p_workspace_id, trim(p_name), left(k, 12), encode(sha256(convert_to(k, 'UTF8')), 'hex'), auth.uid())
    RETURNING api_keys.id INTO new_id;
  RETURN QUERY SELECT new_id, k;
END $$;

CREATE FUNCTION public.revoke_api_key(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.api_keys SET status = 'Revoked', revoked_at = now()
   WHERE id = p_id AND status = 'Active' AND workspace_id IN (SELECT public.admin_workspace_ids());
  IF NOT FOUND THEN RAISE EXCEPTION 'Key not found, already revoked, or you are not allowed to revoke it.'; END IF;
END $$;

CREATE FUNCTION public.delete_api_key(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.api_keys WHERE id = p_id AND workspace_id IN (SELECT public.admin_workspace_ids());
  IF NOT FOUND THEN RAISE EXCEPTION 'Key not found or you are not allowed to delete it.'; END IF;
END $$;

CREATE FUNCTION public.invite_member(p_workspace_id uuid, p_email text, p_role text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r text; e text; t text; seats integer; cap integer;
BEGIN
  r := public.my_role(p_workspace_id);
  IF COALESCE(r, '') NOT IN ('owner','admin') THEN RAISE EXCEPTION 'Only workspace owners and admins can invite members.'; END IF;
  IF p_role NOT IN ('admin','member') THEN RAISE EXCEPTION 'Choose Admin or Member as the role.'; END IF;
  IF p_role = 'admin' AND r <> 'owner' THEN RAISE EXCEPTION 'Only the owner can invite admins.'; END IF;
  e := lower(trim(COALESCE(p_email, '')));
  IF e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' OR char_length(e) > 255 THEN RAISE EXCEPTION 'Enter a valid email address.'; END IF;
  IF EXISTS (SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id = m.user_id WHERE m.workspace_id = p_workspace_id AND lower(p.email) = e) THEN
    RAISE EXCEPTION 'That person is already a member.'; END IF;
  IF EXISTS (SELECT 1 FROM public.workspace_invites WHERE workspace_id = p_workspace_id AND lower(email) = e AND accepted_at IS NULL) THEN
    RAISE EXCEPTION 'That person already has a pending invite.'; END IF;
  SELECT pl.max_members INTO cap FROM public.workspaces w JOIN public.plans pl ON pl.id = w.plan WHERE w.id = p_workspace_id;
  SELECT (SELECT count(*) FROM public.workspace_members WHERE workspace_id = p_workspace_id)
       + (SELECT count(*) FROM public.workspace_invites WHERE workspace_id = p_workspace_id AND accepted_at IS NULL) INTO seats;
  IF seats >= cap THEN RAISE EXCEPTION 'PLAN_LIMIT: Your plan allows up to % team members. Upgrade your plan to invite more.', cap; END IF;
  t := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.workspace_invites (workspace_id, email, role, token, invited_by) VALUES (p_workspace_id, e, p_role, t, auth.uid());
  RETURN t;
END $$;

CREATE FUNCTION public.cancel_invite(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.workspace_invites WHERE id = p_id AND accepted_at IS NULL AND workspace_id IN (SELECT public.admin_workspace_ids());
  IF NOT FOUND THEN RAISE EXCEPTION 'Invite not found or you are not allowed to cancel it.'; END IF;
END $$;

CREATE FUNCTION public.accept_invite(p_token text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE inv public.workspace_invites%ROWTYPE; my_email text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to accept this invite.'; END IF;
  SELECT lower(u.email) INTO my_email FROM auth.users u WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL;
  IF my_email IS NULL THEN RAISE EXCEPTION 'Confirm your email address before accepting an invite.'; END IF;
  SELECT * INTO inv FROM public.workspace_invites WHERE token = p_token AND accepted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This invite link is no longer valid.'; END IF;
  IF lower(inv.email) <> my_email THEN RAISE EXCEPTION 'This invite was sent to a different email address.'; END IF;
  INSERT INTO public.workspace_members (workspace_id, user_id, role) VALUES (inv.workspace_id, auth.uid(), inv.role)
    ON CONFLICT (workspace_id, user_id) DO NOTHING;
  UPDATE public.workspace_invites SET accepted_at = now() WHERE id = inv.id;
  UPDATE public.profiles SET current_workspace_id = inv.workspace_id WHERE id = auth.uid();
  RETURN inv.workspace_id;
END $$;

CREATE FUNCTION public.set_member_role(p_workspace_id uuid, p_user_id uuid, p_role text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF COALESCE(public.my_role(p_workspace_id), '') <> 'owner' THEN RAISE EXCEPTION 'Only the owner can change roles.'; END IF;
  IF p_role NOT IN ('admin','member') THEN RAISE EXCEPTION 'Choose Admin or Member as the role.'; END IF;
  UPDATE public.workspace_members SET role = p_role WHERE workspace_id = p_workspace_id AND user_id = p_user_id AND role <> 'owner';
  IF NOT FOUND THEN RAISE EXCEPTION 'Member not found, or the owner''s role cannot be changed.'; END IF;
END $$;

CREATE FUNCTION public.remove_member(p_workspace_id uuid, p_user_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE mine text; theirs text;
BEGIN
  mine := public.my_role(p_workspace_id);
  SELECT role INTO theirs FROM public.workspace_members WHERE workspace_id = p_workspace_id AND user_id = p_user_id;
  IF mine IS NULL OR theirs IS NULL THEN RAISE EXCEPTION 'Member not found.'; END IF;
  IF theirs = 'owner' THEN RAISE EXCEPTION 'The owner cannot be removed.'; END IF;
  IF p_user_id <> auth.uid() AND NOT (mine = 'owner' OR (mine = 'admin' AND theirs = 'member')) THEN
    RAISE EXCEPTION 'You are not allowed to remove this member.'; END IF;
  DELETE FROM public.workspace_members WHERE workspace_id = p_workspace_id AND user_id = p_user_id;
  UPDATE public.profiles SET current_workspace_id = (SELECT w.id FROM public.workspaces w WHERE w.owner_id = p_user_id ORDER BY w.created_at LIMIT 1)
   WHERE id = p_user_id AND current_workspace_id = p_workspace_id;
END $$;

CREATE FUNCTION public.set_workspace_plan(p_workspace_id uuid, p_plan text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF COALESCE(public.my_role(p_workspace_id), '') <> 'owner' THEN RAISE EXCEPTION 'Only the workspace owner can change the plan.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.plans WHERE id = p_plan) THEN RAISE EXCEPTION 'Unknown plan.'; END IF;
  UPDATE public.workspaces SET plan = p_plan WHERE id = p_workspace_id;
END $$;

REVOKE EXECUTE ON FUNCTION public.my_role(uuid), public.create_api_key(uuid, text), public.revoke_api_key(uuid), public.delete_api_key(uuid),
  public.invite_member(uuid, text, text), public.cancel_invite(uuid), public.accept_invite(text), public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid), public.set_workspace_plan(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_role(uuid), public.create_api_key(uuid, text), public.revoke_api_key(uuid), public.delete_api_key(uuid),
  public.invite_member(uuid, text, text), public.cancel_invite(uuid), public.accept_invite(text), public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid), public.set_workspace_plan(uuid, text) TO authenticated, service_role;