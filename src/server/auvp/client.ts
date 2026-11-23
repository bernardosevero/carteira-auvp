import { decryptSecret } from "./crypto";
import type { CredentialStore } from "./credentials";
import { buildHeaders } from "./headers";
import {
  CREDENTIAL_MODULES,
  isReadOnlyCall,
  MODULES,
  needsCredential,
  type AuvpModule,
  type CredentialModule,
} from "./modules";

export type AuvpErrorCode =
  | "not_connected" // no credential stored: run `npm run auvp:login`
  | "expired" // past expiresAt or rejected by AUVP (401/403)
  | "read_only" // write method refused
  | "bad_path"
  | "http" // AUVP answered with another error status
  | "network"
  | "timeout"
  | "unexpected"; // response in a shape we do not know (the internal API changed)

export class AuvpError extends Error {
  constructor(
    readonly code: AuvpErrorCode,
    message: string,
    readonly status?: number,
    readonly body?: string,
  ) {
    super(message);
    this.name = "AuvpError";
  }
}

export type QueryParams = Record<string, string | number | boolean | undefined>;

export type AuvpRequest = {
  module: AuvpModule;
  method?: "GET" | "POST";
  /** Path on the module's base URL, e.g. "/api/codes". */
  path: string;
  query?: QueryParams | URLSearchParams;
  body?: unknown;
};

export type AuvpResponse = { status: number; contentType: string; data: unknown };

export type ModuleStatus = {
  module: CredentialModule;
  label: string;
  connected: boolean;
  expired: boolean;
  expiresAt: Date | null;
  updatedAt: Date | null;
};

type ClientDeps = {
  store: CredentialStore;
  key: Buffer;
  fetch?: typeof fetch;
  now?: () => Date;
  timeoutMs?: number;
};

const LOGIN_HINT = "rode `npm run auvp:login` no seu computador";

/** Builds the URL and refuses anything that would leave the module's host. */
export function buildUrl(
  module: AuvpModule,
  path: string,
  query?: QueryParams | URLSearchParams,
): URL {
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("..") ||
    path.includes("\\")
  ) {
    throw new AuvpError("bad_path", `Caminho inválido: ${path}`);
  }
  const base = new URL(MODULES[module].baseUrl);
  const url = new URL(path, base);
  if (url.origin !== base.origin) throw new AuvpError("bad_path", `Caminho inválido: ${path}`);
  const params = query instanceof URLSearchParams ? query.entries() : Object.entries(query ?? {});
  for (const [name, value] of params) {
    if (value !== undefined) url.searchParams.append(name, String(value));
  }
  return url;
}

export function createAuvpClient({
  store,
  key,
  fetch: fetchImpl = fetch,
  now = () => new Date(),
  timeoutMs = 30_000,
}: ClientDeps) {
  function isExpired(credential: { expiresAt: Date | null; rejectedAt: Date | null }) {
    return (
      credential.rejectedAt !== null ||
      (credential.expiresAt !== null && credential.expiresAt <= now())
    );
  }

  async function credentialFor(module: AuvpModule): Promise<string | undefined> {
    if (!needsCredential(module)) return undefined;
    const stored = await store.read(module);
    const label = MODULES[module].label;
    if (!stored) throw new AuvpError("not_connected", `AUVP ${label} não conectada: ${LOGIN_HINT}`);
    if (isExpired(stored))
      throw new AuvpError("expired", `Sessão da AUVP ${label} expirou: ${LOGIN_HINT}`);
    return decryptSecret(stored.ciphertext, key);
  }

  async function request({
    module,
    method = "GET",
    path,
    query,
    body,
  }: AuvpRequest): Promise<AuvpResponse> {
    if (!isReadOnlyCall(module, method, path)) {
      throw new AuvpError(
        "read_only",
        `Integração AUVP é somente leitura: ${method} ${path} recusado`,
      );
    }
    const url = buildUrl(module, path, query);
    const credential = await credentialFor(module);
    const init: RequestInit = {
      method,
      headers: buildHeaders(module, credential, { json: method === "POST" }),
    };
    if (method === "POST") init.body = JSON.stringify(body ?? {});

    let response: Response;
    try {
      response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (error) {
      const timedOut =
        error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      throw timedOut
        ? new AuvpError(
            "timeout",
            `AUVP não respondeu em ${timeoutMs / 1000}s: ${method} ${url.pathname}`,
          )
        : new AuvpError("network", `Falha de rede ao chamar a AUVP: ${method} ${url.pathname}`);
    }

    const text = await response.text();
    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok) {
      if ((response.status === 401 || response.status === 403) && needsCredential(module)) {
        await store.markRejected(module, now());
        throw new AuvpError(
          "expired",
          `AUVP ${MODULES[module].label} recusou a sessão (${response.status}): ${LOGIN_HINT}`,
          response.status,
        );
      }
      throw new AuvpError(
        "http",
        `AUVP respondeu ${response.status}: ${method} ${url.pathname}`,
        response.status,
        text.slice(0, 500),
      );
    }
    return { status: response.status, contentType, data: parseBody(text, contentType) };
  }

  async function status(): Promise<ModuleStatus[]> {
    const rows = new Map((await store.readAll()).map((row) => [row.module, row]));
    return CREDENTIAL_MODULES.map((module) => {
      const row = rows.get(module);
      return {
        module,
        label: MODULES[module].label,
        connected: !!row,
        expired: row ? isExpired(row) : false,
        expiresAt: row?.expiresAt ?? null,
        updatedAt: row?.updatedAt ?? null,
      };
    });
  }

  return {
    request,
    status,
    get: (module: AuvpModule, path: string, query?: QueryParams) =>
      request({ module, path, query }).then((r) => r.data),
  };
}

export type AuvpClient = ReturnType<typeof createAuvpClient>;

function parseBody(text: string, contentType: string): unknown {
  if (text.trim() === "") return null;
  if (!contentType.includes("json")) return text;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
