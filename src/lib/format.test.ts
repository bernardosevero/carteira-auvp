import { describe, expect, it } from "vitest";
import {
  formatCota,
  formatDate,
  formatIndexerRate,
  formatPct,
  formatPp,
  formatQuantity,
  parseDecimal,
} from "./format";

describe("format", () => {
  it("formats quantities without a dangling separator", () => {
    expect(formatQuantity(26)).toBe("26");
    expect(formatQuantity(0.082727)).toBe("0,082727");
    expect(formatQuantity(1234.5)).toBe("1.234,5");
  });

  it("formats a fund cota with 6 decimals", () => {
    expect(formatCota(1.003609054341).replace(/\s/, " ")).toBe("R$ 1,003609");
  });

  it("formats percentages and percentage points", () => {
    expect(formatPct(0.07000000000000001)).toBe("7%");
    expect(formatPct(0.2117, 2)).toBe("21,17%");
    expect(formatPp(0.021)).toBe("+2,1 pp");
    expect(formatPp(-0.0883)).toBe("−8,8 pp");
    expect(formatPp(0.0001)).toBe("0 pp");
  });

  it("formats ISO dates and bond indexer + rate", () => {
    expect(formatDate("2027-03-02")).toBe("02/03/2027");
    expect(formatDate(null)).toBe("—");
    expect(formatIndexerRate("pre", 0.125)).toBe("Prefixado 12,5% a.a.");
    expect(formatIndexerRate("ipca", 0.0625)).toBe("IPCA+ 6,25%");
    expect(formatIndexerRate("cdi", 0.95)).toBe("95% do CDI");
    expect(formatIndexerRate("selic", 0)).toBe("Selic");
    expect(formatIndexerRate("selic", 0.001)).toBe("Selic + 0,1%");
    expect(formatIndexerRate("pre", null)).toBe("Prefixado");
  });

  it("parses pt-BR and plain decimals", () => {
    expect(parseDecimal("13,41")).toBe(13.41);
    expect(parseDecimal("1.234,5")).toBe(1234.5);
    expect(parseDecimal("13.41")).toBe(13.41);
    expect(parseDecimal("1.000")).toBe(1000);
    expect(parseDecimal("1.234.567")).toBe(1234567);
    expect(parseDecimal("0.00512345")).toBe(0.00512345);
    expect(parseDecimal("")).toBeNaN();
    expect(parseDecimal("abc")).toBeNaN();
  });
});
