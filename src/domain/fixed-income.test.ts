import { describe, expect, it } from "vitest";
import {
  daysBetween,
  defaultTaxExempt,
  incomeTaxRate,
  maturityBucket,
  netOfTax,
  projectPrefixed,
} from "./fixed-income";

describe("daysBetween", () => {
  it("counts calendar days, including leap days", () => {
    expect(daysBetween("2026-01-01", "2026-12-31")).toBe(364);
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysBetween("2026-11-03", "2026-11-01")).toBe(-2);
  });
});

describe("maturityBucket", () => {
  const today = "2026-11-03";
  it.each([
    ["2026-11-02", "matured"],
    ["2026-11-03", "up_to_1y"], // maturing today is not matured yet
    ["2027-11-03", "up_to_1y"],
    ["2027-11-04", "1_to_3y"],
    ["2029-11-03", "1_to_3y"],
    ["2029-11-04", "3_to_5y"],
    ["2031-11-03", "3_to_5y"],
    ["2031-11-04", "over_5y"],
  ] as [string, string][])("%s → %s", (maturity, bucket) => {
    expect(maturityBucket(maturity, today)).toBe(bucket);
  });
});

describe("projectPrefixed", () => {
  it("one year (365 days) at 12% a.a.: 10.000 → 11.200", () => {
    expect(
      projectPrefixed({
        value: 10_000,
        rate: 0.12,
        today: "2026-11-03",
        maturityDate: "2027-11-03",
      }),
    ).toBeCloseTo(11_200, 6);
  });

  it("two years (730 days) at 10% a.a.: 10.000 × 1,1² = 12.100", () => {
    expect(
      projectPrefixed({
        value: 10_000,
        rate: 0.1,
        today: "2025-01-01",
        maturityDate: "2027-01-01",
      }),
    ).toBeCloseTo(12_100, 6);
  });

  it("a partial year compounds with exponent days/365 (not simple interest)", () => {
    // 2026-01-01 → 2026-07-02 = 182 days: 10.000 × 1,21^(182/365) ≈ 10.997,13; simple would be 11.047,1.
    const value = projectPrefixed({
      value: 10_000,
      rate: 0.21,
      today: "2026-01-01",
      maturityDate: "2026-07-02",
    });
    expect(value).toBeCloseTo(10_997.13, 2);
  });

  it("maturity today → the current value", () => {
    expect(
      projectPrefixed({
        value: 5_000,
        rate: 0.12,
        today: "2026-11-03",
        maturityDate: "2026-11-03",
      }),
    ).toBe(5_000);
  });

  it("matured → the current value", () => {
    expect(
      projectPrefixed({
        value: 5_000,
        rate: 0.12,
        today: "2026-11-03",
        maturityDate: "2026-01-15",
      }),
    ).toBe(5_000);
  });
});

describe("incomeTaxRate and netOfTax", () => {
  // Gross 11.000 over 10.000 applied → gain 1.000.
  const purchaseDate = "2026-01-01";
  const base = { gross: 11_000, invested: 10_000, purchaseDate, taxExempt: false };

  it.each([
    ["2026-06-30", 180, 0.225, 10_775],
    ["2026-07-01", 181, 0.2, 10_800],
    ["2026-12-27", 360, 0.2, 10_800],
    ["2026-12-28", 361, 0.175, 10_825],
    ["2027-12-22", 720, 0.175, 10_825],
    ["2027-12-23", 721, 0.15, 10_850],
  ] as [string, number, number, number][])(
    "maturity %s (%i days) → %d IR → net %d",
    (maturityDate, days, rate, net) => {
      expect(daysBetween(purchaseDate, maturityDate)).toBe(days);
      expect(incomeTaxRate(purchaseDate, maturityDate)).toBe(rate);
      expect(netOfTax({ ...base, maturityDate })).toBeCloseTo(net, 6);
    },
  );

  it("exempt (LCA/LCI) → net = gross", () => {
    expect(netOfTax({ ...base, maturityDate: "2026-06-30", taxExempt: true })).toBe(11_000);
  });

  it("no gain → no tax", () => {
    expect(netOfTax({ ...base, gross: 9_800, maturityDate: "2026-06-30" })).toBe(9_800);
  });
});

describe("defaultTaxExempt", () => {
  it.each([
    [["LCA"], true],
    [["RF Privada", "LCI-DEMO"], true],
    [["CRI"], true],
    [["cra"], true],
    [["Debênture incentivada"], true],
    [["CDB"], false],
    [["Tesouro Prefixado"], false],
    [["Ação BR", "CRIPTO"], false],
    [[null, ""], false],
  ] as [(string | null)[], boolean][])("%j → %s", (texts, exempt) => {
    expect(defaultTaxExempt(...texts)).toBe(exempt);
  });
});
