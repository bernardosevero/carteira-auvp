import { describe, expect, it } from "vitest";
import { normalizeAnalytics } from "@/server/auvp/analytics";
import { ANALYTICS_FIXTURES } from "@/server/auvp/fake";
import { suggestAnswers, thresholdFrom, type AuvpAssetData, type AuvpYear } from "./auvp-answers";
import type { Questionnaire } from "./types";

// Question texts as in src/db/seed.ts (user data, pt-BR).
const STOCK_QUESTIONS: [string, string][] = [
  ["ROE", "Exemplo: o ROE ficou acima de 5% na maioria dos anos?"],
  ["CAGR", "Exemplo: receita ou lucro cresceram mais de 5% ao ano no período?"],
  ["DIVIDENDOS", "Exemplo: paga proventos quase todo ano?"],
  ["TECNOLOGIA E PESQUISA", "Exemplo: investe em inovação?"],
  ["TEMPO DE MERCADO", "Exemplo: é uma empresa antiga?"],
  ["VANTAGENS COMPETITIVAS", "Exemplo: lidera o seu setor?"],
  ["PERENIDADE", "Exemplo: o setor deve existir por muito tempo?"],
  ["TAMANHO", "Exemplo: é uma empresa grande?"],
  ["GOVERNANÇA", "Exemplo: a gestão é confiável?"],
  ["INDEPENDÊNCIA", "Exemplo: decide sozinha, sem governo nem cliente dominante?"],
  ["POUCO ENDIVIDADA", "Exemplo: dívida líquida/EBITDA abaixo de 2 em todo o período?"],
];
const REAL_ESTATE_QUESTIONS: [string, string][] = [
  ["Localização", "Exemplo: os imóveis ficam em boas regiões?"],
  ["Propriedades", "Exemplo: os imóveis são novos e baratos de manter?"],
  ["P/VP", "Exemplo: o P/VP está abaixo de 1?"],
  ["Dividendos", "Exemplo: rende todo mês há mais de 4 anos?"],
  ["Dependência", "Exemplo: a renda vem de vários inquilinos?"],
  ["Setor", "Exemplo: o rendimento está na média do segmento ou acima?"],
];

const toQuestions = (questionnaire: Questionnaire, rows: [string, string][], firstId: number) =>
  rows.map(([criterion, text], i) => ({ id: firstId + i, questionnaire, criterion, text }));
const stockQuestions = toQuestions("stocks", STOCK_QUESTIONS, 1);
const realEstateQuestions = toQuestions("real_estate", REAL_ESTATE_QUESTIONS, 101);
const byCriterion = (
  questions: { id: number; criterion: string }[],
  suggestions: ReturnType<typeof suggestAnswers>,
) =>
  Object.fromEntries(
    suggestions.map((s) => [questions.find((q) => q.id === s.questionId)!.criterion, s]),
  );

const fixture = (ticker: string) => normalizeAnalytics(ticker, ANALYTICS_FIXTURES[ticker])!;

const year = (y: number, values: Partial<Omit<AuvpYear, "year">> = {}): AuvpYear => ({
  year: y,
  roe: null,
  netDebtToEbitda: null,
  marketCap: null,
  revenueCagr5y: null,
  earningsCagr5y: null,
  priceToBook: null,
  ...values,
});
const data = (values: Partial<AuvpAssetData> = {}): AuvpAssetData => ({
  ticker: "TEST3",
  isFund: false,
  years: [],
  dividendYears: [],
  ...values,
});

describe("suggestAnswers with real Analítica responses (fixtures captured for #26)", () => {
  it("WEGE3: suggests the 5 objective stock questions, all yes, with evidence", () => {
    const suggestions = byCriterion(
      stockQuestions,
      suggestAnswers(stockQuestions, fixture("WEGE3")),
    );
    expect(Object.keys(suggestions).sort()).toEqual([
      "CAGR",
      "DIVIDENDOS",
      "POUCO ENDIVIDADA",
      "ROE",
      "TAMANHO",
    ]);
    expect(suggestions.ROE).toMatchObject({
      answer: "yes",
      evidence: "ROE acima de 5% em 5 de 5 anos (2022–2026); média 31,3%",
    });
    expect(suggestions.CAGR).toMatchObject({
      answer: "yes",
      evidence: "CAGR 5 anos (2026): receita 11,6%, lucro 12,8% > 5%",
    });
    expect(suggestions.DIVIDENDOS).toMatchObject({
      answer: "yes",
      evidence: "Pagou proventos em 5 de 5 anos (2021–2025)",
    });
    expect(suggestions.TAMANHO).toMatchObject({
      answer: "yes",
      evidence: "Valor de mercado R$ 203 bi (2026) ≥ R$ 10 bi",
    });
    expect(suggestions["POUCO ENDIVIDADA"]).toMatchObject({
      answer: "yes",
      evidence: "Dív. líquida/EBITDA máxima −0,27 em 2022–2026 < 2",
    });
  });

  it("HGLG11: suggests P/VP and Dividendos; the subjective FII questions stay out", () => {
    const suggestions = byCriterion(
      realEstateQuestions,
      suggestAnswers(realEstateQuestions, fixture("HGLG11")),
    );
    expect(Object.keys(suggestions).sort()).toEqual(["Dividendos", "P/VP"]);
    expect(suggestions["P/VP"]).toMatchObject({ answer: "yes", evidence: "P/VP 0,89 (2026) < 1" });
    expect(suggestions.Dividendos).toMatchObject({
      answer: "yes",
      evidence: "Rendimentos em 10+ meses em 4 de 4 anos (2022–2025)",
    });
  });

  it("a FII has no stock indicators, so the stock rules suggest nothing for it", () => {
    const suggestions = byCriterion(
      stockQuestions,
      suggestAnswers(stockQuestions, fixture("HGLG11")),
    );
    expect(suggestions.ROE).toBeUndefined();
    expect(suggestions.CAGR).toBeUndefined();
    expect(suggestions["POUCO ENDIVIDADA"]).toBeUndefined();
  });

  it("an unknown ticker normalizes to null (AUVP answers 200 with status 404)", () => {
    const wege = ANALYTICS_FIXTURES.WEGE3;
    expect(
      normalizeAnalytics("ZZZZ9", {
        ...wege,
        codes: { status: 404, body: { message: "Asset not found" } },
      }),
    ).toBeNull();
  });

  it("a response in an unknown shape is an `unexpected` error, not a wrong answer", () => {
    const wege = ANALYTICS_FIXTURES.WEGE3;
    expect(() => normalizeAnalytics("WEGE3", { ...wege, dividends: { rows: [] } })).toThrow(
      expect.objectContaining({ code: "unexpected" }),
    );
  });
});

describe("suggestAnswers rules", () => {
  const roe = (values: number[]) =>
    data({ years: values.map((v, i) => year(2021 + i, { roe: v })) });
  const [roeQuestion] = stockQuestions;

  it("ROE: yes with 4 of 5 years above the threshold, no with 3", () => {
    expect(suggestAnswers([roeQuestion], roe([4, 6, 7, 8, 9]))[0].answer).toBe("yes");
    expect(suggestAnswers([roeQuestion], roe([4, 3, 7, 8, 9]))[0]).toMatchObject({
      answer: "no",
      evidence: "ROE acima de 5% em 3 de 5 anos (2021–2025); média 6,2%",
    });
  });

  it("the threshold comes from the question text", () => {
    const strict = { ...roeQuestion, text: "Exemplo: o ROE ficou acima de 15%?" };
    expect(suggestAnswers([strict], roe([10, 12, 14, 16, 18]))[0]).toMatchObject({
      answer: "no",
      evidence: "ROE acima de 15% em 2 de 5 anos (2021–2025); média 14%",
    });
  });

  it("too few years with data → no suggestion", () => {
    expect(suggestAnswers([roeQuestion], roe([10, 12]))).toEqual([]);
  });

  it("CAGR: revenue OR earnings above the threshold", () => {
    const cagr = stockQuestions[1];
    const only = (revenueCagr5y: number | null, earningsCagr5y: number | null) =>
      data({ years: [year(2026, { revenueCagr5y, earningsCagr5y })] });
    expect(suggestAnswers([cagr], only(2, 7))[0].answer).toBe("yes");
    expect(suggestAnswers([cagr], only(null, 3))[0]).toMatchObject({
      answer: "no",
      evidence: "CAGR 5 anos (2026): receita —, lucro 3% ≤ 5%",
    });
  });

  it("POUCO ENDIVIDADA: one year at or above 2 is enough for no", () => {
    const debt = stockQuestions[10];
    const years = [0.5, 1, 2.4, 1.8, 1.2].map((v, i) => year(2022 + i, { netDebtToEbitda: v }));
    expect(suggestAnswers([debt], data({ years }))[0]).toMatchObject({
      answer: "no",
      evidence: "Dív. líquida/EBITDA máxima 2,4 em 2022–2026 ≥ 2",
    });
  });

  it("TAMANHO: market value below R$ 10 bi is no", () => {
    const size = stockQuestions[7];
    expect(
      suggestAnswers([size], data({ years: [year(2026, { marketCap: 3.2e9 })] }))[0],
    ).toMatchObject({
      answer: "no",
      evidence: "Valor de mercado R$ 3,2 bi (2026) < R$ 10 bi",
    });
  });

  it("stock DIVIDENDOS: no with payments in only 3 of the last 5 years", () => {
    const dividends = stockQuestions[2];
    const dividendYears = [0, 1, 0, 1, 1].map((total, i) => ({
      year: 2021 + i,
      total,
      paymentMonths: total ? 2 : 0,
    }));
    expect(suggestAnswers([dividends], data({ dividendYears }))[0].answer).toBe("no");
  });

  it("P/VP: 1 or more is no", () => {
    const pvp = realEstateQuestions[2];
    expect(
      suggestAnswers([pvp], data({ isFund: true, years: [year(2026, { priceToBook: 1.62 })] }))[0],
    ).toMatchObject({
      answer: "no",
      evidence: "P/VP 1,62 (2026) ≥ 1",
    });
  });

  it("FII Dividendos: a year with gaps, or fewer than 4 years, is no", () => {
    const dividends = realEstateQuestions[3];
    const months = (list: number[]) =>
      data({
        isFund: true,
        dividendYears: list.map((m, i) => ({
          year: 2026 - list.length + i,
          total: m,
          paymentMonths: m,
        })),
      });
    expect(suggestAnswers([dividends], months([12, 12, 12, 12]))[0].answer).toBe("yes");
    expect(suggestAnswers([dividends], months([12, 6, 12, 12]))[0].answer).toBe("no");
    expect(suggestAnswers([dividends], months([12, 12, 12]))[0]).toMatchObject({
      answer: "no",
      evidence: "Rendimentos em 10+ meses em 3 de 4 anos (2023–2025)",
    });
  });

  it("FII Dividendos: a single year of history names that year alone", () => {
    const dividends = realEstateQuestions[3];
    const oneYear = data({
      isFund: true,
      dividendYears: [{ year: 2025, total: 12, paymentMonths: 12 }],
    });
    expect(suggestAnswers([dividends], oneYear)[0]).toMatchObject({
      answer: "no",
      evidence: "Rendimentos em 10+ meses em 1 de 4 anos (2025)",
    });
  });

  it("an asset AUVP has no data for gets no suggestion from any rule", () => {
    expect(suggestAnswers(stockQuestions, data())).toEqual([]);
    expect(suggestAnswers(realEstateQuestions, data({ isFund: true }))).toEqual([]);
    // Years exist but the indicator a rule reads is missing in all of them.
    const blank = data({ years: [year(2024), year(2025), year(2026)] });
    expect(suggestAnswers(stockQuestions, blank)).toEqual([]);
    expect(suggestAnswers(realEstateQuestions, { ...blank, isFund: true })).toEqual([]);
  });

  it("criteria match ignoring case and accents, but only in their questionnaire", () => {
    const lower = { ...roeQuestion, criterion: "roe" };
    expect(suggestAnswers([lower], roe([6, 7, 8, 9, 10]))).toHaveLength(1);
    expect(
      suggestAnswers([{ ...lower, questionnaire: "real_estate" }], roe([6, 7, 8, 9, 10])),
    ).toEqual([]);
  });

  it("subjective and user-created questions get no suggestion", () => {
    const custom = {
      id: 999,
      questionnaire: "real_estate" as const,
      criterion: "Vacância",
      text: "A vacância é menor que 10%?",
    };
    expect(suggestAnswers([...stockQuestions.slice(3, 7), custom], fixture("WEGE3"))).toEqual([]);
  });
});

describe("thresholdFrom", () => {
  it.each([
    ["Exemplo: o ROE ficou acima de 5%?", 5],
    ["P/VP abaixo de 1? (acima de 1,5, nunca)", 1],
    ["P/VP abaixo de 1,2?", 1.2],
    ["Exemplo: é uma empresa grande?", 10],
  ] as [string, number][])("%s → %d", (text, expected) => {
    expect(thresholdFrom(text, 10)).toBe(expected);
  });
});
