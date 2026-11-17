// Access rules, kept apart from Next so they can be unit tested.

type Env = Record<string, string | undefined>;

/** Id of the credentials provider used only by e2e tests. */
export const TEST_PROVIDER_ID = "e2e";

export function allowedEmails(env: Env = process.env): Set<string> {
  return new Set(
    (env.ALLOWED_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isEmailAllowed(email: string | null | undefined, env: Env = process.env): boolean {
  if (!email) return false;
  return allowedEmails(env).has(email.trim().toLowerCase());
}

/** The test login exists only with an explicit E2E=true (production included). */
export function isTestLoginEnabled(env: Env = process.env): boolean {
  return env.E2E === "true";
}
