import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { applyProjectTemplate, mergePackageScripts } from "../lib/project-templates.js";
import { tmpDir, fakeNextProject, listFiles, read } from "./helpers.js";

const scaffold = (options) => {
    const projectPath = path.join(tmpDir(), "app");
    fakeNextProject(projectPath);
    applyProjectTemplate(projectPath, "ai-saas", "app", "nextjs", {
        aiProviders: ["openai", "anthropic"],
        includePayments: true,
        useShadcnUI: true,
        ...options,
    });
    return projectPath;
};

test("writes the full AI SaaS app", () => {
    const projectPath = scaffold();
    const files = listFiles(projectPath);
    for (const expected of [
        "src/app/page.tsx",
        "src/app/dashboard/page.tsx",
        "src/app/dashboard/layout.tsx",
        "src/app/api/ai/generate/route.ts",
        "src/app/api/billing/checkout/route.ts",
        "src/app/api/billing/webhook/route.ts",
        "src/components/ai/AIChat.tsx",
        "src/components/auth/AuthForm.tsx",
        "src/components/billing/PricingPlans.tsx",
        "src/components/dashboard/UsageMeter.tsx",
        "src/hooks/useAuth.tsx",
        "src/lib/ai/providers.ts",
        "src/lib/ai/models.ts",
        "src/lib/supabase/client.ts",
        "src/lib/supabase/admin.ts",
        "src/lib/stripe/config.ts",
        "src/lib/stripe/plans.ts",
        "supabase/migrations/20250101000000_initial.sql",
        ".env.example",
        "vercel.json",
    ]) {
        assert.ok(files.includes(expected), `missing ${expected}`);
    }
});

test("client components never import server-only modules", () => {
    const projectPath = scaffold();
    const serverOnly = ["@/lib/ai/providers", "@/lib/stripe/config", "@/lib/supabase/admin", "openai", "@anthropic-ai/sdk", "stripe"];
    const clientFiles = listFiles(projectPath)
        .filter((f) => /\.(t|j)sx?$/.test(f))
        .filter((f) => read(projectPath, f).startsWith("'use client'"));
    assert.ok(clientFiles.length >= 5, "found client files");
    for (const file of clientFiles) {
        const source = read(projectPath, file);
        for (const mod of serverOnly) {
            assert.ok(!source.includes(`from '${mod}'`), `${file} imports ${mod}`);
        }
    }
});

test("AI route trusts the bearer token, not a body userId", () => {
    const projectPath = scaffold();
    const route = read(projectPath, "src/app/api/ai/generate/route.ts");
    assert.match(route, /getUserFromRequest\(request\)/);
    assert.doesNotMatch(route, /userId/);
    const admin = read(projectPath, "src/lib/supabase/admin.ts");
    assert.match(admin, /authorization/);
    assert.match(admin, /auth\.getUser\(token\)/);
    const chat = read(projectPath, "src/components/ai/AIChat.tsx");
    assert.match(chat, /Authorization: 'Bearer ' \+ session\.access_token/);
});

test("users cannot write their own usage limits (no UPDATE policy)", () => {
    const sql = read(scaffold(), "supabase/migrations/20250101000000_initial.sql");
    assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
    assert.doesNotMatch(sql, /FOR UPDATE/);
    assert.doesNotMatch(sql, /FOR INSERT/);
});

test("current model defaults and no pinned Stripe apiVersion", () => {
    const projectPath = scaffold();
    const models = read(projectPath, "src/lib/ai/models.ts");
    assert.match(models, /claude-sonnet-5-5/);
    assert.doesNotMatch(models, /claude-3|gpt-4|gpt-3\.5/);
    assert.doesNotMatch(read(projectPath, "src/lib/stripe/config.ts"), /apiVersion/);
});

test("only the chosen providers are imported", () => {
    const projectPath = scaffold({ aiProviders: ["anthropic"], includePayments: false });
    const providers = read(projectPath, "src/lib/ai/providers.ts");
    assert.match(providers, /@anthropic-ai\/sdk/);
    assert.doesNotMatch(providers, /from 'openai'/);
    assert.ok(!fs.existsSync(path.join(projectPath, "src/lib/stripe/config.ts")));
    assert.doesNotMatch(read(projectPath, "src/app/dashboard/page.tsx"), /PricingPlans/);
    assert.doesNotMatch(read(projectPath, ".env.example"), /STRIPE|OPENAI/);
});

test("package.json scripts are merged, existing scripts win", () => {
    const projectPath = scaffold();
    const pkg = JSON.parse(read(projectPath, "package.json"));
    assert.equal(pkg.scripts.dev, "next dev");
    assert.equal(pkg.scripts["db:push"], "custom push"); // pre-existing value kept
    assert.equal(pkg.scripts["db:types"], "supabase gen types typescript --linked > src/types/supabase.ts");
    assert.match(pkg.scripts["stripe:listen"], /api\/billing\/webhook/);
});

test("mergePackageScripts skips a missing package.json", () => {
    assert.equal(mergePackageScripts(tmpDir(), { a: "b" }), false);
});

test("non-AI templates and Vite write no AI SaaS files", () => {
    const projectPath = path.join(tmpDir(), "app");
    fakeNextProject(projectPath);
    applyProjectTemplate(projectPath, "ecommerce", "app", "nextjs", {});
    applyProjectTemplate(projectPath, "ai-saas", "app", "vite", {});
    assert.ok(!fs.existsSync(path.join(projectPath, "src/app/dashboard")));
});
