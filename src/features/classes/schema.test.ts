import { describe, expect, it } from "vitest";
import {
  classFormSchema,
  fractionToPctText,
  minPurchaseToText,
  tagLimitFormSchema,
  targetsFormSchema,
} from "./schema";

describe("classFormSchema", () => {
  it("converts the percentage to a fraction and drops the questionnaire in manual mode", () => {
    expect(
      classFormSchema.parse({
        name: " Cripto ",
        targetPct: "6,5",
        mode: "manual",
        questionnaire: "stocks",
        color: "",
        minPurchase: "",
      }),
    ).toEqual({
      name: "Cripto",
      target: 0.065,
      mode: "manual",
      questionnaire: null,
      color: null,
      minPurchase: null,
    });
  });

  it("requires a questionnaire in questionnaire mode", () => {
    const r = classFormSchema.safeParse({
      name: "Ações",
      targetPct: "30",
      mode: "questionnaire",
      questionnaire: null,
      color: "",
      minPurchase: "",
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({
      path: ["questionnaire"],
      message: "Escolha o questionário",
    });
  });

  it("accepts a #RRGGBB color (normalized to upper case) and rejects other formats", () => {
    const base = {
      name: "X",
      targetPct: "1",
      mode: "manual" as const,
      questionnaire: null,
      minPurchase: "",
    };
    expect(classFormSchema.parse({ ...base, color: " #4fc3f7 " }).color).toBe("#4FC3F7");
    const r = classFormSchema.safeParse({ ...base, color: "azul" });
    expect(r.error?.issues[0]).toMatchObject({
      path: ["color"],
      message: "Cor no formato #RRGGBB",
    });
  });

  it("reads the minimum purchase in BRL with the pt-BR comma; empty = none (#38)", () => {
    const base = {
      name: "X",
      targetPct: "1",
      mode: "manual" as const,
      questionnaire: null,
      color: "",
    };
    expect(classFormSchema.parse({ ...base, minPurchase: "1.000,50" }).minPurchase).toBe(1000.5);
    expect(classFormSchema.parse({ ...base, minPurchase: " " }).minPurchase).toBeNull();
    const r = classFormSchema.safeParse({ ...base, minPurchase: "-1" });
    expect(r.error?.issues[0]).toMatchObject({
      path: ["minPurchase"],
      message: "Compra mínima não pode ser negativa",
    });
    expect(minPurchaseToText(12.5)).toBe("12,5");
    expect(minPurchaseToText(null)).toBe("");
  });

  it("rejects targets outside 0–100 and empty names", () => {
    expect(
      classFormSchema.safeParse({
        name: "X",
        targetPct: "101",
        mode: "manual",
        questionnaire: null,
        color: "",
        minPurchase: "",
      }).success,
    ).toBe(false);
    expect(
      classFormSchema.safeParse({
        name: "X",
        targetPct: "",
        mode: "manual",
        questionnaire: null,
        color: "",
        minPurchase: "",
      }).success,
    ).toBe(false);
    expect(
      classFormSchema.safeParse({
        name: " ",
        targetPct: "1",
        mode: "manual",
        questionnaire: null,
        color: "",
        minPurchase: "",
      }).success,
    ).toBe(false);
  });
});

describe("targetsFormSchema", () => {
  it("converts every row to a fraction", () => {
    expect(
      targetsFormSchema.parse([
        { id: 1, targetPct: "30" },
        { id: 2, targetPct: "6,5" },
      ]),
    ).toEqual([
      { id: 1, target: 0.3 },
      { id: 2, target: 0.065 },
    ]);
  });

  it("rejects any row outside 0–100", () => {
    expect(
      targetsFormSchema.safeParse([
        { id: 1, targetPct: "30" },
        { id: 2, targetPct: "-1" },
      ]).success,
    ).toBe(false);
  });
});

describe("fractionToPctText", () => {
  it("round-trips with the pt-BR comma", () => {
    expect(fractionToPctText(0.065)).toBe("6,5");
    expect(fractionToPctText(0.3)).toBe("30");
  });
});

describe("tagLimitFormSchema", () => {
  it("converts the limit to a fraction and trims the value", () => {
    expect(
      tagLimitFormSchema.parse({ field: "exposure", value: " Ouro ", maxPctText: "5,5" }),
    ).toEqual({
      field: "exposure",
      value: "Ouro",
      maxPct: 0.055,
    });
  });

  it("requires a value and a limit above 0 and up to 100", () => {
    const base = { field: "sector" as const, value: "Bancos" };
    expect(
      tagLimitFormSchema.safeParse({ ...base, value: " ", maxPctText: "5" }).error?.issues[0]
        .message,
    ).toBe("Escolha o valor");
    for (const maxPctText of ["0", "101"]) {
      expect(tagLimitFormSchema.safeParse({ ...base, maxPctText }).error?.issues[0].message).toBe(
        "Limite entre 0 e 100",
      );
    }
    expect(tagLimitFormSchema.safeParse({ ...base, maxPctText: "" }).error?.issues[0].message).toBe(
      "Informe o limite",
    );
  });
});
