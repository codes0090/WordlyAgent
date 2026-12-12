import { useState, type FormEvent } from "react";
import { Modal } from "./dialogs";
import { Field, GhostButton, PrimaryButton, fieldClass } from "./kit";
import { supabase } from "@/integrations/supabase/client";
import { check, useAction, type Agent } from "@/lib/data";
import { agentIconNames, tones } from "@/lib/icons";

/** Create (agent = null) or edit an agent. */
export function AgentDialog({ open, onOpenChange, workspaceId, agent }: { open: boolean; onOpenChange: (open: boolean) => void; workspaceId: string; agent: Agent | null }) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={agent ? "Edit agent" : "Create agent"} description="Tell the agent who it is and how it should work. It follows these instructions on every task.">
      {open && <AgentForm key={agent?.id ?? "new"} workspaceId={workspaceId} agent={agent} close={() => onOpenChange(false)} />}
    </Modal>
  );
}

function AgentForm({ workspaceId, agent, close }: { workspaceId: string; agent: Agent | null; close: () => void }) {
  const [name, setName] = useState(agent?.name ?? "");
  const [description, setDescription] = useState(agent?.description ?? "");
  const [instructions, setInstructions] = useState(agent?.instructions ?? "");
  const [icon, setIcon] = useState(agent?.icon ?? "Bot");
  const [tone, setTone] = useState(agent?.tone ?? "violet");
  const [status, setStatus] = useState(agent?.status ?? "Active");

  const save = useAction(
    async () => {
      const values = { name: name.trim(), description: description.trim(), instructions: instructions.trim(), icon, tone, status };
      if (agent) check(await supabase.from("agents").update(values).eq("id", agent.id));
      else check(await supabase.from("agents").insert({ ...values, workspace_id: workspaceId }));
    },
    { invalidate: ["agents", "activity"], success: agent ? "Agent updated." : "Agent created.", onDone: close },
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate(undefined);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Name"><input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Customer Support Agent" className={fieldClass} /></Field>
      <Field label="Short description"><input maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What this agent is for" className={fieldClass} /></Field>
      <Field label="Instructions" hint="Example: You answer customer questions about our product in a friendly tone and keep replies short.">
        <textarea required rows={5} maxLength={8000} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="How should this agent behave?" className={fieldClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Icon"><select value={icon} onChange={(e) => setIcon(e.target.value)} className={fieldClass}>{agentIconNames.map((n) => <option key={n}>{n}</option>)}</select></Field>
        <Field label="Colour"><select value={tone} onChange={(e) => setTone(e.target.value)} className={fieldClass}>{tones.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Status"><select value={status} onChange={(e) => setStatus(e.target.value)} className={fieldClass}>{["Active", "Paused", "Draft"].map((s) => <option key={s}>{s}</option>)}</select></Field>
      </div>
      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <GhostButton onClick={close}>Cancel</GhostButton>
        <PrimaryButton type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : agent ? "Save changes" : "Create agent"}</PrimaryButton>
      </div>
    </form>
  );
}
