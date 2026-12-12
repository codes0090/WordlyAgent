import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Store, CheckCircle2, Star, Plus, Crown, ArrowRight, Rocket, Box, BarChart3, Library, Check } from "lucide-react";
import hero from "../../../image-originals/hero_marketplace.webp";
import globe from "../../../image-originals/hero_globe.webp";
import { PageHero, Chip, IconTile, EmptyState } from "@/components/app/kit";
import { PageError, PageNotFound, PagePending } from "@/components/app/page-states";
import { supabase } from "@/integrations/supabase/client";
import { agentsQuery, check, marketplaceQuery, useAction, useSession, type MarketplaceAgent } from "@/lib/data";
import { iconFor, toneFor } from "@/lib/icons";
import { workspaceId } from "@/lib/loaders";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/marketplace")({
  head: () => seo("Marketplace", "Explore, use and customize pre-built AI agents to supercharge your productivity."),
  loader: async ({ context: { queryClient } }) => {
    const ws = await workspaceId(queryClient);
    await Promise.all([queryClient.ensureQueryData(marketplaceQuery), queryClient.ensureQueryData(agentsQuery(ws))]);
  },
  component: Marketplace,
  errorComponent: PageError,
  notFoundComponent: PageNotFound,
  pendingComponent: PagePending,
});

function Marketplace() {
  const ws = useSession().workspace.id;
  const { data: items } = useSuspenseQuery(marketplaceQuery);
  const { data: agents } = useSuspenseQuery(agentsQuery(ws));
  const [cat, setCat] = useState("All");
  const installed = new Set(agents.map((a) => a.marketplace_agent_id).filter(Boolean));
  const cats = ["All", ...Array.from(new Set(items.map((i) => i.category))).sort()];
  const shown = items.filter((i) => !i.featured && (cat === "All" || i.category === cat || i.tags.includes(cat)));
  const featured = items.find((i) => i.featured);

  const add = useAction(
    async (m: MarketplaceAgent) => {
      check(await supabase.from("agents").insert({ workspace_id: ws, name: m.name, description: m.description, instructions: m.instructions, icon: m.icon, tone: m.tone, marketplace_agent_id: m.id }));
      return m.name;
    },
    { invalidate: ["agents", "activity"], success: (name) => `${name} added to your library` },
  );

  const AddButton = ({ m, full = false }: { m: MarketplaceAgent; full?: boolean }) =>
    installed.has(m.id) ? (
      <span className={`inline-flex items-center justify-center gap-1 rounded-lg bg-green/15 px-3 py-1.5 text-xs font-semibold text-green ${full ? "mt-3 w-full rounded-full py-2 text-sm" : "ml-auto"}`}><Check className="h-3.5 w-3.5" /> In Library</span>
    ) : (
      <button type="button" disabled={add.isPending} onClick={() => add.mutate(m)} aria-label={`Add ${m.name} to library`} className={`inline-flex items-center justify-center gap-1 rounded-lg bg-gradient-primary px-3 py-1.5 text-xs font-semibold shadow-glow disabled:opacity-60 ${full ? "mt-3 w-full rounded-full py-2 text-sm" : "ml-auto"}`}>Add to Library <Plus className="h-3.5 w-3.5" /></button>
    );

  return (
    <div className="w-full min-w-0 space-y-6">
      <PageHero icon={Store} crumb="Marketplace" title="Discover Powerful" highlight="AI Agents" subtitle="Explore, use and customize pre-built agents to supercharge your productivity." image={hero} />
      <div className="-mt-4 flex flex-wrap gap-6 text-sm">{[`${items.length} Ready-Made Agents`, "One-Click Install", "Fully Customizable"].map((x) => <span key={x} className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-green" />{x}</span>)}</div>
      <div className="flex flex-wrap items-center gap-2.5">
        {cats.map((c) => <Chip key={c} active={cat === c} onClick={() => setCat(c)}>{c}</Chip>)}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_260px]">
        <div className="grid content-start gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {shown.length === 0 && <div className="md:col-span-2 2xl:col-span-3"><EmptyState icon={Store} title="Nothing in this category yet" text="Pick another category to see more agents." /></div>}
          {shown.map((a) => (
            <div key={a.id} className="panel p-5">
              <div className="flex gap-4">
                <IconTile icon={iconFor(a.icon)} tone={toneFor(a.tone)} size="lg" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{a.name}</h3>{a.tag && <span className="rounded-md bg-green/15 px-2 py-0.5 text-xs text-green">{a.tag}</span>}</div>
                  <p className="mt-1 text-sm text-muted-foreground">{a.description}</p>
                </div>
              </div>
              <div className="mt-4 text-sm text-muted-foreground">{a.category}</div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {a.tags.map((t) => <span key={t} className="rounded-md bg-secondary px-2.5 py-1 text-xs">{t}</span>)}
                <AddButton m={a} />
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-5">
          {featured && (
            <div className="rounded-2xl border border-violet/50 bg-linear-to-b from-violet/40 to-card p-5 text-center">
              <div className="flex items-center justify-between text-sm font-semibold"><span className="flex items-center gap-1.5"><Star className="h-4 w-4 fill-current" /> Featured Agent</span><Crown className="h-5 w-5 text-orange" /></div>
              <div className="mx-auto my-4 grid h-20 w-20 place-items-center rounded-full bg-gradient-primary shadow-glow">{(() => { const I = iconFor(featured.icon); return <I className="h-10 w-10" />; })()}</div>
              <div className="font-semibold">{featured.name}</div>
              <p className="text-sm text-muted-foreground">{featured.description}</p>
              <AddButton m={featured} full />
            </div>
          )}
          <div>
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><BarChart3 className="h-4 w-4 text-violet" /> Marketplace Stats</div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              {[{ i: Box, v: items.length, l: "Agents" }, { i: Store, v: cats.length - 1, l: "Categories" }, { i: Library, v: installed.size, l: "In Your Library" }].map((s) => (
                <div key={s.l} className="flex items-center gap-2"><s.i className="h-5 w-5 text-violet" /><div><div className="font-bold">{s.v}</div><div className="text-xs text-muted-foreground">{s.l}</div></div></div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-blue/40 bg-linear-to-br from-violet/30 to-blue/20 p-5">
            <Rocket className="h-7 w-7 text-violet" />
            <div className="mt-2 font-semibold">Build Your Own Agent</div>
            <p className="text-xs text-muted-foreground">Create custom agents with our powerful builder.</p>
            <Link to="/agents" className="mt-3 inline-flex items-center gap-1 rounded-full bg-secondary px-4 py-1.5 text-sm">Get Started <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </div>
      <div className="relative flex flex-wrap items-center gap-6 overflow-hidden rounded-2xl border border-border bg-linear-to-r from-blue/25 to-card p-6">
        <img src={globe} alt="" loading="lazy" className="h-24 w-auto" style={{ maskImage: "radial-gradient(ellipse, black 50%, transparent 75%)" }} />
        <div className="flex-1"><h3 className="text-2xl font-bold">Put Your <span className="text-gradient">Agents</span> to Work</h3><p className="text-sm text-muted-foreground">Agents you add appear in your library, ready to take on tasks.</p></div>
        <Link to="/tasks" className="inline-flex items-center gap-2 rounded-xl bg-gradient-primary px-5 py-2.5 font-semibold shadow-glow">Create a Task <ArrowRight className="h-4 w-4" /></Link>
      </div>
    </div>
  );
}
