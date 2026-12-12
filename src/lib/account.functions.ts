import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Permanently deletes the caller's account and every workspace they own. */
export const deleteAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ confirm: z.literal("DELETE") }).parse(d))
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: wsError } = await supabaseAdmin.from("workspaces").delete().eq("owner_id", context.userId);
    if (wsError) {
      console.error("[account] workspace cleanup failed", wsError);
      return { ok: false as const, message: "Your account could not be deleted. Please try again." };
    }
    const { error } = await supabaseAdmin.auth.admin.deleteUser(context.userId);
    if (error) {
      console.error("[account] user delete failed", error);
      return { ok: false as const, message: "Your account could not be deleted. Please try again." };
    }
    return { ok: true as const };
  });
