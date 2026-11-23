// covers: /classes, /, /aporte
import { eq } from "drizzle-orm";
import { assets, classes, tagLimits } from "../src/db/schema";
import { expect, test } from "./fixtures";

// Limits per tag (#27). The seed caps exposure "Ouro" at 5%; IAU holds ~3,3% of it.

const brl = (text: string) => Number(text.replace(/[^\d,]/g, "").replace(",", "."));
const limitsSection = (page: import("@playwright/test").Page) =>
  page.getByRole("region", { name: "Limites por tag" });

test("creates, edits and removes a tag limit on /classes", async ({ page, db }) => {
  await page.goto("/classes");
  const section = limitsSection(page);
  await expect(section.getByRole("listitem", { name: "Ouro (Exposição)" })).toContainText(
    "máx. 5%",
  );

  await section.getByRole("button", { name: "Novo limite" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Campo").click();
  await page.getByRole("option", { name: "Setor" }).click();
  await dialog.getByLabel("Valor").click();
  await page.getByRole("option", { name: "Bancos", exact: true }).click();
  await dialog.getByLabel("Limite (% do patrimônio)").fill("10");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toBeHidden();

  const row = section.getByRole("listitem", { name: "Bancos (Setor)" });
  await expect(row).toContainText("máx. 10%");
  let stored = await db.query.tagLimits.findFirst({ where: (l, { eq }) => eq(l.value, "Bancos") });
  expect(stored).toMatchObject({ field: "sector", maxPct: 0.1 });

  await row.getByRole("button", { name: "Editar limite" }).click();
  dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Limite (% do patrimônio)")).toHaveValue("10");
  await dialog.getByLabel("Limite (% do patrimônio)").fill("12,5");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toContainText("máx. 12,5%");
  stored = await db.query.tagLimits.findFirst({ where: (l, { eq }) => eq(l.value, "Bancos") });
  expect(stored?.maxPct).toBeCloseTo(0.125);

  await row.getByRole("button", { name: "Excluir limite" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  // The open dialog hides the row from the accessibility tree, so wait for it to close first.
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(row).toBeHidden();
  await expect
    .poll(() => db.select().from(tagLimits).where(eq(tagLimits.value, "Bancos")))
    .toEqual([]);
});

test("rejects a second limit for the same value and an empty limit", async ({ page }) => {
  await page.goto("/classes");
  await limitsSection(page).getByRole("button", { name: "Novo limite" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Valor").click();
  await page.getByRole("option", { name: "Ouro" }).click();
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog.getByText("Informe o limite")).toBeVisible();

  await dialog.getByLabel("Limite (% do patrimônio)").fill("7");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Já existe um limite para esse valor")).toBeVisible();
});

test("Ouro above its limit: /aporte skips IAU, warns, and buys other international assets", async ({
  page,
  db,
}) => {
  // These cases are about the cap alone: no minimum purchase (#38) in the way.
  await db.update(classes).set({ minPurchase: null });
  // IAU holds ~3,4%; a 2% cap puts Ouro above it.
  await db.update(tagLimits).set({ maxPct: 0.02 }).where(eq(tagLimits.value, "Ouro"));

  await page.goto("/");
  const exposure = page.getByRole("region", { name: "Exposição" });
  await exposure.locator("summary").first().click(); // groups start collapsed (#23)
  const gold = exposure.getByRole("listitem", { name: "Ouro" });
  const limit = gold.getByTestId("tag-limit");
  await expect(limit).toContainText(/ \/ máx\. 2%$/);
  await expect(limit).toHaveAttribute("data-over", "true");

  await page.goto("/aporte?valor=2.500");
  await expect(page.getByRole("list", { name: "Avisos" })).toContainText(
    /Ouro está em [\d,]+%, limite 2%/,
  );
  const purchases = page.getByRole("list", { name: "Compras" });
  await expect(purchases.getByRole("listitem").first()).toBeVisible();
  await expect(purchases.getByRole("listitem", { name: "IAU" })).toHaveCount(0);
  await expect(
    purchases.getByRole("listitem").filter({ hasText: "Ações Internacionais" }).first(),
  ).toBeVisible();
});

test("IAU just below its limit: the suggested purchase stops at the cap", async ({ page, db }) => {
  await db.update(classes).set({ minPurchase: null }); // the cap alone, without minimums (#38)
  // A higher score makes IAU want ~R$ 450 of R$ 2.500; a 3,5% cap (IAU holds ~3,4%) only fits ~R$ 90.
  await db.update(assets).set({ importedScore: 20 }).where(eq(assets.ticker, "IAU"));
  await db.update(tagLimits).set({ maxPct: 0.035 }).where(eq(tagLimits.value, "Ouro"));

  await page.goto("/");
  const total = brl((await page.getByTestId("total-value").textContent())!);
  const exposure = page.getByRole("region", { name: "Exposição" });
  await exposure.locator("summary").first().click(); // groups start collapsed (#23)
  const goldRow = exposure.getByRole("listitem", { name: "Ouro" });
  await expect(goldRow.getByTestId("tag-limit")).not.toHaveAttribute("data-over");
  const goldValue = brl((await goldRow.getByTestId("tag-value").textContent())!);

  await page.goto("/aporte?valor=2.500");
  await expect(page.getByRole("list", { name: "Avisos" })).toContainText(
    "Ouro chegou ao limite de 3,5%",
  );
  const iau = page.getByRole("list", { name: "Compras" }).getByRole("listitem", { name: "IAU" });
  const bought = Number(await iau.getAttribute("data-value"));
  const invested = brl((await page.getByTestId("invested").textContent())!);
  expect(bought).toBeGreaterThan(0);
  // Displayed values are rounded to cents.
  expect((goldValue + bought) / (total + invested)).toBeLessThanOrEqual(0.035 + 1e-5);
  // What did not fit went to the other international assets.
  await expect(
    page.getByRole("list", { name: "Compras" }).getByRole("listitem", { name: "VOO" }),
  ).toBeVisible();
});
