import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { BarChart3, Users, Bot, CheckCircle2, Zap, TrendingUp, Star, UserPlus, Lightbulb, ArrowUp, ArrowDown, Check, Plus, AlertCircle, Activity, Minus, type LucideIcon } from "lucide-react";
import img from "../../../image-originals/hero_chart.webp";
import { PageHero, StatCard, Panel, CountChart, Legend, Bar, Chip, IconTile, type Tone } from "@/components/app/kit";
import { PageError, PageNotFound, PagePending } from "@/components/app/page-states";
import { activityQuery, agentsQuery, membersQuery, tasksQuery, useSession } from "@/lib/data";
import { countPerDay, formatRate, successRate, timeAgo } from "@/lib/domain";
import { workspaceId } from "@/lib/loaders";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/analytics")({
  head: () => seo("Analytics Dashboard", "Track your platform performance and growth."),
  loader: async ({ context: { queryClient } }) => {
    const ws = await workspaceId(queryClient);
    await Promise.all([queryClient.ensureQueryData(agentsQuery(ws)), queryClient.ensureQueryData(tasksQuery(ws)), queryClient.ensureQueryData(membersQuery(ws)), queryClient.ensureQueryData(activityQuery(ws))]);
  },
  component: Analytics,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  pendingComponent: PagePending,
});

const ranges = { "7D": 7, "30D": 30, "90D": 90 } as const;
type RangeKey = keyof typeof ranges;

const activityLook: Record<string, { icon: LucideIcon; tone: Tone }> = {
  agent_created: { icon: Bot, tone: "green" },
  workflow_created: { icon: Plus, tone: "blue" },
  task_completed: { icon: Check, tone: "green" },
  task_failed: { icon: AlertCircle, tone: "orange" },
  member_joined: { icon: UserPlus, tone: "violet" },
};

function Analytics() {
  const ws = useSession().workspace.id;
  const { data: agents } = useSuspenseQuery(agentsQuery(ws));
  const { data: tasks } = useSuspenseQuery(tasksQuery(ws));
  const { data: members } = useSuspenseQuery(membersQuery(ws));
  const { data: activity } = useSuspenseQuery(activityQuery(ws));
  const [range, setRange] = useState<RangeKey>("30D");
  const days = ranges[range];
  const since = Date.now() - days * 86_400_000;
  const inRange = tasks.filter((t) => new Date(t.created_at).getTime() >= since);
  const previous = tasks.filter((t) => { const at = new Date(t.created_at).getTime(); return at < since && at >= since - days * 86_400_000; });
  const completed = inRange.filter((t) => t.status === "Completed");
  const failed = inRange.filter((t) => t.status === "Failed");
  const rate = successRate(inRange);
  const created = countPerDay(inRange, days);
  const change = previous.length === 0 ? null : Math.round(((inRange.length - previous.length) / previous.length) * 100);
  const topAgents = agents
    .map((a) => ({ name: a.name, n: inRange.filter((t) => t.agent_id === a.id).length }))
    .filter((a) => a.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 4);
  const donut = rate ?? 0;
  const bars = countPerDay(inRange, 10);
  const barMax = Math.max(...bars, 1);

  return (
    <div className="w-full min-w-0 space-y-6 overflow-x-hidden">
      <PageHero icon={BarChart3} crumb="Analytics" title="Analytics Dashboard" subtitle="Track your platform performance and growth." image={img}
        action={<div className="flex max-w-full flex-wrap items-center gap-1 rounded-full border border-border bg-secondary/60 p-1">{(Object.keys(ranges) as RangeKey[]).map((r) => <Chip key={r} active={range === r} onClick={() => setRange(r)}>{r}</Chip>)}</div>} />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Users} tone="violet" layout="label-first" value={String(members.length)} label="Team Members" />
        <StatCard icon={Bot} tone="blue" layout="label-first" value={String(agents.filter((a) => a.status === "Active").length)} label="Active Agents" />
        <StatCard icon={CheckCircle2} tone="green" layout="label-first" value={String(completed.length)} label="Tasks Completed" spark={countPerDay(completed, 10)} />
        <StatCard icon={Zap} tone="orange" layout="label-first" value={formatRate(rate)} label="Success Rate" />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="Usage Overview" icon={BarChart3} className="min-w-0" right={<Legend items={[{ name: "Tasks created", tone: "violet" }, { name: "Completed", tone: "green" }]} />}>
          <CountChart days={days} series={[{ name: "Created", tone: "violet", data: created }, { name: "Completed", tone: "green", data: countPerDay(completed, days) }]} />
        </Panel>
        <Panel title="Task Outcomes" icon={TrendingUp} className="min-w-0" right={<span className="text-sm text-muted-foreground">Last {days} days</span>}>
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
            <div className="relative grid h-28 w-28 shrink-0 place-items-center rounded-full sm:h-36 sm:w-36" style={{ background: `conic-gradient(var(--violet) 0 ${donut * 0.6}%, var(--cyan) ${donut * 0.6}% ${donut}%, var(--muted) ${donut}%)` }}>
              <div className="grid h-20 w-20 place-items-center rounded-full bg-card text-center sm:h-28 sm:w-28"><div><div className="text-2xl font-bold sm:text-3xl">{formatRate(rate)}</div><div className="text-xs">Success Rate</div></div></div>
            </div>
            <div className="flex-1 space-y-3 text-sm">
              {[["Completed", completed.length, "text-green"], ["Failed", failed.length, "text-orange"], ["Waiting or running", inRange.length - completed.length - failed.length, "text-blue"]].map(([l, v, c]) => <div key={String(l)} className="flex justify-between"><span>{l}</span><b className={String(c)}>{v}</b></div>)}
              <div className="flex h-16 items-end gap-1.5" aria-hidden="true">{bars.map((b, i) => <div key={i} className="flex-1 rounded-t bg-linear-to-t from-violet to-blue" style={{ height: `${Math.max(4, (b / barMax) * 100)}%` }} />)}</div>
            </div>
          </div>
        </Panel>
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Panel title="Top Agents" icon={Star} iconTone="orange" className="min-w-0">
          {topAgents.length === 0 ? <p className="text-sm text-muted-foreground">No tasks in this period yet.</p> : (
            <div className="space-y-4">{topAgents.map((a) => {
              const share = Math.round((a.n / inRange.length) * 100);
              return <div key={a.name} className="flex items-center gap-3 text-sm"><Bot className="h-5 w-5 shrink-0 text-violet" /><span className="min-w-0 flex-1 truncate" title={a.name}>{a.name}</span><div className="w-16 shrink-0"><Bar value={share} tone="cyan" /></div><span className="shrink-0">{share}%</span></div>;
            })}</div>
          )}
        </Panel>
        <Panel title="Recent Activity" icon={Zap} className="min-w-0">
          {activity.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet.</p> : (
            <ul className="space-y-3">{activity.slice(0, 6).map((a) => {
              const look = activityLook[a.kind] ?? { icon: Activity, tone: "violet" as const };
              return <li key={a.id} className="flex items-center gap-3"><IconTile icon={look.icon} tone={look.tone} size="sm" /><div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{a.message}</div><div className="text-xs text-muted-foreground">{timeAgo(a.created_at)}</div></div></li>;
            })}</ul>
          )}
        </Panel>
        <Panel title="Performance Insights" icon={Lightbulb} className="min-w-0">
          <div className="flex min-w-0 items-center gap-4">
            <IconTile icon={change === null ? Minus : change >= 0 ? ArrowUp : ArrowDown} tone={change === null ? "blue" : change >= 0 ? "green" : "orange"} size="lg" />
            <div className="min-w-0"><div className="text-2xl font-bold sm:text-3xl">{change === null ? inRange.length : `${change >= 0 ? "+" : ""}${change}%`}</div><div className="break-words text-sm">{change === null ? "Tasks this period" : "Tasks vs previous period"}</div></div>
          </div>
          <p className="mt-4 text-sm text-foreground/80">
            {inRange.length === 0 ? "Run a few tasks to start seeing trends here." : change === null ? `You ran ${inRange.length} tasks in the last ${days} days. There is no earlier period to compare with yet.` : `You ran ${inRange.length} tasks in the last ${days} days, compared with ${previous.length} in the ${days} days before.`}
          </p>
        </Panel>
      </div>
    </div>
  );
}
