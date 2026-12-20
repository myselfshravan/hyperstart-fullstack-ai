import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { generate, scaffoldCommand } from "../lib/generate.js";
import { tmpDir, fakeNextProject, read } from "./helpers.js";

const quiet = async (fn) => {
    const { log, warn } = console;
    console.log = console.warn = () => {};
    try {
        return await fn();
    } finally {
        console.log = log;
        console.warn = warn;
    }
};

// Stub runner: records commands and fakes what create-next-app would leave on disk.
const stubRun = (cwd, commands) => (cmd) => {
    commands.push(cmd);
    if (cmd.startsWith("npx create-next-app")) fakeNextProject(path.join(cwd, "demo"));
};

test("Next.js + shadcn/ui + AI SaaS generates without touching vite.config.js (default-path crash)", async () => {
    const cwd = tmpDir();
    const commands = [];
    const projectPath = await quiet(() =>
        generate(
            {
                projectName: "demo",
                framework: "nextjs",
                template: "ai-saas",
                cssFramework: "Tailwind + shadcn/ui",
                shadcnComponents: ["button", "card"],
                aiProviders: ["openai"],
                includePayments: true,
                isPWA: true, // ignored on Next.js
            },
            { cwd, run: stubRun(cwd, commands) }
        )
    );

    assert.equal(projectPath, path.join(cwd, "demo"));
    assert.ok(!fs.existsSync(path.join(projectPath, "vite.config.js")));
    assert.ok(!commands.some((c) => c.includes("vite-plugin-pwa")), "PWA is Vite-only");
    assert.ok(!commands.some((c) => c.includes("@tailwindcss/vite")), "no Vite Tailwind plugin on Next.js");
    assert.ok(!commands.some((c) => c.includes("react-router-dom")), "no react-router on Next.js");
    assert.ok(commands.some((c) => c.includes("@supabase/supabase-js") && c.includes("openai") && c.includes("stripe")));

    const css = read(projectPath, "src/app/globals.css");
    assert.match(css, /^@import "tailwindcss";/);
    assert.doesNotMatch(css, /@tailwind base/);
    assert.ok(!fs.existsSync(path.join(projectPath, "tailwind.config.js")), "Tailwind v4 needs no config file");
    assert.ok(fs.existsSync(path.join(projectPath, "src/components/ui/button.jsx")));
    assert.ok(fs.existsSync(path.join(projectPath, "src/app/dashboard/page.tsx")));
});

test("the real runner is restored after generate()", async () => {
    const cwd = tmpDir();
    await quiet(() => generate({ projectName: "demo", aiProviders: ["openai"] }, { cwd, run: stubRun(cwd, []) }));
    const { setRunner } = await import("../lib/utils.js");
    const current = setRunner();
    assert.notEqual(current.name, "", "a runner is installed");
    setRunner(current);
});

test("scaffold commands are non-interactive", () => {
    assert.match(scaffoldCommand("nextjs", "x"), /--yes/);
    assert.match(scaffoldCommand("vite", "x"), /--no-interactive/);
});
