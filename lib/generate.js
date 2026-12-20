import fs from "fs";
import path from "path";
import { run, setRunner, createFolder, deleteFile } from "./utils.js";
import { initializePWA } from "./pwa.js";
import { setupCSSFramework } from "./css-frameworks.js";
import { createAxiosSetup, createAppComponent, setupRouterMain, createPWAReadme } from "./templates.js";
import { setupFirebase } from "./firebase.js";
import { setupShadcnUI, updateIndexCSS } from "./shadcn-ui.js";
import { applyProjectTemplate } from "./project-templates.js";

const APPLICATION_NAMES = {
    "ai-saas": "🤖 AI SaaS Platform",
    basic: "🏠 Basic App",
};

/** Fill defaults so callers (tests, e2e script) can pass partial answers. */
export const normalizeAnswers = (answers) => ({
    framework: "nextjs",
    template: "ai-saas",
    cssFramework: "Tailwind + shadcn/ui",
    firebaseServices: [],
    shadcnComponents: [],
    aiProviders: [],
    includePayments: false,
    isPWA: false,
    packages: [],
    ...answers,
});

export const scaffoldCommand = (framework, projectName) =>
    framework === "nextjs"
        ? `npx create-next-app@latest ${projectName} --typescript --tailwind --eslint --app --src-dir --import-alias="@/*" --use-npm --yes`
        : `npm create vite@latest ${projectName} -- --template react --no-interactive --no-immediate`;

/**
 * Generate a project from prompt answers.
 * @param {object} rawAnswers  answers as produced by lib/prompts.js
 * @param {{ cwd?: string, run?: (cmd: string, cwd: string) => void }} options
 *        `run` replaces the shell runner (tests pass a stub so nothing is executed).
 * @returns {Promise<string>} the project path
 */
export async function generate(rawAnswers, options = {}) {
    const { cwd = process.cwd(), run: customRun } = options;
    const previousRunner = customRun ? setRunner(customRun) : null;
    try {
        return await generateInner(normalizeAnswers(rawAnswers), cwd);
    } finally {
        if (previousRunner) setRunner(previousRunner);
    }
}

async function generateInner(answers, cwd) {
    const {
        projectName,
        framework,
        template,
        cssFramework,
        firebaseServices,
        shadcnComponents,
        aiProviders,
        includePayments,
        packages,
    } = answers;
    const isVite = framework === "vite";
    // PWA support is built on vite-plugin-pwa.
    const isPWA = isVite && answers.isPWA;
    const projectPath = path.join(cwd, projectName);

    const useShadcnUI = cssFramework === "Tailwind + shadcn/ui";
    const actualCSSFramework = useShadcnUI ? "Tailwind" : cssFramework;
    const appName = APPLICATION_NAMES[template] ?? template;

    console.log(`\n🚀 Generating ${appName} - ${projectName}`);
    console.log(`⚡ Framework: ${isVite ? "React + Vite" : "Next.js (App Router)"}`);
    console.log(`🎨 UI: ${cssFramework}`);
    if (template === "ai-saas") {
        console.log(`🤖 AI Providers: ${aiProviders.join(", ") || "none"}`);
        console.log(`🗄️  Database + auth: Supabase`);
        if (includePayments) console.log(`💳 Payments: Stripe`);
    }
    if (firebaseServices.length > 0) console.log(`🔥 Firebase: ${firebaseServices.join(", ")}`);
    if (isPWA) console.log(`📱 PWA: enabled`);

    // 2. Official scaffolder
    run(scaffoldCommand(framework, projectName), cwd);

    // 3. Folder structure
    const srcPath = path.join(projectPath, "src");
    const folders = ["components", "hooks", "utils", "lib"];
    if (isVite) folders.push("pages", "assets");
    if (useShadcnUI) folders.push("components/ui");
    if (firebaseServices.includes("auth")) folders.push("components/auth");
    folders.forEach((folder) => createFolder(path.join(srcPath, folder)));

    // 4. Dependencies
    const basePackages = isVite ? ["react-router-dom"] : [];
    const templatePackages =
        template === "ai-saas"
            ? [
                  "@supabase/supabase-js",
                  ...(aiProviders.includes("openai") ? ["openai"] : []),
                  ...(aiProviders.includes("anthropic") ? ["@anthropic-ai/sdk"] : []),
                  ...(includePayments ? ["stripe"] : []),
              ]
            : [];
    const allPackages = [...basePackages, ...templatePackages, ...packages];
    if (allPackages.length > 0) run(`npm install ${allPackages.join(" ")}`, projectPath);

    // 5. Firebase (Vite layout)
    if (firebaseServices.length > 0) {
        console.log("🔥 Setting up Firebase...");
        setupFirebase(projectPath, firebaseServices);
    }

    // 6. PWA (Vite only — edits vite.config.js)
    if (isPWA) {
        console.log("📱 Setting up PWA...");
        initializePWA(projectPath, projectName);
    }

    // 7. CSS. create-next-app --tailwind already wires Tailwind for Next.js;
    //    only Vite needs the vite.config.js plugin edit.
    if (isVite) {
        setupCSSFramework(actualCSSFramework, projectPath, { isShadcnUI: useShadcnUI, framework });
    }
    if (useShadcnUI) {
        console.log("🎨 Setting up shadcn/ui...");
        setupShadcnUI(projectPath, shadcnComponents, framework);
        updateIndexCSS(projectPath, framework);
    }

    // 8. Axios
    if (packages.includes("axios")) createAxiosSetup(projectPath);

    // 9. Application template
    console.log(`🏗️  Building ${appName}...`);
    applyProjectTemplate(projectPath, template, projectName, framework, {
        firebaseServices,
        shadcnComponents,
        aiProviders,
        includePayments,
        useShadcnUI,
        cssFramework: actualCSSFramework,
    });

    // 10. Vite boilerplate cleanup
    if (isVite) {
        deleteFile(path.join(projectPath, "src", "App.css"));
        if (!useShadcnUI && cssFramework !== "Tailwind") {
            deleteFile(path.join(projectPath, "src", "index.css"));
        }
        const appJsxPath = path.join(projectPath, "src", "App.jsx");
        if (fs.existsSync(appJsxPath)) {
            const appContent = fs.readFileSync(appJsxPath, "utf8");
            fs.writeFileSync(appJsxPath, appContent.replace(/import\s+['"]\.\/App\.css['"];?\s*\n?/g, ""));
        }
    }

    // 11. Basic template (Vite)
    if (template === "basic" && isVite) {
        createAppComponent(projectPath, projectName, isPWA, firebaseServices, useShadcnUI);
        setupRouterMain(projectPath, useShadcnUI ? "Tailwind" : cssFramework);
    }

    // 12. Project README
    createPWAReadme(projectPath, projectName, cssFramework, packages, isPWA, firebaseServices, template, shadcnComponents);

    // 13. Done
    printNextSteps({ projectName, template, firebaseServices, isPWA, useShadcnUI, shadcnComponents });
    return projectPath;
}

function printNextSteps({ projectName, template, firebaseServices, isPWA, useShadcnUI, shadcnComponents }) {
    console.log("\n✅ Hyperstart setup complete! 🎉");
    if (useShadcnUI && shadcnComponents.length > 0) {
        console.log(`🧩 shadcn/ui components: ${shadcnComponents.join(", ")}`);
    }
    console.log(`\n🚀 Next steps:`);
    console.log(`  cd ${projectName}`);
    if (template === "ai-saas") {
        console.log(`  cp .env.example .env.local      # add Supabase, AI and Stripe keys`);
        console.log(`  npx supabase login              # once per machine`);
        console.log(`  npx supabase link && npm run db:push   # create tables + row-level security`);
    } else if (firebaseServices.length > 0) {
        console.log(`  cp .env.example .env.local      # add your Firebase settings`);
    }
    console.log(`  npm run dev`);
    if (template === "ai-saas") console.log(`  open http://localhost:3000/dashboard`);
    if (isPWA) {
        console.log(`\n📱 To test PWA features: npm run build && npm run preview`);
        console.log("⚠️  Replace the placeholder SVG icons with real PNG icons before shipping.");
    }
    console.log(`\n⭐ Star it: https://github.com/myselfshravan/hyperstart-fullstack-ai`);
}
