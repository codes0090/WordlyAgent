import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Db = SupabaseClient<Database>;

export type TaskRunResult =
  | { ok: true; id: string; status: "Completed" | "Failed"; result: string | null; error: string | null }
  | { ok: false; message: string };

type Reply = { status: "Completed"; result: string } | { status: "Failed"; error: string };

async function generateAgentReply(agent: { name: string; instructions: string }, input: string): Promise<Reply> {
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) {
    return { status: "Failed", error: "AI service is not configured. Set GEMINI_API_KEY in the deployment environment." };
  }
  const model = process.env["GEMINI_MODEL"] || "gemini-3.8-flash";
  const system = `You are "${agent.name}", an AI agent working inside a WorldyAgent workspace.\n\n${agent.instructions || "Be helpful, accurate and concise."}\n\nComplete the task you are given and reply with the finished result only, formatted as plain text.`;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: input }] }],
      }),
    });

    if (!response.ok) {
      console.error("[tasks] Gemini request failed", response.status, await response.text());
      if (response.status === 429) return { status: "Failed", error: "The AI request limit was reached. Run the task again later." };
      if ([400, 401, 403].includes(response.status)) return { status: "Failed", error: "The AI service rejected the request. Check GEMINI_API_KEY and the server logs." };
      if (response.status === 404) return { status: "Failed", error: "The configured AI model is unavailable. Check GEMINI_MODEL." };
      return { status: "Failed", error: "The AI service is temporarily unavailable. Run the task again shortly." };
    }

    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .filter((part) => !part.thought)
      .map((part) => part.text ?? "")
      .join("")
      .trim();
    if (!text) return { status: "Failed", error: "The agent returned an empty answer. Run the task again." };
    return { status: "Completed", result: text };
  } catch (error) {
    console.error("[tasks] agent run failed", error);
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
