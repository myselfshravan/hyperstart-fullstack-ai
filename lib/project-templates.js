import fs from 'fs';
import path from 'path';
import { writeFile, createFolder } from './utils.js';

// Default models. Keep these in one place so they are easy to bump.
export const DEFAULT_MODELS = {
    openai: [
        { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' },
    ],
    anthropic: [
        { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
        { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
    ],
};

export const SUPPORTED_AI_PROVIDERS = Object.keys(DEFAULT_MODELS);

export const applyProjectTemplate = (projectPath, templateName, projectName, framework, options = {}) => {
    if (templateName !== 'ai-saas') return; // 'basic' is handled by generate(); others are not built yet.

    if (framework !== 'nextjs') {
        console.warn('⚠️  The AI SaaS template needs Next.js (API routes). Skipping template files on Vite.');
        return;
    }

    console.log(`🔧 Configuring ${templateName}...`);
    createAISaasTemplate(projectPath, { ...options, projectName });
    createEnvironmentConfig(projectPath, options);
    createDeploymentConfig(projectPath, options);
    console.log(`✅ ${templateName} application generated`);
};

// ---------------------------------------------------------------------------
// AI SaaS Platform (Next.js App Router)
// ---------------------------------------------------------------------------
export const createAISaasTemplate = (projectPath, options = {}) => {
    const providers = (options.aiProviders || []).filter((p) => SUPPORTED_AI_PROVIDERS.includes(p));
    const aiProviders = providers.length > 0 ? providers : ['openai'];
    const includePayments = Boolean(options.includePayments);
    const ui = uiClasses(Boolean(options.useShadcnUI));

    createSupabaseConfig(projectPath);
    createAIProviderConfig(projectPath, aiProviders);
    createAuthComponents(projectPath, ui);
    createAIComponents(projectPath, aiProviders, ui);
    createAPIRoutes(projectPath, includePayments);
    createDashboardComponents(projectPath, ui, includePayments);
    createLandingPage(projectPath, ui);
    if (includePayments) {
        createStripeConfig(projectPath);
        createBillingComponents(projectPath, ui);
    }
    createDatabaseSchema(projectPath, aiProviders);
    createSupabaseCLIConfig(projectPath, options.projectName || path.basename(projectPath));

    console.log(`🤖 AI SaaS configured:`);
    console.log(`   • AI providers: ${aiProviders.join(', ')}`);
    console.log(`   • Supabase auth + Postgres with row-level security`);
    console.log(`   • Dashboard with usage limits at /dashboard`);
    if (includePayments) console.log(`   • Stripe checkout + webhooks`);
};

// Class names: shadcn theme tokens when the shadcn CSS is installed, plain Tailwind otherwise.
const uiClasses = (shadcn) => shadcn
    ? {
        card: 'rounded-lg border bg-card text-card-foreground shadow-sm p-6',
        muted: 'text-muted-foreground',
        input: 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm',
        button: 'inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50',
        ghost: 'inline-flex items-center justify-center rounded-md border px-3 py-1.5 text-sm hover:bg-accent',
        bubbleUser: 'bg-primary text-primary-foreground',
        bubbleAI: 'bg-muted',
        bar: 'bg-primary',
        barTrack: 'bg-muted',
        error: 'text-destructive',
    }
    : {
        card: 'rounded-lg border border-gray-200 bg-white shadow-sm p-6',
        muted: 'text-gray-500',
        input: 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm',
        button: 'inline-flex items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50',
        ghost: 'inline-flex items-center justify-center rounded-md border border-gray-300 px-3 py-1.5 text-sm hover:bg-gray-50',
        bubbleUser: 'bg-blue-600 text-white',
        bubbleAI: 'bg-gray-100',
        bar: 'bg-blue-600',
        barTrack: 'bg-gray-100',
        error: 'text-red-600',
    };

const src = (projectPath, ...parts) => path.join(projectPath, 'src', ...parts);

// --- Supabase --------------------------------------------------------------
const createSupabaseConfig = (projectPath) => {
    const clientContent = `import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

// Browser + server safe client (anon key, row-level security applies).
export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export type Profile = {
  id: string
  email: string
  full_name: string | null
  avatar_url: string | null
  subscription_status: 'free' | 'pro' | 'enterprise'
  usage_count: number
  usage_limit: number
  stripe_customer_id: string | null
  created_at: string
  updated_at: string
}

export type Generation = {
  id: string
  user_id: string
  type: 'text' | 'image' | 'code'
  prompt: string
  result: string
  tokens_used: number
  provider: string
  model: string
  created_at: string
}
`;

    const adminContent = `import { createClient, type User } from '@supabase/supabase-js'

// SERVER ONLY. Uses the service-role key, which bypasses row-level security.
// Never import this file from a 'use client' component.
export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local')
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

// Resolve the signed-in user from an "Authorization: Bearer <access_token>" header.
export async function getUserFromRequest(request: Request): Promise<User | null> {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token) return null
  const { data, error } = await getSupabaseAdmin().auth.getUser(token)
  if (error || !data.user) return null
  return data.user
}
`;

    writeFile(src(projectPath, 'lib', 'supabase', 'client.ts'), clientContent);
    writeFile(src(projectPath, 'lib', 'supabase', 'admin.ts'), adminContent);
};

// --- AI providers ----------------------------------------------------------
const createAIProviderConfig = (projectPath, providers) => {
    const has = (p) => providers.includes(p);
    const providerUnion = providers.map((p) => `'${p}'`).join(' | ');
    const models = Object.fromEntries(providers.map((p) => [p, DEFAULT_MODELS[p]]));

    const content = `// SERVER ONLY: reads secret API keys. Import from API routes, never from client components.
${has('openai') ? "import OpenAI from 'openai'\n" : ''}${has('anthropic') ? "import Anthropic from '@anthropic-ai/sdk'\n" : ''}import { AI_MODELS, type AIProvider } from './models'

export interface AIRequest {
  provider: AIProvider
  model: string
  prompt: string
  maxTokens?: number
}

export interface AIResponse {
  text: string
  tokensUsed: number
  provider: AIProvider
  model: string
}

export function isSupportedModel(provider: string, model: string): provider is AIProvider {
  const list = (AI_MODELS as Record<string, { id: string }[] | undefined>)[provider]
  return Boolean(list?.some((m) => m.id === model))
}

// One function, every provider.
export async function generateText(request: AIRequest): Promise<AIResponse> {
  const maxTokens = request.maxTokens ?? 1000

  switch (request.provider) {
${has('openai') ? `    case 'openai': {
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
      const completion = await openai.chat.completions.create({
        model: request.model,
        messages: [{ role: 'user', content: request.prompt }],
        max_completion_tokens: maxTokens,
      })
      return {
        text: completion.choices[0]?.message?.content ?? '',
        tokensUsed: completion.usage?.total_tokens ?? 0,
        provider: 'openai',
        model: request.model,
      }
    }
` : ''}${has('anthropic') ? `    case 'anthropic': {
      const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
      const message = await anthropic.messages.create({
        model: request.model,
        max_tokens: maxTokens,
        messages: [{ role: 'user', content: request.prompt }],
      })
      const text = message.content
        .map((block) => (block.type === 'text' ? block.text : ''))
        .join('')
      return {
        text,
        tokensUsed: (message.usage?.input_tokens ?? 0) + (message.usage?.output_tokens ?? 0),
        provider: 'anthropic',
        model: request.model,
      }
    }
` : ''}    default:
      throw new Error('Unsupported AI provider: ' + String(request.provider))
  }
}
`;

    const modelsContent = `// Safe to import anywhere (no secrets). Add models here to offer them in the UI.
export type AIProvider = ${providerUnion}

export const AI_MODELS: Record<AIProvider, { id: string; name: string }[]> = ${JSON.stringify(models, null, 2)}

export const DEFAULT_PROVIDER: AIProvider = '${providers[0]}'
`;

    writeFile(src(projectPath, 'lib', 'ai', 'providers.ts'), content);
    writeFile(src(projectPath, 'lib', 'ai', 'models.ts'), modelsContent);
};

// --- Auth (Supabase) -------------------------------------------------------
const createAuthComponents = (projectPath, ui) => {
    const authHookContent = `'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase, type Profile } from '@/lib/supabase/client'

interface AuthContextType {
  user: User | null
  session: Session | null
  profile: Profile | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string, fullName: string) => Promise<void>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null)
      return
    }
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single()
    if (error) console.error('Error loading profile:', error.message)
    setProfile((data as Profile | null) ?? null)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      await loadProfile(data.session?.user.id)
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      void loadProfile(nextSession?.user.id)
    })
    return () => subscription.unsubscribe()
  }, [loadProfile])

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
  }

  const signUp = async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    })
    if (error) throw error
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }

  const refreshProfile = useCallback(
    () => loadProfile(session?.user.id),
    [loadProfile, session?.user.id]
  )

  return (
    <AuthContext.Provider
      value={{ user: session?.user ?? null, session, profile, loading, signIn, signUp, signOut, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
`;

    const authFormContent = `'use client'

import { useState, type FormEvent } from 'react'
import { useAuth } from '@/hooks/useAuth'

export function AuthForm() {
  const { signIn, signUp } = useAuth()
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      if (mode === 'sign-in') {
        await signIn(email, password)
      } else {
        await signUp(email, password, fullName)
        setNotice('Check your inbox to confirm your email, then sign in.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="${ui.card} mx-auto w-full max-w-sm space-y-4">
      <h1 className="text-xl font-semibold">{mode === 'sign-in' ? 'Sign in' : 'Create your account'}</h1>
      {mode === 'sign-up' && (
        <input className="${ui.input}" placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
      )}
      <input className="${ui.input}" type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className="${ui.input}" type="password" required minLength={6} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <p className="text-sm ${ui.error}">{error}</p>}
      {notice && <p className="text-sm ${ui.muted}">{notice}</p>}
      <button type="submit" disabled={busy} className="${ui.button} w-full">
        {busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Sign up'}
      </button>
      <button
        type="button"
        className="w-full text-sm ${ui.muted} underline"
        onClick={() => setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')}
      >
        {mode === 'sign-in' ? 'No account? Sign up' : 'Have an account? Sign in'}
      </button>
    </form>
  )
}
`;

    writeFile(src(projectPath, 'hooks', 'useAuth.tsx'), authHookContent);
    writeFile(src(projectPath, 'components', 'auth', 'AuthForm.tsx'), authFormContent);
};

// --- AI chat component (client) ---------------------------------------------
const createAIComponents = (projectPath, providers, ui) => {
    const content = `'use client'

import { useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { AI_MODELS, DEFAULT_PROVIDER, type AIProvider } from '@/lib/ai/models'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
}

const PROVIDERS = Object.keys(AI_MODELS) as AIProvider[]

export function AIChat() {
  const { session, refreshProfile } = useAuth()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [provider, setProvider] = useState<AIProvider>(DEFAULT_PROVIDER)
  const [model, setModel] = useState<string>(AI_MODELS[DEFAULT_PROVIDER][0].id)

  const changeProvider = (next: AIProvider) => {
    setProvider(next)
    setModel(AI_MODELS[next][0].id)
  }

  const handleSend = async () => {
    const prompt = input.trim()
    if (!prompt || !session) return

    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'user', content: prompt }])
    setInput('')
    setError(null)
    setIsGenerating(true)

    try {
      const response = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + session.access_token,
        },
        body: JSON.stringify({ provider, model, prompt }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Request failed')

      setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'assistant', content: data.text }])
      await refreshProfile()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="${ui.card} space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">AI Assistant</h2>
        <div className="flex gap-2">
          <select
            aria-label="Provider"
            value={provider}
            onChange={(e) => changeProvider(e.target.value as AIProvider)}
            className="${ui.input} w-auto"
          >
            {PROVIDERS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select
            aria-label="Model"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="${ui.input} w-auto"
          >
            {AI_MODELS[provider].map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="min-h-[320px] max-h-[60vh] space-y-3 overflow-y-auto rounded-md border p-4">
        {messages.length === 0 && (
          <p className="text-center ${ui.muted}">Ask anything to get started.</p>
        )}
        {messages.map((message) => (
          <div key={message.id} className={message.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <div
              className={
                'max-w-[80%] whitespace-pre-wrap rounded-lg p-3 ' +
                (message.role === 'user' ? '${ui.bubbleUser}' : '${ui.bubbleAI}')
              }
            >
              {message.content}
            </div>
          </div>
        ))}
        {isGenerating && <p className="${ui.muted}">Thinking…</p>}
      </div>

      {error && <p className="text-sm ${ui.error}">{error}</p>}

      <div className="flex gap-2">
        <textarea
          placeholder="Type your message… (Enter to send, Shift+Enter for a new line)"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void handleSend()
            }
          }}
          className="${ui.input} flex-1 resize-none"
          rows={3}
        />
        <button onClick={() => void handleSend()} disabled={!input.trim() || isGenerating} className="${ui.button} self-end">
          {isGenerating ? 'Sending…' : 'Send'}
        </button>
      </div>
    </div>
  )
}
`;

    writeFile(src(projectPath, 'components', 'ai', 'AIChat.tsx'), content);
};

// --- API routes ------------------------------------------------------------
const createAPIRoutes = (projectPath, includePayments) => {
    const generateRoute = `import { NextResponse } from 'next/server'
import { generateText, isSupportedModel, type AIResponse } from '@/lib/ai/providers'
import { getSupabaseAdmin, getUserFromRequest } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  // Identity comes from the verified Supabase access token, never from the request body.
  const user = await getUserFromRequest(request)
  if (!user) {
    return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const provider = String(body?.provider ?? '')
  const model = String(body?.model ?? '')
  const prompt = String(body?.prompt ?? '').trim()

  if (!prompt || prompt.length > 8000) {
    return NextResponse.json({ error: 'Prompt must be 1-8000 characters.' }, { status: 400 })
  }
  if (!isSupportedModel(provider, model)) {
    return NextResponse.json({ error: 'Unknown provider or model.' }, { status: 400 })
  }

  const admin = getSupabaseAdmin()

  // Reserve one generation with a single atomic UPDATE (claim_generation in the
  // migration), so a burst of parallel requests can't slip past the limit.
  const { data: claimed, error: claimError } = await admin.rpc('claim_generation', { p_user_id: user.id })
  if (claimError) {
    console.error('claim_generation failed:', claimError.message)
    return NextResponse.json({ error: 'Usage check failed. Did you run the migration?' }, { status: 500 })
  }
  if (claimed !== true) {
    const { data: profile } = await admin.from('profiles').select('id').eq('id', user.id).maybeSingle()
    return profile
      ? NextResponse.json({ error: 'Usage limit reached. Upgrade your plan to keep going.' }, { status: 429 })
      : NextResponse.json({ error: 'Profile not found. Did you run the migration?' }, { status: 404 })
  }

  let response: AIResponse
  try {
    response = await generateText({ provider, model, prompt })
  } catch (error) {
    console.error('AI generation error:', error)
    // The model call failed: give the reserved generation back.
    await admin.rpc('refund_generation', { p_user_id: user.id })
    return NextResponse.json({ error: 'Failed to generate a response.' }, { status: 502 })
  }

  const { error: saveError } = await admin.from('generations').insert({
    user_id: user.id,
    type: 'text',
    prompt,
    result: response.text,
    tokens_used: response.tokensUsed,
    provider: response.provider,
    model: response.model,
  })
  if (saveError) console.error('Could not save the generation:', saveError.message)

  return NextResponse.json({
    text: response.text,
    tokensUsed: response.tokensUsed,
    provider: response.provider,
    model: response.model,
  })
}
`;
    writeFile(src(projectPath, 'app', 'api', 'ai', 'generate', 'route.ts'), generateRoute);

    if (!includePayments) return;

    const webhookRoute = `import { NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { getStripe } from '@/lib/stripe/config'
import { PLANS } from '@/lib/stripe/plans'
import { getSupabaseAdmin } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  const body = await request.text()
  const signature = request.headers.get('stripe-signature')
  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 })
  }

  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch (error) {
    console.error('Webhook signature verification failed:', error)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  const admin = getSupabaseAdmin()

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session
      const userId = session.metadata?.userId
      const plan = session.metadata?.plan === 'enterprise' ? 'enterprise' : 'pro'
      if (userId) {
        await admin
          .from('profiles')
          .update({
            subscription_status: plan,
            usage_limit: PLANS[plan].credits,
            stripe_customer_id: typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', userId)
      }
      break
    }
    case 'invoice.paid': {
      // Each paid renewal starts a new billing period: the monthly quota starts over.
      const invoice = event.data.object as Stripe.Invoice
      const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id
      if (invoice.billing_reason === 'subscription_cycle' && customerId) {
        await admin
          .from('profiles')
          .update({ usage_count: 0, updated_at: new Date().toISOString() })
          .eq('stripe_customer_id', customerId)
      }
      break
    }
    case 'customer.subscription.deleted': {
      const subscription = event.data.object as Stripe.Subscription
      const customerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id
      await admin
        .from('profiles')
        .update({
          subscription_status: 'free',
          usage_limit: PLANS.free.credits,
          updated_at: new Date().toISOString(),
        })
        .eq('stripe_customer_id', customerId)
      break
    }
  }

  return NextResponse.json({ received: true })
}
`;
    writeFile(src(projectPath, 'app', 'api', 'billing', 'webhook', 'route.ts'), webhookRoute);
};

// --- Stripe ----------------------------------------------------------------
const createStripeConfig = (projectPath) => {
    const plansContent = `// Safe to import anywhere (no secrets). Price IDs are resolved on the server.
export type PlanId = 'free' | 'pro' | 'enterprise'

export const PLANS: Record<PlanId, { name: string; price: number; credits: number; features: string[] }> = {
  free: {
    name: 'Free',
    price: 0,
    credits: 10,
    features: ['10 AI generations', 'All models'],
  },
  pro: {
    name: 'Pro',
    price: 29,
    credits: 1000,
    features: ['1,000 AI generations a month', 'Priority support', 'All models'],
  },
  enterprise: {
    name: 'Enterprise',
    price: 99,
    credits: 5000,
    features: ['5,000 AI generations a month', 'Priority support', 'All models', 'API access'],
  },
}
`;

    // No pinned apiVersion: the SDK uses the API version it was built against.
    const configContent = `// SERVER ONLY: uses the Stripe secret key.
import Stripe from 'stripe'

let client: Stripe | null = null

// Created on first use so builds work without Stripe keys.
export function getStripe(): Stripe {
  if (!client) {
    const key = process.env.STRIPE_SECRET_KEY
    if (!key) throw new Error('Set STRIPE_SECRET_KEY in .env.local')
    client = new Stripe(key)
  }
  return client
}

export const PRICE_IDS = {
  pro: process.env.STRIPE_PRO_PRICE_ID,
  enterprise: process.env.STRIPE_ENTERPRISE_PRICE_ID,
} as const

export async function createCheckoutSession(options: {
  priceId: string
  userId: string
  email?: string
  plan: keyof typeof PRICE_IDS
  successUrl: string
  cancelUrl: string
}) {
  return getStripe().checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price: options.priceId, quantity: 1 }],
    customer_email: options.email,
    client_reference_id: options.userId,
    metadata: { userId: options.userId, plan: options.plan },
    success_url: options.successUrl,
    cancel_url: options.cancelUrl,
  })
}

export async function createPortalSession(customerId: string, returnUrl: string) {
  return getStripe().billingPortal.sessions.create({ customer: customerId, return_url: returnUrl })
}
`;

    writeFile(src(projectPath, 'lib', 'stripe', 'plans.ts'), plansContent);
    writeFile(src(projectPath, 'lib', 'stripe', 'config.ts'), configContent);
};

const createBillingComponents = (projectPath, ui) => {
    const checkoutRoute = `import { NextResponse } from 'next/server'
import { createCheckoutSession, PRICE_IDS } from '@/lib/stripe/config'
import { getUserFromRequest } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  const user = await getUserFromRequest(request)
  if (!user) {
    return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const plan = body?.plan === 'enterprise' ? 'enterprise' : body?.plan === 'pro' ? 'pro' : null
  const priceId = plan ? PRICE_IDS[plan] : undefined
  if (!plan || !priceId) {
    return NextResponse.json({ error: 'Unknown plan, or its STRIPE_*_PRICE_ID is not set.' }, { status: 400 })
  }

  const origin = new URL(request.url).origin
  const session = await createCheckoutSession({
    priceId,
    plan,
    userId: user.id,
    email: user.email,
    successUrl: origin + '/dashboard?checkout=success',
    cancelUrl: origin + '/dashboard?checkout=cancelled',
  })

  return NextResponse.json({ url: session.url })
}
`;

    const pricingContent = `'use client'

import { useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { PLANS, type PlanId } from '@/lib/stripe/plans'

export function PricingPlans() {
  const { session, profile } = useAuth()
  const [pending, setPending] = useState<PlanId | null>(null)
  const [error, setError] = useState<string | null>(null)

  const upgrade = async (plan: PlanId) => {
    if (!session) return
    setPending(plan)
    setError(null)
    try {
      const response = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
        body: JSON.stringify({ plan }),
      })
      const data = await response.json()
      if (!response.ok || !data.url) throw new Error(data.error ?? 'Checkout failed')
      window.location.assign(data.url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed')
      setPending(null)
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Plans</h2>
      {error && <p className="text-sm ${ui.error}">{error}</p>}
      <div className="grid gap-4 md:grid-cols-3">
        {(Object.keys(PLANS) as PlanId[]).map((id) => {
          const plan = PLANS[id]
          const current = (profile?.subscription_status ?? 'free') === id
          return (
            <div key={id} className="${ui.card} flex flex-col gap-3">
              <div>
                <h3 className="font-semibold">{plan.name}</h3>
                <p className="text-2xl font-bold">
                  {'$' + plan.price}
                  <span className="text-sm font-normal ${ui.muted}">/mo</span>
                </p>
              </div>
              <ul className="flex-1 space-y-1 text-sm ${ui.muted}">
                {plan.features.map((feature) => (
                  <li key={feature}>✓ {feature}</li>
                ))}
              </ul>
              {current ? (
                <span className="text-sm font-medium">Current plan</span>
              ) : id === 'free' ? null : (
                <button className="${ui.button}" disabled={pending !== null} onClick={() => void upgrade(id)}>
                  {pending === id ? 'Redirecting…' : 'Upgrade'}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
`;

    writeFile(src(projectPath, 'app', 'api', 'billing', 'checkout', 'route.ts'), checkoutRoute);
    writeFile(src(projectPath, 'components', 'billing', 'PricingPlans.tsx'), pricingContent);
};

// --- Dashboard + landing ---------------------------------------------------
const createDashboardComponents = (projectPath, ui, includePayments) => {
    // A nested layout provides auth to /dashboard without patching the root layout.
    const layoutContent = `import { AuthProvider } from '@/hooks/useAuth'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>
}
`;

    const usageContent = `'use client'

import type { Profile } from '@/lib/supabase/client'

export function UsageMeter({ profile }: { profile: Profile | null }) {
  const used = profile?.usage_count ?? 0
  const limit = profile?.usage_limit ?? 0
  const percent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0

  return (
    <div className="${ui.card} space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Usage</h2>
        <span className="text-sm ${ui.muted}">
          {used} / {limit} generations · {profile?.subscription_status ?? 'free'} plan
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full ${ui.barTrack}">
        <div className="h-full ${ui.bar} transition-all" style={{ width: percent + '%' }} />
      </div>
    </div>
  )
}
`;

    const pageContent = `'use client'

import { useAuth } from '@/hooks/useAuth'
import { AuthForm } from '@/components/auth/AuthForm'
import { AIChat } from '@/components/ai/AIChat'
import { UsageMeter } from '@/components/dashboard/UsageMeter'
${includePayments ? "import { PricingPlans } from '@/components/billing/PricingPlans'\n" : ''}
export default function DashboardPage() {
  const { user, profile, loading, signOut } = useAuth()

  if (loading) {
    return <main className="flex min-h-screen items-center justify-center ${ui.muted}">Loading…</main>
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center p-6">
        <AuthForm />
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm ${ui.muted}">{user.email}</p>
        </div>
        <button className="${ui.ghost}" onClick={() => void signOut()}>Sign out</button>
      </header>
      <UsageMeter profile={profile} />
      <AIChat />
${includePayments ? '      <PricingPlans />\n' : ''}    </main>
  )
}
`;

    writeFile(src(projectPath, 'app', 'dashboard', 'layout.tsx'), layoutContent);
    writeFile(src(projectPath, 'app', 'dashboard', 'page.tsx'), pageContent);
    writeFile(src(projectPath, 'components', 'dashboard', 'UsageMeter.tsx'), usageContent);
};

const createLandingPage = (projectPath, ui) => {
    const content = `import Link from 'next/link'

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">Your AI product starts here.</h1>
      <p className="max-w-xl ${ui.muted}">
        Auth, database, AI models and billing are already wired. Edit <code>src/app/page.tsx</code> to make this page yours.
      </p>
      <Link href="/dashboard" className="${ui.button}">Open the dashboard</Link>
    </main>
  )
}
`;
    writeFile(src(projectPath, 'app', 'page.tsx'), content);
};

// --- Database --------------------------------------------------------------
const createDatabaseSchema = (projectPath, providers) => {
    const schemaContent = `-- Profiles: one row per auth user, created by trigger.
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  subscription_status TEXT NOT NULL DEFAULT 'free' CHECK (subscription_status IN ('free', 'pro', 'enterprise')),
  usage_count INTEGER NOT NULL DEFAULT 0,
  usage_limit INTEGER NOT NULL DEFAULT 10,
  stripe_customer_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Generations: every AI response, for history and analytics.
CREATE TABLE IF NOT EXISTS public.generations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('text', 'image', 'code')),
  prompt TEXT NOT NULL,
  result TEXT NOT NULL,
  tokens_used INTEGER NOT NULL DEFAULT 0,
  provider TEXT NOT NULL DEFAULT '${providers[0]}',
  model TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS generations_user_id_created_at_idx ON public.generations (user_id, created_at DESC);

-- Row-level security: users can READ their own rows.
-- All writes (usage counters, plan changes, generations) happen on the server
-- with the service-role key, so users cannot raise their own limits.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT USING ((SELECT auth.uid()) = id);
CREATE POLICY "Users can view own generations" ON public.generations
  FOR SELECT USING ((SELECT auth.uid()) = user_id);

-- Usage metering. claim_generation reserves one generation in a single atomic
-- UPDATE: concurrent calls queue on the row lock and re-check the limit, so a
-- burst of parallel requests can never overshoot usage_limit.
CREATE OR REPLACE FUNCTION public.claim_generation(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SET search_path = ''
AS $$
  WITH claimed AS (
    UPDATE public.profiles
    SET usage_count = usage_count + 1, updated_at = NOW()
    WHERE id = p_user_id AND usage_count < usage_limit
    RETURNING id
  )
  SELECT EXISTS (SELECT 1 FROM claimed);
$$;

-- Gives a reserved generation back when the model call fails.
CREATE OR REPLACE FUNCTION public.refund_generation(p_user_id UUID)
RETURNS VOID
LANGUAGE sql
SET search_path = ''
AS $$
  UPDATE public.profiles
  SET usage_count = GREATEST(usage_count - 1, 0), updated_at = NOW()
  WHERE id = p_user_id;
$$;

-- Only the server (service role) may meter usage. Browsers can't call these.
REVOKE EXECUTE ON FUNCTION public.claim_generation(UUID), public.refund_generation(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_generation(UUID), public.refund_generation(UUID) TO service_role;

-- Create a profile for every new user.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (new.id, new.email, new.raw_user_meta_data->>'full_name');
  RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
`;

    writeFile(path.join(projectPath, 'supabase', 'migrations', '20250101000000_initial.sql'), schemaContent);
};

// `supabase link` and `supabase db push` refuse to run without a config file
// (normally written by `supabase init`). project_id is the only required key;
// every other setting falls back to the CLI default.
const createSupabaseCLIConfig = (projectPath, projectId) => {
    const configContent = `# Supabase CLI settings. Every key not listed here uses the CLI default:
# https://supabase.com/docs/guides/local-development/cli/config
project_id = ${JSON.stringify(projectId)}
`;
    // Local CLI state written by \`supabase link\` / \`supabase start\`; never commit it.
    const gitignoreContent = `.branches
.temp
`;
    writeFile(path.join(projectPath, 'supabase', 'config.toml'), configContent);
    writeFile(path.join(projectPath, 'supabase', '.gitignore'), gitignoreContent);
};

// --- Environment, deployment, package.json --------------------------------
const createEnvironmentConfig = (projectPath, options) => {
    const { aiProviders = [], includePayments } = options;
    let envContent = `# Supabase (Project Settings -> API)
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
# Server only. Never expose this to the browser.
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
`;
    if (aiProviders.includes('openai')) {
        envContent += `\n# OpenAI\nOPENAI_API_KEY=your_openai_api_key\n`;
    }
    if (aiProviders.includes('anthropic')) {
        envContent += `\n# Anthropic\nANTHROPIC_API_KEY=your_anthropic_api_key\n`;
    }
    if (includePayments) {
        envContent += `
# Stripe
STRIPE_SECRET_KEY=your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=your_stripe_webhook_secret
STRIPE_PRO_PRICE_ID=price_xxx
STRIPE_ENTERPRISE_PRICE_ID=price_xxx
`;
    }

    writeFile(path.join(projectPath, '.env.example'), envContent);
};

export const generatedScripts = (includePayments) => ({
    'db:push': 'supabase db push',
    'db:types': 'supabase gen types typescript --linked > src/types/supabase.ts',
    ...(includePayments ? { 'stripe:listen': 'stripe listen --forward-to localhost:3000/api/billing/webhook' } : {}),
});

/**
 * Merge scripts into an existing package.json. Existing keys always win.
 * @returns {boolean} true if package.json was updated
 */
export const mergePackageScripts = (projectPath, scripts) => {
    const packageJsonPath = path.join(projectPath, 'package.json');
    if (!fs.existsSync(packageJsonPath)) {
        console.warn('⚠️  package.json not found; skipped adding db:* scripts.');
        return false;
    }
    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    const existing = pkg.scripts || {};
    const added = Object.fromEntries(Object.entries(scripts).filter(([name]) => !(name in existing)));
    pkg.scripts = { ...existing, ...added };
    fs.writeFileSync(packageJsonPath, JSON.stringify(pkg, null, 2) + '\n');
    return true;
};

const createDeploymentConfig = (projectPath, options) => {
    const vercelConfig = {
        $schema: 'https://openapi.vercel.sh/vercel.json',
        framework: 'nextjs',
    };
    writeFile(path.join(projectPath, 'vercel.json'), JSON.stringify(vercelConfig, null, 2) + '\n');

    createFolder(src(projectPath, 'types'));
    mergePackageScripts(projectPath, generatedScripts(Boolean(options.includePayments)));
};
