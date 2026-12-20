import { validateProjectName } from "./args.js";

const SOON = "coming soon";

export const TEMPLATE_CHOICES = [
    { name: "🤖 AI SaaS Platform - Supabase auth + DB, OpenAI/Claude, Stripe billing, dashboard", value: "ai-saas" },
    { name: "🛒 E-commerce Platform", value: "ecommerce", disabled: SOON },
    { name: "📱 Social Media App", value: "social", disabled: SOON },
    { name: "📊 Project Management", value: "project-mgmt", disabled: SOON },
    { name: "🎓 Learning Platform", value: "learning", disabled: SOON },
    { name: "🏠 Basic App - Simple starter with router (and optional Firebase)", value: "basic" },
];

export const CSS_CHOICES = ["Tailwind + shadcn/ui", "Tailwind", "Bootstrap (CDN)", "React Bootstrap", "MUI"];

// Choices that only the Vite path knows how to wire up.
const VITE_ONLY_CSS = new Set(["Bootstrap (CDN)", "React Bootstrap", "MUI"]);

export const templateChoices = (framework) =>
    TEMPLATE_CHOICES.map((choice) =>
        choice.value === "basic" && framework === "nextjs"
            ? { ...choice, disabled: "Vite only for now" }
            : choice
    );

export const cssChoices = (framework) =>
    CSS_CHOICES.map((name) =>
        framework === "nextjs" && VITE_ONLY_CSS.has(name)
            ? { name, value: name, disabled: "Vite only" }
            : { name, value: name }
    );

export const AI_PROVIDER_CHOICES = [
    { name: "OpenAI", value: "openai" },
    { name: "Anthropic (Claude)", value: "anthropic" },
    { name: "Google (Gemini)", value: "google", disabled: SOON },
    { name: "Groq", value: "groq", disabled: SOON },
    { name: "Ollama (local)", value: "ollama", disabled: SOON },
];

/**
 * The full question list for inquirer.prompt().
 * @param {{ projectName?: string, cwd?: string }} defaults
 */
export const buildQuestions = ({ projectName, cwd = process.cwd() } = {}) => [
    {
        type: "input",
        name: "projectName",
        message: "Enter project name:",
        default: projectName,
        validate: (value) => validateProjectName(value, cwd),
        filter: (value) => value.trim(),
        // A valid name from argv skips the question.
        when: () => !(projectName && validateProjectName(projectName, cwd) === true),
    },
    {
        type: "list",
        name: "framework",
        message: "Choose a framework:",
        choices: [
            { name: "Next.js (Recommended)", value: "nextjs" },
            { name: "React + Vite", value: "vite" },
        ],
    },
    {
        type: "list",
        name: "template",
        message: "Choose your application:",
        choices: (answers) => templateChoices(answers.framework),
    },
    {
        type: "list",
        name: "cssFramework",
        message: "Choose a CSS framework:",
        choices: (answers) => cssChoices(answers.framework),
    },
    {
        type: "checkbox",
        name: "firebaseServices",
        message: "Select Firebase services (optional):",
        choices: [
            { name: "Authentication", value: "auth" },
            { name: "Firestore Database", value: "firestore" },
            { name: "Storage", value: "storage" },
        ],
        // AI SaaS uses Supabase for auth + DB; the Firebase writers target the Vite layout.
        when: (answers) => answers.framework === "vite" && answers.template !== "ai-saas",
    },
    {
        type: "checkbox",
        name: "shadcnComponents",
        message: "Select shadcn/ui components to include:",
        choices: [
            { name: "Button", value: "button" },
            { name: "Input", value: "input" },
            { name: "Card", value: "card" },
            { name: "Form", value: "form" },
            { name: "Select", value: "select" },
            { name: "Dialog", value: "dialog" },
            { name: "Toast", value: "toast" },
            { name: "Checkbox", value: "checkbox" },
        ],
        default: ["button", "input", "card"],
        when: (answers) => answers.cssFramework === "Tailwind + shadcn/ui",
    },
    {
        type: "checkbox",
        name: "aiProviders",
        message: "Select AI providers to integrate:",
        choices: AI_PROVIDER_CHOICES,
        default: ["openai", "anthropic"],
        validate: (value) => value.length > 0 || "Pick at least one provider.",
        when: (answers) => answers.template === "ai-saas",
    },
    {
        type: "confirm",
        name: "includePayments",
        message: "Include Stripe checkout and subscription billing?",
        default: true,
        when: (answers) => answers.template === "ai-saas",
    },
    {
        type: "confirm",
        name: "isPWA",
        message: "Do you want to make this a Progressive Web App (PWA)?",
        default: false,
        when: (answers) => answers.framework === "vite",
    },
    {
        type: "checkbox",
        name: "packages",
        message: "Select optional packages:",
        choices: [
            { name: "Axios", value: "axios" },
            { name: "React Icons", value: "react-icons" },
            { name: "React Hook Form", value: "react-hook-form" },
            { name: "Yup", value: "yup" },
            { name: "Formik", value: "formik" },
            { name: "Moment.js", value: "moment" },
        ],
    },
];
