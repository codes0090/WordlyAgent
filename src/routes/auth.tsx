import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Eye, EyeOff, Lock, LogIn, Mail, MailCheck, User } from "lucide-react";
import { toast } from "sonner";
import loginHero from "../../image-originals/login-hero.webp";
import { LogoImage } from "@/components/app/logo";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { INVITE_STORAGE_KEY } from "@/lib/data";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { invite?: string } => {
    const invite = s["invite"];
    return typeof invite === "string" && /^[0-9a-f]{64}$/.test(invite) ? { invite } : {};
  },
  head: () => seo("Sign in", "Sign in or create your WorldyAgent account to build, automate and scale with AI agents."),
  component: AuthPage,
});

type Mode = "login" | "signup" | "forgot";

function AuthPage() {
  const { invite } = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>(invite ? "signup" : "login");
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Remember an invite across sign-up, and leave this page as soon as a session exists.
  useEffect(() => {
    if (invite) sessionStorage.setItem(INVITE_STORAGE_KEY, invite);
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/", replace: true });
    });
  }, [invite, navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
        if (error) throw error;
        setNotice("If an account exists for that email, a link to choose a new password is on its way.");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim() }, emailRedirectTo: `${window.location.origin}/auth` },
        });
        if (error) throw error;
        if (data.session) await navigate({ to: "/", replace: true });
        else setNotice("Check your inbox: we sent a link to confirm your email. After confirming, sign in here.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        await navigate({ to: "/", replace: true });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}/auth` });
      if (result.error) {
        toast.error("Google sign-in didn't complete. Please try again.");
        return;
      }
      if (result.redirected) return;
      await navigate({ to: "/", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Google sign-in didn't complete. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "login" ? ["Welcome", "Back!"] : mode === "signup" ? ["Create", "Account"] : ["Reset", "Password"];
  const subtitle = mode === "login" ? "Sign in to your WorldyAgent account" : mode === "signup" ? (invite ? "Create your account to join the workspace you were invited to" : "Start building with WorldyAgent") : "We'll email you a link to choose a new password";
  const inputClass = "w-full min-w-0 flex-1 bg-transparent outline-hidden placeholder:text-muted-foreground";

  return (
    <div className="relative min-h-screen w-full max-w-full overflow-x-hidden bg-background">
      <div className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-blue/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 right-1/4 h-[28rem] w-[28rem] rounded-full bg-violet/20 blur-3xl" />

      <div className="relative grid min-h-screen w-full min-w-0 lg:grid-cols-[58%_42%]">
        <div className="absolute inset-0 lg:relative lg:min-h-screen">
          <img
            src={loginHero}
            alt="WorldyAgent robot beside a glowing digital globe"
            fetchPriority="high"
            className="h-full w-full object-cover object-center opacity-20 lg:opacity-100"
          />
          <div className="absolute inset-0 bg-background/65 lg:bg-transparent lg:bg-linear-to-r lg:from-transparent lg:via-background/10 lg:to-background" />
        </div>

        <main className="relative z-10 flex min-h-screen w-full min-w-0 items-center justify-center px-4 py-8 sm:px-8 lg:px-7 xl:px-12">
          <div className="w-full min-w-0 max-w-[420px] sm:max-w-[540px]">
            <div className="mb-7 flex flex-col items-center">
              <LogoImage className="h-14 max-w-full sm:h-16" />
              <div className="mt-2 flex items-center gap-3 text-[10px] font-medium tracking-[0.32em] text-muted-foreground sm:text-xs">
                <span className="h-px w-8 bg-muted-foreground/60" />
                AI AGENT PLATFORM
                <span className="h-px w-8 bg-muted-foreground/60" />
              </div>
            </div>

            <form onSubmit={submit} className="w-full min-w-0 rounded-[2rem] border border-violet/70 bg-card/85 p-5 shadow-glow backdrop-blur-xl sm:p-8">
              <div className="text-center">
                <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  {title[0]} <span className="text-gradient">{title[1]}</span>
                </h1>
                <p className="mt-2 text-sm text-foreground/85 sm:text-base">{subtitle}</p>
              </div>

              {notice && (
                <div role="status" className="mt-6 flex items-start gap-3 rounded-2xl border border-green/40 bg-green/10 px-4 py-3 text-sm">
                  <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-green" /> {notice}
                </div>
              )}

              <div className="mt-7 space-y-4">
                {mode === "signup" && (
                  <Field icon={User} label="Full name">
                    <input required maxLength={60} autoComplete="name" placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
                  </Field>
                )}
                <Field icon={Mail} label="Email address">
                  <input required type="email" maxLength={255} autoComplete="email" placeholder="Email Address" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
                </Field>
                {mode !== "forgot" && (
                  <Field icon={Lock} label="Password">
                    <input
                      required
                      minLength={mode === "signup" ? 8 : 1}
                      maxLength={72}
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      placeholder={mode === "signup" ? "Password (8+ characters)" : "Password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={inputClass}
                    />
                    <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((v) => !v)} className="shrink-0 text-muted-foreground transition hover:text-foreground">
                      {showPassword ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
                    </button>
                  </Field>
                )}
              </div>

              {mode === "login" && (
                <div className="mt-5 flex w-full min-w-0 justify-end text-sm">
                  <button type="button" onClick={() => { setMode("forgot"); setNotice(null); }} className="whitespace-nowrap font-medium text-cyan hover:underline">Forgot Password?</button>
                </div>
              )}

              <button type="submit" disabled={busy} className="mt-6 flex w-full min-w-0 items-center justify-center gap-2.5 rounded-full bg-linear-to-r from-violet via-blue to-cyan py-3 text-base font-semibold text-primary-foreground shadow-glow transition hover:brightness-110 disabled:opacity-60">
                <LogIn className="h-5 w-5" />
                {busy ? "Please wait…" : mode === "login" ? "Sign In" : mode === "signup" ? "Create Account" : "Send Reset Link"}
              </button>

              {mode !== "forgot" && (
                <>
                  <div className="my-6 flex items-center gap-4 text-sm text-muted-foreground">
                    <span className="h-px flex-1 bg-border" />
                    or
                    <span className="h-px flex-1 bg-border" />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void google()}
                    className="flex h-12 w-full min-w-0 items-center justify-center gap-2.5 rounded-full border border-[#8E918F] bg-[#131314] px-3 text-center text-sm font-medium text-[#E3E3E3] transition hover:brightness-125 disabled:opacity-60"
                  >
                    <GoogleIcon /> Continue with Google
                  </button>
                </>
              )}

              <p className="mt-6 flex flex-wrap items-center justify-center gap-x-1 text-center text-sm sm:text-base">
                {mode === "login" ? "Don't have an account? " : mode === "signup" ? "Already have an account? " : "Remembered it? "}
                <button type="button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setNotice(null); }} className="inline-flex items-center gap-1 font-medium text-cyan hover:underline">
                  {mode === "login" ? "Create one now" : "Sign in"} <ArrowRight className="h-4 w-4" />
                </button>
              </p>
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}

function Field({ icon: Icon, label, children }: { icon: typeof Mail; label: string; children: ReactNode }) {
  return (
    <label className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-2xl border border-violet/60 bg-secondary/35 px-4 py-3 transition focus-within:border-cyan sm:px-5">
      <Icon className="h-5 w-5 shrink-0 text-muted-foreground" />
      <span className="sr-only">{label}</span>
      {children}
    </label>
  );
}

function GoogleIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}
