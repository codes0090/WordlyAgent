import { createFileRoute, redirect } from "@tanstack/react-router";

// The sign-in page moved to /auth; keep the old address working.
export const Route = createFileRoute("/login")({
  beforeLoad: () => {
    throw redirect({ to: "/auth", statusCode: 301 });
  },
});
