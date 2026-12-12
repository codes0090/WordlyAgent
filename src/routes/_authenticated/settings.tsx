import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { User, Shield, Palette, Mail, CalendarDays, Lock, Monitor, Sun, Moon, AlertTriangle, Trash2, Camera, Building2 } from "lucide-react";
import { toast } from "sonner";
import img from "../../../image-originals/hero_gear.webp";
import { PageHero, Panel, GhostButton, PrimaryButton, Field, fieldClass } from "@/components/app/kit";
import { Modal } from "@/components/app/dialogs";
import { UserAvatar } from "@/components/app/avatar";
import { PageError, PageNotFound, PagePending } from "@/components/app/page-states";
import { supabase } from "@/integrations/supabase/client";
import { deleteAccount } from "@/lib/account.functions";
import { check, sessionQuery, useAction, useSession } from "@/lib/data";
import { formatDate, friendlyError, parseTheme, type Theme } from "@/lib/domain";
import { toAvatarBlob } from "@/lib/image";
import { applyTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => seo("Settings", "Manage your WorldyAgent account and preferences."),
  component: SettingsPage,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  pendingComponent: PagePending,
});

const nav = [
  { l: "Account Settings", i: User, id: "account" }, { l: "Workspace", i: Building2, id: "workspace" }, { l: "Security & Privacy", i: Shield, id: "security" },
  { l: "Appearance", i: Palette, id: "appearance" }, { l: "Danger Zone", i: AlertTriangle, id: "danger" },
];
const accents = ["violet", "blue", "cyan", "green", "orange", "pink"] as const;
const roleLabel = { owner: "Owner", admin: "Admin", member: "Member" } as const;
const SESSION = ["session"];
const themes: { id: Theme; l: string; i: typeof Sun }[] = [{ id: "light", l: "Light", i: Sun }, { id: "dark", l: "Dark", i: Moon }, { id: "system", l: "System", i: Monitor }];
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

function SettingsPage() {
  const session = useSession();
  const { profile } = session;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const removeAccount = useServerFn(deleteAccount);
  const [tab, setTab] = useState("account");
  const [editingName, setEditingName] = useState(false);
  const [name, setName] = useState(profile.full_name);
  const [wsName, setWsName] = useState(session.workspace.name);
  const [pwOpen, setPwOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [dangerOpen, setDangerOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const saveProfile = useAction(
    async (patch: { full_name?: string; accent?: string; theme?: Theme }) =>
      check(await supabase.from("profiles").update(patch).eq("id", session.userId)),
    { invalidate: [...SESSION, "members"], success: "Saved." },
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const theme = parseTheme(profile.theme);
  const displayName = profile.full_name || session.email;
  const avatars = supabase.storage.from("avatars");
  // The photo is stored with the account, so it is still there after signing out and back in.
  const uploadPhoto = useAction(
    async (file: File) => {
      if (!file.type.startsWith("image/")) throw new Error("Choose a picture file (JPG, PNG or WebP).");
      if (file.size > MAX_PHOTO_BYTES) throw new Error("This picture is too large. Choose one under 10 MB.");
      const blob = await toAvatarBlob(file);
      const path = `${session.userId}/${crypto.randomUUID()}.${blob.type === "image/webp" ? "webp" : "png"}`;
      check(await avatars.upload(path, blob, { contentType: blob.type }));
      check(await supabase.from("profiles").update({ avatar_path: path }).eq("id", session.userId));
      if (profile.avatar_path) await avatars.remove([profile.avatar_path]);
    },
    { invalidate: SESSION, success: "Photo updated." },
  );
  const removePhoto = useAction(
    async () => {
      check(await supabase.from("profiles").update({ avatar_path: null }).eq("id", session.userId));
      if (profile.avatar_path) await avatars.remove([profile.avatar_path]);
    },
    { invalidate: SESSION, success: "Photo removed." },
  );
  const saveWorkspace = useAction(async (value: string) => check(await supabase.from("workspaces").update({ name: value }).eq("id", session.workspace.id)), { invalidate: SESSION, success: "Workspace renamed." });

  function go(id: string) {
    setTab(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setSavingPw(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSavingPw(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Password changed.");
    setPassword("");
    setPwOpen(false);
  }

  async function signOutEverywhere() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut({ scope: "global" });
    await navigate({ to: "/auth", replace: true });
  }

  async function confirmDelete(event: FormEvent) {
    event.preventDefault();
    setDeleting(true);
    try {
      const result = await removeAccount({ data: { confirm: "DELETE" } });
      if (!result.ok) { toast.error(result.message); return; }
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut({ scope: "local" });
      toast.success("Your account was deleted.");
      await navigate({ to: "/auth", replace: true });
    } catch (error) {
      toast.error(friendlyError(error));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="w-full min-w-0 space-y-6">
      <PageHero title="Settings" subtitle="Manage your WorldyAgent account and preferences." image={img} />
      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[240px_minmax(0,1fr)_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="panel grid h-fit min-w-0 grid-cols-2 gap-1 p-3 sm:grid-cols-3 xl:row-span-3 xl:grid-cols-1">
          {nav.map((n) => (
            <button key={n.id} type="button" onClick={() => go(n.id)} className={cn("flex min-h-11 min-w-0 w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm transition sm:gap-3 sm:px-4", tab === n.id ? "bg-gradient-primary shadow-glow" : "hover:bg-accent")}>
              <n.i className="h-5 w-5 shrink-0" /> <span className="min-w-0 break-words">{n.l}</span>
            </button>
          ))}
        </nav>
        <div id="account" className="min-w-0 scroll-mt-24">
          <Panel title="Account Settings" icon={User} right={!editingName ? <GhostButton onClick={() => { setName(profile.full_name); setEditingName(true); }}>Edit Profile</GhostButton> : undefined}>
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-5">
              <div className="flex shrink-0 flex-col items-center gap-2">
                <div className="relative">
                  <UserAvatar name={displayName} path={profile.avatar_path} className="h-24 w-24 text-3xl shadow-glow" />
                  <button type="button" aria-label="Change photo" disabled={uploadPhoto.isPending} onClick={() => fileInput.current?.click()} className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full border border-border bg-card shadow-glow transition hover:bg-accent disabled:opacity-60"><Camera className="h-4 w-4" /></button>
                  <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Profile photo file" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) uploadPhoto.mutate(file); }} />
                </div>
                {uploadPhoto.isPending ? <span className="text-xs text-muted-foreground">Uploading…</span> : profile.avatar_path ? <button type="button" disabled={removePhoto.isPending} onClick={() => removePhoto.mutate(undefined)} className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">Remove photo</button> : null}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                {editingName ? (
                  <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); saveProfile.mutate({ full_name: name.trim() }, { onSuccess: () => setEditingName(false) }); }}>
                    <input required maxLength={80} aria-label="Full name" value={name} onChange={(e) => setName(e.target.value)} className={fieldClass} />
                    <PrimaryButton type="submit" disabled={saveProfile.isPending} className="py-2 text-sm">Save</PrimaryButton>
                    <GhostButton onClick={() => setEditingName(false)}>Cancel</GhostButton>
                  </form>
                ) : <div className="truncate text-xl font-bold">{profile.full_name || "Add your name"}</div>}
                <span className="rounded-md bg-violet/25 px-2 py-0.5 text-xs">{roleLabel[session.workspace.role]}</span>
                <div className="flex items-center gap-2"><Mail className="h-4 w-4 shrink-0" /> <span className="truncate">{session.email}</span></div>
                <div className="flex items-center gap-2"><CalendarDays className="h-4 w-4" /> Member since {formatDate(profile.created_at)}</div>
              </div>
            </div>
          </Panel>
        </div>
        <div id="workspace" className="min-w-0 scroll-mt-24">
          <Panel title="Workspace" icon={Building2} iconTone="cyan">
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); saveWorkspace.mutate(wsName.trim()); }}>
              <Field label="Workspace name" {...(session.isAdmin ? {} : { hint: "Only the owner and admins can rename the workspace." })}>
                <input required maxLength={80} disabled={!session.isAdmin} value={wsName} onChange={(e) => setWsName(e.target.value)} className={fieldClass} />
              </Field>
              {session.isAdmin && <PrimaryButton type="submit" disabled={saveWorkspace.isPending || wsName.trim() === session.workspace.name} className="py-2 text-sm">Save name</PrimaryButton>}
            </form>
          </Panel>
        </div>
        <div id="security" className="min-w-0 scroll-mt-24">
          <Panel title="Security Settings" icon={Shield} iconTone="cyan">
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap items-center gap-3"><Lock className="h-5 w-5 text-violet" /><span className="min-w-0 flex-1">Password</span><GhostButton onClick={() => setPwOpen(true)}>Change</GhostButton></div>
              <div className="flex flex-wrap items-center gap-3"><Monitor className="h-5 w-5 text-violet" /><span className="min-w-0 flex-1">Login Sessions</span><GhostButton onClick={() => void signOutEverywhere()}>Sign out everywhere</GhostButton></div>
            </div>
          </Panel>
        </div>
        <div id="appearance" className="min-w-0 scroll-mt-24">
          <Panel title="Appearance" icon={Palette} iconTone="cyan">
            <div className="flex flex-wrap gap-5">
              <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:gap-3">{themes.map((t) => (
                <button key={t.id} type="button" aria-pressed={theme === t.id} onClick={() => { applyTheme(t.id); saveProfile.mutate({ theme: t.id }); }} className={cn("flex min-w-0 flex-col items-center gap-2 rounded-xl border p-2 text-sm transition sm:w-20 sm:p-3", theme === t.id ? "border-violet bg-violet/20" : "border-border bg-secondary/50 hover:bg-accent")}><t.i className="h-6 w-6" />{t.l}</button>
              ))}</div>
              <div><div className="mb-2 text-sm">Accent Color</div><div className="grid grid-cols-3 gap-2">{accents.map((c) => <button key={c} type="button" aria-label={`Accent ${c}`} aria-pressed={profile.accent === c} onClick={() => saveProfile.mutate({ accent: c })} className={cn("h-7 w-7 rounded-full", profile.accent === c && "ring-3 ring-foreground/70")} style={{ background: c === "violet" ? "oklch(0.62 0.25 295)" : `var(--${c})` }} />)}</div></div>
            </div>
          </Panel>
        </div>
        <div id="danger" className="min-w-0 scroll-mt-24">
          <Panel title="Danger Zone" icon={AlertTriangle} iconTone="orange">
            <div className="flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1"><div className="font-medium text-destructive">Delete Account</div><div className="text-xs text-muted-foreground">Permanently delete your account and all data.</div></div>
              <button type="button" onClick={() => { setConfirmText(""); setDangerOpen(true); }} className="flex items-center justify-center gap-2 rounded-xl bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground"><Trash2 className="h-4 w-4" /> Delete Account</button>
            </div>
          </Panel>
        </div>
      </div>
      <Modal open={pwOpen} onOpenChange={setPwOpen} title="Change password" description="Choose a new password of at least 8 characters.">
        <form onSubmit={changePassword} className="space-y-4">
          <Field label="New password"><input required type="password" minLength={8} maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={fieldClass} /></Field>
          <div className="flex flex-wrap justify-end gap-3"><GhostButton onClick={() => setPwOpen(false)}>Cancel</GhostButton><PrimaryButton type="submit" disabled={savingPw}>{savingPw ? "Saving…" : "Change password"}</PrimaryButton></div>
        </form>
      </Modal>
      <Modal open={dangerOpen} onOpenChange={setDangerOpen} title="Delete your account?" description="This permanently deletes your account and every workspace you own, including their agents, workflows, tasks and API keys. It cannot be undone.">
        <form onSubmit={confirmDelete} className="space-y-4">
          <Field label='Type DELETE to confirm'><input required value={confirmText} onChange={(e) => setConfirmText(e.target.value)} className={fieldClass} /></Field>
          <div className="flex flex-wrap justify-end gap-3"><GhostButton onClick={() => setDangerOpen(false)}>Cancel</GhostButton><button type="submit" disabled={confirmText !== "DELETE" || deleting} className="rounded-xl bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground disabled:opacity-50">{deleting ? "Deleting…" : "Delete my account"}</button></div>
        </form>
      </Modal>
    </div>
  );
}
