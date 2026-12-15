import { describe, expect, it } from "vitest";
import type { Source } from "@/domain/types";
import { auvpAnalyticsUrl } from "./auvp";

const url = (ticker: string, type: string, source: Source) =>
  auvpAnalyticsUrl({ ticker, type, source });

describe("auvpAnalyticsUrl", () => {
  it("links BR stocks, FIIs and US stocks to their detail pages", () => {
    expect(url("WEGE3", "Ação BR", "B3")).toBe("https://analitica.auvp.com.br/acoes/WEGE3");
    expect(url("HGLG11", "FII", "B3")).toBe("https://analitica.auvp.com.br/fiis/HGLG11");
    expect(url("RURA11", "Fiagro", "B3")).toBe("https://analitica.auvp.com.br/fiis/RURA11");
    expect(url("AAPL", "Stock EUA", "US")).toBe("https://analitica.auvp.com.br/stocks/AAPL");
  });

  it("links BR and US ETFs and REITs", () => {
    expect(url("IVVB11", "ETF BR", "B3")).toBe("https://analitica.auvp.com.br/etfs/IVVB11");
    expect(url("VOO", "ETF EUA", "US")).toBe("https://analitica.auvp.com.br/etfs/VOO");
    expect(url("O", "REIT", "US")).toBe("https://analitica.auvp.com.br/reits/O");
  });

  it("has no link for crypto, Manual fixed income and BDRs", () => {
    expect(url("BTC", "Cripto", "Crypto")).toBeNull();
    expect(url("LCA-DEMO", "RF Privada", "Manual")).toBeNull();
    expect(url("FUNDO-DEMO", "Fundo", "Fund")).toBeNull();
    expect(url("H1SB34", "BDR", "B3")).toBeNull();
  });

  it("normalizes the ticker", () => {
    expect(url(" wege3 ", "Ação BR", "B3")).toBe("https://analitica.auvp.com.br/acoes/WEGE3");
  });
});
