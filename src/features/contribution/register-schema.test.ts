import { describe, expect, it } from "vitest";
import { quantityError, registerLineSchema } from "./register-schema";

describe("registerLineSchema", () => {
  it("parses one line typed the pt-BR way", () => {
    expect(registerLineSchema.parse({ assetId: 7, quantity: "14", price: "14,4" })).toEqual({
      assetId: 7,
      quantity: 14,
      price: 14.4,
    });
    expect(registerLineSchema.parse({ assetId: 7, quantity: "1.000,5", price: 1 }).quantity).toBe(
      1000.5,
    );
  });

  it("rejects empty, zero and negative values", () => {
    const message = (input: Parameters<typeof registerLineSchema.safeParse>[0]) =>
      registerLineSchema.safeParse(input).error?.issues[0].message;
    expect(message({ assetId: 7, quantity: "0", price: "10" })).toBe(
      "Quantidade deve ser maior que zero",
    );
    expect(message({ assetId: 7, quantity: "", price: "10" })).toBe("Quantidade inválido");
    expect(message({ assetId: 7, quantity: "abc", price: "10" })).toBe("Quantidade inválido");
    expect(message({ assetId: 7, quantity: "2", price: "-1" })).toBe(
      "Preço deve ser maior que zero",
    );
    expect(message({ assetId: 7, quantity: 2, price: 0 })).toBe("Preço deve ser maior que zero");
  });

  it("takes a single line, not a list", () => {
    expect(registerLineSchema.safeParse([{ assetId: 7, quantity: "1", price: "1" }]).success).toBe(
      false,
    );
  });
});

describe("quantityError", () => {
  it("requires whole shares on B3", () => {
    expect(quantityError("B3", 20)).toBeNull();
    expect(quantityError("B3", 20.5)).toBe("Na B3 a quantidade deve ser inteira");
  });

  it("allows up to 6 decimals on US and Crypto", () => {
    expect(quantityError("US", 0.082727)).toBeNull();
    expect(quantityError("Crypto", 0.1 + 0.2)).toBeNull();
    expect(quantityError("US", 0.0827271)).toBe("Use no máximo 6 casas decimais");
    expect(quantityError("Crypto", 0.0000001)).toBe("Use no máximo 6 casas decimais");
    expect(quantityError("Fund", 498.302127)).toBeNull();
  });

  it("takes the Manual value in cents", () => {
    expect(quantityError("Manual", 500.25)).toBeNull();
    expect(quantityError("Manual", 500.255)).toBe("Informe o valor em centavos (2 casas)");
  });
});
