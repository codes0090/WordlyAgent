import type { SupabaseClient } from "@supabase/supabase-js";
import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import type { Database } from "@/integrations/supabase/types";

type Db = SupabaseClient<Database>;

export type TaskRunResult =
  | { ok: true; id: string; status: "Completed" | "Failed"; result: string | null; error: string | null }
  | { ok: false; message: string };

type Reply = { status: "Completed"; result: string } | { status: "Failed"; error: string };

async function generateAgentReply(agent: { name: string; instructions: string }, input: string): Promise<Reply> {
  if (!process.env["LOVABLE_API_KEY"]) {
    return { status: "Failed", error: "AI service is not configured. Set LOVABLE_API_KEY in the deployment environment." };
  }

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
      if (error.httpStatus === 401 || error.httpStatus === 403) return { status: "Failed", error: "The AI service rejected its credentials. Check LOVABLE_API_KEY and model access in the deployment environment." };
      if (error.httpStatus === 404) return { status: "Failed", error: "The configured AI model is unavailable. Check model access for this workspace." };
      if (error.httpStatus >= 500) return { status: "Failed", error: "The AI service is temporarily unavailable. Run the task again shortly." };
    }
    return { status: "Failed", error: "The agent could not finish this task. Check the server logs for the run error, then retry." };
  }
}

/** Runs one Scheduled or Failed task with its agent. `db` decides whose permissions apply. */
export async function executeTask(db: Db, taskId: string): Promise<TaskRunResult> {
  const { data: task, error: taskError } = await db.from("tasks").select("id, title, input, status, agent_id, started_at").eq("id", taskId).maybeSingle();
  if (taskError) {
    console.error("[tasks] could not load task", taskError);
    return { ok: false, message: "Could not load this task. Refresh the page and try again." };
  }
  if (!task) return { ok: false, message: "Task not found." };
  // A run that never reported back (for example the server stopped) may be retried after ten minutes.
  const staleBefore = new Date(Date.now() - 10 * 60_000).toISOString();
  if (task.status === "Running" && (task.started_at ?? "") > staleBefore) return { ok: false, message: "This task is already running." };
  if (task.status === "Completed") return { ok: false, message: "This task has already completed." };
  if (!task.agent_id) return { ok: false, message: "This task's agent was deleted. Create a new task with another agent." };

  const { data: agent, error: agentError } = await db.from("agents").select("name, instructions, status").eq("id", task.agent_id).maybeSingle();
  if (agentError) {
    console.error("[tasks] could not load task agent", agentError);
    return { ok: false, message: "Could not load this task's agent. Refresh the page and try again." };
  }
  if (!agent) return { ok: false, message: "This task's agent was deleted. Create a new task with another agent." };
  if (agent.status !== "Active") return { ok: false, message: `"${agent.name}" is ${agent.status.toLowerCase()}. Activate the agent to run its tasks.` };

  // Claim the task so two callers cannot run it at once.
  const { data: claimed, error: claimError } = await db
    .from("tasks")
    .update({ status: "Running", started_at: new Date().toISOString(), completed_at: null, error: null, result: null })
    .eq("id", taskId)
    .or(`status.in.(Scheduled,Failed),and(status.eq.Running,started_at.lt.${staleBefore})`)
    .select("id");
  if (claimError) {
    console.error("[tasks] could not claim task", claimError);
    return { ok: false, message: "Could not start this task. Refresh the page and try again." };
  }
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
