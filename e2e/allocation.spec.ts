// covers: /
import { eq } from "drizzle-orm";
import { assets, classes } from "../src/db/schema";
import { expect, test } from "./fixtures";

test("shows the portfolio by class against the targets", async ({ page, db }) => {
  // The demo seed is near its targets; push two classes past the ±2 pp band to see each status.
  await db.update(classes).set({ target: 0.4 }).where(eq(classes.name, "Ações Nacionais"));
  await db.update(classes).set({ target: 0.03 }).where(eq(classes.name, "Fundos Imobiliários"));

  await page.goto("/");
  await expect(page.getByTestId("total-value")).toContainText("R$");
  await expect(page.getByTestId("quotes-updated-at")).toContainText("US$ 1 = R$ 5,37");

  const national = page.getByRole("listitem", { name: "Ações Nacionais" });
  await expect(national.getByTestId("class-status")).toHaveText("abaixo da meta");
  await expect(national).toContainText("meta 40%");
  const fiis = page.getByRole("listitem", { name: "Fundos Imobiliários" });
  await expect(fiis.getByTestId("class-status")).toHaveText("acima da meta");
  const international = page.getByRole("listitem", { name: "Ações Internacionais" });
  await expect(international.getByTestId("class-status")).toHaveText("na meta");
});

test("a fresh instance with no classes shows the first steps", async ({ page, db }) => {
  // Cascades to answers; classes go last so no asset points at them.
  await db.delete(assets);
  await db.delete(classes);

  await page.goto("/");
  const steps = page.getByRole("region", { name: "Primeiros passos" });
  await expect(steps.getByRole("listitem")).toHaveCount(5);
  await expect(steps.getByRole("link", { name: "Crie as classes" })).toHaveAttribute(
    "href",
    "/classes",
  );
  await expect(steps).toContainText("npm run auvp:login");
  await expect(page.getByRole("heading", { name: "Classes" })).toBeHidden();

  await steps.getByRole("link", { name: "Cadastre as perguntas" }).click();
  await expect(page).toHaveURL(/\/questionario\/perguntas$/);
});

test("expanding Renda Fixa shows its assets", async ({ page }) => {
  await page.goto("/");
  const fixed = page.getByRole("listitem", { name: "Renda Fixa", exact: true });
  const assets = fixed.getByRole("listitem");
  await expect(assets.first()).toBeHidden();
  await fixed.locator("summary").click();
  await expect(assets).toHaveCount(3);
  for (const ticker of ["AUPO11", "LCA-DEMO", "LCI-DEMO"]) {
    await expect(fixed.getByRole("listitem", { name: ticker })).toBeVisible();
  }
  await expect(fixed.getByRole("listitem", { name: "LCA-DEMO" })).toContainText("R$ 1.075,40");
});

test("assets show tags, quantity (not for Manual) and the AUVP link", async ({ page }) => {
  await page.goto("/");
  const international = page.getByRole("listitem", { name: "Ações Internacionais" });
  await international.locator("summary").click();
  const iau = international.getByRole("listitem", { name: "IAU" });
  await expect(iau).toContainText("Ouro");
  await expect(iau.getByTestId("asset-quantity")).toHaveText("4");
  await expect(iau.getByRole("link", { name: "AUVP Analítica" })).toHaveAttribute(
    "href",
    "https://analitica.auvp.com.br/etfs/IAU",
  );
  await expect(international.getByRole("listitem", { name: "FXI" })).toContainText("China");

  const national = page.getByRole("listitem", { name: "Ações Nacionais" });
  await national.locator("summary").click();
  const wege = national.getByRole("listitem", { name: "WEGE3" });
  await expect(wege).toContainText("Indústria");
  await expect(wege.getByRole("link", { name: "AUVP Analítica" })).toHaveAttribute(
    "target",
    "_blank",
  );

  const fixed = page.getByRole("listitem", { name: "Renda Fixa", exact: true });
  await fixed.locator("summary").click();
  const lca = fixed.getByRole("listitem", { name: "LCA-DEMO" });
  await expect(lca).toContainText("Pós CDI");
  await expect(lca.getByTestId("asset-quantity")).toHaveCount(0);
  await expect(lca.getByTestId("auvp-link")).toHaveCount(0);
});

test("each class has its color on the bar and in the Carteira legend", async ({ page }) => {
  await page.goto("/");
  const national = page.getByRole("listitem", { name: "Ações Nacionais" });
  await expect(national.getByTestId("class-bar")).toHaveCSS(
    "background-color",
    "rgb(14, 163, 131)",
  );
  const legend = page.getByRole("region", { name: "Carteira" });
  await expect(legend).toContainText("Ações Nacionais");
  await expect(legend).not.toContainText("Renda Fixa Internacional"); // 0% today
});

test("tag groups start collapsed and each value lists its assets", async ({ page }) => {
  await page.goto("/");
  const exposure = page.getByRole("region", { name: "Exposição" });
  const gold = exposure.getByRole("listitem", { name: "Ouro" });
  await expect(gold).toBeHidden();
  await exposure.locator("summary").first().click();
  await expect(gold).toBeVisible();
  await expect(gold.getByRole("listitem", { name: "IAU" })).toBeHidden();
  await gold.locator("summary").click();
  await expect(gold.getByRole("listitem", { name: "IAU" })).toBeVisible();
  await expect(exposure.getByRole("listitem", { name: "Desenvolvidos (Não EUA)" })).toBeVisible();

  // The US funds share "EUA"; the free tag says which one is S&P 500.
  const us = exposure.getByRole("listitem", { name: "EUA", exact: true });
  await us.locator("summary").click();
  await expect(us.getByRole("listitem", { name: "VOO" }).getByTestId("asset-tag")).toHaveText(
    "S&P 500",
  );
  await expect(us.getByRole("listitem", { name: "IVVB11" }).getByTestId("asset-tag")).toHaveText(
    "S&P 500",
  );
  await expect(us.getByRole("listitem", { name: "SPHQ" }).getByTestId("asset-tag")).toHaveText(
    "Qualidade",
  );
  await expect(exposure.getByRole("listitem", { name: "S&P 500 (EUA)" })).toHaveCount(0);

  const tags = page.getByRole("region", { name: "Tags" });
  await expect(tags.getByTestId("tag-group-count")).toHaveText(/\d+ valores/);
  await tags.locator("summary").first().click();
  await expect(tags.getByRole("listitem", { name: "S&P 500" })).toBeVisible();
  await expect(tags.getByRole("listitem", { name: "Reserva de valor" })).toBeVisible();
});

test("splits sectors into stocks and FIIs", async ({ page }) => {
  await page.goto("/");
  const stocks = page.getByRole("region", { name: "Setores — Ações" });
  const fiis = page.getByRole("region", { name: "Setores — FIIs" });
  await expect(page.getByRole("region", { name: "Setores — Outros" })).toHaveCount(0);
  await stocks.locator("summary").first().click();
  await fiis.locator("summary").first().click();

  const energy = stocks.getByRole("listitem", { name: "Energia elétrica" });
  await expect(energy).toContainText("das ações");
  await energy.locator("summary").click();
  await expect(energy.getByRole("listitem")).toHaveCount(3);
  for (const ticker of ["TAEE4", "ALUP4", "CMIG4"]) {
    await expect(energy.getByRole("listitem", { name: ticker })).toBeVisible();
  }
  const logistics = fiis.getByRole("listitem", { name: "Logística" });
  await logistics.locator("summary").click();
  await expect(logistics.getByRole("listitem", { name: "HGLG11" })).toBeVisible();

  // No sector shows on both sides.
  await expect(stocks.getByRole("listitem", { name: "Logística" })).toHaveCount(0);
  await expect(fiis.getByRole("listitem", { name: "Energia elétrica" })).toHaveCount(0);
});

test("shows warnings", async ({ page }) => {
  await page.goto("/");
  const warnings = page.getByRole("list", { name: "Avisos" });
  await expect(warnings).toContainText("28 notas não verificadas");
  await expect(warnings).not.toContainText("metas das classes somam");
});

test("warns about targets ≠ 100% and incomplete assets", async ({ page, db }) => {
  await db.update(classes).set({ target: 0.1 }).where(eq(classes.name, "Renda Fixa Internacional"));
  await db.update(assets).set({ importedScore: null }).where(eq(assets.ticker, "SAUD3"));

  await page.goto("/");
  const warnings = page.getByRole("list", { name: "Avisos" });
  await expect(warnings).toContainText("As metas das classes somam 110%");
  await expect(warnings).toContainText("1 ativo incompleto (SAUD3)");
  await warnings.getByRole("link", { name: "Responder questionário" }).click();
  await expect(page).toHaveURL(/\/questionario$/);
});

test("refreshes quotes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Atualizar cotações" }).click();
  await expect(page.getByText("Cotações atualizadas")).toBeVisible();
});
