import logo from "@/assets/worldyagent_logo_clear.webp.asset.json";
// The wordmark has white letters: on the light theme a thin dark edge keeps them readable.
const edge = "[filter:drop-shadow(0_0_1px_var(--foreground))_drop-shadow(0_0_0.5px_var(--foreground))] dark:[filter:none]";


export function Logo({ className = "h-12" }: { className?: string }) {
  return (
    <div>
      <img src={logo.url} alt="WorldyAgent" className={`w-auto ${edge} ${className}`} />
      <div className="mt-1 text-xs text-muted-foreground">Build • Automate • Scale</div>
    </div>
  );
}

export function LogoImage({ className = "h-10" }: { className?: string }) {
  return <img src={logo.url} alt="WorldyAgent" className={`w-auto ${edge} ${className}`} />;
}
