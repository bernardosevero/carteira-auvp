// e2e environment: a database separate from the dev one (reseeded before each test).
export const E2E_PORT = 3100;
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgres://carteira:carteira@localhost:5433/carteira_test";
/** Test login email (must be in the server's ALLOWED_EMAILS). */
export const E2E_EMAIL = "e2e@carteira.test";
