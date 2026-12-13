import { createFileRoute, Link } from "@tanstack/react-router";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/privacy")({
  head: () => seo("Privacy Policy", "How WorldyAgent collects, uses and deletes your data."),
  component: PrivacyPage,
});

const sections = [
  ["What we collect", "Your name, email address and profile picture (when you sign up or continue with Google), and the content you add to the app, such as workspaces, agents, workflows and tasks."],
  ["How we use it", "To sign you in, provide the app's features and send account emails such as password reset links. We do not sell your data or use it for advertising."],
  ["Google sign-in", "If you continue with Google, we receive your basic profile: name, email address and profile picture. We do not access your Gmail, Drive or contacts, and we never see your Google password."],
  ["Services that process data", "Supabase stores accounts and app data, Vercel hosts the site, and account emails are sent through Gmail. When you run a task, its text and the agent's instructions are sent to Google Gemini. On Gemini's free tier, Google may use this content to improve its products, so do not enter confidential or sensitive information."],
  ["Browser storage", "Your browser stores your sign-in session and preferences so the app keeps working between visits."],
  ["Keeping and deleting data", "We keep your data while your account exists. You can delete your account in Settings, which removes your user account and the workspaces you own."],
  ["Contact", "For privacy questions or deletion requests, email umairnasim26@gmail.com."],
] as const;

function PrivacyPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-5 py-12">
      <h1 className="text-3xl font-bold">Privacy Policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">WorldyAgent · Last updated 13 December 2026</p>
      {sections.map(([title, text]) => (
        <section key={title} className="mt-8">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="mt-2 leading-relaxed text-muted-foreground">{text}</p>
        </section>
      ))}
      <Link to="/auth" className="mt-10 inline-block text-cyan underline">Back to sign in</Link>
    </main>
  );
}
