import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setupShadcnUI } from "../lib/shadcn-ui.js";
import { buildQuestions } from "../lib/prompts.js";
import { setRunner } from "../lib/utils.js";
import { tmpDir, listFiles, read } from "./helpers.js";

// Every shadcn/ui component the prompt offers.
const MENU = buildQuestions({ cwd: tmpDir() })
    .find((q) => q.name === "shadcnComponents")
    .choices.map((c) => c.value);

const generateUI = (framework) => {
    const projectPath = path.join(tmpDir(), "app");
    fs.mkdirSync(projectPath, { recursive: true });
    const commands = [];
    const previous = setRunner((cmd) => commands.push(cmd));
    try {
        setupShadcnUI(projectPath, MENU, framework);
    } finally {
        setRunner(previous);
    }
    const files = listFiles(projectPath).filter((f) => /\.jsx?$/.test(f));
    return { projectPath, files, commands };
};

test("the menu offers the components this test covers", () => {
    assert.deepEqual(MENU, ["button", "input", "card", "form", "select", "dialog", "toast", "checkbox"]);
});

test("every menu component is written as plain JavaScript (no TypeScript syntax)", () => {
    const { projectPath, files } = generateUI("nextjs");
    assert.ok(files.length >= MENU.length, "wrote the component files");
    const typescriptOnly = [
        /^\s*import type /m,
        /export \{[^}]*\btype \w+/,
        /^\s*(export )?(interface|type) \w+/m,
        /\bas const\b/,
        /(useState|Map|Array)</,
        /: React\.\w+/,
        /\w\?: \w/,
    ];
    for (const file of files) {
        const source = read(projectPath, file);
        for (const pattern of typescriptOnly) {
            assert.doesNotMatch(source, pattern, `${file} contains TypeScript (${pattern})`);
        }
    }
});

test("every relative import in the generated UI files resolves (form brings its label)", () => {
    const { projectPath, files } = generateUI("nextjs");
    for (const file of files) {
        const dir = path.dirname(path.join(projectPath, file));
        for (const [, spec] of read(projectPath, file).matchAll(/from "(\.{1,2}\/[^"]+)"/g)) {
            const target = path.resolve(dir, spec);
            const found = ["", ".js", ".jsx"].some((ext) => fs.existsSync(target + ext));
            assert.ok(found, `${file} imports ${spec}, which was not generated`);
        }
    }
    assert.ok(files.includes("src/components/ui/label.jsx"));
    assert.ok(files.includes("src/components/ui/toaster.jsx"));
});

test("Next.js: components with hooks, context or Radix internals are client components", () => {
    const { projectPath, files } = generateUI("nextjs");
    const needsClient = /\buse(State|Effect|Context|Id|Toast|FormContext)\b|createContext|Primitives?\.\w+\.displayName/;
    let clientCount = 0;
    for (const file of files) {
        const source = read(projectPath, file);
        if (needsClient.test(source)) {
            assert.ok(source.startsWith('"use client"'), `${file} needs "use client"`);
            clientCount += 1;
        }
    }
    assert.ok(clientCount >= 7, `expected the Radix/hook components to be client components, got ${clientCount}`);
});

test("Vite: no 'use client' directives (they are a Next.js concept)", () => {
    const { projectPath, files } = generateUI("vite");
    for (const file of files) {
        assert.ok(!read(projectPath, file).includes("use client"), `${file} has a 'use client' directive`);
    }
});

test("each component installs the packages it imports", () => {
    const { projectPath, files, commands } = generateUI("nextjs");
    const installed = commands.join(" ");
    const imported = new Set(
        files.flatMap((file) =>
            [...read(projectPath, file).matchAll(/from "((@[\w-]+\/)?[\w-]+)[^"]*"/g)].map(([, name]) => name)
        )
    );
    imported.delete("react"); // installed by create-next-app / create-vite
    for (const name of imported) {
        assert.ok(installed.includes(name), `${name} is imported but never installed`);
    }
});
