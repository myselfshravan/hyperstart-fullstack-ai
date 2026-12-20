import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseArgs, validateProjectName } from "../lib/args.js";
import { tmpDir } from "./helpers.js";

test("parseArgs reads name and flags", () => {
    assert.deepEqual(parseArgs([]), { name: undefined, help: false, version: false, unknown: [] });
    assert.deepEqual(parseArgs(["my-app"]), { name: "my-app", help: false, version: false, unknown: [] });
    assert.equal(parseArgs(["my-app", "--help"]).help, true);
    assert.equal(parseArgs(["-v"]).version, true);
    assert.deepEqual(parseArgs(["a", "b", "--x"]).unknown, ["b", "--x"]);
});

test("validateProjectName accepts npm-safe names", () => {
    const cwd = tmpDir();
    for (const name of ["my-app", "app2", "a.b_c"]) assert.equal(validateProjectName(name, cwd), true, name);
});

test("validateProjectName rejects bad names and existing folders", () => {
    const cwd = tmpDir();
    for (const name of ["", "  ", "My-App", "-app", "a b", "a;rm -rf", "../up", "x".repeat(215)]) {
        assert.equal(typeof validateProjectName(name, cwd), "string", JSON.stringify(name));
    }
    fs.mkdirSync(path.join(cwd, "taken"));
    assert.match(validateProjectName("taken", cwd), /already exists/);
});
