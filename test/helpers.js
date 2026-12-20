import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Temp folders made by this test file; removed when its process exits.
const created = [];
process.on("exit", () => {
    for (const dir of created) fs.rmSync(dir, { recursive: true, force: true });
});

export const tmpDir = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hyperstart-test-"));
    created.push(dir);
    return dir;
};

/** Minimal stand-in for what create-next-app leaves behind. */
export const fakeNextProject = (projectPath) => {
    fs.mkdirSync(path.join(projectPath, "src", "app"), { recursive: true });
    fs.writeFileSync(
        path.join(projectPath, "package.json"),
        JSON.stringify({ name: path.basename(projectPath), scripts: { dev: "next dev", "db:push": "custom push" } }, null, 2)
    );
    fs.writeFileSync(path.join(projectPath, "src", "app", "layout.tsx"), "export default function L({ children }) { return children }\n");
    fs.writeFileSync(path.join(projectPath, "src", "app", "globals.css"), '@import "tailwindcss";\n');
    fs.writeFileSync(path.join(projectPath, "src", "app", "page.tsx"), "export default function Home() { return null }\n");
};

/** Recursively list files under dir (relative paths, posix separators). */
export const listFiles = (dir, base = dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full).split(path.sep).join("/")];
    });

export const read = (...parts) => fs.readFileSync(path.join(...parts), "utf8");
