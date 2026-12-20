#!/usr/bin/env node
// Real end-to-end check (needs network, ~2-5 min). Not part of `npm test` or CI.
//
//   node scripts/e2e-scaffold.mjs <target-dir> [--build] [--vite]
//
// Scaffolds the flagship path (Next.js + Tailwind + shadcn/ui + AI SaaS + OpenAI + Claude + Stripe)
// into <target-dir>, then type-checks it with `tsc --noEmit`. With --build it also runs
// `next build` using placeholder env values. With --vite it scaffolds the Vite basic path and builds it.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { generate } from "../lib/generate.js";
import { buildQuestions } from "../lib/prompts.js";

// Every shadcn/ui component the menu offers, so each one is compiled.
const ALL_COMPONENTS = buildQuestions()
    .find((q) => q.name === "shadcnComponents")
    .choices.map((c) => c.value);

const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--"));
if (!target) {
    console.error("Usage: node scripts/e2e-scaffold.mjs <target-dir> [--build] [--vite]");
    process.exit(2);
}
const projectPath = path.resolve(target);
if (fs.existsSync(projectPath)) {
    console.error(`Refusing to overwrite existing ${projectPath}`);
    process.exit(2);
}
fs.mkdirSync(path.dirname(projectPath), { recursive: true });

const vite = args.includes("--vite");
const answers = vite
    ? {
          projectName: path.basename(projectPath),
          framework: "vite",
          template: "basic",
          cssFramework: "Tailwind + shadcn/ui",
          shadcnComponents: ALL_COMPONENTS,
          isPWA: true,
      }
    : {
          projectName: path.basename(projectPath),
          framework: "nextjs",
          template: "ai-saas",
          cssFramework: "Tailwind + shadcn/ui",
          shadcnComponents: ALL_COMPONENTS,
          aiProviders: ["openai", "anthropic"],
          includePayments: true,
      };

const sh = (cmd, env = {}) => {
    console.log(`\n$ ${cmd}`);
    execSync(cmd, { stdio: "inherit", cwd: projectPath, env: { ...process.env, ...env } });
};

await generate(answers, { cwd: path.dirname(projectPath) });

if (vite) {
    sh("npm run build");
} else {
    sh("npx tsc --noEmit");
    if (args.includes("--build")) {
        // Placeholder values: enough for `next build` to compile and prerender, never used for real calls.
        sh("npm run build", {
            NEXT_PUBLIC_SUPABASE_URL: "https://placeholder.supabase.co",
            NEXT_PUBLIC_SUPABASE_ANON_KEY: "placeholder-anon-key",
            NEXT_TELEMETRY_DISABLED: "1",
        });
    }
}
console.log("\n✅ E2E OK:", projectPath);
