// covers: /classes
import { expect, test } from "./fixtures";
import { classes } from "../src/db/schema";

const sumWarning = (page: import("@playwright/test").Page) =>
  page.getByRole("alert").filter({ hasText: "precisam somar 100%" });

async function editTarget(
  page: import("@playwright/test").Page,
  className: string,
  target: string,
) {
  await page.getByRole("button", { name: `Editar ${className}` }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Meta (%)").fill(target);
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toBeHidden();
}

test("lists classes with their targets totalling 100%", async ({ page }) => {
  await page.goto("/classes");
  await expect(page.getByLabel("Meta de Ações Nacionais (%)")).toHaveValue("30");
  await expect(page.getByRole("listitem", { name: "Ações Nacionais" })).toContainText(
    "Questionário",
  );
  await expect(page.getByTestId("targets-total")).toContainText("100%");
  await expect(sumWarning(page)).toBeHidden();
});

test("editing a target shows and clears the ≠ 100% warning", async ({ page }) => {
  await page.goto("/classes");
  await editTarget(page, "Renda Fixa Internacional", "5");
  await expect(page.getByLabel("Meta de Renda Fixa Internacional (%)")).toHaveValue("5");
  await expect(sumWarning(page)).toContainText("105%");

  await editTarget(page, "Renda Fixa Internacional", "0");
  await expect(sumWarning(page)).toBeHidden();
  await expect(page.getByTestId("targets-total")).toContainText("100%");
});

test("edits a class color", async ({ page, db }) => {
  await page.goto("/classes");
  await page.getByRole("button", { name: "Editar REITs" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Cor", { exact: true })).toHaveValue("#E052C9");
  await dialog.getByLabel("Cor", { exact: true }).fill("azul");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog.getByText("Cor no formato #RRGGBB")).toBeVisible();
  await dialog.getByLabel("Cor", { exact: true }).fill("#123abc");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toBeHidden();
  const stored = await db.query.classes.findFirst({ where: (c, { eq }) => eq(c.name, "REITs") });
  expect(stored?.color).toBe("#123ABC");
});

test("edits several targets inline and saves them together", async ({ page, db }) => {
  await page.goto("/classes");
  await page.getByLabel("Meta de Criptomoedas (%)").fill("7");
  await expect(sumWarning(page)).toContainText("sobram 2%");
  await page.getByLabel("Meta de Renda Fixa (%)").fill("28");
  await expect(sumWarning(page)).toBeHidden();
  await expect(page.getByTestId("targets-total")).toContainText("100%");

  await page.getByRole("button", { name: "Salvar metas" }).click();
  await expect(page.getByRole("button", { name: "Salvar metas" })).toBeHidden();
  const rows = await db.select().from(classes);
  expect(rows.find((c) => c.name === "Criptomoedas")?.target).toBeCloseTo(0.07);
  expect(rows.find((c) => c.name === "Renda Fixa")?.target).toBeCloseTo(0.28);

  await page.reload();
  await expect(page.getByLabel("Meta de Criptomoedas (%)")).toHaveValue("7");
});

test("discarding inline edits restores the saved targets", async ({ page }) => {
  await page.goto("/classes");
  await page.getByLabel("Meta de Criptomoedas (%)").fill("50");
  await expect(sumWarning(page)).toBeVisible();
  await page.getByRole("button", { name: "Descartar" }).click();
  await expect(page.getByLabel("Meta de Criptomoedas (%)")).toHaveValue("5");
  await expect(sumWarning(page)).toBeHidden();
});

test("questionnaire mode requires a questionnaire", async ({ page }) => {
  await page.goto("/classes");
  await page.getByRole("button", { name: "Editar Criptomoedas" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Modo").click();
  await page.getByRole("option", { name: "Questionário" }).click();
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog.getByText("Escolha o questionário")).toBeVisible();
});

test("deleting a class with assets is blocked", async ({ page }) => {
  await page.goto("/classes");
  await page.getByRole("button", { name: "Excluir Ações Nacionais" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Excluir" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "Não é possível excluir: 14 ativos pertencem a esta classe",
  );
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("listitem", { name: "Ações Nacionais" })).toBeVisible();
});

test("creates and deletes an empty class", async ({ page }) => {
  await page.goto("/classes");
  await page.getByRole("button", { name: "Nova classe" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome").fill("Ouro");
  await dialog.getByLabel("Meta (%)").fill("0");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toBeHidden();

  // exact: the seed tag limit row is named "Ouro (Exposição)".
  const row = page.getByRole("listitem", { name: "Ouro", exact: true });
  await expect(row).toContainText("Manual");
  await expect(row).toContainText("0 ativos");

  await page.getByRole("button", { name: "Excluir Ouro" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await expect(row).toBeHidden();
});
