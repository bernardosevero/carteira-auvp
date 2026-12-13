// covers: /questionario, /questionario/[assetId], /questionario/perguntas
import type { Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { answers, auvpCredentials, questions } from "../src/db/schema";
import type { SeedDb } from "../src/db/seed";
import { encryptSecret } from "../src/server/auvp/crypto";
import { E2E_AUVP_KEY } from "../src/server/auvp/fake";
import { expect, test } from "./fixtures";

const items = (page: Page) => page.getByRole("main").getByRole("listitem");

/** The e2e server answers Analítica from fixtures (E2E=true); only the stored session is set up here. */
async function setAuvpSession(db: SeedDb, state: "valid" | "expired" | "none") {
  await db.delete(auvpCredentials);
  if (state === "none") return;
  const day = 24 * 60 * 60 * 1000;
  await db.insert(auvpCredentials).values({
    module: "analytics",
    ciphertext: encryptSecret("sessao-falsa-e2e", E2E_AUVP_KEY),
    expiresAt: new Date(Date.now() + (state === "valid" ? day : -day)),
    updatedAt: new Date(),
  });
}

async function storedAnswers(db: SeedDb, ticker: string) {
  const asset = await db.query.assets.findFirst({ where: (a, { eq }) => eq(a.ticker, ticker) });
  const rows = await db
    .select({ criterion: questions.criterion, answer: answers.answer })
    .from(answers)
    .innerJoin(questions, eq(questions.id, answers.questionId))
    .where(eq(answers.assetId, asset!.id));
  return { asset: asset!, answers: Object.fromEntries(rows.map((r) => [r.criterion, r.answer])) };
}

const STOCK_CRITERIA = [
  "ROE",
  "CAGR",
  "DIVIDENDOS",
  "TECNOLOGIA E PESQUISA",
  "TEMPO DE MERCADO",
  "VANTAGENS COMPETITIVAS",
  "PERENIDADE",
  "TAMANHO",
  "GOVERNANÇA",
  "INDEPENDÊNCIA",
  "POUCO ENDIVIDADA",
];

test("answering all of ITSA4's questions turns its imported score into Yes − No", async ({
  page,
}) => {
  await page.goto("/questionario");
  const itsa = page.getByRole("link", { name: "ITSA4" });
  await expect(itsa.getByTestId("score-origin")).toHaveText("importada (não verificada)");
  await expect(itsa.getByTestId("score")).toHaveText("10");

  await page.getByRole("button", { name: "Pendentes" }).click();
  await expect(page.getByRole("link", { name: "ITSA4" })).toBeVisible();
  await page.getByRole("button", { name: "Pendentes" }).click();

  await itsa.click();
  await expect(page.getByRole("heading", { name: "ITSA4" })).toBeVisible();
  // 8 yes, 3 no → 5.
  for (const [i, criterion] of STOCK_CRITERIA.entries()) {
    await page
      .getByRole("radiogroup", { name: criterion, exact: true })
      .getByRole("radio", { name: i < 8 ? "Sim" : "Não" })
      .click();
  }
  const summary = page.getByTestId("score-summary");
  await expect(summary.getByTestId("score")).toHaveText("5");
  await expect(summary.getByTestId("score-origin")).toHaveText("respostas");
  await page.getByRole("button", { name: "Salvar respostas" }).click();
  await expect(page.getByText("Respostas salvas")).toBeVisible();

  await page.getByRole("link", { name: "Voltar ao questionário" }).click();
  await expect(page).toHaveURL(/\/questionario\?q=stocks$/);
  await expect(itsa.getByTestId("score-origin")).toHaveText("respostas");
  await expect(itsa.getByTestId("score")).toHaveText("5");

  await page.getByRole("button", { name: "Pendentes" }).click();
  await expect(page.getByRole("link", { name: "ITSA4" })).toBeHidden();
  await expect(page.getByRole("link", { name: "WEGE3" })).toBeVisible();
});

test("VNQ shows answers with score 2 in the FIIs tab", async ({ page }) => {
  await page.goto("/questionario");
  await page.getByRole("tab", { name: "FIIs" }).click();
  const vnq = page.getByRole("link", { name: "VNQ" });
  await expect(vnq.getByTestId("score-origin")).toHaveText("respostas");
  await expect(vnq.getByTestId("score")).toHaveText("2");
  await expect(page.getByRole("link", { name: "KNRI11" }).getByTestId("score-origin")).toHaveText(
    "importada (não verificada)",
  );
});

test("editing the imported score of an incomplete asset", async ({ page, db }) => {
  const saud = await db.query.assets.findFirst({ where: (a, { eq }) => eq(a.ticker, "SAUD3") });
  await page.goto(`/questionario/${saud!.id}`);
  await page.getByLabel("Nota importada (AUVP)").fill("");
  await page.getByRole("button", { name: "Salvar nota" }).click();
  const summary = page.getByTestId("score-summary");
  await expect(summary.getByTestId("score-origin")).toHaveText("incompleta");
  await expect(summary.getByTestId("score")).toHaveText("—");

  await page.getByLabel("Nota importada (AUVP)").fill("4");
  await page.getByRole("button", { name: "Salvar nota" }).click();
  await expect(summary.getByTestId("score")).toHaveText("4");
  await expect(summary.getByTestId("score-origin")).toHaveText("importada (não verificada)");
});

test("manages questions: add, edit, reorder and delete", async ({ page }) => {
  await page.goto("/questionario/perguntas?q=real_estate");
  await expect(items(page)).toHaveCount(6);

  await page.getByRole("button", { name: "Nova pergunta" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Critério").fill("Vacância");
  await dialog.getByLabel("Pergunta").fill("A vacância é menor que 10%?");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(items(page)).toHaveCount(7);
  await expect(items(page).last()).toContainText("7. Vacância");

  await page.getByRole("button", { name: "Subir Vacância" }).click();
  await expect(items(page).nth(5)).toContainText("6. Vacância");

  await page.getByRole("button", { name: "Editar Vacância" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Critério").fill("Vacância física");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("listitem", { name: "Vacância física" })).toBeVisible();

  // VNQ now misses one answer and has no imported score → incomplete.
  await page.goto("/questionario?q=real_estate");
  await expect(page.getByRole("link", { name: "VNQ" }).getByTestId("score-origin")).toHaveText(
    "incompleta",
  );

  await page.goto("/questionario/perguntas?q=real_estate");
  await page.getByRole("button", { name: "Excluir Vacância física" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "as notas dos ativos deste questionário vão mudar",
  );
  await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await expect(items(page)).toHaveCount(6);
});

test("an empty questionnaire says where to start, and the criterion lists what AUVP answers", async ({
  page,
  db,
}) => {
  await db.delete(questions).where(eq(questions.questionnaire, "real_estate"));

  await page.goto("/questionario/perguntas?q=real_estate");
  await expect(items(page)).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText("Nenhuma pergunta ainda.");

  await page.getByRole("button", { name: "Nova pergunta" }).click();
  await expect(page.getByRole("dialog").getByLabel("Critério")).toHaveAccessibleDescription(
    "A AUVP sugere a resposta para os critérios P/VP, DIVIDENDOS. Os outros você responde à mão.",
  );

  await page.goto("/questionario/perguntas?q=stocks");
  await expect(page.getByRole("main")).not.toContainText("Nenhuma pergunta ainda.");
  await page.getByRole("button", { name: "Nova pergunta" }).click();
  await expect(page.getByRole("dialog").getByLabel("Critério")).toHaveAccessibleDescription(
    /ROE, CAGR, DIVIDENDOS, TAMANHO, POUCO ENDIVIDADA\./,
  );
});

test("WEGE3: AUVP preview with evidence, saves only on confirm and keeps a manual answer unless ticked", async ({
  page,
  db,
}) => {
  await setAuvpSession(db, "valid");
  const { asset } = await storedAnswers(db, "WEGE3");
  const roe = await db.query.questions.findFirst({
    where: (q, { and, eq }) => and(eq(q.questionnaire, "stocks"), eq(q.criterion, "ROE")),
  });
  await db.insert(answers).values({ assetId: asset.id, questionId: roe!.id, answer: "no" });

  await page.goto(`/questionario/${asset.id}`);
  await page.getByRole("button", { name: "Sugerir pela AUVP" }).click();
  const dialog = page.getByRole("dialog", { name: "Sugestões da AUVP" });
  const rows = dialog.getByRole("listitem");
  await expect(rows).toHaveCount(5);
  await expect(dialog.getByRole("listitem", { name: "CAGR" }).getByTestId("evidence")).toHaveText(
    "CAGR 5 anos (2026): receita 11,6%, lucro 12,8% > 5%",
  );
  const roeRow = dialog.getByRole("listitem", { name: "ROE" });
  await expect(roeRow).toContainText("atual: Não");
  await expect(roeRow.getByTestId("suggested-answer")).toHaveText("Sim");
  await expect(roeRow.getByRole("checkbox")).not.toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "Gravar TAMANHO" })).toBeChecked();
  // Nothing is saved by the preview.
  expect((await storedAnswers(db, "WEGE3")).answers).toEqual({ ROE: "no" });

  await dialog.getByRole("button", { name: "Gravar 4 respostas" }).click();
  await expect(page.getByText("4 respostas gravadas")).toBeVisible();
  await expect(dialog).toBeHidden();
  expect((await storedAnswers(db, "WEGE3")).answers).toEqual({
    ROE: "no",
    CAGR: "yes",
    DIVIDENDOS: "yes",
    TAMANHO: "yes",
    "POUCO ENDIVIDADA": "yes",
  });
  await expect(
    page.getByRole("radiogroup", { name: "CAGR", exact: true }).getByRole("radio", { name: "Sim" }),
  ).toHaveAttribute("aria-checked", "true");

  // Ticking the manual row is the only way to replace it.
  await page.getByRole("button", { name: "Sugerir pela AUVP" }).click();
  await expect(dialog.getByRole("listitem", { name: "CAGR" })).toContainText(
    "igual à resposta atual",
  );
  await dialog.getByRole("checkbox", { name: "Gravar ROE" }).check();
  await dialog.getByRole("button", { name: "Gravar 1 resposta" }).click();
  await expect(page.getByText("1 resposta gravada")).toBeVisible();
  expect((await storedAnswers(db, "WEGE3")).answers.ROE).toBe("yes");
});

test("cancelling the AUVP preview saves nothing", async ({ page, db }) => {
  await setAuvpSession(db, "valid");
  const { asset } = await storedAnswers(db, "WEGE3");
  await page.goto(`/questionario/${asset.id}`);
  await page.getByRole("button", { name: "Sugerir pela AUVP" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect((await storedAnswers(db, "WEGE3")).answers).toEqual({});
});

test("bulk AUVP suggestion for the incomplete FIIs", async ({ page, db }) => {
  await setAuvpSession(db, "valid");
  await page.goto("/questionario?q=real_estate");
  await page.getByRole("button", { name: "Sugerir para todos os incompletos" }).click();
  const dialog = page.getByRole("dialog", { name: "Sugestões da AUVP" });
  const hglg = dialog.getByRole("region", { name: "HGLG11" });
  await expect(hglg.getByRole("listitem")).toHaveCount(2);
  await expect(
    hglg.getByRole("listitem", { name: "HGLG11 P/VP" }).getByTestId("evidence"),
  ).toHaveText("P/VP 0,89 (2026) < 1");
  // VNQ is fully answered → not in the preview; the fixtures only know HGLG11.
  await expect(dialog.getByRole("region", { name: "VNQ" })).toHaveCount(0);
  await expect(dialog.getByRole("region", { name: "KNRI11" })).toContainText(
    "A AUVP não encontrou este ativo.",
  );

  await dialog.getByRole("button", { name: "Gravar 2 respostas" }).click();
  await expect(page.getByText("2 respostas gravadas")).toBeVisible();
  expect((await storedAnswers(db, "HGLG11")).answers).toEqual({ "P/VP": "yes", Dividendos: "yes" });
});

test("AUVP session errors show the login instruction", async ({ page, db }) => {
  const { asset } = await storedAnswers(db, "WEGE3");
  await setAuvpSession(db, "expired");
  await page.goto(`/questionario/${asset.id}`);
  await page.getByRole("button", { name: "Sugerir pela AUVP" }).click();
  await expect(
    page.getByText("Sessão da AUVP expirou. Rode `npm run auvp:login` e tente de novo."),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await setAuvpSession(db, "none");
  await page.goto("/questionario");
  await page.getByRole("button", { name: "Sugerir para todos os incompletos" }).click();
  await expect(
    page.getByText("AUVP Analítica não conectada. Rode `npm run auvp:login` e tente de novo."),
  ).toBeVisible();
  expect((await storedAnswers(db, "WEGE3")).answers).toEqual({});
});
