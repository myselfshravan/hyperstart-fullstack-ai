# Launch kit: Hyperstart Fullstack AI

Three ready-to-post pieces. Every claim maps to code on this branch. Drop the demo GIF where marked.

---

## 1. Launch post (dev.to / Hashnode / LinkedIn)

### I deleted the first week of every AI SaaS. It's one command now.

<!-- DEMO GIF: terminal `npx hyperstart-fullstack-ai my-app` → browser /dashboard → sign up → ask Claude a question → usage meter ticks 1/10 -->

Every AI product I've started began the same way. Before I wrote a single line of the idea, I spent a week on plumbing:

- sign-up and sign-in
- a `profiles` table, and a trigger to create a row for each new user
- row-level security, so users only see their own data
- an API route that calls OpenAI, and then another one for Claude
- usage limits, so one user can't burn my API bill
- a pricing page, Stripe Checkout, and a webhook that flips the plan

That's the same week, every time. So I turned it into a command.

```bash
npx hyperstart-fullstack-ai my-ai-app
```

Answer a few prompts. Five minutes later you have a **Next.js app that signs users in, talks to OpenAI and Claude, meters every request and takes money.**

#### What you actually get

**Auth and a database that are secure by default.** Supabase handles email + password auth. Postgres comes with a migration that creates `profiles` and `generations`, turns on row-level security and adds a trigger that gives every new user a profile. The browser can read only its own rows. Every write goes through the server.

**One function for every model.** `generateText({ provider, model, prompt })` speaks to OpenAI and Anthropic. It ships with `gpt-6.2-sol`, `claude-sonnet-5-5` and `claude-haiku-5-5`, and adding a model is one line. The API route verifies the user's Supabase access token, so nobody can spoof a user id.

**A quota you can't race.** Most starters check the limit in JavaScript, then write `count + 1`. Fire 50 requests at once and they all read the same count. Hyperstart claims each generation in Postgres with one atomic `UPDATE … WHERE usage_count < usage_limit`. Concurrent requests queue on the row lock and re-check the limit, so a burst can't overshoot it. If the model call fails, the credit comes back.

**A dashboard that works the moment it boots.** `/dashboard` gives you sign-in, a chat UI with a provider and model picker, and a live usage meter. When a user hits the limit, the server says no.

**Billing that closes the loop.** A pricing grid. A checkout route that creates a Stripe session. A webhook that upgrades the plan on `checkout.session.completed`, resets the monthly quota on every paid renewal (`invoice.paid`) and downgrades on `customer.subscription.deleted`. `npm run stripe:listen` forwards events while you develop.

**Current stack, not a frozen boilerplate.** Hyperstart runs the official `create-next-app` and then layers its files on top. You get today's Next.js, Tailwind v4 and a shadcn/ui theme. The generated app passes `tsc`, `next build` and lint before you touch it.

#### How it works

```
ask → official scaffolder → install only the SDKs you picked → layer typed files → wire scripts + env
```

You get three scripts on top of the usual ones: `db:push` applies the migration, `db:types` generates types from your live schema and `stripe:listen` forwards webhooks. Then it's `npm run dev` and you're building your actual product.

#### Try it

```bash
npx hyperstart-fullstack-ai my-ai-app
cd my-ai-app && cp .env.example .env.local
npx supabase login && npx supabase link && npm run db:push
npm run dev   # → localhost:3000/dashboard
```

It's MIT. Fork it, strip it, ship it. On deck: e-commerce, social, project management and learning templates, plus Gemini, Groq and Ollama.

⭐ **github.com/myselfshravan/hyperstart-fullstack-ai**

---

## 2. X / Twitter thread

**1/**
Every AI SaaS starts with the same week of plumbing.

Auth. RLS. A model API route. Usage limits. Stripe. Webhooks.

I made it one command:

`npx hyperstart-fullstack-ai my-app`

🧵👇
<!-- attach demo GIF -->

**2/**
You get a Next.js app that:
→ signs users in (Supabase)
→ talks to OpenAI *and* Claude
→ meters every request
→ takes payments (Stripe)

Five minutes from `npx` to a working dashboard.

**3/**
Secure by default:
• Postgres row-level security
• the API verifies the Supabase access token, so no spoofed user ids
• usage + plan writes happen only on the server
• zero secret keys in the client bundle

Users can't raise their own limits. There's no UPDATE policy to abuse.

**4/**
And you can't race the quota.

Most starters check the limit in JS, then write count + 1. Fire 50 requests at once and they all pass.

Hyperstart claims each generation with ONE atomic Postgres UPDATE … WHERE usage_count < usage_limit. A burst can't overshoot it. A failed model call refunds the credit.

**5/**
One function, every model:

`generateText({ provider, model, prompt })`

Ships with gpt-6.2-sol, claude-sonnet-5-5 and claude-haiku-5-5. Adding a model is one line.

**6/**
Billing closes the loop:
pricing grid → Stripe Checkout → webhook upgrades the plan → the usage limit jumps from 10 to 1,000.

Every paid renewal resets the monthly quota. Cancel and it downgrades automatically.

**7/**
No frozen boilerplate. It runs the official create-next-app, then layers typed files on top.

Today's Next.js. Tailwind v4. shadcn/ui theme. Passes tsc, next build and lint out of the box.

**8/**
MIT. Fork it, ship it.

⭐ github.com/myselfshravan/hyperstart-fullstack-ai

Next up: e-commerce, social, PM and learning templates. What should ship first? 👇

---

## 3. Show HN

**Title:**
Show HN: Hyperstart – one command to a working AI SaaS (auth, DB, OpenAI/Claude, Stripe)

**URL:** https://github.com/myselfshravan/hyperstart-fullstack-ai

**First comment:**

Hi HN. I kept rebuilding the same first week for every AI side project: Supabase auth, a profiles table with RLS, an API route per model provider, usage limits, Stripe Checkout and webhooks. Hyperstart does all of it in one command: `npx hyperstart-fullstack-ai my-app`.

It runs the official create-next-app and then layers typed files on top, so you start on current Next.js, not a boilerplate frozen two years ago. What you get:

- Supabase email/password auth, plus a SQL migration (profiles, generations, RLS, new-user trigger)
- `generateText()` over OpenAI and Anthropic, with a model allowlist shared by the UI and the API
- an API route that verifies the Supabase access token and records each generation on the server. The browser can only read its own rows, so users can't edit their own limits.
- a quota that holds under concurrency. Each request claims a generation with one atomic `UPDATE … WHERE usage_count < usage_limit` in a SQL function only the service role can call. There's no read-then-write race, and a failed model call refunds the credit.
- a `/dashboard` with a chat UI and a live usage meter
- Stripe Checkout and a webhook that upgrades plans, resets the monthly quota on each paid renewal and downgrades on cancel
- `db:push`, `db:types` and `stripe:listen` scripts merged into your package.json

The generated app passes `tsc`, `next build` and lint before you change anything. There's a script in the repo that scaffolds a real app and checks exactly that.

It's MIT, and the CLI has one runtime dependency. I'd love feedback on the security model, and on which template to build next (e-commerce, social, project management, learning).
