import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const libDir = new URL("../lib/", import.meta.url);

for (const file of fs.readdirSync(libDir).filter((f) => f.endsWith(".js"))) {
    test(`lib/${file} imports cleanly`, async () => {
        const mod = await import(new URL(file, libDir));
        assert.ok(Object.keys(mod).length > 0, "module has exports");
    });
}
