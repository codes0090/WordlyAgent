import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Workflow as WorkflowIcon, Bot, Play, CheckCircle2, Clock, Plus, ArrowRight, Search, Zap, Database, Rocket, CalendarDays, Timer, AudioWaveform, Pencil, Trash2, Loader2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import hero from "../../../image-originals/hero_workflow.webp";
import { PageHero, PrimaryButton, StatCard, Toggle, Status, IconTile, GhostButton, Panel, EmptyState, Field, fieldClass } from "@/components/app/kit";
import { ConfirmDialog, Modal } from "@/components/app/dialogs";
import { PageError, PageNotFound, PagePending } from "@/components/app/page-states";
import { supabase } from "@/integrations/supabase/client";
import { agentsQuery, check, tasksQuery, useAction, useSession, workflowsQuery, type Agent, type Workflow } from "@/lib/data";
import { formatRate, friendlyError, successRate, timeAgo } from "@/lib/domain";
import { iconFor, toneFor } from "@/lib/icons";
import { workspaceId } from "@/lib/loaders";
import { seo } from "@/lib/seo";
import { runTask } from "@/lib/tasks.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/workflows")({
  head: () => seo("Workflows", "Automate complex tasks with visual workflows and AI agents."),
  loader: async ({ context: { queryClient } }) => {
    const ws = await workspaceId(queryClient);
    await Promise.all([queryClient.ensureQueryData(workflowsQuery(ws)), queryClient.ensureQueryData(agentsQuery(ws)), queryClient.ensureQueryData(tasksQuery(ws))]);
  },
  component: Workflows,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  pendingComponent: PagePending,
});

function Node({ icon: I, title, sub, cls }: { icon: typeof Zap; title: string; sub: string; cls: string }) {
  return (
    <div className={cn("flex items-center gap-3 rounded-xl border px-4 py-3 shadow-glow", cls)}>
      <I className="h-7 w-7 shrink-0" />
      <div className="text-sm"><div className="font-semibold">{title}</div><div className="text-foreground/75">({sub})</div></div>
    </div>
  );
}

const tabs = ["All", "Active", "Paused", "Draft"] as const;

function Workflows() {
  const ws = useSession().workspace.id;
  const queryClient = useQueryClient();
  const run = useServerFn(runTask);
  const { data: flows } = useSuspenseQuery(workflowsQuery(ws));
  const { data: agents } = useSuspenseQuery(agentsQuery(ws));
  const { data: tasks } = useSuspenseQuery(tasksQuery(ws));
  const [tab, setTab] = useState<(typeof tabs)[number]>("All");
  const [q, setQ] = useState("");
  const [zoom, setZoom] = useState(100);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Workflow | null>(null);
  const [deleting, setDeleting] = useState<Workflow | null>(null);
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<{ flowId: string; ok: boolean; text: string } | null>(null);

  const selected = flows.find((f) => f.id === selectedId) ?? flows[0] ?? null;
  const agent = agents.find((a) => a.id === selected?.agent_id) ?? null;
  const flowTasks = tasks.filter((t) => t.workflow_id !== null);
  const count = (s: string) => flows.filter((f) => f.status === s).length;
  const shown = flows.filter((f) => (tab === "All" || f.status === tab) && f.name.toLowerCase().includes(q.toLowerCase()));

  const setStatus = useAction(async (v: { id: string; status: string }) => check(await supabase.from("workflows").update({ status: v.status }).eq("id", v.id)), { invalidate: ["workflows"] });
  const remove = useAction(async (id: string) => check(await supabase.from("workflows").delete().eq("id", id)), { invalidate: ["workflows", "tasks"], success: "Workflow deleted." });

  const ready = selected !== null && agent !== null && agent.status === "Active" && selected.prompt.trim() !== "";
  const notReadyReason = !selected ? "" : !agent ? "Choose an agent for this workflow." : agent.status !== "Active" ? `"${agent.name}" is ${agent.status.toLowerCase()}. Activate it on the Agents page.` : "Add the instructions this workflow should send to the agent.";

  function runSelectedWorkflow() {
    if (!selected) return;
    if (!ready) {
      toast.error(notReadyReason);
      return;
    }
    void runWorkflow(selected);
  }

  async function runWorkflow(flow: Workflow) {
    if (!flow.agent_id) return;
    setRunning(true);
    setLastResult(null);
    try {
      const { data, error } = await supabase.from("tasks").insert({ workspace_id: ws, agent_id: flow.agent_id, workflow_id: flow.id, title: flow.name, input: flow.prompt, source: "workflow" }).select("id").single();
      if (error) throw new Error(error.message);
      const result = await run({ data: { taskId: data.id } });
      if (!result.ok) setLastResult({ flowId: flow.id, ok: false, text: result.message });
      else if (result.status === "Failed") setLastResult({ flowId: flow.id, ok: false, text: result.error ?? "The run failed." });
      else setLastResult({ flowId: flow.id, ok: true, text: result.result ?? "" });
    } catch (error) {
      toast.error(friendlyError(error));
    } finally {
      setRunning(false);
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["tasks"] }), queryClient.invalidateQueries({ queryKey: ["activity"] })]);
    }
  }

  const openCreate = () => { setEditing(null); setFormOpen(true); };

  return (
    <div className="w-full min-w-0 space-y-6 overflow-x-hidden">
      <PageHero icon={AudioWaveform} crumb="Workflows" title="Powerful" highlight="Workflows" subtitle="Automate complex tasks with visual workflows and AI agents." image={hero}
        action={<PrimaryButton className="w-full sm:w-auto" onClick={openCreate}><Plus className="h-4 w-4" /> Create Workflow <ArrowRight className="h-4 w-4" /></PrimaryButton>} />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Bot} tone="violet" value={String(flows.length)} label="Total Workflows" />
        <StatCard icon={Play} tone="green" value={String(count("Active"))} label="Active Workflows" />
        <StatCard icon={CheckCircle2} tone="blue" value={String(flowTasks.length)} label="Tasks Executed" />
        <StatCard icon={Clock} tone="violet" value={formatRate(successRate(flowTasks))} label="Success Rate" />
      </div>
      {flows.length === 0 ? (
        <EmptyState icon={WorkflowIcon} title="No workflows yet" text="A workflow saves a job you repeat often: pick an agent, write the instructions once, and run it with one click."
          action={<PrimaryButton onClick={openCreate}><Plus className="h-4 w-4" /> Create Workflow</PrimaryButton>} />
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_1.4fr]">
          <div className="panel min-w-0 p-4">
            <div className="flex flex-wrap gap-2">
              {tabs.map((l) => (
                <button key={l} type="button" aria-pressed={tab === l} onClick={() => setTab(l)} className={cn("rounded-full px-4 py-1.5 text-sm", tab === l ? "bg-gradient-primary text-primary-foreground" : "bg-secondary/70")}>{l} <span className="ml-1 opacity-80">{l === "All" ? flows.length : count(l)}</span></button>
              ))}
            </div>
            <label className="mt-4 flex h-10 items-center gap-2 rounded-xl border border-border bg-secondary/50 px-3">
              <Search className="h-4 w-4 text-muted-foreground" /><input aria-label="Search workflows" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search workflows..." className="min-w-0 flex-1 bg-transparent text-sm outline-hidden" />
            </label>
            <ul className="mt-2 divide-y divide-border">
              {shown.length === 0 && <li className="py-6 text-sm text-muted-foreground">No workflows match.</li>}
              {shown.map((f) => {
                const a = agents.find((x) => x.id === f.agent_id);
                const runs = tasks.filter((t) => t.workflow_id === f.id).length;
                return (
                  <li key={f.id} className={cn("flex min-w-0 flex-wrap items-start gap-3 rounded-xl px-2 py-4 sm:flex-nowrap sm:items-center sm:gap-4", selected?.id === f.id && "bg-accent/60")}>
                    <IconTile icon={iconFor(a?.icon ?? "Bot")} tone={toneFor(a?.tone ?? "blue")} />
                    <button type="button" onClick={() => setSelectedId(f.id)} className="min-w-0 flex-1 text-left">
                      <div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate font-semibold">{f.name}</span><Status s={f.status} /></div>
                      <p className="break-words text-sm text-muted-foreground">{f.description || "No description"}</p>
                      <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Timer className="h-3.5 w-3.5" />{a?.name ?? "No agent"}</span>
                        <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />Updated {timeAgo(f.updated_at)}</span>
                        <span className="flex items-center gap-1"><Play className="h-3.5 w-3.5" />{runs} runs</span>
                      </div>
                    </button>
                    <div className="ml-auto sm:ml-0">
                      <Toggle label={`${f.name} active`} on={f.status === "Active"} disabled={setStatus.isPending} onChange={(v) => setStatus.mutate({ id: f.id, status: v ? "Active" : "Paused" })} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
          {selected && (
            <Panel title={selected.name} icon={WorkflowIcon} className="min-w-0" right={
              <div className="flex max-w-full flex-wrap items-center justify-end gap-2">
                <PrimaryButton className="w-full sm:w-auto" disabled={running} onClick={runSelectedWorkflow}>
                  {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  {running ? "Running…" : "Run Workflow"}
                </PrimaryButton>
                <div className="flex items-center gap-1 rounded-xl border border-border bg-secondary/60 text-sm">
                  <button type="button" className="px-3 py-1.5" onClick={() => setZoom((z) => Math.max(50, z - 10))}>Zoom –</button>
                  <span className="px-2">{zoom}%</span>
                  <button type="button" className="px-3 py-1.5" onClick={() => setZoom((z) => Math.min(150, z + 10))}>Zoom +</button>
                </div>
              </div>}>
              <div className="overflow-x-auto py-8">
                <div className="flex min-w-max items-center justify-center gap-4 px-2 transition-transform" style={{ transform: `scale(${zoom / 100})` }}>
                  <Node icon={Zap} title="Trigger" sub="Run button" cls="border-violet/60 bg-violet/20" />
                  <div className="h-0.5 w-10 bg-cyan" />
                  <Node icon={Bot} title="AI Agent" sub={agent?.name ?? "Not chosen"} cls="border-green/60 bg-green/15" />
                  <div className="h-0.5 w-10 bg-violet" />
                  <Node icon={Database} title="Save Result" sub="Tasks" cls="border-blue/60 bg-blue/15" />
                </div>
              </div>
              <div className="rounded-xl border border-border bg-secondary/40 p-4 text-sm">
                <div className="mb-1 font-medium text-muted-foreground">Instructions sent to the agent</div>
                <p className="break-words whitespace-pre-wrap">{selected.prompt || "None yet."}</p>
              </div>
              <div className="mt-4 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
                {ready ? (
                  <div className="flex items-center gap-2 rounded-xl border border-green/40 bg-green/10 px-4 py-2.5 text-green"><CheckCircle2 className="h-5 w-5" /> Workflow is ready to use!</div>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-orange/40 bg-orange/10 px-4 py-2.5 text-sm text-orange"><AlertCircle className="h-5 w-5 shrink-0" /> {notReadyReason}</div>
                )}
                <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:gap-3">
                  <GhostButton className="flex-1 py-2.5 sm:flex-none" onClick={() => { setEditing(selected); setFormOpen(true); }}><Pencil className="h-4 w-4" /> Edit</GhostButton>
                  <GhostButton className="flex-1 py-2.5 sm:flex-none" label="Delete workflow" onClick={() => setDeleting(selected)}><Trash2 className="h-4 w-4" /></GhostButton>
                  {selected.status !== "Active" && <GhostButton className="flex-1 py-2.5 sm:flex-none" onClick={() => setStatus.mutate({ id: selected.id, status: "Active" })}><Rocket className="h-4 w-4" /> Deploy</GhostButton>}
                </div>
              </div>
              {lastResult && lastResult.flowId === selected.id && (
                <div className={cn("mt-4 rounded-xl border p-4 text-sm", lastResult.ok ? "border-border bg-secondary/50" : "border-orange/40 bg-orange/10 text-orange")}>
                  <div className="mb-1 flex items-center justify-between font-medium"><span>{lastResult.ok ? "Latest result" : "Run failed"}</span><Link to="/tasks" className="text-cyan hover:underline">Open in Tasks</Link></div>
                  <p className="max-h-72 overflow-y-auto whitespace-pre-wrap">{lastResult.text}</p>
                </div>
              )}
            </Panel>
          )}
        </div>
      )}
      <Modal open={formOpen} onOpenChange={setFormOpen} title={editing ? "Edit workflow" : "Create workflow"} description="A workflow sends the same instructions to an agent every time you run it.">
        {formOpen && <WorkflowForm key={editing?.id ?? "new"} ws={ws} agents={agents} flow={editing} close={() => setFormOpen(false)} onCreated={setSelectedId} />}
      </Modal>
      <ConfirmDialog open={deleting !== null} onOpenChange={(o) => { if (!o) setDeleting(null); }} title={`Delete "${deleting?.name ?? ""}"?`} description="The workflow is removed for everyone in this workspace. Results of past runs stay in Tasks." confirmLabel="Delete workflow"
        onConfirm={() => { if (deleting) remove.mutate(deleting.id); setDeleting(null); }} />
    </div>
  );
}

function WorkflowForm({ ws, agents, flow, close, onCreated }: { ws: string; agents: Agent[]; flow: Workflow | null; close: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState(flow?.name ?? "");
  const [description, setDescription] = useState(flow?.description ?? "");
  const [agentId, setAgentId] = useState(flow?.agent_id ?? agents[0]?.id ?? "");
  const [prompt, setPrompt] = useState(flow?.prompt ?? "");

  const save = useAction(
    async () => {
      const values = { name: name.trim(), description: description.trim(), agent_id: agentId || null, prompt: prompt.trim() };
      if (flow) {
        check(await supabase.from("workflows").update(values).eq("id", flow.id));
        return flow.id;
      }
      const { data, error } = await supabase.from("workflows").insert({ ...values, workspace_id: ws }).select("id").single();
      if (error) throw new Error(error.message);
      return data.id;
    },
    { invalidate: ["workflows", "activity"], success: flow ? "Workflow updated." : "Workflow created.", onDone: (id) => { onCreated(id); close(); } },
  );

  if (agents.length === 0) {
    return <div className="space-y-4 text-sm"><p>A workflow needs an agent to do the work. Create one first.</p><Link to="/agents" className="inline-flex rounded-xl bg-gradient-primary px-5 py-2.5 font-semibold shadow-glow">Go to Agents</Link></div>;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate(undefined);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Name"><input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Weekly report" className={fieldClass} /></Field>
      <Field label="Short description"><input maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What this workflow produces" className={fieldClass} /></Field>
      <Field label="Agent"><select required value={agentId} onChange={(e) => setAgentId(e.target.value)} className={fieldClass}>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}{a.status === "Active" ? "" : ` (${a.status})`}</option>)}</select></Field>
      <Field label="Instructions for each run"><textarea required rows={5} maxLength={8000} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Write a short weekly status update for the team covering…" className={fieldClass} /></Field>
      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <GhostButton onClick={close}>Cancel</GhostButton>
        <PrimaryButton type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : flow ? "Save changes" : "Create workflow"}</PrimaryButton>
      </div>
    </form>
  );
}
