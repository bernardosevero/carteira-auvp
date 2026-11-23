import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Each rule below turns an AGENTS.md `[review]` convention into something CI blocks (#43).
// The `message` is what a contributor reads when the rule fires, so it carries the reason.

const DOMAIN_IS_PURE =
  "src/domain is pure: inputs in, values out, so every rule is unit-testable. " +
  "Do I/O in src/server or src/features and pass the result in.";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Type-aware rules need type information, which only TypeScript sources have.
    files: ["**/*.{ts,tsx,mts}"],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // A promise nobody awaits swallows its rejection: a failed server action looks like success.
      "@typescript-eslint/no-floating-promises": "error",
      // An async function where a void callback is expected (onClick, forEach) has the same problem.
      // Attributes are allowed: React accepts async handlers and `<form action>` takes one.
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
      // Unions like Asset["source"] or AssetClass["mode"] grow; a switch must say what the new
      // member does instead of falling through silently.
      "@typescript-eslint/switch-exhaustiveness-check": [
        "error",
        { considerDefaultExhaustiveForUnions: true },
      ],
    },
  },
  {
    files: ["src/domain/**/*.{ts,tsx}"],
    // Tests may build their inputs from the seed, fixtures or the quote fakes; the rules may not.
    ignores: ["src/domain/**/*.test.ts"],
    rules: {
      "no-restricted-imports": "off",
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              // types.ts builds the domain types on the schema's inferred row types; values
              // (tables, the db client) stay out.
              name: "@/db/schema",
              allowTypeImports: true,
              message: `${DOMAIN_IS_PURE} Only \`import type\` from the schema is allowed.`,
            },
            { name: "@/db", message: `${DOMAIN_IS_PURE} No database access in the domain.` },
          ],
          patterns: [
            {
              group: [
                "react",
                "react/*",
                "react-dom",
                "react-dom/*",
                "next",
                "next/*",
                "next-auth",
                "next-auth/*",
              ],
              message: `${DOMAIN_IS_PURE} No React or Next in the domain.`,
            },
            {
              // The negation comes last: these gitignore-style patterns are read in order.
              group: [
                "drizzle-orm",
                "drizzle-orm/*",
                "postgres",
                "@/db/*",
                "**/db/*",
                "!@/db/schema",
              ],
              message: `${DOMAIN_IS_PURE} No database access in the domain.`,
            },
            {
              group: [
                "@/server",
                "@/server/*",
                "**/server/*",
                "@/features/*",
                "@/app/*",
                "@/components/*",
              ],
              message: `${DOMAIN_IS_PURE} The domain sits below server, features and UI and imports none of them.`,
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: `${DOMAIN_IS_PURE} No network calls in the domain.` },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: `${DOMAIN_IS_PURE} Take "today" as a parameter instead of reading the clock.`,
        },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: `${DOMAIN_IS_PURE} Take "today" as a parameter instead of reading the clock.`,
        },
        {
          selector: "MemberExpression[object.name='process'][property.name='env']",
          message: `${DOMAIN_IS_PURE} Read env in src/server and pass the value in.`,
        },
      ],
    },
  },
  {
    // Pages are thin: they call a feature query (which may use the db) and render a component.
    files: ["src/app/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/db", "@/db/*", "drizzle-orm", "drizzle-orm/*", "postgres"],
              message:
                "Pages are thin: read the database through a query in src/features/<area> " +
                "(or loadPortfolio() in src/server/portfolio.ts), not from src/app.",
            },
          ],
        },
      ],
    },
  },
  {
    // Playwright fixtures call `use()`, which is not a React hook.
    files: ["e2e/**"],
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    // Coverage and Vitest reports.
    "coverage/**",
    ".vitest/**",
  ]),
]);

export default eslintConfig;
