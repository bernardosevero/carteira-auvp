// covers: /aporte
import type { Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { assets, classes } from "../src/db/schema";
import type { SeedDb } from "../src/db/seed";
import { applyPurchase } from "../src/features/contribution/register-calc";
import { parseDecimal } from "../src/lib/format";
import { expect, test } from "./fixtures";

const brl = (text: string) => Number(text.replace(/[^\d,]/g, "").replace(",", "."));

test("suggests purchases for R$ 1.000", async ({ page }) => {
  await page.goto("/aporte");
  await page.getByLabel("Valor do aporte (R$)").fill("1.000");
  await page.getByRole("button", { name: "Calcular" }).click();
  await expect(page).toHaveURL(/\/aporte\?valor=1.000$/);

  const invested = brl((await page.getByTestId("invested").textContent())!);
  const leftover = brl((await page.getByTestId("leftover").textContent())!);
  expect(invested + leftover).toBeCloseTo(1000, 1);
  expect(invested).toBeGreaterThan(990);

  const purchases = page.getByRole("list", { name: "Compras" }).getByRole("listitem");
  await expect(purchases.first()).toBeVisible();
  const rows = await purchases.evaluateAll((items) =>
    items.map((li) => ({
      ticker: li.getAttribute("aria-label")!,
      source: li.dataset.source!,
      quantity: Number(li.dataset.quantity),
      value: Number(li.dataset.value),
    })),
  );
  const tickers = rows.map((r) => r.ticker);
  for (const excluded of ["SANB11", "CSMG3", "CMIG4", "MGLU3", "H1SB34", "LCA-DEMO", "LCI-DEMO"]) {
    expect(tickers).not.toContain(excluded);
  }
  for (const r of rows.filter((r) => r.source === "B3"))
    expect(Number.isInteger(r.quantity)).toBe(true);
  expect(rows.map((r) => r.value)).toEqual([...rows.map((r) => r.value)].sort((a, b) => b - a));
  expect(rows.reduce((sum, r) => sum + r.value, 0)).toBeCloseTo(invested, 1);

  // pt-BR quantities without a dangling separator (e.g. "13 ×", never "13, ×").
  for (const text of await purchases.getByTestId("purchase-quantity").allTextContents()) {
    expect(text).toMatch(/^\d+(,\d+)? × R\$/);
  }

  await expect(page.getByRole("list", { name: "Avisos" })).toContainText(
    "ativos com nota não verificada",
  );
});

test("opens with R$ 2.500 already calculated", async ({ page }) => {
  await page.goto("/aporte");
  await expect(page.getByLabel("Valor do aporte (R$)")).toHaveValue("2.500");
  const invested = brl((await page.getByTestId("invested").textContent())!);
  const leftover = brl((await page.getByTestId("leftover").textContent())!);
  expect(invested + leftover).toBeCloseTo(2500, 1);
  const purchases = page.getByRole("list", { name: "Compras" }).getByRole("listitem");
  await expect(purchases.first().getByTestId("class-badge")).toBeVisible();
});

test("is blocked when a questionnaire asset has no answers nor imported score", async ({
  page,
  db,
}) => {
  await db.update(assets).set({ importedScore: null }).where(eq(assets.ticker, "SAUD3"));
  await page.goto("/aporte?valor=1000");
  const blocked = page.getByRole("region", { name: "Cálculo bloqueado" });
  await expect(blocked).toContainText("SAUD3: faltam 11 respostas");
  await expect(page.getByRole("list", { name: "Compras" })).toBeHidden();
  await blocked.getByRole("link", { name: "Responder" }).click();
  await expect(page.getByRole("heading", { name: "SAUD3" })).toBeVisible();
});

test("rejects an amount ≤ 0", async ({ page }) => {
  await page.goto("/aporte?valor=0");
  await expect(page.getByRole("region", { name: "Cálculo bloqueado" })).toContainText(
    "Informe um valor de aporte maior que zero.",
  );
});

/** What the purchase list shows, to check it does not move while registering (#24). */
async function purchaseRows(page: Page) {
  return page
    .getByRole("list", { name: "Compras" })
    .getByRole("listitem")
    .evaluateAll((items) =>
      items.map((li) => ({
        ticker: li.getAttribute("aria-label")!,
        source: li.dataset.source!,
        quantity: li.dataset.quantity,
        value: li.dataset.value,
      })),
    );
}

const assetByTicker = (db: SeedDb, ticker: string) =>
  db.query.assets.findFirst({ where: (a, { eq }) => eq(a.ticker, ticker) });

test("registers suggested purchases one at a time while the list stays put", async ({
  page,
  db,
}) => {
  await page.goto("/aporte");
  // evaluateAll does not wait: let the result render first, or a fast build reads an empty list.
  await expect(
    page.getByRole("list", { name: "Compras" }).getByRole("listitem").first(),
  ).toBeVisible();
  const rows = await purchaseRows(page);
  expect(rows.length).toBeGreaterThan(1);
  const invested = await page.getByTestId("invested").textContent();
  const purchases = page.getByRole("list", { name: "Compras" });
  await expect(page.getByRole("button", { name: "Registrar aporte" })).toHaveCount(0);

  // First purchase, as suggested.
  const first = rows[0];
  const firstBefore = (await assetByTicker(db, first.ticker))!;
  const firstRow = purchases.getByRole("listitem", { name: first.ticker });
  await firstRow.getByRole("button", { name: "Registrar" }).click();
  const quantityLabel = first.source === "Manual" ? "Valor (R$)" : "Quantidade";
  await expect(firstRow.getByLabel(quantityLabel)).toHaveValue(
    new RegExp(`^${first.quantity!.replace(".", ",")}$`),
  );
  const quantity = parseDecimal(await firstRow.getByLabel(quantityLabel).inputValue());
  const price =
    first.source === "Manual"
      ? 1
      : parseDecimal(await firstRow.getByLabel(/^Preço pago/).inputValue());
  await firstRow.getByRole("button", { name: "Confirmar" }).click();
  await expect(firstRow.getByText(/^Registrado:/)).toBeVisible();
  await expect(firstRow.getByRole("button", { name: "Registrar" })).toHaveCount(0);

  const expected = applyPurchase(firstBefore, quantity, price);
  const firstAfter = (await assetByTicker(db, first.ticker))!;
  expect(firstAfter.quantity).toBeCloseTo(expected.quantity, 8);
  expect(firstAfter.averagePrice ?? 0).toBeCloseTo(expected.averagePrice ?? 0, 5);
  expect(firstAfter.manualValue ?? 0).toBeCloseTo(expected.manualValue ?? 0, 2);

  // The save revalidated the page, but the suggestion on screen is frozen.
  await expect(page.getByRole("status").filter({ hasText: "A lista não muda" })).toBeVisible();
  expect(await purchaseRows(page)).toEqual(rows);
  await expect(page.getByTestId("invested")).toHaveText(invested!);

  // A second purchase (B3): fractional quantity is refused on the line, then 1 share is recorded.
  const second = rows.slice(1).find((r) => r.source === "B3")!;
  const secondBefore = (await assetByTicker(db, second.ticker))!;
  const secondRow = purchases.getByRole("listitem", { name: second.ticker });
  await secondRow.getByRole("button", { name: "Registrar" }).click();
  await secondRow.getByLabel("Quantidade").fill("2,5");
  await secondRow.getByRole("button", { name: "Confirmar" }).click();
  await expect(secondRow.getByText("Na B3 a quantidade deve ser inteira")).toBeVisible();
  await secondRow.getByLabel("Quantidade").fill("1");
  await secondRow.getByRole("button", { name: "Confirmar" }).click();
  await expect(secondRow.getByText(/^Registrado: 1 ×/)).toBeVisible();

  expect((await assetByTicker(db, second.ticker))!.quantity).toBe(secondBefore.quantity + 1);
  expect(await assetByTicker(db, first.ticker)).toEqual(firstAfter);
  expect(await purchaseRows(page)).toEqual(rows);

  // "Recalcular" picks up the updated portfolio: no row is registered anymore.
  await page.getByRole("button", { name: "Recalcular" }).click();
  await expect(page.getByRole("status").filter({ hasText: "A lista não muda" })).toBeHidden();
  await expect(purchases.getByText(/^Registrado:/)).toHaveCount(0);
  await expect(purchases.getByRole("button", { name: "Registrar" }).first()).toBeVisible();
});

test("records US prices in USD and an asset outside the suggestion", async ({ page, db }) => {
  // VNQ's share of R$ 1.000 would be below the seed minimum purchase (#38).
  await db.update(classes).set({ minPurchase: null });
  await page.goto("/aporte?valor=1000");
  const vnq = page.getByRole("list", { name: "Compras" }).getByRole("listitem", { name: "VNQ" });
  await vnq.getByRole("button", { name: "Registrar" }).click();
  await expect(vnq.getByLabel("Preço pago (USD)")).toHaveValue("92,69");
  await vnq.getByRole("button", { name: "Cancelar" }).click();
  await expect(vnq.getByRole("button", { name: "Registrar" })).toBeVisible();

  const outside = page.getByRole("region", { name: "Compras fora da sugestão" });
  await outside.getByRole("combobox", { name: "Incluir ativo" }).click();
  await page.getByRole("option", { name: "LCI-DEMO" }).click();
  const lci = outside.getByRole("listitem", { name: "LCI-DEMO" });
  await lci.getByLabel("Valor (R$)").fill("500,123");
  await lci.getByRole("button", { name: "Confirmar" }).click();
  await expect(lci.getByText("Informe o valor em centavos (2 casas)")).toBeVisible();
  await lci.getByLabel("Valor (R$)").fill("500");
  await lci.getByRole("button", { name: "Confirmar" }).click();
  await expect(lci.getByText(/^Registrado: R\$\s500,00$/)).toBeVisible();

  expect((await assetByTicker(db, "LCI-DEMO"))?.manualValue).toBeCloseTo(1551.3);
});
