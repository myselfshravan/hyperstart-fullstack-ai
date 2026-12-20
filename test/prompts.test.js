import { test } from "node:test";
import assert from "node:assert/strict";
import { buildQuestions, templateChoices, cssChoices, AI_PROVIDER_CHOICES } from "../lib/prompts.js";
import { SUPPORTED_AI_PROVIDERS } from "../lib/project-templates.js";
import { tmpDir } from "./helpers.js";

const byName = (questions) => Object.fromEntries(questions.map((q) => [q.name, q]));

test("templates that are not built yet are disabled", () => {
    for (const framework of ["nextjs", "vite"]) {
        const choices = templateChoices(framework);
        for (const value of ["ecommerce", "social", "project-mgmt", "learning"]) {
            assert.ok(choices.find((c) => c.value === value).disabled, `${value} on ${framework}`);
        }
        assert.ok(!choices.find((c) => c.value === "ai-saas").disabled);
    }
});

test("basic is Vite-only; Vite-only CSS is disabled on Next.js", () => {
    assert.ok(templateChoices("nextjs").find((c) => c.value === "basic").disabled);
    assert.ok(!templateChoices("vite").find((c) => c.value === "basic").disabled);
    const next = cssChoices("nextjs");
    assert.ok(next.find((c) => c.value === "MUI").disabled);
    assert.ok(!next.find((c) => c.value === "Tailwind + shadcn/ui").disabled);
    assert.ok(cssChoices("vite").every((c) => !c.disabled));
});

test("only implemented AI providers are selectable", () => {
    const enabled = AI_PROVIDER_CHOICES.filter((c) => !c.disabled).map((c) => c.value);
    assert.deepEqual(enabled.sort(), [...SUPPORTED_AI_PROVIDERS].sort());
});

test("conditional questions follow the answers", () => {
    const q = byName(buildQuestions({ cwd: tmpDir() }));
    assert.equal(q.aiProviders.when({ template: "ai-saas" }), true);
    assert.equal(q.aiProviders.when({ template: "basic" }), false);
    assert.equal(q.includePayments.when({ template: "ai-saas" }), true);
    assert.equal(q.isPWA.when({ framework: "nextjs" }), false);
    assert.equal(q.isPWA.when({ framework: "vite" }), true);
    assert.equal(q.firebaseServices.when({ framework: "vite", template: "basic" }), true);
    assert.equal(q.firebaseServices.when({ framework: "nextjs", template: "ai-saas" }), false);
});

test("a valid name from argv skips the name question", () => {
    const cwd = tmpDir();
    assert.equal(byName(buildQuestions({ projectName: "ok-name", cwd })).projectName.when(), false);
    assert.equal(byName(buildQuestions({ cwd })).projectName.when(), true);
});
