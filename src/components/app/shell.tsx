import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Home, Bot, Workflow, ListChecks, Store, KeyRound, CreditCard, Users, BarChart3, Settings,
  Search, Bell, Crown, ArrowRight, Menu, X, LogOut,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { tasksQuery, useSession } from "@/lib/data";
import { friendlyError, parseTheme } from "@/lib/domain";
import { applyTheme } from "@/lib/theme";
import { UserAvatar } from "./avatar";
import { Logo, LogoImage } from "./logo";

const nav = [
  { to: "/", label: "Dashboard", icon: Home },
  { to: "/agents", label: "Agents", icon: Bot },
  { to: "/workflows", label: "Workflows", icon: Workflow },
  { to: "/tasks", label: "Tasks", icon: ListChecks },
  { to: "/marketplace", label: "Marketplace", icon: Store },
  { to: "/api-keys", label: "API Keys", icon: KeyRound },
  { to: "/billing", label: "Billing", icon: CreditCard },
  { to: "/team", label: "Team", icon: Users },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

const roleLabel = { owner: "Owner", admin: "Admin", member: "Member" } as const;

export function AppShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const session = useSession();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { data: tasks } = useQuery(tasksQuery(session.workspace.id));
  const waiting = tasks?.filter((t) => t.status === "Scheduled" || t.status === "Running").length ?? 0;
  const name = session.profile.full_name || session.email;
  const accent = session.profile.accent;
  const accentStyle = accent === "violet" ? undefined : ({ "--violet": `var(--${accent})` } as CSSProperties);

  // The saved appearance follows the account onto every device.
  const theme = parseTheme(session.profile.theme);
  useEffect(() => applyTheme(theme), [theme]);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  async function switchWorkspace(id: string) {
    const { error } = await supabase.from("profiles").update({ current_workspace_id: id }).eq("id", session.userId);
    if (error) {
      toast.error(friendlyError(error));
      return;
    }
    await queryClient.invalidateQueries();
    await router.invalidate();
  }

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    const q = search.trim();
    void navigate({ to: "/agents", search: q ? { q } : {} });
  }

  return (
    <div className="flex min-h-screen w-full min-w-0 overflow-x-clip" style={accentStyle}>
      {open && <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-50 h-dvh w-72 max-w-[calc(100vw-2rem)] shrink-0 flex-col overscroll-contain overflow-y-auto border-r border-sidebar-border bg-sidebar px-5 py-6 transition-transform lg:sticky lg:top-0 lg:flex lg:translate-x-0 lg:bg-sidebar/80 ${open ? "flex translate-x-0" : "hidden -translate-x-full lg:flex"}`}>
        <div className="flex items-start justify-between">
          <Logo className="h-11" />
          <button aria-label="Close menu" onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-full bg-secondary/70 lg:hidden"><X className="h-5 w-5" /></button>
        </div>
        {session.workspaces.length > 1 ? (
          <label className="mt-5 block text-xs text-muted-foreground">
            Workspace
            <select
              aria-label="Workspace"
              value={session.workspace.id}
              onChange={(e) => void switchWorkspace(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-secondary/60 px-3 py-2 text-sm text-foreground outline-hidden"
            >
              {session.workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
        ) : (
          <div className="mt-5 truncate text-xs text-muted-foreground" title={session.workspace.name}>{session.workspace.name}</div>
        )}
        <nav className="mt-5 flex flex-1 flex-col gap-1">
          {nav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              onClick={() => setOpen(false)}
              activeOptions={{ exact: true, includeSearch: false }}
              className="flex items-center gap-4 rounded-xl px-4 py-2.5 text-[15px] text-sidebar-foreground/90 transition hover:bg-sidebar-accent"
              activeProps={{ className: "!bg-gradient-primary font-semibold !text-primary-foreground shadow-glow" }}
            >
              <n.icon className="h-5 w-5" />
              <span className="flex-1">{n.label}</span>
              {n.to === "/tasks" && waiting > 0 && (
                <span className="grid h-6 min-w-6 place-items-center rounded-full bg-violet px-1.5 text-xs font-semibold text-primary-foreground" aria-label={`${waiting} tasks waiting`}>{waiting}</span>
              )}
            </Link>
          ))}
        </nav>
        {session.workspace.plan === "free" && (
          <div className="mt-4 rounded-2xl border border-cyan/40 bg-linear-to-br from-violet/40 via-blue/25 to-cyan/30 p-5">
            <Crown className="h-6 w-6 text-orange" />
            <div className="mt-2 text-lg font-semibold">Upgrade to Pro</div>
            <p className="mt-1 text-sm text-foreground/80">Unlock advanced features and higher limits.</p>
            <Link to="/billing" onClick={() => setOpen(false)} className="mt-3 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-glow">
              Upgrade Plan <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
        <div className="mt-4 flex items-center gap-3 border-t border-sidebar-border pt-4">
          <UserAvatar name={name} path={session.profile.avatar_path} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{name}</div>
            <div className="text-sm text-muted-foreground">{roleLabel[session.workspace.role]}</div>
          </div>
          <button type="button" onClick={() => void signOut()} aria-label="Log out" className="text-muted-foreground hover:text-foreground"><LogOut className="h-4 w-4" /></button>
        </div>
      </aside>
      <div className="min-w-0 flex-1 px-4 py-4 sm:px-6 sm:py-5 lg:px-8">
        <div className="mb-3 flex items-center justify-between lg:hidden">
          <button aria-label="Open menu" onClick={() => setOpen(true)} className="grid h-11 w-11 place-items-center rounded-full bg-secondary/70"><Menu className="h-5 w-5" /></button>
          <LogoImage className="h-8" />
          <span className="w-11" />
        </div>
        <header className="flex items-center gap-3 sm:gap-4">
          <form onSubmit={submitSearch} role="search" className="flex h-12 min-w-0 max-w-2xl flex-1 items-center gap-3 rounded-2xl border border-border bg-secondary/60 px-4">
            <Search className="h-5 w-5 text-muted-foreground" />
            <input aria-label="Search agents" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search agents..." className="min-w-0 flex-1 bg-transparent text-sm outline-hidden placeholder:text-muted-foreground" />
          </form>
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            {path !== "/" && (
              <Link to="/" aria-label="Recent activity" className="relative grid h-11 w-11 place-items-center rounded-full bg-secondary/70">
                <Bell className="h-5 w-5" />
              </Link>
            )}
            <Link to="/settings" aria-label="Account settings" className="hidden sm:block"><UserAvatar name={name} path={session.profile.avatar_path} /></Link>
          </div>
        </header>
        <main className="mt-4 min-w-0">{children}</main>
      </div>
    </div>
  );
}
