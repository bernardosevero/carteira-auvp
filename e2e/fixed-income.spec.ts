// covers: /, /ativos, /ativos/novo
import { eq } from "drizzle-orm";
import { assets } from "../src/db/schema";
import { netOfTax, projectPrefixed } from "../src/domain/fixed-income";
import { todayInSaoPaulo } from "../src/features/allocation/fixed-income";
import { formatBRL } from "../src/lib/format";
import { expect, test } from "./fixtures";

// Fixed income (#28): bond fields in /ativos, maturity groups and projections on /.

/** Same day `years` later, as the dashboard sees it (São Paulo date). */
const shiftYears = (date: string, years: number) =>
  `${Number(date.slice(0, 4)) + years}${date.slice(4)}`;

test("Renda Fixa groups bonds by maturity with indexer, rate and subtotals", async ({ page }) => {
  await page.goto("/");
  const fixed = page.getByRole("listitem", { name: "Renda Fixa", exact: true });
  await fixed.locator("summary").click();

  // Seed: both bonds mature within a year of today (2027); AUPO11 has no maturity.
  const soon = fixed.getByRole("region", { name: "Vencimento Até 1 ano" });
  await expect(soon.getByRole("listitem")).toHaveText([/LCA-DEMO/, /LCI-DEMO/]);
  await expect(soon.getByTestId("maturity-subtotal")).toContainText("R$ 2.126,70");
  await expect(
    soon.getByRole("listitem", { name: "LCA-DEMO" }).getByTestId("bond-details"),
  ).toHaveText("95% do CDI · venc. 02/03/2027");
  await expect(soon.getByRole("listitem", { name: "LCI-DEMO" })).toContainText(
    "IPCA+ 5,5% · venc. 04/05/2027",
  );
  // Post-fixed bonds have no projection.
  await expect(soon.getByTestId("maturity-projection")).toHaveCount(0);
  await expect(
    fixed.getByRole("region", { name: "Vencimento Sem vencimento" }).getByRole("listitem"),
  ).toHaveText([/AUPO11/]);
});

test("a prefixed bond shows its gross and net value at maturity", async ({ page, db }) => {
  const today = todayInSaoPaulo(new Date());
  const maturityDate = shiftYears(today, 2);
  const purchaseDate = shiftYears(today, -1);
  await db
    .update(assets)
    .set({
      indexer: "pre",
      rate: 0.125,
      maturityDate,
      purchaseDate,
      taxExempt: false,
      averagePrice: 900,
      manualValue: 1000,
    })
    .where(eq(assets.ticker, "LCI-DEMO"));
  await db
    .update(assets)
    .set({ indexer: "pre", rate: 0.1, taxExempt: true })
    .where(eq(assets.ticker, "LCA-DEMO"));

  const gross = projectPrefixed({ value: 1000, rate: 0.125, today, maturityDate });
  const net = netOfTax({ gross, invested: 900, purchaseDate, maturityDate, taxExempt: false });
  expect(net).toBeCloseTo(gross - (gross - 900) * 0.15, 6); // 3 years from purchase → 15%

  await page.goto("/");
  const fixed = page.getByRole("listitem", { name: "Renda Fixa", exact: true });
  await fixed.locator("summary").click();
  const lci = fixed
    .getByRole("region", { name: "Vencimento 1–3 anos" })
    .getByRole("listitem", { name: "LCI-DEMO" });
  await expect(lci).toContainText("Prefixado 12,5% a.a.");
  await expect(lci.getByTestId("maturity-projection")).toHaveText(
    `No vencimento: ${formatBRL(gross)} bruto · ${formatBRL(net)} líquido`,
  );

  // Exempt: net = gross.
  const lca = fixed.getByRole("listitem", { name: "LCA-DEMO" });
  const lcaProjection = await lca.getByTestId("maturity-projection").textContent();
  const [lcaGross, lcaNet] = lcaProjection!.match(/R\$\s[\d.,]+/g)!;
  expect(lcaNet).toBe(lcaGross);
});

test("edits the bond fields of a Manual asset in /ativos", async ({ page, db }) => {
  await page.goto("/ativos");
  await page.getByRole("link", { name: "LCI-DEMO" }).click();
  await expect(page.getByLabel("Vencimento")).toHaveValue("2027-05-04");
  await expect(page.getByLabel("Taxa (%)")).toHaveValue("5,5");
  await expect(page.getByLabel("Isento de IR")).toBeChecked();

  await page.getByLabel("Indexador").click();
  await page.getByRole("option", { name: "Prefixado" }).click();
  await page.getByLabel("Taxa (%)").fill("12,5");
  await page.getByLabel("Aplicação").fill("2026-01-10");
  await page.getByLabel("Vencimento").fill("2029-01-10");
  await page.getByLabel("Valor aplicado (R$)").fill("950");
  await page.getByLabel("Isento de IR").uncheck();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page).toHaveURL(/\/ativos$/);

  const stored = await db.query.assets.findFirst({
    where: (a, { eq }) => eq(a.ticker, "LCI-DEMO"),
  });
  expect(stored).toMatchObject({
    indexer: "pre",
    rate: 0.125,
    purchaseDate: "2026-01-10",
    maturityDate: "2029-01-10",
    averagePrice: 950,
    taxExempt: false,
  });
});

test("bond fields appear only for fixed income; LCA defaults to tax-exempt", async ({ page }) => {
  await page.goto("/ativos/novo");
  await expect(page.getByLabel("Vencimento")).toHaveCount(0); // B3 stock by default

  await page.getByLabel("Fonte").click();
  await page.getByRole("option", { name: "Manual" }).click();
  await expect(page.getByLabel("Isento de IR")).not.toBeChecked();
  await page.getByLabel("Tipo").fill("LCA");
  await expect(page.getByLabel("Isento de IR")).toBeChecked();
  await page.getByLabel("Tipo").fill("CDB");
  await expect(page.getByLabel("Isento de IR")).not.toBeChecked();

  await page.getByLabel("Isento de IR").check(); // the user's choice wins from here on
  await page.getByLabel("Tipo").fill("CDB pré");
  await expect(page.getByLabel("Isento de IR")).toBeChecked();

  await page.getByLabel("Aplicação").fill("2027-02-01");
  await page.getByLabel("Vencimento").fill("2027-01-01");
  await page.getByLabel("Ticker").fill("CDB-X");
  await page.getByLabel("Valor (R$)").fill("1000");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("A aplicação deve ser antes do vencimento")).toBeVisible();
});
