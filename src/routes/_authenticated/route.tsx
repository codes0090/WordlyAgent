import { createFileRoute, Outlet, redirect, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app/shell";
import { INVITE_STORAGE_KEY, sessionQuery } from "@/lib/data";
import { friendlyError } from "@/lib/domain";

// The sign-in gate for every page in this folder. Client-only: the session lives in the browser.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });

    const token = sessionStorage.getItem(INVITE_STORAGE_KEY);
    if (token) {
      sessionStorage.removeItem(INVITE_STORAGE_KEY);
      const { error } = await supabase.rpc("accept_invite", { p_token: token });
      if (error) toast.error(friendlyError(error));
      else toast.success("You joined the workspace.");
      await context.queryClient.invalidateQueries();
    }
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(sessionQuery),
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
  pendingComponent: () => <div className="grid min-h-screen place-items-center text-muted-foreground">Loading your workspace…</div>,
  errorComponent: GateError,
});

function GateError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="panel max-w-md p-6 text-center">
        <h1 className="text-xl font-semibold">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">{friendlyError(error)}</p>
        <div className="mt-5 flex justify-center gap-3">
          <button className="rounded-xl bg-gradient-primary px-4 py-2 text-sm font-semibold" onClick={() => { void router.invalidate(); reset(); }}>Try again</button>
          <button className="rounded-xl border border-border px-4 py-2 text-sm" onClick={() => void supabase.auth.signOut()}>Sign out</button>
        </div>
      </div>
    </div>
  );
}
