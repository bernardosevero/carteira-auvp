// covers: /classes, /aporte, /ativos/[id]
import type { Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { assets, classes } from "../src/db/schema";
import type { SeedDb } from "../src/db/seed";
import { expect, test } from "./fixtures";

// Minimum purchase per class and per asset (#38). The seed sets R$ 100 on the equity classes.

async function purchases(page: Page) {
  const items = page.getByRole("list", { name: "Compras" }).getByRole("listitem");
  await expect(items.first()).toBeVisible();
  return items.evaluateAll((lis) =>
    lis.map((li) => ({ ticker: li.getAttribute("aria-label")!, value: Number(li.dataset.value) })),
  );
}

async function tickersOf(db: SeedDb, className: string) {
  const rows = await db
    .select({ ticker: assets.ticker })
    .from(assets)
    .innerJoin(classes, eq(classes.id, assets.classId))
    .where(eq(classes.name, className));
  return new Set(rows.map((r) => r.ticker));
}

test("a class minimum set on /classes keeps every purchase of the class at or above it", async ({
  page,
  db,
}) => {
  await page.goto("/classes");
  await page.getByRole("button", { name: "Editar Ações Internacionais" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Compra mínima (R$)")).toHaveValue("100");
  await dialog.getByLabel("Compra mínima (R$)").fill("-1");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog.getByText("Compra mínima não pode ser negativa")).toBeVisible();
  await dialog.getByLabel("Compra mínima (R$)").fill("300");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("listitem", { name: "Ações Internacionais" })).toContainText(
    /compra mín\. R\$\s300,00/,
  );
  const stored = await db.query.classes.findFirst({
    where: (c, { eq }) => eq(c.name, "Ações Internacionais"),
  });
  expect(stored?.minPurchase).toBe(300);

  await page.goto("/aporte?valor=2500");
  const rows = await purchases(page);
  const international = await tickersOf(db, "Ações Internacionais");
  const equity = new Set([
    ...international,
    ...(await tickersOf(db, "Ações Nacionais")),
    ...(await tickersOf(db, "Fundos Imobiliários")),
    ...(await tickersOf(db, "REITs")),
  ]);
  for (const r of rows.filter((r) => international.has(r.ticker)))
    expect(r.value).toBeGreaterThanOrEqual(300);
  for (const r of rows.filter((r) => equity.has(r.ticker)))
    expect(r.value).toBeGreaterThanOrEqual(100);
  expect(rows.reduce((sum, r) => sum + r.value, 0)).toBeGreaterThan(2400);
  await expect(page.getByRole("list", { name: "Avisos" })).toContainText(
    "abaixo do mínimo de compra",
  );
});

test("an asset minimum set on /ativos overrides the class's", async ({ page, db }) => {
  // With R$ 10.000 VWO gets ~R$ 135: above its class's R$ 100, below its own R$ 300.
  await page.goto("/aporte?valor=10000");
  const before = (await purchases(page)).find((r) => r.ticker === "VWO");
  expect(before?.value).toBeGreaterThanOrEqual(100);
  expect(before?.value).toBeLessThan(300);

  const vwo = await db.query.assets.findFirst({ where: (a, { eq }) => eq(a.ticker, "VWO") });
  await page.goto(`/ativos/${vwo!.id}`);
  const field = page.getByLabel("Compra mínima (R$)");
  await expect(field).toHaveValue("");
  await expect(field).toHaveAttribute("placeholder", /^R\$\s100,00 \(classe\)$/);
  await field.fill("300");
  await page.getByRole("button", { name: "Salvar" }).click();
  await page.waitForURL("**/ativos");
  const stored = await db.query.assets.findFirst({ where: (a, { eq }) => eq(a.ticker, "VWO") });
  expect(stored?.minPurchase).toBe(300);

  await page.goto("/aporte?valor=10000");
  expect((await purchases(page)).map((r) => r.ticker)).not.toContain("VWO");
  await expect(page.getByRole("list", { name: "Avisos" })).toContainText(
    /abaixo do mínimo de compra ficaram? para o próximo aporte: .*VWO/,
  );
});

test("R$ 150 makes a single purchase and warns about the rest", async ({ page }) => {
  await page.goto("/aporte?valor=150");
  expect(await purchases(page)).toHaveLength(1);
  await expect(page.getByRole("list", { name: "Avisos" })).toContainText(
    "ficaram para o próximo aporte",
  );
});
