import type { SupabaseClient } from "@supabase/supabase-js";
import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import type { Database } from "@/integrations/supabase/types";

type Db = SupabaseClient<Database>;

export type TaskRunResult =
  | { ok: true; id: string; status: "Completed" | "Failed"; result: string | null; error: string | null }
  | { ok: false; message: string };

type Reply = { status: "Completed"; result: string } | { status: "Failed"; error: string };

async function generateAgentReply(agent: { name: string; instructions: string }, input: string): Promise<Reply> {
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions: `You are "${agent.name}", an AI agent working inside a WorldyAgent workspace.\n\n${agent.instructions || "Be helpful, accurate and concise."}\n\nComplete the task you are given and reply with the finished result only, formatted as plain text.`,
      input,
    });
    let text = "";
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
    }
    text = text.trim();
    if (!text) return { status: "Failed", error: "The agent returned an empty answer. Run the task again." };
    return { status: "Completed", result: text };
  } catch (error) {
    console.error("[tasks] agent run failed", error);
    if (error instanceof GatewayError) {
      if (error.httpStatus === 402) return { status: "Failed", error: "AI usage credits have run out. Add credits, then run the task again." };
      if (error.httpStatus === 429) return { status: "Failed", error: "The AI service is busy right now. Run the task again in a minute." };
    }
    return { status: "Failed", error: "The agent could not finish this task. Run it again." };
  }
}

/** Runs one Scheduled or Failed task with its agent. `db` decides whose permissions apply. */
export async function executeTask(db: Db, taskId: string): Promise<TaskRunResult> {
  const { data: task } = await db.from("tasks").select("id, title, input, status, agent_id, started_at").eq("id", taskId).maybeSingle();
  if (!task) return { ok: false, message: "Task not found." };
  // A run that never reported back (for example the server stopped) may be retried after ten minutes.
  const staleBefore = new Date(Date.now() - 10 * 60_000).toISOString();
  if (task.status === "Running" && (task.started_at ?? "") > staleBefore) return { ok: false, message: "This task is already running." };
  if (task.status === "Completed") return { ok: false, message: "This task has already completed." };
  if (!task.agent_id) return { ok: false, message: "This task's agent was deleted. Create a new task with another agent." };

  const { data: agent } = await db.from("agents").select("name, instructions, status").eq("id", task.agent_id).maybeSingle();
  if (!agent) return { ok: false, message: "This task's agent was deleted. Create a new task with another agent." };
  if (agent.status !== "Active") return { ok: false, message: `"${agent.name}" is ${agent.status.toLowerCase()}. Activate the agent to run its tasks.` };

  // Claim the task so two callers cannot run it at once.
  const { data: claimed } = await db
    .from("tasks")
    .update({ status: "Running", started_at: new Date().toISOString(), completed_at: null, error: null, result: null })
    .eq("id", taskId)
    .or(`status.in.(Scheduled,Failed),and(status.eq.Running,started_at.lt.${staleBefore})`)
    .select("id");
  if (!claimed || claimed.length === 0) return { ok: false, message: "This task is already running." };

  const reply = await generateAgentReply(agent, task.input ? `Task: ${task.title}\n\n${task.input}` : `Task: ${task.title}`);
  const patch =
    reply.status === "Completed"
      ? { status: "Completed", result: reply.result, error: null, completed_at: new Date().toISOString() }
      : { status: "Failed", result: null, error: reply.error, completed_at: new Date().toISOString() };
  const { error: saveError } = await db.from("tasks").update(patch).eq("id", taskId);
  if (saveError) {
    console.error("[tasks] could not save the result", saveError);
    return { ok: false, message: "The task ran but its result could not be saved." };
  }
  return { ok: true, id: taskId, status: reply.status, result: patch.result, error: patch.error };
}
