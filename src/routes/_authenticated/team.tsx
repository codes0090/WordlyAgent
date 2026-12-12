import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Users, Crown, User, CalendarDays, Search, MoreHorizontal, Send, Mail, ShieldCheck, Bot, Workflow, CreditCard, KeyRound, Copy, X, UserMinus, ShieldPlus, LogOut } from "lucide-react";
import { toast } from "sonner";
import img from "../../../image-originals/hero_team.webp";
import { PageHero, StatCard, Panel, PrimaryButton, Status, fieldClass } from "@/components/app/kit";
import { ConfirmDialog } from "@/components/app/dialogs";
import { PageError, PageNotFound, PagePending } from "@/components/app/page-states";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/app/avatar";
import { supabase } from "@/integrations/supabase/client";
import { check, inviteLink, invitesQuery, membersQuery, sessionQuery, useAction, useSession, type Member } from "@/lib/data";
import { formatDate } from "@/lib/domain";
import { workspaceId } from "@/lib/loaders";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/team")({
  head: () => seo("Your Team", "Manage your team members, roles and permissions."),
  loader: async ({ context: { queryClient } }) => {
    const ws = await workspaceId(queryClient);
    await queryClient.ensureQueryData(membersQuery(ws));
  },
  component: Team,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  pendingComponent: PagePending,
});

const roleLabel = { owner: "Owner", admin: "Admin", member: "Member" } as const;
const roleStyle: Record<string, string> = { owner: "bg-violet/20 text-violet", admin: "bg-blue/20 text-blue", member: "bg-secondary text-foreground/80" };
const avatarTones = ["bg-violet", "bg-blue", "bg-green", "bg-orange", "bg-cyan", "bg-pink"];

function copyLink(token: string) {
  void navigator.clipboard.writeText(inviteLink(token)).then(() => toast.success("Invite link copied. Send it to your teammate."), () => toast.error("Couldn't copy the link."));
}

function Team() {
  const session = useSession();
  const ws = session.workspace.id;
  const { data: members } = useSuspenseQuery(membersQuery(ws));
  const { data: invites } = useSuspenseQuery(invitesQuery(ws, session.isAdmin));
  const [q, setQ] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const [lastLink, setLastLink] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);

  const list = members.filter((m) => (m.full_name + m.email).toLowerCase().includes(q.toLowerCase()));
  const thisMonth = members.filter((m) => new Date(m.created_at).getTime() > Date.now() - 30 * 86_400_000).length;

  const invite = useAction(
    async () => {
      const { data, error } = await supabase.rpc("invite_member", { p_workspace_id: ws, p_email: email.trim(), p_role: role });
      if (error) throw new Error(error.message);
      const { error: emailError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: inviteLink(data), shouldCreateUser: true },
      });
      return { token: data, emailSent: !emailError, emailError: emailError?.message };
    },
    {
      invalidate: ["invites"],
      success: (result) => result.emailSent ? "Invite email sent." : undefined,
      onDone: (result) => {
        setLastLink(inviteLink(result.token));
        setEmail("");
        if (!result.emailSent) toast.error(`Invite created, but the email could not be sent: ${result.emailError ?? "Copy the invite link and send it manually."}`);
      },
    },
  );
  const cancel = useAction(async (id: string) => check(await supabase.rpc("cancel_invite", { p_id: id })), { invalidate: ["invites"], success: "Invite cancelled." });
  const setMemberRole = useAction(async (v: { id: string; role: string }) => check(await supabase.rpc("set_member_role", { p_workspace_id: ws, p_user_id: v.id, p_role: v.role })), { invalidate: ["members"], success: "Role updated." });
  const remove = useAction(async (id: string) => check(await supabase.rpc("remove_member", { p_workspace_id: ws, p_user_id: id })), { invalidate: ["members", "session"], success: "Member removed." });

  function submit(event: FormEvent) {
    event.preventDefault();
    setLastLink(null);
    invite.mutate(undefined);
  }

  const canRemove = (m: Member) => m.role !== "owner" && (m.user_id === session.userId || session.isOwner || (session.workspace.role === "admin" && m.role === "member"));

  return (
    <div className="w-full min-w-0 space-y-6">
      <PageHero icon={Users} crumb="Team" title="Your Team" subtitle="Manage your team members, roles and permissions." image={img} />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Users} tone="violet" layout="label-first" value={String(members.length)} label="Total Members" />
        <StatCard icon={Crown} tone="green" layout="label-first" value={String(members.filter((m) => m.role !== "member").length)} label="Owner & Admins" />
        <StatCard icon={User} tone="blue" layout="label-first" value={String(members.filter((m) => m.role === "member").length)} label="Members" />
        <StatCard icon={CalendarDays} tone="violet" layout="label-first" value={String(thisMonth)} label="Joined, Last 30 Days" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Team Members" icon={Users} right={<label className="flex w-full min-w-0 items-center gap-2 rounded-xl border border-border bg-secondary/60 px-3 py-2 sm:w-auto"><Search className="h-4 w-4 shrink-0" /><input aria-label="Search members" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members..." className="w-full min-w-0 bg-transparent text-sm outline-hidden sm:w-36" /></label>}>
          <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[600px] text-sm">
            <thead className="text-left text-muted-foreground"><tr>{["Member", "Role", "Status", "Joined", "Actions"].map((h) => <th key={h} className="pb-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-border">
              {list.map((m, i) => (
                <tr key={m.user_id}>
                  <td className="py-3"><span className="flex items-center gap-3"><UserAvatar name={m.full_name || m.email} path={m.avatar_path} className={cn("h-10 w-10", !m.avatar_path && avatarTones[i % avatarTones.length])} /><span><div className="font-medium">{m.full_name || m.email}{m.user_id === session.userId && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}</div><div className="text-xs text-muted-foreground">{m.email}</div></span></span></td>
                  <td><span className={cn("rounded-full px-3 py-1 text-xs font-medium", roleStyle[m.role])}>{roleLabel[m.role]}</span></td>
                  <td><Status s="Active" /></td><td>{formatDate(m.created_at)}</td>
                  <td>
                    {(canRemove(m) || (session.isOwner && m.role !== "owner")) ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger aria-label={`Actions for ${m.full_name || m.email}`} className="rounded-lg border border-border p-1.5"><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {session.isOwner && m.role === "member" && <DropdownMenuItem onSelect={() => setMemberRole.mutate({ id: m.user_id, role: "admin" })}><ShieldPlus className="h-4 w-4" /> Make admin</DropdownMenuItem>}
                          {session.isOwner && m.role === "admin" && <DropdownMenuItem onSelect={() => setMemberRole.mutate({ id: m.user_id, role: "member" })}><User className="h-4 w-4" /> Make member</DropdownMenuItem>}
                          {canRemove(m) && <DropdownMenuItem className="text-destructive" onSelect={() => setRemoving(m)}>{m.user_id === session.userId ? <><LogOut className="h-4 w-4" /> Leave workspace</> : <><UserMinus className="h-4 w-4" /> Remove</>}</DropdownMenuItem>}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : <span className="text-muted-foreground">—</span>}
                  </td>
                </tr>
              ))}
              {invites.map((v) => (
                <tr key={v.id}>
                  <td className="py-3"><span className="flex items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-muted font-bold"><Mail className="h-4 w-4" /></span><span><div className="font-medium">{v.email}</div><div className="text-xs text-muted-foreground">Invited</div></span></span></td>
                  <td><span className={cn("rounded-full px-3 py-1 text-xs font-medium", roleStyle[v.role])}>{v.role === "admin" ? "Admin" : "Member"}</span></td>
                  <td><Status s="Pending" /></td><td>{formatDate(v.created_at)}</td>
                  <td><span className="flex gap-2">
                    <button type="button" aria-label={`Copy invite link for ${v.email}`} title="Copy invite link" onClick={() => copyLink(v.token)} className="rounded-lg border border-border p-1.5"><Copy className="h-4 w-4" /></button>
                    <button type="button" aria-label={`Cancel invite for ${v.email}`} title="Cancel invite" onClick={() => cancel.mutate(v.id)} className="rounded-lg border border-border p-1.5"><X className="h-4 w-4" /></button>
                  </span></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div className="space-y-3 md:hidden">
            {list.map((m, i) => (
              <div key={m.user_id} className="min-w-0 rounded-xl border border-border bg-secondary/30 p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <UserAvatar name={m.full_name || m.email} path={m.avatar_path} className={cn("h-10 w-10 shrink-0", !m.avatar_path && avatarTones[i % avatarTones.length])} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{m.full_name || m.email}{m.user_id === session.userId && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}</div>
                    <div className="break-all text-xs text-muted-foreground">{m.email}</div>
                  </div>
                  {(canRemove(m) || (session.isOwner && m.role !== "owner")) && (
                    <DropdownMenu>
                      <DropdownMenuTrigger aria-label={`Actions for ${m.full_name || m.email}`} className="shrink-0 rounded-lg border border-border p-1.5"><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {session.isOwner && m.role === "member" && <DropdownMenuItem onSelect={() => setMemberRole.mutate({ id: m.user_id, role: "admin" })}><ShieldPlus className="h-4 w-4" /> Make admin</DropdownMenuItem>}
                        {session.isOwner && m.role === "admin" && <DropdownMenuItem onSelect={() => setMemberRole.mutate({ id: m.user_id, role: "member" })}><User className="h-4 w-4" /> Make member</DropdownMenuItem>}
                        {canRemove(m) && <DropdownMenuItem className="text-destructive" onSelect={() => setRemoving(m)}>{m.user_id === session.userId ? <><LogOut className="h-4 w-4" /> Leave workspace</> : <><UserMinus className="h-4 w-4" /> Remove</>}</DropdownMenuItem>}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className={cn("rounded-full px-3 py-1 text-xs font-medium", roleStyle[m.role])}>{roleLabel[m.role]}</span>
                  <Status s="Active" />
                  <span className="text-xs text-muted-foreground">Joined {formatDate(m.created_at)}</span>
                </div>
              </div>
            ))}
            {invites.map((v) => (
              <div key={v.id} className="min-w-0 rounded-xl border border-border bg-secondary/30 p-3">
                <div className="break-all text-sm font-medium">{v.email}</div>
                <div className="mt-1 text-xs text-muted-foreground">Invited {formatDate(v.created_at)}</div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className={cn("rounded-full px-3 py-1 text-xs font-medium", roleStyle[v.role])}>{v.role === "admin" ? "Admin" : "Member"}</span>
                  <Status s="Pending" />
                  <span className="ml-auto flex shrink-0 gap-2">
                    <button type="button" aria-label={`Copy invite link for ${v.email}`} title="Copy invite link" onClick={() => copyLink(v.token)} className="rounded-lg border border-border p-1.5"><Copy className="h-4 w-4" /></button>
                    <button type="button" aria-label={`Cancel invite for ${v.email}`} title="Cancel invite" onClick={() => cancel.mutate(v.id)} className="rounded-lg border border-border p-1.5"><X className="h-4 w-4" /></button>
                  </span>
                </div>
              </div>
            ))}
            {list.length === 0 && invites.length === 0 && <p className="py-4 text-sm text-muted-foreground">No members match your search.</p>}
          </div>
        </Panel>
        <div className="space-y-5">
          <Panel title="Invite New Member" icon={Send}>
            {session.isAdmin ? (
              <form onSubmit={submit}>
                <p className="-mt-2 mb-4 text-sm text-muted-foreground">Enter their email and we'll send a sign-in link that accepts the private workspace invite. Only that email address can use it.</p>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <input required type="email" maxLength={255} aria-label="Email address to invite" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter email address..." className={cn(fieldClass, "min-w-0 flex-1")} />
                  <select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)} className={cn(fieldClass, "w-full sm:w-auto")}>
                    <option value="member">Member</option>
                    {session.isOwner && <option value="admin">Admin</option>}
                  </select>
                </div>
                <PrimaryButton type="submit" disabled={invite.isPending} className="mt-4 w-full"><Mail className="h-4 w-4" /> {invite.isPending ? "Creating…" : "Create Invite"}</PrimaryButton>
                {lastLink && (
                  <div className="mt-4 rounded-xl border border-green/40 bg-green/10 p-3 text-sm">
                    <div className="mb-2 font-medium text-green">Invite link ready as a backup</div>
                    <div className="flex items-center gap-2"><code data-testid="invite-link" className="min-w-0 flex-1 truncate text-xs">{lastLink}</code><button type="button" onClick={() => void navigator.clipboard.writeText(lastLink).then(() => toast.success("Invite link copied."))} className="rounded-lg border border-border p-1.5" aria-label="Copy invite link"><Copy className="h-4 w-4" /></button></div>
                  </div>
                )}
              </form>
            ) : (
              <p className="text-sm text-muted-foreground">Only the owner and admins can invite new members.</p>
            )}
          </Panel>
          <Panel title="Permissions Overview" icon={ShieldCheck}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[{ l: "Agents", a: "Everyone", i: Bot }, { l: "Workflows", a: "Everyone", i: Workflow }, { l: "API Keys", a: "Admins", i: KeyRound }, { l: "Billing", a: "Owner", i: CreditCard }].map((p) => (
                <div key={p.l} className="rounded-xl border border-border bg-secondary/50 p-3 text-center"><p.i className="mx-auto h-6 w-6 text-green" /><div className="mt-1 text-sm font-medium">{p.l}</div><div className="text-xs text-muted-foreground">{p.a}</div></div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
      <ConfirmDialog open={removing !== null} onOpenChange={(o) => { if (!o) setRemoving(null); }}
        title={removing?.user_id === session.userId ? "Leave this workspace?" : `Remove ${removing?.full_name || removing?.email || ""}?`}
        description={removing?.user_id === session.userId ? "You lose access to everything in this workspace until someone invites you again." : "They lose access to this workspace immediately."}
        confirmLabel={removing?.user_id === session.userId ? "Leave" : "Remove"} onConfirm={() => { if (removing) remove.mutate(removing.user_id); setRemoving(null); }} />
    </div>
  );
}
