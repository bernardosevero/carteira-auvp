// covers: /
import { expect, test } from "./fixtures";

const isDark = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.classList.contains("dark"));

test("follows the system theme by default", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  expect(await isDark(page)).toBe(true);
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => isDark(page)).toBe(false);
});

test("switching to dark persists across reloads without flashing", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.getByRole("button", { name: "Tema" }).click();
  await page.getByRole("menuitemradio", { name: "Escuro" }).click();
  await expect.poll(() => isDark(page)).toBe(true);

  // The class must already be there when the HTML is parsed (before hydration).
  await page.reload({ waitUntil: "domcontentloaded" });
  expect(await isDark(page)).toBe(true);

  await page.getByRole("button", { name: "Tema" }).click();
  await page.getByRole("menuitemradio", { name: "Sistema" }).click();
  await expect.poll(() => isDark(page)).toBe(false);
});
