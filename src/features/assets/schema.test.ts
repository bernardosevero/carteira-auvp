import { describe, expect, it } from "vitest";
import { assetFormSchema, type AssetFormInput } from "./schema";

const base: AssetFormInput = {
  ticker: " itsa4 ",
  description: "",
  type: "Ação BR",
  classId: "1",
  source: "B3",
  quoteId: "ITSA4",
  currency: "BRL",
  quantity: "100",
  averagePrice: "9,80",
  manualValue: "",
  manualWeight: "",
  acceptsContribution: true,
  tag: "",
  sector: " Indústria ",
  exposure: "",
  importedScore: "11",
  maturityDate: "",
  purchaseDate: "",
  indexer: "",
  rate: "",
  taxExempt: false,
  minPurchase: "",
};

const issues = (input: AssetFormInput) => {
  const r = assetFormSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};

describe("assetFormSchema", () => {
  it("normalizes a valid B3 asset", () => {
    expect(assetFormSchema.parse(base)).toMatchObject({
      ticker: "ITSA4",
      description: null,
      classId: 1,
      quantity: 100,
      averagePrice: 9.8,
      manualValue: null,
      tag: null,
      sector: "Indústria",
      exposure: null,
      importedScore: 11,
    });
  });

  it("requires whole quantities on B3 but accepts fractions elsewhere", () => {
    expect(issues({ ...base, quantity: "1,5" })).toEqual([
      "quantity: Na B3 a quantidade deve ser inteira",
    ]);
    expect(issues({ ...base, source: "US", currency: "USD", quantity: "1,2" })).toEqual([]);
    expect(issues({ ...base, source: "Crypto", quantity: "0.005" })).toEqual([]);
  });

  it("a fund is identified by its CNPJ, stored punctuated, and accepts fractions", () => {
    const fund = { ...base, source: "Fund" as const, quantity: "498,302127" };
    for (const quoteId of ["11222333000181", " 11.222.333/0001-81 "])
      expect(assetFormSchema.parse({ ...fund, quoteId }).quoteId).toBe("11.222.333/0001-81");
    // Alphanumeric CNPJ (issued since July 2026).
    expect(assetFormSchema.parse({ ...fund, quoteId: "12abc34501de35" }).quoteId).toBe(
      "12.ABC.345/01DE-35",
    );
    for (const quoteId of ["", "FUNDO-DEMO", "1122233300018"])
      expect(issues({ ...fund, quoteId })).toEqual([
        "quoteId: Informe o CNPJ do fundo (14 caracteres)",
      ]);
  });

  it("Manual requires a value and drops the quote id", () => {
    expect(issues({ ...base, source: "Manual", quoteId: "" })).toEqual([
      "manualValue: Ativo Manual exige o valor (R$)",
    ]);
    expect(
      assetFormSchema.parse({
        ...base,
        source: "Manual",
        quoteId: "X",
        manualValue: "1075,40",
        quantity: "1",
      }),
    ).toMatchObject({
      quoteId: null,
      manualValue: 1075.4,
    });
  });

  it("minimum purchase: empty = the class's, 0 kept as no minimum, never negative", () => {
    expect(assetFormSchema.parse(base).minPurchase).toBeNull();
    expect(assetFormSchema.parse({ ...base, minPurchase: "0" }).minPurchase).toBe(0);
    expect(assetFormSchema.parse({ ...base, minPurchase: "300,50" }).minPurchase).toBe(300.5);
    expect(issues({ ...base, minPurchase: "-5" })).toEqual([
      "minPurchase: Compra mínima não pode ser negativa",
    ]);
  });

  it("other sources require a quote id", () => {
    expect(issues({ ...base, quoteId: " " })).toEqual(["quoteId: Informe o id da cotação"]);
  });

  it("rejects invalid numbers and non-integer scores", () => {
    expect(issues({ ...base, averagePrice: "abc" })).toEqual(["averagePrice: Número inválido"]);
    expect(issues({ ...base, importedScore: "1,5" })).toEqual([
      "importedScore: Nota deve ser inteira",
    ]);
    expect(issues({ ...base, quantity: "" })).toEqual(["quantity: Informe a quantidade"]);
  });

  it("fixed income: empty fields are null, the rate is typed in percent", () => {
    expect(assetFormSchema.parse(base)).toMatchObject({
      maturityDate: null,
      purchaseDate: null,
      indexer: null,
      rate: null,
    });
    const bond = { ...base, source: "Manual" as const, manualValue: "10000", quoteId: "" };
    expect(
      assetFormSchema.parse({
        ...bond,
        maturityDate: "2027-11-03",
        purchaseDate: "2026-05-07",
        indexer: "pre",
        rate: "12,5",
        taxExempt: true,
      }),
    ).toMatchObject({
      maturityDate: "2027-11-03",
      purchaseDate: "2026-05-07",
      indexer: "pre",
      rate: 0.125,
      taxExempt: true,
    });
  });

  it("fixed income: rejects a negative rate and a purchase after maturity", () => {
    expect(issues({ ...base, rate: "-1" })).toEqual(["rate: Taxa não pode ser negativa"]);
    expect(issues({ ...base, maturityDate: "2027-01-01", purchaseDate: "2027-02-01" })).toEqual([
      "purchaseDate: A aplicação deve ser antes do vencimento",
    ]);
    expect(issues({ ...base, maturityDate: "03/11/2027" })).toEqual([
      "maturityDate: Data inválida",
    ]);
  });

  it("an empty class means no class", () => {
    expect(assetFormSchema.parse({ ...base, classId: "" }).classId).toBeNull();
  });
});
