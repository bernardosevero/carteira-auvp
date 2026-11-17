import { test as base, expect, type Page } from "@playwright/test";
import { seed, type SeedDb } from "../src/db/seed";
import { connectE2eDb } from "./db";
import { E2E_EMAIL } from "./env";

/** Signs in through the test login (credentials provider, E2E=true only). */
export async function login(page: Page, email = E2E_EMAIL) {
  await page.goto("/login");
  await page.getByLabel("E-mail (login de teste)").fill(email);
  await page.getByRole("button", { name: "Entrar (teste)" }).click();
  await page.waitForURL((url) => url.pathname !== "/login");
}

type Fixtures = {
  /** Test database, freshly seeded before each test (use it to set up data). */
  db: SeedDb;
  /** Already signed-in page. */
  page: Page;
};

export const test = base.extend<Fixtures, { workerDb: SeedDb }>({
  workerDb: [
    async ({}, use) => {
      const { client, db } = connectE2eDb();
      await use(db);
      await client.end();
    },
    { scope: "worker" },
  ],
  db: [
    async ({ workerDb }, use) => {
      await seed(workerDb);
      await use(workerDb);
    },
    { auto: true },
  ],
  page: async ({ page }, use) => {
    await login(page);
    await use(page);
  },
});

export { expect };
