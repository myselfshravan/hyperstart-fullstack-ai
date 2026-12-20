#!/usr/bin/env node
import fs from "fs";
import inquirer from "inquirer";
import { parseArgs, validateProjectName, USAGE } from "./lib/args.js";
import { buildQuestions } from "./lib/prompts.js";
import { generate } from "./lib/generate.js";

const pkg = JSON.parse(fs.readFileSync(new URL("./package.json", import.meta.url), "utf8"));

const main = async () => {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    console.log(USAGE);
    return 0;
  }
  if (args.version) {
    console.log(pkg.version);
    return 0;
  }
  if (args.unknown.length > 0) {
    console.error(`Unknown argument(s): ${args.unknown.join(" ")}\n`);
    console.error(USAGE);
    return 1;
  }
  if (args.name !== undefined) {
    const valid = validateProjectName(args.name);
    if (valid !== true) {
      console.error(`✖ ${valid}`);
      return 1;
    }
  }

  console.log(`
⚡ Hyperstart ${pkg.version}
One command. A full-stack AI SaaS: auth, database, AI, billing.
`);

  const answers = await inquirer.prompt(buildQuestions({ projectName: args.name }));
  await generate({ projectName: args.name, ...answers });
  return 0;
};

main().then(
  (code) => process.exit(code),
  (error) => {
    if (error?.name === "ExitPromptError") {
      console.log("\n👋 Cancelled.");
      process.exit(130);
    }
    console.error(`\n✖ ${error?.message ?? error}`);
    process.exit(1);
  }
);
