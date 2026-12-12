import { useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Play, Pause, Plus, Search, Clock, MoreHorizontal, CalendarDays, AlertCircle, Trash2, Download, Zap, ListChecks, BarChart3, Loader2, Eye, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import hero from "../../../image-originals/hero_tasks.webp";
import { PageHero, PrimaryButton, StatCard, IconTile, GhostButton, Panel, Sparkline, EmptyState, Field, fieldClass } from "@/components/app/kit";
import { ConfirmDialog, Modal } from "@/components/app/dialogs";
import { PageError, PageNotFound, PagePending } from "@/components/app/page-states";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { agentsQuery, check, tasksQuery, useAction, useSession, type Agent, type Task } from "@/lib/data";
import { countPerDay, friendlyError, timeAgo, toCsv } from "@/lib/domain";
import { iconFor, toneFor } from "@/lib/icons";
import { workspaceId } from "@/lib/loaders";
import { seo } from "@/lib/seo";
import { runTask } from "@/lib/tasks.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/tasks")({
  head: () => seo("Tasks", "Track and manage all your AI tasks in one place."),
  loader: async ({ context: { queryClient } }) => {
    const ws = await workspaceId(queryClient);
    await Promise.all([queryClient.ensureQueryData(agentsQuery(ws)), queryClient.ensureQueryData(tasksQuery(ws))]);
  },
  component: Tasks,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  pendingComponent: PagePending,
});

const statuses = ["Running", "Completed", "Failed", "Scheduled"] as const;
const badge: Record<string, string> = { Running: "bg-green/15 text-green", Scheduled: "bg-blue/20 text-blue", Completed: "bg-violet/20 text-violet", Failed: "bg-orange/20 text-orange" };
const STALE_MS = 10 * 60_000;

function Tasks() {
  const ws = useSession().workspace.id;
  const queryClient = useQueryClient();
  const run = useServerFn(runTask);
  const { data: agents } = useSuspenseQuery(agentsQuery(ws));
  const { data: tasks } = useSuspenseQuery(tasksQuery(ws));
  const [filter, setFilter] = useState("All");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<Task | null>(null);
  const [clearing, setClearing] = useState(false);
  const [busy, setBusy] = useState<Set<string>>(new Set());

  const agentById = new Map(agents.map((a) => [a.id, a]));
  const count = (s: string) => tasks.filter((t) => t.status === s).length;
  const scheduled = tasks.filter((t) => t.status === "Scheduled");
  const shown = tasks.filter((t) => (filter === "All" || t.status === filter) && (t.title + " " + t.input).toLowerCase().includes(q.toLowerCase()));

  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["tasks"] }), queryClient.invalidateQueries({ queryKey: ["activity"] })]);

  async function start(id: string, quiet = false) {
    setBusy((b) => new Set(b).add(id));
    try {
      const result = await run({ data: { taskId: id } });
      if (!result.ok) toast.error(result.message);
      else if (result.status === "Failed") toast.error(result.error ?? "The task failed.");
      else if (!quiet) toast.success("Task completed.");
    } catch (error) {
      toast.error(friendlyError(error));
    } finally {
      setBusy((b) => { const next = new Set(b); next.delete(id); return next; });
      await refresh();
    }
  }

  async function runAll() {
    if (scheduled.length === 0) { toast.info("There are no scheduled tasks to run."); return; }
    for (const t of scheduled) await start(t.id, true);
    toast.success("Finished running scheduled tasks.");
  }

  const remove = useAction(async (id: string) => check(await supabase.from("tasks").delete().eq("id", id)), { invalidate: ["tasks"], success: "Task deleted." });
  const clearQueue = useAction(async () => check(await supabase.from("tasks").delete().eq("workspace_id", ws).eq("status", "Scheduled")), { invalidate: ["tasks"], success: "Scheduled tasks cleared." });

  function exportCsv() {
    const csv = toCsv(["Title", "Agent", "Status", "Source", "Created", "Completed", "Input", "Result", "Error"], tasks.map((t) => [t.title, agentById.get(t.agent_id ?? "")?.name ?? "", t.status, t.source, t.created_at, t.completed_at, t.input, t.result, t.error]));
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "worldyagent-tasks.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const week = countPerDay(tasks, 7);
  const dayNames = [6, 5, 4, 3, 2, 1, 0].map((n) => new Date(Date.now() - n * 86_400_000).toLocaleDateString("en-US", { weekday: "short" }));

  return (
    <div className="w-full min-w-0 space-y-6">
      <PageHero icon={ListChecks} crumb="Tasks" title="Your" highlight="Tasks" subtitle="Track and manage all your AI tasks in one place." image={hero}
        action={<PrimaryButton className="px-7 py-3.5 text-lg" onClick={() => setCreating(true)}><Plus className="h-5 w-5" /> Create Task</PrimaryButton>} />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard layout="label-first" icon={CheckCircle2} tone="violet" value={String(tasks.length)} label="Total Tasks" spark={countPerDay(tasks, 10)} />
        <StatCard layout="label-first" icon={Play} tone="blue" value={String(count("Running"))} label="Running" />
        <StatCard layout="label-first" icon={CheckCircle2} tone="green" value={String(count("Completed"))} label="Completed" />
        <StatCard layout="label-first" icon={Pause} tone="orange" value={String(count("Failed"))} label="Failed" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex h-11 w-full items-center gap-3 rounded-xl border border-border bg-secondary/60 px-4 sm:w-64"><Search className="h-4 w-4 text-muted-foreground" /><input aria-label="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks..." className="w-full min-w-0 flex-1 bg-transparent text-sm outline-hidden" /></label>
        {(["All", ...statuses] as const).map((l) => (
          <button key={l} type="button" aria-pressed={filter === l} onClick={() => setFilter(l)} className={cn("rounded-full border px-4 py-2 text-sm", filter === l ? "border-transparent bg-gradient-primary shadow-glow" : "border-border bg-secondary/60")}>{l} <span className="opacity-70">({l === "All" ? tasks.length : count(l)})</span></button>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-2.5">
          {tasks.length === 0 ? (
            <EmptyState icon={ListChecks} title="No tasks yet" text={agents.length === 0 ? "Create an agent first, then give it a task." : "Give one of your agents something to do."}
              action={agents.length === 0 ? <Link to="/agents" className="rounded-xl bg-gradient-primary px-5 py-2.5 font-semibold shadow-glow">Go to Agents</Link> : <PrimaryButton onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Create Task</PrimaryButton>} />
          ) : shown.length === 0 ? (
            <EmptyState icon={Search} title="No tasks match" text="Try a different search or filter." />
          ) : shown.map((t) => {
            const agent = agentById.get(t.agent_id ?? "");
            const running = busy.has(t.id) || t.status === "Running";
            const stuck = t.status === "Running" && !busy.has(t.id) && Date.now() - new Date(t.started_at ?? t.created_at).getTime() > STALE_MS;
            const status = busy.has(t.id) ? "Running" : t.status;
            return (
              <div key={t.id} className="panel grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 md:grid-cols-[auto_minmax(0,2fr)_minmax(0,1fr)_auto_auto]">
                <IconTile icon={iconFor(agent?.icon ?? "Bot")} tone={toneFor(agent?.tone ?? "violet")} />
                <div className="min-w-0"><div className="truncate font-semibold">{t.title}</div><div className="truncate text-sm text-muted-foreground">{t.error ?? t.result ?? (t.input || "No extra details")}</div></div>
                <div className="hidden min-w-0 text-sm md:block"><div className="flex items-center gap-1.5"><span className={cn("h-2 w-2 shrink-0 rounded-full", agent ? "bg-green" : "bg-muted-foreground")} /><span className="truncate">{agent?.name ?? "Deleted agent"}</span></div><div className="flex items-center gap-1.5 text-muted-foreground"><Clock className="h-3.5 w-3.5" />{timeAgo(t.created_at)}</div></div>
                <span className={cn("hidden items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm md:inline-flex", badge[status])}>
                  {status === "Running" ? <Loader2 className="h-4 w-4 animate-spin" /> : status === "Scheduled" ? <CalendarDays className="h-4 w-4" /> : status === "Failed" ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}{status}
                </span>
                <div className="flex gap-2">
                  {stuck ? <GhostButton onClick={() => void start(t.id)}><RotateCcw className="h-4 w-4" /> Retry</GhostButton>
                    : running ? <GhostButton disabled label="Running"><Loader2 className="h-4 w-4 animate-spin" /></GhostButton>
                    : t.status === "Scheduled" ? <GhostButton label={`Run ${t.title}`} onClick={() => void start(t.id)}><Play className="h-4 w-4" /> Run</GhostButton>
                    : t.status === "Failed" ? <GhostButton onClick={() => void start(t.id)}><RotateCcw className="h-4 w-4" /> Retry</GhostButton>
                    : <GhostButton label={`View ${t.title}`} onClick={() => setViewing(t)}><Eye className="h-4 w-4" /> View</GhostButton>}
                  <DropdownMenu>
                    <DropdownMenuTrigger aria-label={`Actions for ${t.title}`} className="rounded-xl border border-border bg-secondary/70 px-3 hover:bg-accent"><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setViewing(t)}><Eye className="h-4 w-4" /> Details</DropdownMenuItem>
                      <DropdownMenuItem disabled={running && !stuck} onSelect={() => remove.mutate(t.id)} className="text-destructive"><Trash2 className="h-4 w-4" /> Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            );
          })}
        </div>
        <div className="space-y-5">
          <Panel title="Task Activity" icon={BarChart3} right={<span className="text-sm text-muted-foreground">Last 7 days</span>}>
            <Sparkline data={week} tone="violet" className="h-36 w-full" />
            <div className="mt-2 flex justify-between text-xs text-muted-foreground">{dayNames.map((d, i) => <span key={i}>{d}</span>)}</div>
          </Panel>
          <Panel title="Quick Actions" icon={Zap}>
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              {[
                { i: Play, l: "Run Scheduled", c: "text-blue", on: () => void runAll() },
                { i: Trash2, l: "Clear Queue", c: "text-pink", on: () => (scheduled.length ? setClearing(true) : toast.info("The queue is already empty.")) },
                { i: AlertCircle, l: "Show Failed", c: "text-green", on: () => setFilter("Failed") },
                { i: Download, l: "Export Data", c: "text-orange", on: exportCsv },
              ].map((a) => (
                <button key={a.l} type="button" onClick={a.on} className="flex flex-col items-center gap-2 rounded-xl p-2 hover:bg-accent"><a.i className={`h-6 w-6 ${a.c}`} />{a.l}</button>
              ))}
            </div>
          </Panel>
          {count("Failed") === 0 ? (
            <div className="flex items-center gap-4 rounded-2xl border border-green/40 bg-linear-to-r from-green/20 to-card p-5">
              <IconTile icon={CheckCircle2} tone="green" />
              <div><div className="font-semibold">No failed tasks</div><div className="text-sm text-muted-foreground">Everything that ran has finished cleanly.</div></div>
            </div>
          ) : (
            <div className="flex items-center gap-4 rounded-2xl border border-orange/40 bg-linear-to-r from-orange/20 to-card p-5">
              <IconTile icon={AlertCircle} tone="orange" />
              <div><div className="font-semibold">{count("Failed")} failed {count("Failed") === 1 ? "task" : "tasks"}</div><div className="text-sm text-muted-foreground">Open a failed task to see why, then retry it.</div></div>
            </div>
          )}
        </div>
      </div>
      <Modal open={creating} onOpenChange={setCreating} title="Create task" description="Pick an agent and describe what it should do.">
        {creating && <TaskForm ws={ws} agents={agents} close={() => setCreating(false)} runNow={(id) => void start(id)} />}
      </Modal>
      <Modal wide open={viewing !== null} onOpenChange={(o) => { if (!o) setViewing(null); }} title={viewing?.title ?? "Task"} description={viewing ? `${agentById.get(viewing.agent_id ?? "")?.name ?? "Deleted agent"} · ${viewing.status} · ${timeAgo(viewing.created_at)}` : ""}>
        {viewing && (
          <div className="space-y-4 text-sm">
            {viewing.input && <div><div className="mb-1 font-medium text-muted-foreground">Details</div><p className="whitespace-pre-wrap">{viewing.input}</p></div>}
            {viewing.result && <div><div className="mb-1 font-medium text-muted-foreground">Result</div><div className="whitespace-pre-wrap rounded-xl border border-border bg-secondary/50 p-4">{viewing.result}</div></div>}
            {viewing.error && <div className="rounded-xl border border-orange/40 bg-orange/10 p-4 text-orange">{viewing.error}</div>}
            {!viewing.result && !viewing.error && <p className="text-muted-foreground">This task hasn't produced a result yet.</p>}
          </div>
        )}
      </Modal>
      <ConfirmDialog open={clearing} onOpenChange={setClearing} title="Clear the queue?" description={`This deletes ${scheduled.length} scheduled ${scheduled.length === 1 ? "task" : "tasks"} that have not run yet.`} confirmLabel="Clear queue" onConfirm={() => { clearQueue.mutate(undefined); setClearing(false); }} />
    </div>
  );
}

function TaskForm({ ws, agents, close, runNow }: { ws: string; agents: Agent[]; close: () => void; runNow: (id: string) => void }) {
  const active = agents.filter((a) => a.status === "Active");
  const [agentId, setAgentId] = useState(active[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [input, setInput] = useState("");
  const thenRun = useRef(true);

  const create = useAction(
    async () => {
      const { data, error } = await supabase.from("tasks").insert({ workspace_id: ws, agent_id: agentId, title: title.trim(), input: input.trim() }).select("id").single();
      if (error) throw new Error(error.message);
      return data.id;
    },
    { invalidate: ["tasks"], success: () => (thenRun.current ? undefined : "Task saved for later."), onDone: (id) => { close(); if (thenRun.current) runNow(id); } },
  );

  if (active.length === 0) {
    return <div className="space-y-4 text-sm"><p>You need an active agent before you can create a task.</p><Link to="/agents" className="inline-flex rounded-xl bg-gradient-primary px-5 py-2.5 font-semibold shadow-glow">Go to Agents</Link></div>;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    create.mutate(undefined);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Agent"><select required value={agentId} onChange={(e) => setAgentId(e.target.value)} className={fieldClass}>{active.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
      <Field label="Task"><input required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Write a welcome email for new customers" className={fieldClass} /></Field>
      <Field label="Details (optional)"><textarea rows={5} maxLength={8000} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Anything the agent should know: audience, tone, facts to include…" className={fieldClass} /></Field>
      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <GhostButton onClick={close}>Cancel</GhostButton>
        <GhostButton type="submit" disabled={create.isPending} onClick={() => { thenRun.current = false; }}>Save for later</GhostButton>
        <PrimaryButton type="submit" disabled={create.isPending} onClick={() => { thenRun.current = true; }}><Play className="h-4 w-4" /> Create & run</PrimaryButton>
      </div>
    </form>
  );
}
