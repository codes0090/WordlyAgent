import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { LogoImage } from "@/components/app/logo";
import { supabase } from "@/integrations/supabase/client";
import { seo } from "@/lib/seo";

// Reached from the password-reset email; the link signs the visitor in so they can choose a new password.
export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [...seo("Choose a new password", "Set a new password for your WorldyAgent account.").meta, { name: "robots", content: "noindex" }] }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(error.message.includes("session") ? "This reset link has expired. Request a new one from the sign-in page." : error.message);
      return;
    }
    toast.success("Password updated.");
    await navigate({ to: "/", replace: true });
  }

  return (
    <div className="grid min-h-screen w-full max-w-full place-items-center overflow-x-hidden px-4 py-8">
      <form onSubmit={submit} className="w-full min-w-0 max-w-md rounded-[2rem] border border-violet/70 bg-card/85 p-5 shadow-glow sm:p-8">
        <div className="flex justify-center"><LogoImage className="h-12" /></div>
        <h1 className="mt-6 text-center text-2xl font-extrabold">Choose a new <span className="text-gradient">password</span></h1>
        <label className="mt-6 flex min-h-14 w-full min-w-0 items-center gap-3 rounded-2xl border border-violet/60 bg-secondary/35 px-4 py-3 focus-within:border-cyan sm:px-5">
          <Lock className="h-5 w-5 shrink-0 text-muted-foreground" />
          <span className="sr-only">New password</span>
          <input required minLength={8} maxLength={72} type="password" autoComplete="new-password" placeholder="New password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full min-w-0 flex-1 bg-transparent outline-hidden placeholder:text-muted-foreground" />
        </label>
        <button type="submit" disabled={busy} className="mt-6 w-full rounded-full bg-gradient-primary py-3 font-semibold shadow-glow disabled:opacity-60">{busy ? "Saving…" : "Save password"}</button>
        <p className="mt-4 text-center text-sm"><Link to="/auth" className="text-cyan hover:underline">Back to sign in</Link></p>
      </form>
    </div>
  );
}
