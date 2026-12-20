import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const execRunner = (cmd, cwd) => {
    execSync(cmd, { stdio: "inherit", cwd });
};

let runner = execRunner;

/**
 * Swap the shell runner (used by tests and dry runs). Returns the previous one.
 * Pass nothing to restore the real `execSync` runner.
 */
export const setRunner = (fn = execRunner) => {
    const previous = runner;
    runner = fn;
    return previous;
};

export const run = (cmd, cwd = process.cwd()) => {
    console.log(`\n📦 Running: ${cmd}`);
    runner(cmd, cwd);
};

export const writeFile = (filePath, content) => {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, content);
};

export const readFile = (filePath) => {
    return fs.readFileSync(filePath, "utf-8");
};

export const fileExists = (filePath) => {
    return fs.existsSync(filePath);
};

export const createFolder = (folderPath) => {
    fs.mkdirSync(folderPath, { recursive: true });
};

export const deleteFile = (filePath) => {
    if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
    }
};
