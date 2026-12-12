import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowUp, ArrowDown, Sparkles as Star4 } from "lucide-react";
import { cn } from "@/lib/utils";

export type Tone = "violet" | "blue" | "green" | "orange" | "pink" | "cyan";

export const toneTile: Record<Tone, string> = {
  violet: "bg-linear-to-br from-violet to-violet/40 text-primary-foreground",
  blue: "bg-linear-to-br from-blue to-blue/40 text-primary-foreground",
  green: "bg-linear-to-br from-green to-green/40 text-primary-foreground",
  orange: "bg-linear-to-br from-orange to-orange/40 text-primary-foreground",
  pink: "bg-linear-to-br from-pink to-pink/40 text-primary-foreground",
  cyan: "bg-linear-to-br from-cyan to-cyan/40 text-primary-foreground",
};
const toneCard: Record<Tone, string> = {
  violet: "from-violet/30 border-violet/40",
  blue: "from-blue/30 border-blue/40",
  green: "from-green/25 border-green/40",
  orange: "from-orange/30 border-orange/40",
  pink: "from-pink/30 border-pink/40",
  cyan: "from-cyan/25 border-cyan/40",
};
export const toneText: Record<Tone, string> = {
  violet: "text-violet", blue: "text-blue", green: "text-green",
  orange: "text-orange", pink: "text-pink", cyan: "text-cyan",
};
const toneVar: Record<Tone, string> = {
  violet: "var(--violet)", blue: "var(--blue)", green: "var(--green)",
  orange: "var(--orange)", pink: "var(--pink)", cyan: "var(--cyan)",
};

export function IconTile({ icon: Icon, tone, size = "md" }: { icon: LucideIcon; tone: Tone; size?: "sm" | "md" | "lg" }) {
  const s = size === "sm" ? "h-9 w-9 rounded-lg" : size === "lg" ? "h-16 w-16 rounded-2xl" : "h-12 w-12 rounded-xl";
  const i = size === "sm" ? "h-4 w-4" : size === "lg" ? "h-8 w-8" : "h-6 w-6";
  return (
    <div className={cn("grid shrink-0 place-items-center shadow-glow", s, toneTile[tone])}>
      <Icon className={i} />
    </div>
  );
}

export function smoothPath(pts: [number, number][]) {
  if (pts.length < 2) return "";
  let d = `M${pts[0]![0]},${pts[0]![1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
  }
  return d;
}

export function Sparkline({ data, tone, className }: { data: number[]; tone: Tone; className?: string }) {
  const id = `sp${useId().replace(/:/g, "")}`;
  const max = Math.max(...data), min = Math.min(...data);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * 100, 36 - ((v - min) / (max - min || 1)) * 30] as [number, number]);
  const line = smoothPath(pts);
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className={className}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={toneVar[tone]} stopOpacity="0.45" />
          <stop offset="1" stopColor={toneVar[tone]} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L100,40 L0,40 Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={toneVar[tone]} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function StatCard({ icon, tone, value, label, delta, down, layout = "value-first", extra, spark }: {
  icon: LucideIcon; tone: Tone; value: string; label: string; delta?: string; down?: boolean;
  layout?: "value-first" | "label-first"; extra?: ReactNode; spark?: number[];
}) {
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border bg-linear-to-br to-card p-5", toneCard[tone])}>
      <div className="relative z-10 flex items-start gap-4">
        <IconTile icon={icon} tone={tone} size="lg" />
        <div className="min-w-0">
          {layout === "value-first" ? (
            <>
              <div className="text-3xl font-bold tracking-tight">{value}</div>
              <div className="text-sm text-foreground/85">{label}</div>
            </>
          ) : (
            <>
              <div className="text-sm text-foreground/85">{label}</div>
              <div className="text-3xl font-bold tracking-tight">{value}</div>
            </>
          )}
          {delta && (
            <div className={cn("mt-1 flex items-center gap-1 text-sm font-semibold", down ? "text-destructive" : toneText[tone === "violet" || tone === "blue" ? "cyan" : tone])}>
              {down ? <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUp className="h-3.5 w-3.5" />} {delta}
            </div>
          )}
          {extra}
        </div>
      </div>
      {spark && spark.length > 1 && <Sparkline data={spark} tone={tone} className="absolute bottom-0 right-0 h-16 w-1/2 opacity-90" />}
    </div>
  );
}

export function PageHero({ icon: Icon, crumb, title, highlight, subtitle, image, action, before }: {
  icon?: LucideIcon; crumb?: string; title: string; highlight?: string; subtitle: string;
  image: string; action?: ReactNode; before?: boolean;
}) {
  return (
    <section className="relative flex min-h-[140px] flex-col items-start justify-end gap-3 pb-4 sm:min-h-[210px] sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div className="relative z-10 max-w-2xl">
        {crumb && Icon && (
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-border bg-secondary/70 px-3 py-1.5 text-sm">
            <Icon className="h-4 w-4 text-violet" /> {crumb}
          </div>
        )}
        <h1 className="flex flex-wrap items-center gap-x-3 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
          {before && highlight && <span className="text-gradient">{highlight}</span>}
          <span>{title}</span>
          {!before && highlight && <span className="text-gradient">{highlight}</span>}
          <Star4 className="h-6 w-6 text-cyan sm:h-7 sm:w-7" />
        </h1>
        <p className="mt-3 text-base text-foreground/80 sm:text-lg">{subtitle}</p>
      </div>
      <img
        src={image}
        alt=""
        fetchPriority="high"
        className="hero-art pointer-events-none absolute right-0 top-0 hidden h-full max-h-[240px] w-auto object-contain md:block"
      />
      {action && <div className="relative z-10 max-w-full sm:shrink-0">{action}</div>}
    </section>
  );
}

export function Panel({ title, icon: Icon, iconTone = "violet", right, children, className }: {
  title?: string; icon?: LucideIcon; iconTone?: Tone; right?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <div className={cn("panel p-5", className)}>
      {title && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon && <Icon className={cn("h-5 w-5", toneText[iconTone])} />}
            <h2 className="min-w-0 text-lg font-semibold">{title}</h2>
          </div>
          {right && <div className="ml-auto max-w-full">{right}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

type ButtonProps = { children: ReactNode; className?: string; onClick?: () => void; disabled?: boolean; type?: "button" | "submit"; label?: string };

export function PrimaryButton({ children, className, onClick, disabled = false, type = "button", label }: ButtonProps) {
  return (
    <button type={type} disabled={disabled} aria-label={label} onClick={onClick} className={cn("disabled:pointer-events-none disabled:opacity-50 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-primary px-5 py-2.5 font-semibold text-primary-foreground shadow-glow transition hover:brightness-110", className)}>
      {children}
    </button>
  );
}

export function GhostButton({ children, className, onClick, disabled = false, type = "button", label }: ButtonProps) {
  return (
    <button type={type} disabled={disabled} aria-label={label} onClick={onClick} className={cn("disabled:pointer-events-none disabled:opacity-50 inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-secondary/70 px-4 py-2 text-sm font-medium transition hover:bg-accent", className)}>
      {children}
    </button>
  );
}

export function Chip({ active, children, onClick }: { active?: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" aria-pressed={!!active} onClick={onClick} className={cn("rounded-full border px-5 py-2 text-sm font-medium transition", active ? "border-transparent bg-gradient-primary text-primary-foreground shadow-glow" : "border-border bg-secondary/60 hover:bg-accent")}>
      {children}
    </button>
  );
}

export function Toggle({ on, onChange, label, disabled = false }: { on: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      disabled={disabled}
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={cn("relative h-7 w-12 shrink-0 rounded-full transition", on ? "bg-gradient-primary shadow-glow" : "bg-muted-foreground/30")}
    >
      <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-primary-foreground transition-all", on ? "left-6" : "left-1")} />
    </button>
  );
}

const statusStyles: Record<string, string> = {
  Active: "bg-green/15 text-green", Running: "bg-green/15 text-green", Completed: "bg-violet/20 text-violet",
  Paid: "bg-green/15 text-green", Paused: "bg-blue/15 text-blue", Scheduled: "bg-blue/20 text-blue",
  Draft: "bg-violet/15 text-violet", Failed: "bg-orange/20 text-orange", Revoked: "bg-muted text-muted-foreground",
  Invited: "bg-muted text-muted-foreground", Pending: "bg-muted text-muted-foreground",
};
export function Status({ s }: { s: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", statusStyles[s] ?? "bg-muted")}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" /> {s}
    </span>
  );
}

export function AreaChart({ series, labels, yTicks, height = 200 }: {
  series: { name: string; tone: Tone; data: number[] }[]; labels: string[]; yTicks: string[]; height?: number;
}) {
  const W = 600, H = 200;
  const max = Math.max(...series.flatMap((s) => s.data), 1) * 1.1;
  return (
    <div className="flex gap-3">
      <div className="flex flex-col justify-between pb-6 text-xs text-muted-foreground" style={{ height }}>
        {yTicks.map((t) => <span key={t}>{t}</span>)}
      </div>
      <div className="min-w-0 flex-1">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full" style={{ height: height - 24 }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.name} id={`ac-${s.name}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={toneVar[s.tone]} stopOpacity="0.35" />
                <stop offset="1" stopColor={toneVar[s.tone]} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>
          {[0, 1, 2, 3, 4].map((i) => (
            <line key={i} x1="0" x2={W} y1={(H / 4) * i} y2={(H / 4) * i} stroke="var(--border)" strokeDasharray="3 4" />
          ))}
          {series.map((s) => {
            const pts = s.data.map((v, i) => [(i / (s.data.length - 1)) * W, H - (v / max) * H] as [number, number]);
            const d = smoothPath(pts);
            return (
              <g key={s.name}>
                <path d={`${d} L${W},${H} L0,${H} Z`} fill={`url(#ac-${s.name})`} />
                <path d={d} fill="none" stroke={toneVar[s.tone]} strokeWidth="3" vectorEffect="non-scaling-stroke" style={{ filter: `drop-shadow(0 0 6px ${toneVar[s.tone]})` }} />
              </g>
            );
          })}
        </svg>
        <div className="mt-2 flex justify-between text-xs text-muted-foreground">
          {labels.map((l) => <span key={l}>{l}</span>)}
        </div>
      </div>
    </div>
  );
}

export function Legend({ items }: { items: { name: string; tone: Tone }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      {items.map((i) => (
        <span key={i.name} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: toneVar[i.tone] }} /> {i.name}
        </span>
      ))}
    </div>
  );
}

export function Bar({ value, tone = "violet" }: { value: number; tone?: Tone }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full" style={{ width: `${value}%`, background: `linear-gradient(90deg, ${toneVar[tone]}, color-mix(in oklab, ${toneVar[tone]} 50%, var(--cyan)))` }} />
    </div>
  );
}

export const fieldClass = "w-full min-w-0 rounded-xl border border-border bg-secondary/60 px-4 py-2.5 text-sm outline-hidden transition placeholder:text-muted-foreground focus:border-cyan disabled:opacity-60";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="panel flex flex-col items-center gap-3 px-6 py-12 text-center">
      <Icon className="h-10 w-10 text-violet" />
      <div className="text-lg font-semibold">{title}</div>
      <p className="max-w-md text-sm text-muted-foreground">{text}</p>
      {action}
    </div>
  );
}

/** Five evenly spaced date labels for a chart covering the last `days` days. */
export function dayLabels(days: number, now: Date = new Date()): string[] {
  return [0, 1, 2, 3, 4].map((i) => {
    const d = new Date(now.getTime() - Math.round((days - 1) * (1 - i / 4)) * 86_400_000);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  });
}

/** Area chart for per-day counts: works out its own axis from the data. */
export function CountChart({ series, days, height }: { series: { name: string; tone: Tone; data: number[] }[]; days: number; height?: number }) {
  const top = Math.max(4, Math.ceil((Math.max(...series.flatMap((s) => s.data), 0) * 1.1) / 4) * 4);
  const yTicks = [top, (top * 3) / 4, top / 2, top / 4, 0].map((n) => String(n));
  return <AreaChart series={series} labels={dayLabels(days)} yTicks={yTicks} {...(height ? { height } : {})} />;
}
