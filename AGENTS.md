## Project rules

- Database schema changes belong in `drizzle/migrations/`; do not rewrite migrations that have already been applied.
- Do not edit files whose headers identify them as automatically generated.
- Keep AI model calls on the server and never expose gateway keys in browser code.
- Store secret values in the deployment environment, not in the repository.
- Every signed-in page lives under `src/routes/_authenticated/` (client-only gate in `route.tsx`); sign-in is `/auth`. Why: the session is in the browser, so a server-side gate loops.
- All app data is scoped by `workspace_id`; access is decided by row-level security through `user_workspace_ids()` / `admin_workspace_ids()`. Why: one rule for every table instead of per-page checks.
- Pages read and write through the browser client in `src/lib/data.ts` (`useAction` for writes). Server code is only for work the browser must not do: AI runs (`tasks.server.ts`), the public API route, account deletion. Why: RLS is the security boundary; server code holds secrets.
- Privileged changes (API keys, invites, roles, plan) go through `SECURITY DEFINER` database functions that check the caller, never direct table writes. Why: those tables have no write grants for signed-in users.
- Plan limits live in the `plans` table and are enforced by the `enforce_plan_limits` trigger; errors start with `PLAN_LIMIT:`. Why: one source of truth for UI and enforcement.
- API keys are shown once; only a SHA-256 hash is stored. `sha256Hex` in `src/lib/domain.ts` must stay identical to the hash in `create_api_key`.
- Agent/marketplace icons are stored as names and resolved in `src/lib/icons.ts`; add new icons there.
- Pure logic goes in `src/lib/domain.ts` with tests in `src/test/domain.test.ts`.
- Themes: `:root` holds the light tokens and `.dark` the original dark ones in `src/styles.css`; the choice (`profiles.theme`) is applied by `src/lib/theme.ts` and mirrored in browser storage for the pre-paint script in `__root.tsx`. Why: no flash, and the sign-in screen keeps the theme. Text on brand-coloured fills must use `text-primary-foreground`, never the page foreground.
- Profile photos live in the private `avatars` bucket under `<user id>/…`, path saved in `profiles.avatar_path`, shown through signed links (`avatarQuery`). Why: public buckets are blocked for this workspace.
