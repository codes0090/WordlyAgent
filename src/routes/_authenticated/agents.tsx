import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Bot, Play, Pause, CheckCircle2, Plus, Search, ArrowUpDown, Timer, CalendarDays, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import robot from "../../../image-originals/hero_robot.webp";
import { PageHero, PrimaryButton, Chip, Toggle, Status, IconTile, GhostButton, EmptyState, type Tone } from "@/components/app/kit";
import { AgentDialog } from "@/components/app/agent-dialog";
import { ConfirmDialog } from "@/components/app/dialogs";
import { PageError, PageNotFound, PagePending } from "@/components/app/page-states";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { agentsQuery, check, tasksQuery, useAction, useSession, type Agent } from "@/lib/data";
import { formatRate, successRate, timeAgo } from "@/lib/domain";
import { iconFor, toneFor } from "@/lib/icons";
import { workspaceId } from "@/lib/loaders";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/agents")({
  validateSearch: (s: Record<string, unknown>): { q?: string } => {
    const q = s["q"];
    return typeof q === "string" && q.trim() ? { q: q.slice(0, 80) } : {};
  },
  head: () => seo("Agents", "Create, manage and deploy powerful AI agents to automate your work."),
  loader: async ({ context: { queryClient } }) => {
    const ws = await workspaceId(queryClient);
    await Promise.all([queryClient.ensureQueryData(agentsQuery(ws)), queryClient.ensureQueryData(tasksQuery(ws))]);
  },
  component: Agents,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  pendingComponent: PagePending,
});

const filters = ["All", "Active", "Paused", "Draft"] as const;
const border: Record<Tone, string> = { violet: "border-violet/60", blue: "border-blue/40", green: "border-green/40", cyan: "border-cyan/40", orange: "border-orange/40", pink: "border-pink/40" };

function Agents() {
  const ws = useSession().workspace.id;
  const { q = "" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data: agents } = useSuspenseQuery(agentsQuery(ws));
  const { data: tasks } = useSuspenseQuery(tasksQuery(ws));
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const [byName, setByName] = useState(false);
  const [editing, setEditing] = useState<Agent | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<Agent | null>(null);

  const setStatus = useAction(async (v: { id: string; status: string }) => check(await supabase.from("agents").update({ status: v.status }).eq("id", v.id)), { invalidate: ["agents"] });
  const remove = useAction(async (id: string) => check(await supabase.from("agents").delete().eq("id", id)), { invalidate: ["agents", "tasks", "workflows"], success: "Agent deleted." });

  const count = (s: string) => agents.filter((a) => a.status === s).length;
  const shown = agents
    .filter((a) => (filter === "All" || a.status === filter) && a.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (byName ? a.name.localeCompare(b.name) : 0));

  const openCreate = () => { setEditing(null); setDialogOpen(true); };

  return (
    <div className="w-full min-w-0 space-y-6">
      <PageHero title="Agents" subtitle="Create, manage and deploy powerful AI agents to automate your work." image={robot} />
      <div className="flex flex-wrap items-center gap-5">
        <div className="panel grid w-full flex-1 grid-cols-2 gap-4 p-5 md:grid-cols-4">
          {[
            { i: Bot, t: "violet" as const, v: agents.length, l: "Total Agents" },
            { i: Play, t: "green" as const, v: count("Active"), l: "Active" },
            { i: Pause, t: "blue" as const, v: count("Paused"), l: "Paused" },
            { i: CheckCircle2, t: "violet" as const, v: count("Draft"), l: "Draft" },
          ].map((s) => (
            <div key={s.l} className="flex items-center gap-4">
              <IconTile icon={s.i} tone={s.t} />
              <div><div className="text-2xl font-bold">{s.v}</div><div className="text-sm text-muted-foreground">{s.l}</div></div>
            </div>
          ))}
        </div>
        <PrimaryButton className="w-full px-8 py-3 text-base sm:w-auto sm:py-4 sm:text-lg" onClick={openCreate}><Plus className="h-5 w-5" /> Create Agent</PrimaryButton>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex h-11 w-full max-w-md items-center gap-3 rounded-xl border border-border bg-secondary/60 px-4">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input aria-label="Filter agents by name" value={q} onChange={(e) => void navigate({ to: ".", search: e.target.value ? { q: e.target.value } : {}, replace: true })} placeholder="Search agents..." className="w-full min-w-0 flex-1 bg-transparent text-sm outline-hidden" />
        </label>
        {filters.map((f) => <Chip key={f} active={filter === f} onClick={() => setFilter(f)}>{f}</Chip>)}
        <div className="ml-auto">
          <GhostButton onClick={() => setByName((v) => !v)}><ArrowUpDown className="h-4 w-4" /> Sort: {byName ? "Name" : "Newest"}</GhostButton>
        </div>
      </div>
      {agents.length === 0 ? (
        <EmptyState icon={Bot} title="No agents yet" text="Create your first agent, or add a ready-made one from the Marketplace." action={<PrimaryButton onClick={openCreate}><Plus className="h-4 w-4" /> Create Agent</PrimaryButton>} />
      ) : shown.length === 0 ? (
        <EmptyState icon={Search} title="No agents match" text="Try a different search or filter." />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((a) => {
            const tone = toneFor(a.tone);
            const mine = tasks.filter((t) => t.agent_id === a.id);
            return (
              <div key={a.id} className={cn("panel border", border[tone])}>
                <div className="flex gap-4 p-5">
                  <IconTile icon={iconFor(a.icon)} tone={tone} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{a.name}</h3><Status s={a.status} /></div>
                    <p className="mt-1 text-sm text-muted-foreground">{a.description || "No description"}</p>
                  </div>
                  <Toggle label={`${a.name} active`} on={a.status === "Active"} disabled={setStatus.isPending} onChange={(v) => setStatus.mutate({ id: a.id, status: v ? "Active" : "Paused" })} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border px-5 py-3 text-sm">
                  <span className="flex items-center gap-2"><Play className="h-4 w-4 text-green" /><span><b>{mine.length}</b><br /><span className="text-xs text-muted-foreground">Runs</span></span></span>
                  <span className="flex items-center gap-2"><Timer className="h-4 w-4 text-green" /><span><b>{formatRate(successRate(mine))}</b><br /><span className="text-xs text-muted-foreground">Success</span></span></span>
                  <span className="flex items-center gap-2"><CalendarDays className="h-4 w-4" />{timeAgo(a.updated_at)}</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger aria-label={`Actions for ${a.name}`} className="rounded-lg p-1 hover:bg-accent"><MoreHorizontal className="h-5 w-5" /></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => { setEditing(a); setDialogOpen(true); }}><Pencil className="h-4 w-4" /> Edit</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setDeleting(a)} className="text-destructive"><Trash2 className="h-4 w-4" /> Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="text-sm text-muted-foreground">Showing {shown.length} of {agents.length} agents</div>
      <AgentDialog open={dialogOpen} onOpenChange={setDialogOpen} workspaceId={ws} agent={editing} />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => { if (!o) setDeleting(null); }}
        title={`Delete "${deleting?.name ?? ""}"?`}
        description="The agent is removed for everyone in this workspace. Its past tasks stay, but can no longer be run."
        confirmLabel="Delete agent"
        onConfirm={() => { if (deleting) remove.mutate(deleting.id); setDeleting(null); }}
      />
    </div>
  );
}
