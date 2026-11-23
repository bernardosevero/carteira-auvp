// covers: /, /ativos, /questionario, /aporte
import type { Page, Request } from "@playwright/test";
import { E2E_BASE_URL } from "./env";
import { expect, test } from "./fixtures";

/** Every request the page makes outside the app (logos must not leave localhost in e2e, #25). */
function externalRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on("request", (r: Request) => {
    if (!r.url().startsWith(E2E_BASE_URL) && !r.url().startsWith("data:")) urls.push(r.url());
  });
  return urls;
}

test("assets show the initials fallback on every screen, with no external request", async ({
  page,
}) => {
  const external = externalRequests(page);

  await page.goto("/");
  const national = page.getByRole("listitem", { name: "Ações Nacionais" });
  await national.locator("summary").click();
  const wege = national.getByRole("listitem", { name: "WEGE3" }).getByTestId("asset-logo");
  await expect(wege).toHaveAttribute("data-state", "fallback");
  await expect(wege).toHaveText("WE");

  await page.goto("/ativos");
  await expect(page.getByRole("link", { name: "HGLG11" }).getByTestId("asset-logo")).toHaveText(
    "HG",
  );
  await expect(
    page.getByRole("link", { name: "BTC", exact: true }).getByTestId("asset-logo"),
  ).toHaveText("BT");
  // Manual fixed income: generic icon instead of initials.
  const lca = page.getByRole("link", { name: "LCA-DEMO" }).getByTestId("asset-logo");
  await expect(lca).toHaveText("");
  await expect(lca.locator("svg")).toBeVisible();

  await page.goto("/questionario");
  await expect(page.getByRole("link", { name: "ITSA4" }).getByTestId("asset-logo")).toHaveText(
    "IT",
  );

  await page.goto("/aporte?valor=1.000");
  const purchase = page.getByRole("list", { name: "Compras" }).getByRole("listitem").first();
  await expect(purchase.getByTestId("asset-logo")).toHaveAttribute("data-state", "fallback");

  await expect(page.locator("img[src^='http']")).toHaveCount(0);
  expect(external).toEqual([]);
});
