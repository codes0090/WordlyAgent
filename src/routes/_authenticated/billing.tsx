import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  CreditCard,
  Crown,
  Users,
  BarChart3,
  Star,
  Zap,
  CheckCircle2,
  FileText,
  ShieldCheck,
  ListChecks,
} from "lucide-react";
import img from "../../../image-originals/hero_card.webp";
import {
  PageHero,
  Panel,
  PrimaryButton,
  GhostButton,
  IconTile,
  Bar,
  Status,
} from "@/components/app/kit";
import { ConfirmDialog } from "@/components/app/dialogs";
import { PageError, PageNotFound, PagePending } from "@/components/app/page-states";
import { supabase } from "@/integrations/supabase/client";
import {
  agentsQuery,
  check,
  membersQuery,
  plansQuery,
  sessionQuery,
  tasksQuery,
  useAction,
  useSession,
  workflowsQuery,
  type Plan,
} from "@/lib/data";
import { usagePercent } from "@/lib/domain";
import { workspaceId } from "@/lib/loaders";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { createBillingPortal, createProCheckout } from "@/lib/billing.functions";

const demoBilling = import.meta.env.VITE_DEMO_BILLING !== "false";

export const Route = createFileRoute("/_authenticated/billing")({
  head: () =>
    seo("Billing & Subscription", "Manage your subscription, view invoices and track usage."),
  loader: async ({ context: { queryClient } }) => {
    const ws = await workspaceId(queryClient);
    await Promise.all([
      queryClient.ensureQueryData(plansQuery),
      queryClient.ensureQueryData(agentsQuery(ws)),
      queryClient.ensureQueryData(workflowsQuery(ws)),
      queryClient.ensureQueryData(tasksQuery(ws)),
      queryClient.ensureQueryData(membersQuery(ws)),
    ]);
  },
  component: Billing,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  pendingComponent: PagePending,
});

const price = (p: Plan) =>
  p.price_cents === 0
    ? "$0"
    : `$${(p.price_cents / 100).toFixed(p.price_cents % 100 === 0 ? 0 : 2)}`;

function Billing() {
  const session = useSession();
  const ws = session.workspace.id;
  const { data: plans } = useSuspenseQuery(plansQuery);
  const { data: agents } = useSuspenseQuery(agentsQuery(ws));
  const { data: workflows } = useSuspenseQuery(workflowsQuery(ws));
  const { data: tasks } = useSuspenseQuery(tasksQuery(ws));
  const { data: members } = useSuspenseQuery(membersQuery(ws));
  const [target, setTarget] = useState<Plan | null>(null);

  const plan = plans.find((p) => p.id === session.workspace.plan) ?? plans[0];
  const monthStart = new Date(
    Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1),
  ).toISOString();
  const monthTasks = tasks.filter((t) => t.created_at >= monthStart).length;

  const change = useAction(
    async (p: Plan) => {
      check(await supabase.rpc("set_workspace_plan", { p_workspace_id: ws, p_plan: p.id }));
      return p;
    },
    { invalidate: ["session"], success: (p) => `You're now on the ${p.name} plan.` },
  );
  const checkout = useAction(async () => createProCheckout({ data: { workspaceId: ws } }), {
    invalidate: [],
    onDone: (url) => window.location.assign(url),
  });
  const demoCheckout = useAction(async () => true, {
    invalidate: [],
    success: "Demo checkout complete. No payment was taken and your plan was not changed.",
  });
  const portal = useAction(async () => createBillingPortal({ data: { workspaceId: ws } }), {
    invalidate: [],
    onDone: (url) => window.location.assign(url),
  });
  const demoPortal = useAction(async () => true, {
    invalidate: [],
    success: "The demo billing portal is not connected. No subscription was changed.",
  });
  const openPortal = () => (demoBilling ? demoPortal.mutate(undefined) : portal.mutate(undefined));

  if (!plan) return null;
  const usage = [
    { l: "Agents", used: agents.length, max: plan.max_agents, t: "violet" as const },
    { l: "Workflows", used: workflows.length, max: plan.max_workflows, t: "blue" as const },
    { l: "Tasks this month", used: monthTasks, max: plan.max_tasks_per_month, t: "green" as const },
    { l: "Team members", used: members.length, max: plan.max_members, t: "cyan" as const },
  ];

  return (
    <div className="w-full min-w-0 space-y-6">
      <PageHero
        icon={CreditCard}
        crumb="Billing"
        title="Billing &"
        highlight="Subscription"
        subtitle="Manage your subscription, view invoices and track usage."
        image={img}
        action={
          <span className="inline-flex items-center gap-2 rounded-xl border border-border bg-secondary/70 px-3 py-2 text-sm">
            <ShieldCheck className="h-4 w-4 text-blue" /> Secure & Encrypted
          </span>
        }
      />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="panel flex items-center gap-4 p-5">
          <IconTile icon={Crown} tone="violet" size="lg" />
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              Current Plan <Status s="Active" />
            </div>
            <div className="text-lg font-bold">{plan.name} Plan</div>
            <div>
              <b className="text-2xl">{price(plan)}</b> / month
            </div>
          </div>
        </div>
        <div className="panel flex items-center gap-4 p-5">
          <IconTile icon={ListChecks} tone="blue" size="lg" />
          <div className="min-w-0 flex-1">
            <div className="text-sm">Tasks This Month</div>
            <div className="mb-2 text-2xl font-bold">
              {monthTasks}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                / {plan.max_tasks_per_month}
              </span>
            </div>
            <Bar value={usagePercent(monthTasks, plan.max_tasks_per_month)} />
          </div>
        </div>
        <div className="panel flex items-center gap-4 p-5">
          <IconTile icon={BarChart3} tone="blue" size="lg" />
          <div className="min-w-0 flex-1">
            <div className="text-sm">Agents Used</div>
            <div className="mb-2 text-2xl font-bold">
              {usagePercent(agents.length, plan.max_agents)}%
            </div>
            <Bar value={usagePercent(agents.length, plan.max_agents)} />
          </div>
        </div>
        <div className="panel flex items-center gap-4 p-5">
          <IconTile icon={Users} tone="violet" size="lg" />
          <div>
            <div className="text-sm">Team Members</div>
            <div className="text-2xl font-bold">
              {members.length}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                / {plan.max_members}
              </span>
            </div>
          </div>
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="Your Subscription Plan" icon={Star}>
          <div className="grid gap-5 md:grid-cols-2">
            {plans.map((p) => {
              const current = p.id === plan.id;
              return (
                <div
                  key={p.id}
                  className={cn(
                    "rounded-2xl border p-5",
                    current
                      ? "border-violet/50 bg-linear-to-br from-violet/40 to-blue/20"
                      : "border-border bg-secondary/40",
                  )}
                >
                  <div className="flex gap-3">
                    <Zap className="h-10 w-10 shrink-0 text-violet" />
                    <div>
                      <div className="text-2xl font-bold">{p.name} Plan</div>
                      <p className="text-sm text-foreground/80">
                        <b>{price(p)}</b> / month
                      </p>
                    </div>
                  </div>
                  <ul className="mt-4 space-y-1.5 text-sm">
                    {[
                      `${p.max_agents} agents`,
                      `${p.max_workflows} workflows`,
                      `${p.max_tasks_per_month.toLocaleString("en-US")} tasks per month`,
                      `${p.max_members} team members`,
                    ].map((f) => (
                      <li key={f} className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-green" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 text-center">
                    {current ? (
                      <span className="inline-flex rounded-xl border border-green/40 bg-green/10 px-5 py-2.5 text-sm font-semibold text-green">
                        Current plan
                      </span>
                    ) : !session.isOwner ? (
                      <span className="text-sm text-muted-foreground">
                        Only the owner can change the plan
                      </span>
                    ) : p.price_cents > plan.price_cents ? (
                      <PrimaryButton disabled={checkout.isPending} onClick={() => setTarget(p)}>
                        Upgrade to {p.name}
                      </PrimaryButton>
                    ) : plan.id === "pro" && p.price_cents === 0 ? (
                      <GhostButton
                        disabled={portal.isPending || demoPortal.isPending}
                        onClick={openPortal}
                      >
                        Manage subscription
                      </GhostButton>
                    ) : (
                      <GhostButton disabled={change.isPending} onClick={() => setTarget(p)}>
                        Switch to {p.name}
                      </GhostButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-6 space-y-5">
            <div className="flex items-center gap-2 font-medium">
              <BarChart3 className="h-4 w-4 text-violet" /> Usage Details
            </div>
            {usage.map((u) => (
              <div key={u.l}>
                <div className="mb-2 flex justify-between">
                  <span>{u.l}</span>
                  <b>
                    {u.used.toLocaleString("en-US")} / {u.max.toLocaleString("en-US")}
                  </b>
                </div>
                <Bar value={usagePercent(u.used, u.max)} tone={u.t} />
              </div>
            ))}
          </div>
        </Panel>
        <div className="space-y-5">
          <Panel title="Payment Method" icon={CreditCard}>
            <div className="rounded-xl border border-border bg-secondary/50 p-4 text-sm">
              <div className="font-semibold">
                {plan.id === "pro"
                  ? demoBilling
                    ? "Demo Pro plan (not billed)"
                    : "Subscription managed by Stripe"
                  : "No card on file"}
              </div>
              <p className="mt-1 text-muted-foreground">
                {demoBilling
                  ? "Demo billing is simulated. No payment is taken and your plan will not change."
                  : plan.id === "pro"
                    ? "Manage your payment method and subscription in the secure billing portal."
                    : "Checkout uses Stripe test mode; real card charges are disabled for this demo."}
              </p>
              {plan.id === "pro" && (
                <GhostButton
                  disabled={portal.isPending || demoPortal.isPending}
                  onClick={openPortal}
                  className="mt-3"
                >
                  {portal.isPending || demoPortal.isPending ? "Opening…" : "Manage billing"}
                </GhostButton>
              )}
            </div>
          </Panel>
          <Panel title="Invoices" icon={FileText}>
            <p className="text-sm text-muted-foreground">
              {demoBilling
                ? "Demo mode: no real invoices or payment records are created."
                : plan.id === "pro"
                  ? "Open the Stripe billing portal to view your invoices."
                  : "Invoices will be available after a paid subscription is active."}
            </p>
          </Panel>
        </div>
      </div>
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(o) => {
          if (!o) setTarget(null);
        }}
        title={
          target && target.price_cents > plan.price_cents
            ? demoBilling
              ? `Preview ${target.name} upgrade?`
              : `Continue to ${target.name} checkout?`
            : `Switch to the ${target?.name ?? ""} plan?`
        }
        description={
          target && target.price_cents > plan.price_cents
            ? demoBilling
              ? "This is a demo simulation only. No payment is taken and your plan will stay the same."
              : "You'll review the recurring subscription in Stripe's secure test checkout. This demo accepts test payments only."
            : "Your limits drop to the new plan's. Nothing you already made is deleted, but you can't add more until you're under the limits."
        }
        confirmLabel={
          target && target.price_cents > plan.price_cents
            ? demoBilling
              ? "Show demo preview"
              : "Continue to Checkout"
            : "Confirm"
        }
        confirmDisabled={checkout.isPending || demoCheckout.isPending || change.isPending}
        onConfirm={() => {
          if (target && target.price_cents > plan.price_cents) {
            if (demoBilling) demoCheckout.mutate(undefined);
            else checkout.mutate(undefined);
          } else if (target) change.mutate(target);
          setTarget(null);
        }}
      />
    </div>
  );
}
