import fs from "fs";
import path from "path";

export const USAGE = `Usage: npx hyperstart-fullstack-ai [project-name] [options]

Scaffold a full-stack AI SaaS (Next.js + Supabase + OpenAI/Claude + Stripe)
or a React + Vite app, in one command.

Options:
  -h, --help       Show this help and exit
  -v, --version    Print the version and exit

Examples:
  npx hyperstart-fullstack-ai my-ai-app
  npx hyperstart-fullstack-ai            # asks for a name
`;

/**
 * Parse CLI arguments (process.argv.slice(2)).
 * @returns {{ name: string|undefined, help: boolean, version: boolean, unknown: string[] }}
 */
export const parseArgs = (argv = []) => {
    const result = { name: undefined, help: false, version: false, unknown: [] };
    for (const arg of argv) {
        if (arg === "-h" || arg === "--help") result.help = true;
        else if (arg === "-v" || arg === "--version") result.version = true;
        else if (arg.startsWith("-")) result.unknown.push(arg);
        else if (result.name === undefined) result.name = arg;
        else result.unknown.push(arg);
    }
    return result;
};

// npm package-name rules, simplified: lowercase letters, digits, - . _ ; must start with a letter or digit.
const NAME_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;

/**
 * Validate a project name. Returns true when valid, otherwise an error message
 * (this is the shape inquirer's `validate` expects).
 */
export const validateProjectName = (name, cwd = process.cwd()) => {
    const value = (name ?? "").trim();
    if (!value) return "Project name is required.";
    if (value.length > 214) return "Project name must be 214 characters or fewer.";
    if (!NAME_PATTERN.test(value)) {
        return "Use lowercase letters, digits, '-', '_' or '.', starting with a letter or digit (e.g. my-ai-app).";
    }
    if (fs.existsSync(path.join(cwd, value))) {
        return `A folder named "${value}" already exists here. Pick another name.`;
    }
    return true;
};
