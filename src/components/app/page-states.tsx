import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { friendlyError } from "@/lib/domain";

export function PageError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="panel mx-auto mt-10 max-w-md p-6 text-center">
      <h1 className="text-xl font-semibold">This page didn't load</h1>
      <p className="mt-2 text-sm text-muted-foreground">{friendlyError(error)}</p>
      <button className="mt-5 rounded-xl bg-gradient-primary px-4 py-2 text-sm font-semibold" onClick={() => { void router.invalidate(); reset(); }}>Try again</button>
    </div>
  );
}

export function PageNotFound() {
  return <div className="panel mx-auto mt-10 max-w-md p-6 text-center text-muted-foreground">We couldn't find that.</div>;
}

export function PagePending() {
  return <div className="py-20 text-center text-muted-foreground">Loading…</div>;
}
