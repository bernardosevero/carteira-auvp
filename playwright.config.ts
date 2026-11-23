import { defineConfig, devices } from "@playwright/test";
import { E2E_BASE_URL, E2E_DATABASE_URL, E2E_EMAIL, E2E_PORT } from "./e2e/env";

const CI = !!process.env.CI;

export default defineConfig({
  testDir: "e2e",
  // One shared database, reseeded before each test → serial run.
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: { baseURL: E2E_BASE_URL, trace: "on-first-retry" },
  // Mobile-first: runs in a phone viewport (Chromium).
  projects: [{ name: "mobile", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: CI
      ? `npm run build && npm run start -- -p ${E2E_PORT}`
      : `npm run dev -- -p ${E2E_PORT}`,
    url: `${E2E_BASE_URL}/login`,
    reuseExistingServer: false,
    timeout: 240_000,
    env: {
      DATABASE_URL: E2E_DATABASE_URL,
      E2E: "true",
      QUOTES_PROVIDER: "fake",
      ALLOWED_EMAILS: E2E_EMAIL,
      AUTH_SECRET: process.env.AUTH_SECRET ?? "e2e-secret-nao-usar-em-producao",
      AUTH_GITHUB_ID: process.env.AUTH_GITHUB_ID ?? "e2e",
      AUTH_GITHUB_SECRET: process.env.AUTH_GITHUB_SECRET ?? "e2e",
    },
  },
});
