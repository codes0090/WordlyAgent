import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { parseBearerKey, sha256Hex } from "@/lib/domain";

const Body = z.object({
  agent_id: z.string().uuid(),
  title: z.string().trim().min(1).max(160).default("API task"),
  input: z.string().trim().min(1).max(8000),
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

// Public API: run one of the workspace's agents. The caller is verified by a workspace API key.
export const Route = createFileRoute("/api/public/v1/tasks")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = parseBearerKey(request.headers.get("authorization"));
        if (!key) return json(401, { error: "Missing or malformed API key. Send it as: Authorization: Bearer wa_live_..." });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { executeTask } = await import("@/lib/tasks.server");

        const { data: apiKey } = await supabaseAdmin
          .from("api_keys")
          .select("id, workspace_id, status")
          .eq("key_hash", await sha256Hex(key))
          .maybeSingle();
        if (!apiKey || apiKey.status !== "Active") return json(401, { error: "Invalid or revoked API key." });

        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return json(400, { error: "Body must be JSON." });
        }
        const parsed = Body.safeParse(raw);
        if (!parsed.success) return json(400, { error: "Invalid body. Expected { agent_id, input, title? }." });

        const { data: agent } = await supabaseAdmin
          .from("agents")
          .select("id, status")
          .eq("id", parsed.data.agent_id)
          .eq("workspace_id", apiKey.workspace_id)
          .maybeSingle();
        if (!agent) return json(404, { error: "Agent not found in this workspace." });
        if (agent.status !== "Active") return json(409, { error: "This agent is not active." });

        const { data: task, error: insertError } = await supabaseAdmin
          .from("tasks")
          .insert({ workspace_id: apiKey.workspace_id, agent_id: agent.id, title: parsed.data.title, input: parsed.data.input, source: "api" })
          .select("id")
          .single();
        if (insertError || !task) {
          if (insertError?.message.startsWith("PLAN_LIMIT:")) return json(402, { error: insertError.message.replace(/^PLAN_LIMIT:\s*/, "") });
          console.error("[api] task insert failed", insertError);
          return json(500, { error: "Could not create the task." });
        }
        await supabaseAdmin.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", apiKey.id);

        const run = await executeTask(supabaseAdmin, task.id);
        if (!run.ok) return json(409, { id: task.id, error: run.message });
        return json(200, { id: run.id, status: run.status, result: run.result, error: run.error });
      },
    },
  },
});
