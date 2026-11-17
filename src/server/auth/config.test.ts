import { describe, expect, it } from "vitest";
import { buildProviders } from "./providers";
import { allowedEmails, isEmailAllowed, isTestLoginEnabled, TEST_PROVIDER_ID } from "./config";

const env = { ALLOWED_EMAILS: " Eu@Gmail.com, outra@exemplo.com ,," };

describe("email allowlist", () => {
  it("splits on commas, ignoring spaces, blanks and case", () => {
    expect([...allowedEmails(env)]).toEqual(["eu@gmail.com", "outra@exemplo.com"]);
  });

  it("accepts listed emails (case-insensitive)", () => {
    expect(isEmailAllowed("eu@gmail.com", env)).toBe(true);
    expect(isEmailAllowed("OUTRA@exemplo.com", env)).toBe(true);
  });

  it("rejects unlisted or empty emails and an empty list", () => {
    expect(isEmailAllowed("intruso@gmail.com", env)).toBe(false);
    expect(isEmailAllowed(null, env)).toBe(false);
    expect(isEmailAllowed("eu@gmail.com", {})).toBe(false);
  });
});

describe("test login", () => {
  const ids = (e: Record<string, string | undefined>) =>
    buildProviders(e).map((p) => {
      // The custom id lives in `options` until Auth.js merges the config.
      const cfg = typeof p === "function" ? p() : p;
      return (cfg as { options?: { id?: string } }).options?.id ?? cfg.id;
    });

  it("exists only with E2E=true", () => {
    expect(isTestLoginEnabled({ E2E: "true" })).toBe(true);
    expect(ids({ E2E: "true" })).toContain(TEST_PROVIDER_ID);
  });

  it("does not exist without the flag, nor in production", () => {
    for (const e of [{}, { E2E: "false" }, { E2E: "1" }, { NODE_ENV: "production" }]) {
      expect(isTestLoginEnabled(e)).toBe(false);
      expect(ids(e)).toEqual(["github"]);
    }
  });
});
