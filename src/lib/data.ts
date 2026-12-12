// Browser-side reads through the signed-in user's session; database access rules decide what comes back.
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { friendlyError } from "./domain";

export type Agent = Tables<"agents">;
export type Workflow = Tables<"workflows">;
export type Task = Tables<"tasks">;
export type Plan = Tables<"plans">;
export type MarketplaceAgent = Tables<"marketplace_agents">;
export type Activity = Tables<"activity">;
export type Role = "owner" | "admin" | "member";
export type ApiKey = Pick<Tables<"api_keys">, "id" | "name" | "key_prefix" | "status" | "created_at" | "last_used_at">;
export type Invite = Pick<Tables<"workspace_invites">, "id" | "email" | "role" | "token" | "created_at">;
export type Member = { user_id: string; role: Role; created_at: string; full_name: string; email: string; avatar_path: string | null };

export const INVITE_STORAGE_KEY = "worldyagent.invite";

function unwrap<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  if (res.data === null) throw new Error("No data returned.");
  return res.data;
}

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  staleTime: 60_000,
  queryFn: async () => {
    const { data } = await supabase.auth.getUser();
    const user = data.user;
    if (!user) throw new Error("You are signed out.");
    const [profileRes, memberRes] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase.from("workspace_members").select("role, workspaces(id, name, plan, owner_id, created_at)").eq("user_id", user.id),
    ]);
    const profile = unwrap(profileRes);
    const workspaces = unwrap(memberRes).flatMap((m) => (m.workspaces ? [{ ...m.workspaces, role: m.role as Role }] : []));
    const workspace = workspaces.find((w) => w.id === profile.current_workspace_id) ?? workspaces[0];
    if (!workspace) throw new Error("Your account has no workspace yet. Sign out and back in, or contact the workspace owner.");
    return { userId: user.id, email: user.email ?? profile.email, profile, workspaces, workspace, isAdmin: workspace.role !== "member", isOwner: workspace.role === "owner" };
  },
});

export function useSession() {
  return useSuspenseQuery(sessionQuery).data;
}

/** A private, temporary link to a profile photo; only its owner can get one. */
export const avatarQuery = (path: string | null) =>
  queryOptions({
    queryKey: ["avatar", path],
    staleTime: 50 * 60_000,
    queryFn: async (): Promise<string | null> => {
      if (!path) return null;
      const { data, error } = await supabase.storage.from("avatars").createSignedUrl(path, 3600);
      return error ? null : data.signedUrl;
    },
  });

export const plansQuery = queryOptions({
  queryKey: ["plans"],
  staleTime: 5 * 60_000,
  queryFn: async () => unwrap(await supabase.from("plans").select("*").order("sort")),
});

export const marketplaceQuery = queryOptions({
  queryKey: ["marketplace"],
  staleTime: 5 * 60_000,
  queryFn: async () => unwrap(await supabase.from("marketplace_agents").select("*").order("sort")),
});

export const agentsQuery = (ws: string) =>
  queryOptions({
    queryKey: ["agents", ws],
    queryFn: async () => unwrap(await supabase.from("agents").select("*").eq("workspace_id", ws).order("created_at", { ascending: false })),
  });

export const workflowsQuery = (ws: string) =>
  queryOptions({
    queryKey: ["workflows", ws],
    queryFn: async () => unwrap(await supabase.from("workflows").select("*").eq("workspace_id", ws).order("created_at", { ascending: false })),
  });

/** The newest 1000 tasks: enough for every list and chart in the app. */
export const tasksQuery = (ws: string) =>
  queryOptions({
    queryKey: ["tasks", ws],
    queryFn: async () => unwrap(await supabase.from("tasks").select("*").eq("workspace_id", ws).order("created_at", { ascending: false }).limit(1000)),
  });

export const activityQuery = (ws: string) =>
  queryOptions({
    queryKey: ["activity", ws],
    queryFn: async () => unwrap(await supabase.from("activity").select("*").eq("workspace_id", ws).order("created_at", { ascending: false }).limit(20)),
  });

export const membersQuery = (ws: string) =>
  queryOptions({
    queryKey: ["members", ws],
    queryFn: async (): Promise<Member[]> => {
      const rows = unwrap(await supabase.from("workspace_members").select("user_id, role, created_at, profiles(full_name, email, avatar_path)").eq("workspace_id", ws).order("created_at"));
      return rows.map((r) => ({ user_id: r.user_id, role: r.role as Role, created_at: r.created_at, full_name: r.profiles?.full_name ?? "", email: r.profiles?.email ?? "", avatar_path: r.profiles?.avatar_path ?? null }));
    },
  });

export const invitesQuery = (ws: string, enabled: boolean) =>
  queryOptions({
    queryKey: ["invites", ws, enabled],
    queryFn: async (): Promise<Invite[]> =>
      enabled ? unwrap(await supabase.from("workspace_invites").select("id, email, role, token, created_at").eq("workspace_id", ws).is("accepted_at", null).order("created_at", { ascending: false })) : [],
  });

export const apiKeysQuery = (ws: string, enabled: boolean) =>
  queryOptions({
    queryKey: ["api-keys", ws, enabled],
    queryFn: async (): Promise<ApiKey[]> =>
      enabled ? unwrap(await supabase.from("api_keys").select("id, name, key_prefix, status, created_at, last_used_at").eq("workspace_id", ws).order("created_at", { ascending: false })) : [],
  });

/** A write with consistent feedback: refreshes the named lists, toasts success and a readable error. */
export function useAction<TArg, TResult = unknown>(
  fn: (arg: TArg) => Promise<TResult>,
  opts: { invalidate: string[]; success?: string | ((result: TResult) => string | undefined); onDone?: (result: TResult) => void },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result) => {
      await Promise.all(opts.invalidate.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      const message = typeof opts.success === "function" ? opts.success(result) : opts.success;
      if (message) toast.success(message);
      opts.onDone?.(result);
    },
    onError: (error) => {
      toast.error(friendlyError(error));
    },
  });
}

/** Throws when a database write reports an error, so useAction can show it. */
export function check(res: { error: { message: string } | null }) {
  if (res.error) throw new Error(res.error.message);
}

export function inviteLink(token: string) {
  return `${window.location.origin}/auth?invite=${token}`;
}
