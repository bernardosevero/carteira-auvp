// covers: /sobre
import { expect, test } from "./fixtures";

test("the About page is in the navigation and says the app is not affiliated with AUVP", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Principal" });
  // Icon only on phones, but the link keeps its accessible name.
  await nav.getByRole("link", { name: "Sobre" }).click();

  await expect(page).toHaveURL(/\/sobre$/);
  await expect(nav.getByRole("link", { name: "Sobre" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1, name: "Sobre" })).toBeVisible();
  await expect(page.getByText("Feito para brasileiros clientes da AUVP")).toBeVisible();
  await expect(page.getByText("Este app não é afiliado à AUVP")).toBeVisible();
  await expect(page.getByText("licença MIT")).toBeVisible();
  await expect(page.getByRole("link", { name: /bernardosevero\/carteira-auvp/ })).toHaveAttribute(
    "href",
    "https://github.com/bernardosevero/carteira-auvp",
  );
});

test("the five main tabs keep their labels next to the About icon", async ({ page }) => {
  await page.goto("/sobre");
  const nav = page.getByRole("navigation", { name: "Principal" });
  for (const label of ["Alocação", "Aporte", "Ativos", "Classes", "Questionário"]) {
    const link = nav.getByRole("link", { name: label });
    await expect(link).toBeVisible();
    // The label fits its tab: no clipping or overflow into the neighbor.
    const fits = await link.evaluate((el) => el.scrollWidth <= el.clientWidth);
    expect(fits, `${label} fits its tab`).toBe(true);
  }
});
