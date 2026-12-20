import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const indexPath = new URL("../index.js", import.meta.url).pathname;
const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
// stdin is closed, so if the CLI ever falls into a prompt the timeout fails the test.
const cli = (...args) => spawnSync(process.execPath, [indexPath, ...args], { encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "pipe"] });

test("--version prints the package version and exits 0", () => {
    for (const flag of ["--version", "-v"]) {
        const result = cli(flag);
        assert.equal(result.status, 0, result.stderr);
        assert.equal(result.stdout.trim(), pkg.version);
    }
});

test("--help prints usage and exits 0", () => {
    for (const flag of ["--help", "-h"]) {
        const result = cli(flag);
        assert.equal(result.status, 0, result.stderr);
        assert.match(result.stdout, /npx hyperstart-fullstack-ai \[project-name\]/);
    }
});

test("unknown flag exits 1 with usage", () => {
    const result = cli("--nope");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Unknown argument\(s\): --nope/);
});

test("invalid project name exits 1 before prompting", () => {
    const result = cli("Not Valid");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /lowercase/);
});
