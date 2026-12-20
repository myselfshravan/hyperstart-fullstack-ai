# ⚡ Hyperstart Fullstack AI

**One command. A working AI SaaS: auth, database, AI models and Stripe billing, already wired together.**

[![npm](https://img.shields.io/npm/v/hyperstart-fullstack-ai.svg)](https://www.npmjs.com/package/hyperstart-fullstack-ai)
[![CI](https://github.com/myselfshravan/hyperstart-fullstack-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/myselfshravan/hyperstart-fullstack-ai/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<!-- demo.gif goes here: npx hyperstart-fullstack-ai my-app → npm run dev → /dashboard chat -->

```bash
npx hyperstart-fullstack-ai my-ai-app
```

Every AI product starts with the same week of plumbing: sign-up, a profiles table, row-level security, an API route that calls a model, usage limits, a pricing page, Stripe webhooks. **Hyperstart skips that week.** You answer a few questions. You get a Next.js app that signs users in, talks to OpenAI and Claude, meters every request and takes payments. Then you write the part that's actually yours.

- 🔐 **Supabase auth + Postgres** with row-level security and a profile created for every new user
- 🤖 **OpenAI and Claude behind one `generateText()`.** Pick the model per request.
- 📊 **A real dashboard** with a chat UI and a live usage meter. Limits are enforced in Postgres with one atomic `UPDATE`, so a burst of parallel requests can't overshoot them.
- 💳 **Stripe checkout + webhooks** that upgrade plans, reset the monthly quota on every paid renewal and downgrade on cancel
- 🎨 **Tailwind v4 + shadcn/ui** theme, or plain Tailwind
- ▲ **Vercel-ready.** It passes `tsc`, `next build` and `npm run lint` out of the box.

## 🚀 Quickstart

```bash
npx hyperstart-fullstack-ai my-ai-app     # Next.js → Tailwind + shadcn/ui → AI SaaS
cd my-ai-app
cp .env.example .env.local                # Supabase URL + keys, OpenAI/Anthropic keys, Stripe keys
npx supabase login                        # once per machine
npx supabase link && npm run db:push      # tables, RLS, metering functions, new-user trigger
npm run dev                               # → http://localhost:3000/dashboard
```

For payments in local development:

```bash
npm run stripe:listen                     # forwards Stripe events to /api/billing/webhook
```

In production, point a Stripe webhook at `/api/billing/webhook` with `checkout.session.completed`, `invoice.paid` and `customer.subscription.deleted`.

Requires Node.js 22 or newer.

## ⚙️ How it works

```
 npx hyperstart-fullstack-ai my-app
        │
        ├─ 1. Ask        framework · template · UI kit · AI providers · Stripe
        ├─ 2. Scaffold   official create-next-app / create-vite (always the latest)
        ├─ 3. Install    only the SDKs you picked (@supabase/supabase-js, openai, @anthropic-ai/sdk, stripe)
        ├─ 4. Layer      typed routes, components, hooks, SQL migration, Tailwind v4 theme
        └─ 5. Wire       merges db:push / db:types / stripe:listen into package.json, writes .env.example
```

What the generated app does on every AI request:

```mermaid
sequenceDiagram
    participant B as Browser (/dashboard)
    participant R as /api/ai/generate
    participant DB as Supabase Postgres
    participant M as OpenAI / Claude
    B->>R: prompt + Supabase access token
    R->>DB: verify token, claim_generation() (atomic UPDATE)
    alt over the limit
        R-->>B: 429 Upgrade your plan
    else credit claimed
        R->>M: generateText({ provider, model, prompt })
        M-->>R: text + tokens
        R->>DB: insert generation (refund_generation() if the model failed)
        R-->>B: response + live usage meter
    end
```

Hyperstart doesn't fork a frozen boilerplate. It runs the official scaffolders, then layers its files on top, so you always start on the current Next.js.

## 📁 What the AI SaaS template generates

```
my-ai-app/
├── src/
│   ├── app/
│   │   ├── page.tsx                      # landing page → /dashboard
│   │   ├── dashboard/
│   │   │   ├── layout.tsx                # AuthProvider for the dashboard
│   │   │   └── page.tsx                  # sign-in / chat / usage / plans
│   │   └── api/
│   │       ├── ai/generate/route.ts      # verifies the Supabase token, claims a generation, calls the model
│   │       └── billing/
│   │           ├── checkout/route.ts     # creates a Stripe Checkout session
│   │           └── webhook/route.ts      # upgrades, renews and downgrades plans
│   ├── components/
│   │   ├── ai/AIChat.tsx                 # provider + model picker, chat UI
│   │   ├── auth/AuthForm.tsx             # email + password sign-in / sign-up
│   │   ├── billing/PricingPlans.tsx      # Free / Pro / Enterprise
│   │   ├── dashboard/UsageMeter.tsx
│   │   └── ui/                           # shadcn/ui components you picked
│   ├── hooks/useAuth.tsx                 # session + profile context
│   └── lib/
│       ├── ai/providers.ts               # generateText() for OpenAI + Claude (server only)
│       ├── ai/models.ts                  # model list shared by UI and API
│       ├── stripe/config.ts              # Stripe client + checkout helpers (server only)
│       ├── stripe/plans.ts               # plan names, prices, credits
│       └── supabase/
│           ├── client.ts                 # browser client (anon key, RLS applies)
│           └── admin.ts                  # service-role client + token verification (server only)
├── supabase/
│   ├── config.toml                       # lets `supabase link` / `db push` run without `supabase init`
│   └── migrations/20250101000000_initial.sql
├── .env.example
└── vercel.json
```

**Security model:** the browser can only *read* its own profile and history (RLS). Every write goes through the server after the Supabase access token is verified: usage counts, generations, plan changes. Each request claims a generation with a single atomic `UPDATE … WHERE usage_count < usage_limit` (`claim_generation()`), and gets it refunded if the model call fails. Concurrent requests queue on the row lock and re-check the limit, so a burst of parallel requests can't overshoot it. Only the service role can call the metering functions. Users can't raise their own limits, and no secret key ever reaches the client bundle.

## 🧩 Options

| Prompt | Choices |
|---|---|
| Framework | **Next.js** (App Router, TypeScript) · React + Vite |
| Application | **AI SaaS** (Next.js) · Basic starter with router (Vite) |
| UI | **Tailwind + shadcn/ui** · Tailwind · Bootstrap (CDN) · React Bootstrap · MUI *(the last three on Vite)* |
| AI providers | **OpenAI** · **Anthropic Claude** |
| Payments | Stripe subscriptions on/off |
| Firebase (Vite) | Auth · Firestore · Storage, with ready-made hooks |
| PWA (Vite) | `vite-plugin-pwa` with manifest + service worker |
| Extras | Axios · React Icons · React Hook Form · Yup · Formik · Moment |

Default models: `gpt-6.2-sol`, `claude-sonnet-5-5` and `claude-haiku-5-5`. Add more in `src/lib/ai/models.ts`.

## 📜 Scripts added to your app

| Script | Does |
|---|---|
| `npm run db:push` | Applies `supabase/migrations` to your linked Supabase project |
| `npm run db:types` | Generates TypeScript types from your database into `src/types/supabase.ts` |
| `npm run stripe:listen` | Forwards Stripe webhooks to your local server (payments only) |

Existing scripts are never overwritten.

## 🖥️ CLI

```
$ npx hyperstart-fullstack-ai --help
Usage: npx hyperstart-fullstack-ai [project-name] [options]

Scaffold a full-stack AI SaaS (Next.js + Supabase + OpenAI/Claude + Stripe)
or a React + Vite app, in one command.

Options:
  -h, --help       Show this help and exit
  -v, --version    Print the version and exit
```

## 🛠️ Develop

```bash
git clone https://github.com/myselfshravan/hyperstart-fullstack-ai
cd hyperstart-fullstack-ai
npm ci
npm test                                        # node:test, offline, ~1s
node scripts/e2e-scaffold.mjs /tmp/hs-e2e --build   # real scaffold + tsc + next build (network, a few minutes)
npm link && hyperstart-fullstack-ai my-app      # try your local copy
```

The CLI has one runtime dependency (`inquirer`). The generator lives in `lib/generate.js`. Template files are in `lib/project-templates.js`.

## 🗺️ Roadmap

- 🛒 E-commerce: catalog, cart, Stripe checkout, orders
- 📱 Social: posts, comments, likes, realtime feed
- 📊 Project management: tasks, teams, time tracking
- 🎓 Learning platform: courses, progress, certificates
- Gemini, Groq and Ollama providers
- Basic starter for Next.js

They show in the menu as *coming soon* until they ship. PRs are welcome.

## 🙏 Credits

Grew out of [quickstart-react](https://github.com/harshgupta20/quickstart-react) by Harsh Gupta.

## 📄 License

[MIT](LICENSE)
