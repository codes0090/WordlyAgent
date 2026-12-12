import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Bot, Zap, Workflow, BarChart3, Check, Plus, Rocket, PlusCircle, Store, KeyRound, ArrowRight, Activity, UserPlus, AlertCircle, type LucideIcon } from "lucide-react";
import globe from "../../../image-originals/hero_globe_clean.webp";
import cube from "../../../image-originals/cube_promo.webp";
import { StatCard, Panel, CountChart, Legend, IconTile, type Tone } from "@/components/app/kit";
import { PageError, PageNotFound, PagePending } from "@/components/app/page-states";
import { activityQuery, agentsQuery, tasksQuery, useSession, workflowsQuery } from "@/lib/data";
import { countPerDay, formatRate, successRate, timeAgo } from "@/lib/domain";
import { workspaceId } from "@/lib/loaders";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/")({
  head: () => seo("Dashboard", "Your AI agent workspace at a glance: agents, tasks, workflows and performance."),
  loader: async ({ context: { queryClient } }) => {
    const ws = await workspaceId(queryClient);
    await Promise.all([queryClient.ensureQueryData(agentsQuery(ws)), queryClient.ensureQueryData(workflowsQuery(ws)), queryClient.ensureQueryData(tasksQuery(ws)), queryClient.ensureQueryData(activityQuery(ws))]);
  },
  component: Dashboard,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  pendingComponent: PagePending,
});

const activityLook: Record<string, { icon: LucideIcon; tone: Tone }> = {
  agent_created: { icon: Bot, tone: "green" },
  workflow_created: { icon: Plus, tone: "blue" },
  task_completed: { icon: Check, tone: "green" },
  task_failed: { icon: AlertCircle, tone: "orange" },
  member_joined: { icon: UserPlus, tone: "violet" },
};

function Dashboard() {
  const session = useSession();
  const ws = session.workspace.id;
  const { data: agents } = useSuspenseQuery(agentsQuery(ws));
  const { data: workflows } = useSuspenseQuery(workflowsQuery(ws));
  const { data: tasks } = useSuspenseQuery(tasksQuery(ws));
  const { data: activity } = useSuspenseQuery(activityQuery(ws));
  const firstName = (session.profile.full_name || session.email).split(/[\s@]/)[0] ?? "";
  const open = tasks.filter((t) => t.status === "Scheduled" || t.status === "Running").length;
  const created = countPerDay(tasks, 30);
  const completed = countPerDay(tasks.filter((t) => t.status === "Completed"), 30);

  return (
    <div className="w-full min-w-0 space-y-6">
      <section className="relative min-h-[150px] sm:min-h-[230px]">
        <img src={globe} alt="" fetchPriority="high" className="hero-art pointer-events-none absolute -top-16 right-0 hidden h-[290px] md:block" />
        <div className="relative z-10 pt-8">
          <h1 className="break-words text-3xl font-extrabold tracking-tight sm:text-5xl">Welcome back, <span className="text-gradient">{firstName}</span> 👋</h1>
          <p className="mt-3 text-lg text-foreground/80">Your AI workspace is ready. Let's build something amazing today!</p>
          <div className="mt-4 h-1 w-20 rounded-full bg-gradient-primary" />
        </div>
      </section>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Bot} tone="violet" value={String(agents.length)} label="Total Agents" />
        <StatCard icon={Zap} tone="blue" value={String(open)} label="Active Tasks" spark={created.slice(-10)} />
        <StatCard icon={Workflow} tone="green" value={String(workflows.length)} label="Workflows" />
        <StatCard icon={BarChart3} tone="violet" value={formatRate(successRate(tasks))} label="Success Rate" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <Panel title="Performance Overview" icon={BarChart3} right={<span className="text-sm text-muted-foreground">Last 30 days</span>}>
          <div className="mb-2 flex justify-end"><Legend items={[{ name: "Tasks created", tone: "violet" }, { name: "Completed", tone: "cyan" }]} /></div>
          <CountChart days={30} series={[{ name: "Created", tone: "violet", data: created }, { name: "Completed", tone: "cyan", data: completed }]} />
        </Panel>
        <Panel title="Recent Activity" icon={Activity} right={<Link to="/analytics" className="flex items-center gap-1 text-sm font-medium text-cyan">View All <ArrowRight className="h-4 w-4" /></Link>}>
          {activity.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">Nothing yet. Create an agent and run a task to see activity here.</p>
          ) : (
            <ul className="divide-y divide-border">
              {activity.slice(0, 5).map((a) => {
                const look = activityLook[a.kind] ?? { icon: Activity, tone: "violet" as const };
                return (
                  <li key={a.id} className="flex items-center gap-4 py-3.5">
                    <IconTile icon={look.icon} tone={look.tone} size="sm" />
                    <span className="min-w-0 flex-1 text-[15px]">{a.message}</span>
                    <span className="shrink-0 text-sm text-muted-foreground">{timeAgo(a.created_at)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <Panel title="Quick Actions" icon={Rocket}>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { l: "Create Agent", i: PlusCircle, c: "text-violet", to: "/agents" as const },
              { l: "Build Workflow", i: Workflow, c: "text-blue", to: "/workflows" as const },
              { l: "Explore Marketplace", i: Store, c: "text-green", to: "/marketplace" as const },
              { l: "Get API Key", i: KeyRound, c: "text-blue", to: "/api-keys" as const },
            ].map((q) => (
              <Link key={q.l} to={q.to} className="flex flex-col items-center gap-2 rounded-xl border border-border bg-secondary/50 p-4 text-center transition hover:bg-accent">
                <q.i className={`h-8 w-8 ${q.c}`} /> <span className="text-sm">{q.l}</span>
              </Link>
            ))}
          </div>
        </Panel>
        <div className="relative overflow-hidden rounded-2xl bg-linear-to-r from-violet to-blue p-7 text-primary-foreground">
          <img src={cube} alt="" loading="lazy" className="absolute right-2 top-1/2 hidden h-40 -translate-y-1/2 sm:block" style={{ maskImage: "radial-gradient(ellipse, black 55%, transparent 80%)" }} />
          <div className="relative max-w-sm">
            <h3 className="text-2xl font-bold">Automate More. Do More.</h3>
            <p className="mt-2 text-sm text-primary-foreground/90">Discover powerful agents, automate complex tasks and grow faster with WorldyAgent.</p>
            <Link to="/marketplace" className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary-foreground px-5 py-2.5 text-sm font-semibold text-primary">Explore Marketplace <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>
    </div>
  );
}
