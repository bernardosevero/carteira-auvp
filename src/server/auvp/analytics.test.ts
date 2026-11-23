import { describe, expect, it, vi } from "vitest";
import { auvpErrorMessage } from "@/features/questionnaire/auvp-messages";
import { fetchAnalytics } from "./analytics";
import { AuvpError, createAuvpClient } from "./client";
import type { CredentialStore, StoredCredential } from "./credentials";
import { encryptSecret } from "./crypto";
import { E2E_AUVP_KEY, fakeAnalyticsFetch } from "./fake";

const NOW = new Date("2026-11-03T12:00:00Z");

function storeWith(expiresAt: Date | null): CredentialStore {
  const row: StoredCredential = {
    module: "analytics",
    ciphertext: encryptSecret("Cookie: session=fake", E2E_AUVP_KEY),
    expiresAt,
    updatedAt: NOW,
    rejectedAt: null,
  };
  return {
    read: async () => row,
    readAll: async () => [row],
    save: async () => {},
    markRejected: async () => {},
  };
}

const clientWith = (store: CredentialStore, fetchImpl: typeof fetch = fakeAnalyticsFetch) =>
  createAuvpClient({ store, key: E2E_AUVP_KEY, fetch: fetchImpl, now: () => NOW, timeoutMs: 50 });
const valid = () => storeWith(new Date("2026-11-10T00:00:00Z"));

describe("fetchAnalytics (fake Analítica from the captured fixtures)", () => {
  it("asks only GETs for codes, the balance of the last 5 years plus this one, and 5Y dividends", async () => {
    const calls: string[] = [];
    const spy: typeof fetch = async (input, init) => {
      calls.push(
        `${init?.method} ${input.toString().replace("https://analitica.auvp.com.br", "")}`,
      );
      return fakeAnalyticsFetch(input, init);
    };
    const data = await fetchAnalytics(clientWith(valid(), spy), "WEGE3", NOW);
    expect(calls).toEqual([
      "GET /api/codes?code=WEGE3",
      "GET /api/balance?codes=WEGE3&indicators=roe%2Cdivida_liquida_ebitda%2Cvalor_mercado%2Ccagr_receita_5_anos%2Ccagr_lucro_liquido_5_anos%2Cp_vp&from=2021&to=2026",
      "GET /api/dividends?code=WEGE3&period=5Y&aggregate=ANUAL",
    ]);
    expect(data?.years.map((y) => y.year)).toEqual([2021, 2022, 2023, 2024, 2025, 2026]);
    expect(data?.years.at(-1)).toMatchObject({
      roe: 31.41,
      netDebtToEbitda: -0.29,
      revenueCagr5y: 11.56,
    });
    expect(data?.dividendYears.map((y) => y.year)).toEqual([2021, 2022, 2023, 2024, 2025]);
  });

  it("HGLG11: a fund with P/VP and monthly income", async () => {
    const data = await fetchAnalytics(clientWith(valid()), "HGLG11", NOW);
    expect(data).toMatchObject({ ticker: "HGLG11", isFund: true });
    expect(data?.years.at(-1)).toMatchObject({ priceToBook: 0.89, roe: null });
    expect(data?.dividendYears.slice(-4).every((y) => y.paymentMonths >= 10)).toBe(true);
  });

  it("an unknown ticker stops after /api/codes and returns null", async () => {
    const spy = vi.fn(fakeAnalyticsFetch);
    expect(await fetchAnalytics(clientWith(valid(), spy), "ZZZZ9", NOW)).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("AUVP errors shown as pt-BR toasts", () => {
  it("expired session → login instruction, without calling AUVP", async () => {
    const spy = vi.fn(fakeAnalyticsFetch);
    const error = await fetchAnalytics(
      clientWith(storeWith(new Date("2026-11-01T00:00:00Z")), spy),
      "WEGE3",
      NOW,
    ).catch((e) => e);
    expect(error).toMatchObject({ code: "expired" });
    expect(auvpErrorMessage(error)).toBe(
      "Sessão da AUVP expirou. Rode `npm run auvp:login` e tente de novo.",
    );
    expect(spy).not.toHaveBeenCalled();
  });

  it("not connected, timeout, network, upstream status and unexpected shape", async () => {
    const error = await fetchAnalytics(clientWith(valid()), "TIMEOUT3", NOW).catch((e) => e);
    expect(error).toMatchObject({ code: "timeout" });
    expect(auvpErrorMessage(error)).toBe(
      "A AUVP não respondeu a tempo. Tente de novo em instantes.",
    );
    expect(auvpErrorMessage(new AuvpError("not_connected", "x"))).toBe(
      "AUVP Analítica não conectada. Rode `npm run auvp:login` e tente de novo.",
    );
    expect(auvpErrorMessage(new AuvpError("network", "x"))).toBe(
      "Falha de rede ao consultar a AUVP. Tente de novo.",
    );
    expect(auvpErrorMessage(new AuvpError("http", "x", 500, "segredo do upstream"))).toBe(
      "A AUVP respondeu com erro (500). Tente de novo mais tarde.",
    );
    expect(
      auvpErrorMessage(new AuvpError("unexpected", "A AUVP mudou o formato de /api/balance")),
    ).toBe("A AUVP mudou o formato de /api/balance: as sugestões precisam ser atualizadas no app.");
  });

  it("a missing AUVP_SECRET_KEY is reported; any other error is rethrown", () => {
    expect(
      auvpErrorMessage(
        new Error("AUVP_SECRET_KEY não definida (gere com: openssl rand -base64 32)"),
      ),
    ).toMatch(/^AUVP não configurada no servidor/);
    expect(() => auvpErrorMessage(new Error("boom"))).toThrow("boom");
  });
});
