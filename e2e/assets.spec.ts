// covers: /ativos, /ativos/novo, /ativos/[id]
import { expect, test } from "./fixtures";

test("lists assets grouped by class with search", async ({ page }) => {
  await page.goto("/ativos");
  const fixed = page.getByRole("region", { name: "Renda Fixa", exact: true });
  await expect(fixed.getByRole("listitem")).toHaveText([/AUPO11/, /LCA-DEMO/, /LCI-DEMO/]);
  await expect(fixed.getByRole("link", { name: "LCA-DEMO" })).toContainText("Não aceita aporte");
  await expect(fixed.getByRole("link", { name: "LCA-DEMO" })).toContainText("Pós CDI");

  await page.getByLabel("Buscar por ticker").fill("itsa");
  await expect(page.getByRole("link", { name: "ITSA4" })).toBeVisible();
  await expect(page.getByRole("link", { name: "WEGE3" })).toBeHidden();
});

test("creates, edits (class and tag) and deletes a B3 asset", async ({ page, db }) => {
  await page.goto("/ativos");
  await page.getByRole("link", { name: "Novo ativo" }).click();
  await expect(page.getByRole("heading", { name: "Novo ativo" })).toBeVisible();
  await page.getByLabel("Ticker").fill("egie3");
  await page.getByLabel("Tipo").fill("Ação BR");
  await page.getByLabel("Classe").click();
  await page.getByRole("option", { name: "Ações Nacionais" }).click();
  await page.getByLabel("Id da cotação").fill("EGIE3");
  await page.getByLabel("Quantidade").fill("10");
  await page.getByLabel("Preço médio").fill("40,50");
  await page.getByRole("button", { name: "Salvar" }).click();

  await expect(page).toHaveURL(/\/ativos$/);
  const national = page.getByRole("region", { name: "Ações Nacionais" });
  await expect(national.getByRole("link", { name: "EGIE3" })).toContainText("10");

  await national.getByRole("link", { name: "EGIE3" }).click();
  await page.getByLabel("Classe").click();
  await page.getByRole("option", { name: "Renda Fixa", exact: true }).click();
  await page.getByLabel("Tag").fill("Energia");
  await page.getByRole("button", { name: "Salvar" }).click();

  await expect(page).toHaveURL(/\/ativos$/);
  await expect(national.getByRole("link", { name: "EGIE3" })).toBeHidden();
  const moved = page
    .getByRole("region", { name: "Renda Fixa", exact: true })
    .getByRole("link", { name: "EGIE3" });
  await expect(moved).toContainText("Energia");

  const stored = await db.query.assets.findFirst({ where: (a, { eq }) => eq(a.ticker, "EGIE3") });
  expect(stored).toMatchObject({ quantity: 10, averagePrice: 40.5, tag: "Energia", source: "B3" });

  await moved.click();
  await page.getByRole("button", { name: "Excluir" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await expect(page).toHaveURL(/\/ativos$/);
  await expect(page.getByRole("link", { name: "EGIE3" })).toBeHidden();
});

test("creates an investment fund by its CNPJ and values it by the cota", async ({ page, db }) => {
  await page.goto("/ativos/novo");
  await page.getByLabel("Ticker").fill("fundo-demo");
  await page.getByLabel("Tipo").fill("Fundo");
  await page.getByLabel("Classe").click();
  await page.getByRole("option", { name: "Renda Fixa", exact: true }).click();
  await page.getByLabel("Fonte").click();
  await page.getByRole("option", { name: "Fundo" }).click();
  await page.getByLabel("Quantidade").fill("1000,5");
  await page.getByLabel("CNPJ do fundo").fill("123");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Informe o CNPJ do fundo (14 caracteres)")).toBeVisible();
  await page.getByLabel("CNPJ do fundo").fill("11222333000181");
  await page.getByRole("button", { name: "Salvar" }).click();

  await expect(page).toHaveURL(/\/ativos$/);
  const stored = await db.query.assets.findFirst({
    where: (a, { eq }) => eq(a.ticker, "FUNDO-DEMO"),
  });
  expect(stored).toMatchObject({
    source: "Fund",
    quoteId: "11.222.333/0001-81",
    quantity: 1000.5,
    currency: "BRL",
  });

  // 1000,5 cotas × the fake R$ 1,234567.
  await page.goto("/");
  const fixed = page.getByRole("listitem", { name: "Renda Fixa", exact: true });
  await fixed.locator("summary").click();
  await expect(fixed.getByRole("listitem", { name: "FUNDO-DEMO" })).toContainText("R$ 1.235,18");
});

test("form rejects a fractional B3 quantity, a Manual asset without value and a duplicate ticker", async ({
  page,
}) => {
  await page.goto("/ativos/novo");
  await page.getByLabel("Ticker").fill("TEST3");
  await page.getByLabel("Tipo").fill("Ação BR");
  await page.getByLabel("Id da cotação").fill("TEST3");
  await page.getByLabel("Quantidade").fill("1,5");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Na B3 a quantidade deve ser inteira")).toBeVisible();
  await expect(page).toHaveURL(/\/ativos\/novo$/);

  await page.getByLabel("Fonte").click();
  await page.getByRole("option", { name: "Manual" }).click();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Ativo Manual exige o valor (R$)")).toBeVisible();
  await expect(page).toHaveURL(/\/ativos\/novo$/);

  await page.getByLabel("Valor (R$)").fill("1000");
  await page.getByLabel("Ticker").fill("lci-demo");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Já existe um ativo com o ticker LCI-DEMO")).toBeVisible();
  await expect(page).toHaveURL(/\/ativos\/novo$/);
});

test("shows sector/exposure chips and AUVP links; picks sector and exposure from a dropdown", async ({
  page,
  db,
}) => {
  await page.goto("/ativos");
  const wege = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: "WEGE3" }) });
  await expect(wege).toContainText("Indústria");
  await expect(wege.getByRole("link", { name: "AUVP Analítica" })).toHaveAttribute(
    "href",
    "https://analitica.auvp.com.br/acoes/WEGE3",
  );
  const fxi = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "FXI" }) });
  await expect(fxi).toContainText("China");
  const btc = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: "BTC", exact: true }) });
  await expect(btc.getByTestId("auvp-link")).toHaveCount(0);

  await page.getByRole("link", { name: "MGLU3" }).click();
  const sector = page.getByLabel("Setor", { exact: true });
  await expect(sector).toHaveText("Varejo");
  await sector.click();
  await expect(page.getByRole("option", { name: "Energia elétrica" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Logística" })).toHaveCount(0);
  await page.getByRole("option", { name: "Outro…" }).click();
  await page.getByLabel("Novo setor").fill("Varejo digital");

  await page.getByLabel("Exposição", { exact: true }).click();
  await page.getByRole("option", { name: "China" }).click();
  await expect(page.getByLabel("Nova exposição")).toHaveCount(0);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page).toHaveURL(/\/ativos$/);
  const stored = await db.query.assets.findFirst({ where: (a, { eq }) => eq(a.ticker, "MGLU3") });
  expect(stored).toMatchObject({ sector: "Varejo digital", exposure: "China" });
});

test("a FII is offered only FII sectors, and changing the class updates them", async ({ page }) => {
  await page.goto("/ativos");
  await page.getByRole("link", { name: "HGLG11" }).click();
  const sector = page.getByLabel("Setor", { exact: true });
  await expect(sector).toHaveText("Logística");
  await sector.click();
  await expect(page.getByRole("option", { name: "Shopping" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Bancos", exact: true })).toHaveCount(0);
  await expect(page.getByRole("option", { name: "Energia elétrica" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByLabel("Classe").click();
  await page.getByRole("option", { name: "Ações Nacionais" }).click();
  // "Logística" is not a stock sector, so it stays as a typed value.
  await expect(page.getByLabel("Novo setor")).toHaveValue("Logística");
  await sector.click();
  await expect(page.getByRole("option", { name: "Bancos", exact: true })).toBeVisible();
  await expect(page.getByRole("option", { name: "Shopping" })).toHaveCount(0);
});

test("deleting an asset also deletes its answers", async ({ page, db }) => {
  const vnq = await db.query.assets.findFirst({ where: (a, { eq }) => eq(a.ticker, "VNQ") });
  await page.goto(`/ativos/${vnq!.id}`);
  await page.getByRole("button", { name: "Excluir" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await expect(page).toHaveURL(/\/ativos$/);
  const answers = await db.query.answers.findMany({ where: (a, { eq }) => eq(a.assetId, vnq!.id) });
  expect(answers).toEqual([]);
});
