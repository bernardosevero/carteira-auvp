// covers: /, /login
import { expect, test } from "./fixtures";
import { E2E_EMAIL } from "./env";

test("test login shows the layout with navigation", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("user-email")).toHaveText(E2E_EMAIL);
  const nav = page.getByRole("navigation", { name: "Principal" });
  for (const label of ["Alocação", "Aporte", "Ativos", "Classes", "Questionário"]) {
    await expect(nav.getByRole("link", { name: label })).toBeVisible();
  }
  await expect(nav.getByRole("link", { name: "Alocação" })).toHaveAttribute("aria-current", "page");
});

test("visitor without a session is redirected to /login", async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto("/ativos");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("button", { name: "Entrar com GitHub" })).toBeVisible();
  await page.close();
});

test("email outside ALLOWED_EMAILS is rejected", async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto("/login");
  await page.getByLabel("E-mail (login de teste)").fill("intruso@exemplo.com");
  await page.getByRole("button", { name: "Entrar (teste)" }).click();
  await expect(page).toHaveURL(/\/login\?error=AccessDenied/);
  await expect(page.getByText("Este e-mail não tem acesso.")).toBeVisible();
  await page.close();
});
