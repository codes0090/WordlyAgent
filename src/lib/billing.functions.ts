import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

async function requireWorkspaceOwner(
  supabase: SupabaseClient<Database>,
  workspaceId: string,
  userId: string,
) {
  const { data, error } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Could not verify workspace billing permissions.");
  if (data?.role !== "owner") throw new Error("Only the workspace owner can manage billing.");
}

export const createProCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ workspaceId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await requireWorkspaceOwner(context.supabase, data.workspaceId, context.userId);
    const { data: workspace, error } = await context.supabase
      .from("workspaces")
      .select("plan")
      .eq("id", data.workspaceId)
      .maybeSingle();
    if (error || !workspace) throw new Error("Workspace not found.");
    if (workspace.plan === "pro") throw new Error("This workspace is already on the Pro plan.");
    const { data: proPlan, error: planError } = await context.supabase
      .from("plans")
      .select("price_cents")
      .eq("id", "pro")
      .maybeSingle();
    if (planError || !proPlan || proPlan.price_cents <= 0) throw new Error("The Pro plan is not available for checkout.");

    const { createStripeCheckout } = await import("./stripe.server");
    return createStripeCheckout(data.workspaceId, proPlan.price_cents);
  });

export const createBillingPortal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ workspaceId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    await requireWorkspaceOwner(context.supabase, data.workspaceId, context.userId);
    const { createStripePortal } = await import("./stripe.server");
    return createStripePortal(data.workspaceId);
  });
