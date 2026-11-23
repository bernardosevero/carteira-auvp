// AUVP products reachable from our server (#19). Protocol observed in the community
// project rod-moraes/mcp-auvp; reimplemented here (that project has no license).

export const AUVP_MODULES = [
  "finance",
  "analytics",
  "community",
  "portfolio",
  "dictionary",
] as const;
export type AuvpModule = (typeof AUVP_MODULES)[number];

/** Modules that need a login; the dictionary is public. */
export const CREDENTIAL_MODULES = ["finance", "analytics", "community", "portfolio"] as const;
export type CredentialModule = (typeof CREDENTIAL_MODULES)[number];

type ModuleConfig = {
  /** Product name shown to the user. */
  label: string;
  baseUrl: string;
  /** Site that calls the API in the browser (Origin/Referer headers). */
  origin: string;
  /** bearer: `Authorization: Bearer`; cookie: Cookie header; none: public. */
  auth: "bearer" | "cookie" | "none";
  fetchSite: "same-origin" | "same-site";
};

export const MODULES: Record<AuvpModule, ModuleConfig> = {
  finance: {
    label: "Finanças",
    baseUrl: "https://financas-api.auvp.com.br",
    origin: "https://financas.auvp.com.br",
    auth: "bearer",
    fetchSite: "same-site",
  },
  analytics: {
    label: "Analítica",
    baseUrl: "https://analitica.auvp.com.br",
    origin: "https://analitica.auvp.com.br",
    auth: "cookie",
    fetchSite: "same-origin",
  },
  community: {
    label: "Comunidade",
    baseUrl: "https://comunidade.auvp.com.br",
    origin: "https://comunidade.auvp.com.br",
    auth: "cookie",
    fetchSite: "same-origin",
  },
  // Read routes mapped in #41 (docs/auvp.md): GET /auth/me holds the whole portfolio
  // (assets, diagramQuestions, investimentGoals); /assets/sugestions and
  // /assets/:id/force-strength search the catalog. Token: 7-day JWT, no refresh.
  portfolio: {
    label: "Carteira",
    baseUrl: "https://ferramentas-backend.auvp.com.br",
    origin: "https://ferramentas.auvp.com.br",
    auth: "bearer",
    fetchSite: "same-site",
  },
  dictionary: {
    label: "Dicionário",
    baseUrl: "https://worker.auvp.com.br",
    origin: "https://comunidade.auvp.com.br",
    auth: "none",
    fetchSite: "same-site",
  },
};

export function isAuvpModule(value: string): value is AuvpModule {
  return (AUVP_MODULES as readonly string[]).includes(value);
}

export function needsCredential(module: AuvpModule): module is CredentialModule {
  return MODULES[module].auth !== "none";
}

/**
 * Read-only: GET everywhere, plus POST on the Analítica BFF, which only aggregates
 * data for the page (home-rankings, asset-image-tooltip).
 */
export function isReadOnlyCall(module: AuvpModule, method: string, path: string): boolean {
  if (method === "GET") return true;
  return method === "POST" && module === "analytics" && path === "/api/bff";
}
