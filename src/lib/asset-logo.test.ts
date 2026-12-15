import { describe, expect, it } from "vitest";
import type { Source } from "@/domain/types";
import { assetLogoUrl, tickerInitials } from "./asset-logo";

const url = (ticker: string, type: string, source: Source, quoteId: string | null = ticker) =>
  assetLogoUrl({ ticker, type, source, quoteId });

const AUVP = "https://analitica.auvp.com.br/api/cdn/images/assets";

describe("assetLogoUrl", () => {
  it("uses the AUVP Analítica logo for B3 and US assets", () => {
    expect(url("WEGE3", "Ação BR", "B3")).toBe(`${AUVP}/WEGE3.svg`);
    expect(url("HGLG11", "FII", "B3")).toBe(`${AUVP}/HGLG11.svg`);
    expect(url("IVVB11", "ETF BR", "B3")).toBe(`${AUVP}/IVVB11.svg`);
    expect(url("VOO", "ETF EUA", "US")).toBe(`${AUVP}/VOO.svg`);
    expect(url("O", "REIT", "US")).toBe(`${AUVP}/O.svg`);
    expect(url("AAPL", "Stock EUA", "US")).toBe(`${AUVP}/AAPL.svg`);
  });

  it("uses CoinGecko for listed coins, by quoteId", () => {
    expect(url("BTC", "Cripto", "Crypto", "bitcoin")).toBe(
      "https://coin-images.coingecko.com/coins/images/1/small/bitcoin.png",
    );
    expect(url("ETH", "Cripto", "Crypto", "ethereum")).toContain("/279/small/ethereum.png");
  });

  it("has no logo for Manual, BDRs and unknown coins", () => {
    expect(url("LCA-DEMO", "RF Privada", "Manual", null)).toBeNull();
    expect(url("FUNDO-DEMO", "Fundo", "Fund", "11.222.333/0001-81")).toBeNull();
    expect(url("AAPL34", "BDR", "B3")).toBeNull();
    expect(url("XYZ", "Cripto", "Crypto", "xyz-coin")).toBeNull();
    expect(url("XYZ", "Cripto", "Crypto", null)).toBeNull();
  });

  it("normalizes the ticker", () => {
    expect(url(" wege3 ", "Ação BR", "B3")).toBe(`${AUVP}/WEGE3.svg`);
  });
});

describe("tickerInitials", () => {
  it("takes the first two letters", () => {
    expect(tickerInitials("WEGE3")).toBe("WE");
    expect(tickerInitials("O")).toBe("O");
    expect(tickerInitials("lca-demo")).toBe("LC");
    expect(tickerInitials("123")).toBe("12");
  });
});
