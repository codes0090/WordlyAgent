import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { KeyRound, BarChart3, CheckCircle2, Lock, Copy, AlertCircle, Plus, Code2, Trash2, Zap, BookOpen, Bot, Webhook, ArrowRight, History, Ban, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import img from "../../../image-originals/hero_key.webp";
import { PageHero, StatCard, Panel, CountChart, Legend, GhostButton, PrimaryButton, Status, EmptyState, Field, fieldClass } from "@/components/app/kit";
import { ConfirmDialog, Modal } from "@/components/app/dialogs";
import { PageError, PageNotFound, PagePending } from "@/components/app/page-states";
import { supabase } from "@/integrations/supabase/client";
import { agentsQuery, apiKeysQuery, check, tasksQuery, useAction, useSession, type ApiKey } from "@/lib/data";
import { countPerDay, formatDate, timeAgo } from "@/lib/domain";
import { workspaceId } from "@/lib/loaders";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/api-keys")({
  head: () => seo("API Keys", "Manage your API keys to integrate WorldyAgent with your applications."),
  loader: async ({ context: { queryClient } }) => {
    const ws = await workspaceId(queryClient);
    await Promise.all([queryClient.ensureQueryData(agentsQuery(ws)), queryClient.ensureQueryData(tasksQuery(ws))]);
  },
  component: ApiKeys,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  pendingComponent: PagePending,
});

function copy(text: string, what: string) {
  void navigator.clipboard.writeText(text).then(() => toast.success(`${what} copied.`), () => toast.error("Couldn't copy. Select the text and copy it manually."));
}

function ApiKeys() {
  const session = useSession();
  const ws = session.workspace.id;
  const { data: keys } = useSuspenseQuery(apiKeysQuery(ws, session.isAdmin));
  const { data: agents } = useSuspenseQuery(agentsQuery(ws));
  const { data: tasks } = useSuspenseQuery(tasksQuery(ws));
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState<{ name: string; key: string } | null>(null);
  const [docs, setDocs] = useState(false);
  const [confirm, setConfirm] = useState<{ key: ApiKey; action: "revoke" | "delete" } | null>(null);

  const apiTasks = tasks.filter((t) => t.source === "api");
  const today = countPerDay(apiTasks, 1)[0] ?? 0;
  const perDay = countPerDay(apiTasks, 30);

  const create = useAction(
    async (keyName: string) => {
      const { data, error } = await supabase.rpc("create_api_key", { p_workspace_id: ws, p_name: keyName });
      if (error) throw new Error(error.message);
      const row = data[0];
      if (!row) throw new Error("The key could not be created.");
      return { name: keyName, key: row.key };
    },
    { invalidate: ["api-keys"], success: "API key created.", onDone: (k) => { setFresh(k); setCreating(false); setName(""); } },
  );
  const revoke = useAction(async (id: string) => check(await supabase.rpc("revoke_api_key", { p_id: id })), { invalidate: ["api-keys"], success: "Key revoked. It stops working immediately." });
  const remove = useAction(async (id: string) => check(await supabase.rpc("delete_api_key", { p_id: id })), { invalidate: ["api-keys"], success: "Key deleted." });

  function submit(event: FormEvent) {
    event.preventDefault();
    create.mutate(name.trim());
  }

  if (!session.isAdmin) {
    return (
      <div className="w-full min-w-0 space-y-6">
        <PageHero icon={KeyRound} crumb="API Keys" title="API Keys" subtitle="Manage your API keys to integrate WorldyAgent with your applications." image={img} />
        <EmptyState icon={ShieldAlert} title="Only owners and admins can manage API keys" text="Ask the workspace owner to make you an admin, or to create a key for you." />
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-6">
      <PageHero icon={KeyRound} crumb="API Keys" title="API Keys" subtitle="Manage your API keys to integrate WorldyAgent with your applications." image={img} />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={KeyRound} tone="violet" value={String(keys.length)} label="Total Keys" />
        <StatCard icon={CheckCircle2} tone="green" value={String(keys.filter((k) => k.status === "Active").length)} label="Active Keys" />
        <StatCard icon={BarChart3} tone="blue" value={String(today)} label="Requests Today" spark={perDay.slice(-10)} />
        <StatCard icon={Webhook} tone="violet" value={String(perDay.reduce((a, b) => a + b, 0))} label="Requests, 30 Days" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
        <Panel title={fresh ? "Your New API Key" : "Your API Key"} icon={Lock} right={fresh ? <Status s="Active" /> : undefined}>
          {fresh ? (
            <>
              <div className="flex min-w-0 flex-wrap gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-secondary/60 px-4 py-3 font-mono text-sm">
                  <span data-testid="new-api-key" className="min-w-0 flex-1 break-all">{fresh.key}</span>
                </div>
                <PrimaryButton onClick={() => copy(fresh.key, "API key")}><Copy className="h-4 w-4" /> Copy</PrimaryButton>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">Name: {fresh.name}</p>
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-orange/30 bg-orange/10 px-4 py-3 text-sm text-orange"><AlertCircle className="h-4 w-4 shrink-0" /> Copy it now. For your security it is shown only once and cannot be recovered.</div>
            </>
          ) : (
            <>
              <p className="text-sm text-foreground/80">Create a key to run your agents from your own apps and scripts. A key is shown once when you create it; we store only a fingerprint.</p>
              <PrimaryButton className="mt-4" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Create New Key</PrimaryButton>
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-orange/30 bg-orange/10 px-4 py-3 text-sm text-orange"><AlertCircle className="h-4 w-4 shrink-0" /> Keep your API key secure. Do not share it publicly.</div>
            </>
          )}
        </Panel>
        <Panel title="Usage Overview" icon={Webhook} right={<span className="text-sm text-muted-foreground">Last 30 days</span>}>
          <div className="mb-2 flex justify-end"><Legend items={[{ name: "Requests", tone: "violet" }]} /></div>
          <CountChart height={170} days={30} series={[{ name: "Requests", tone: "violet", data: perDay }]} />
        </Panel>
      </div>
      <div className="grid gap-5 xl:grid-cols-[2fr_1fr]">
        <Panel title="Your API Keys" icon={History} right={<PrimaryButton className="py-2 text-sm" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Create New Key</PrimaryButton>}>
          {keys.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">No keys yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-left text-muted-foreground"><tr>{["Name", "Key", "Status", "Created", "Last used", "Actions"].map((h) => <th key={h} className="pb-3 font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-border">
                  {keys.map((k) => (
                    <tr key={k.id}>
                      <td className="py-3"><span className="flex items-center gap-3"><Code2 className="h-5 w-5 text-violet" />{k.name}</span></td>
                      <td className="font-mono">{k.key_prefix}••••••••</td>
                      <td><Status s={k.status} /></td><td>{formatDate(k.created_at)}</td><td>{k.last_used_at ? timeAgo(k.last_used_at) : "Never"}</td>
                      <td><span className="flex gap-3 text-muted-foreground">
                        {k.status === "Active" && <button type="button" aria-label={`Revoke ${k.name}`} title="Revoke" onClick={() => setConfirm({ key: k, action: "revoke" })}><Ban className="h-4 w-4" /></button>}
                        <button type="button" aria-label={`Delete ${k.name}`} title="Delete" onClick={() => setConfirm({ key: k, action: "delete" })}><Trash2 className="h-4 w-4 text-destructive" /></button>
                      </span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title="Quick Actions" icon={Zap}>
          <div className="space-y-3">
            <button type="button" onClick={() => setDocs(true)} className="flex w-full items-center gap-4 rounded-xl border border-border bg-secondary/50 px-4 py-3 text-left transition hover:bg-accent"><BookOpen className="h-5 w-5 text-blue" /><span className="flex-1">View API Documentation</span><ArrowRight className="h-4 w-4" /></button>
            <Link to="/agents" className="flex w-full items-center gap-4 rounded-xl border border-border bg-secondary/50 px-4 py-3 text-left transition hover:bg-accent"><Bot className="h-5 w-5 text-blue" /><span className="flex-1">Manage Agents</span><ArrowRight className="h-4 w-4" /></Link>
            <Link to="/tasks" className="flex w-full items-center gap-4 rounded-xl border border-border bg-secondary/50 px-4 py-3 text-left transition hover:bg-accent"><History className="h-5 w-5 text-blue" /><span className="flex-1">See API Task Results</span><ArrowRight className="h-4 w-4" /></Link>
          </div>
        </Panel>
      </div>
      <Modal open={creating} onOpenChange={setCreating} title="Create API key" description="Name the key after where you'll use it, so you can revoke the right one later.">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Key name"><input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Production" className={fieldClass} /></Field>
          <div className="flex flex-wrap justify-end gap-3"><GhostButton onClick={() => setCreating(false)}>Cancel</GhostButton><PrimaryButton type="submit" disabled={create.isPending}>{create.isPending ? "Creating…" : "Create key"}</PrimaryButton></div>
        </form>
      </Modal>
      <Modal wide open={docs} onOpenChange={setDocs} title="API documentation" description="Run any active agent from your own code. Each call creates a task you can also see on the Tasks page.">
        {docs && <ApiDocs agents={agents.filter((a) => a.status === "Active").map((a) => ({ id: a.id, name: a.name }))} />}
      </Modal>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => { if (!o) setConfirm(null); }}
        title={confirm?.action === "revoke" ? `Revoke "${confirm.key.name}"?` : `Delete "${confirm?.key.name ?? ""}"?`}
        description={confirm?.action === "revoke" ? "Anything using this key stops working immediately. This cannot be undone." : "The key is removed and anything using it stops working immediately."}
        confirmLabel={confirm?.action === "revoke" ? "Revoke key" : "Delete key"}
        onConfirm={() => { if (confirm) (confirm.action === "revoke" ? revoke : remove).mutate(confirm.key.id); setConfirm(null); }}
      />
    </div>
  );
}

function ApiDocs({ agents }: { agents: { id: string; name: string }[] }) {
  const [agentId, setAgentId] = useState(agents[0]?.id ?? "");
  const url = `${window.location.origin}/api/public/v1/tasks`;
  const sample = `curl -X POST ${url} \\\n  -H "Authorization: Bearer YOUR_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{"agent_id": "${agentId || "AGENT_ID"}", "title": "Welcome email", "input": "Write a welcome email for new customers."}'`;
  return (
    <div className="space-y-4 text-sm">
      {agents.length === 0 ? <p className="text-orange">You have no active agents yet. Create one to get an agent ID.</p> : (
        <Field label="Agent"><select value={agentId} onChange={(e) => setAgentId(e.target.value)} className={fieldClass}>{agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
      )}
      <div><span className="font-medium">POST</span> <code className="break-all text-cyan">{url}</code></div>
      <pre className="overflow-x-auto rounded-xl border border-border bg-secondary/50 p-4 text-xs">{sample}</pre>
      <GhostButton onClick={() => copy(sample, "Example")}><Copy className="h-4 w-4" /> Copy example</GhostButton>
      <p className="text-muted-foreground">The reply is JSON: <code>{`{ "id", "status", "result", "error" }`}</code>. Status is <code>Completed</code> or <code>Failed</code>. Calls count towards your plan's monthly task limit.</p>
    </div>
  );
}
