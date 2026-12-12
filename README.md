# WorldyAgent

AI agent workspace: build agents, give them tasks, save repeatable workflows, invite a team, and call agents from your own code with API keys.

## What's inside

| Area | What it does |
| --- | --- |
| Accounts | Email + password, Google sign-in, password reset. Every new account gets its own workspace. |
| Agents | Create, edit, pause, delete. Add ready-made agents from the Marketplace. |
| Tasks | Give an agent a task; it runs on AI and the result is saved. Run later, retry, export CSV. |
| Workflows | Saved instructions for an agent that run with one click. |
| Team | Invite by email with a private link, roles (Owner / Admin / Member), remove members. |
| API keys | Create / revoke keys; `POST /api/public/v1/tasks` runs an agent from outside the app. |
| Billing | Free and Pro plans with enforced limits. Stripe test checkout, subscription sync and billing portal are supported. |
| Analytics | Real task counts, success rate and activity. |

## Stack

TanStack Start (React 19, TypeScript, Tailwind v4), Supabase (database and sign-in), server functions, and an AI gateway.

- Database schema, access rules and seed data: `drizzle/migrations/`
- Pages: `src/routes/` (signed-in pages under `_authenticated/`)
- Data access: `src/lib/data.ts`; server-only code: `src/lib/*.server.ts`, `src/lib/*.functions.ts`, `src/routes/api/`

## Run it

```sh
bun install
bun run dev      # http://localhost:8080
bun run test     # unit tests
bun run build
```

`.env` holds the public backend address and publishable key. The server also needs private service-role and AI gateway credentials. Keep these out of the repository and configure them in your hosting environment:

- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- The AI gateway key used by server-side AI runs

To host the app, apply the SQL migrations in `drizzle/migrations/` to your Supabase project, set the required environment variables, and configure the AI gateway used by `src/lib/tasks.server.ts`. Paid plans change only after a signed Stripe test webhook; direct unpaid upgrades remain blocked.

## Deploy to Vercel

The Vite config targets Nitro's Vercel preset. Import the project into Vercel from its Git repository and use `bun run build` as the build command. If the repository contains this app inside `worldyagent-fullstack/`, set that as Vercel's Root Directory; if the app folder itself is the repository root, use `.`.

Add these environment variables in the Vercel project settings for each environment you use:

- `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for the browser client
- `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` for server-side requests
- `SUPABASE_SERVICE_ROLE_KEY` for trusted server-side operations; never prefix it with `VITE_`
- `LOVABLE_API_KEY` if you want AI task runs
- `VITE_DEMO_BILLING=true` to keep billing in clearly labelled simulation mode without Stripe credentials

Keep private keys in Vercel's encrypted environment settings, not in source control or chat. Apply the required Supabase migrations and configure Supabase Auth's allowed redirect URLs for the deployed app's `/auth` path. Without a configured Supabase project and its migrations, Vercel can build and serve the app, but sign-in and data-backed pages will not work. After adding or changing environment variables, redeploy so the new values are applied.

## Demo billing

Billing defaults to a clearly labelled simulation (`VITE_DEMO_BILLING=true`): upgrade previews do not take payment or change the workspace plan, and the billing portal and invoices are not connected. This is suitable for a UI demo without Stripe credentials or billing migrations.

To exercise Stripe's test checkout instead, set `VITE_DEMO_BILLING=false`, then set `STRIPE_SECRET_KEY` to a test secret, `STRIPE_WEBHOOK_SECRET` to the signing secret for the demo webhook, `STRIPE_PRO_PRICE_ID` to the recurring Pro test price, and `APP_BASE_URL` to the demo app origin. Configure the billing portal in Stripe's test mode and the test webhook at `/api/stripe/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`. Apply all migrations before testing checkout. The Pro plan changes only after a signed test webhook confirms the matching subscription.

Team invites are emailed through Supabase Auth's configured SMTP using a sign-in link. Add `${APP_BASE_URL}/auth` to Supabase Auth's allowed redirect URLs; the private workspace invite token is carried through that redirect. A copy-link fallback remains available if SMTP rejects the email.

## Public API

```sh
curl -X POST https://YOUR-APP/api/public/v1/tasks \
  -H "Authorization: Bearer wa_live_..." \
  -H "Content-Type: application/json" \
  -d '{"agent_id": "AGENT_ID", "title": "Welcome email", "input": "Write a welcome email."}'
```

Returns `{ "id", "status", "result", "error" }`.

## Images

The app loads its pictures through asset manifests in `src/assets/*.asset.json`. The original files are in `image-originals/`.
