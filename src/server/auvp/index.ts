import { db } from "@/db";
import { createAuvpClient, type AuvpClient } from "./client";
import { dbCredentialStore } from "./credentials";
import { parseSecretKey } from "./crypto";
import { E2E_AUVP_KEY, fakeAnalyticsFetch } from "./fake";

export { AuvpError } from "./client";
export { isAuvpModule, MODULES, type AuvpModule } from "./modules";

let client: AuvpClient | undefined;

/** Server-side AUVP client (read-only), using the credentials saved by `npm run auvp:login`. */
export function auvp(): AuvpClient {
  client ??=
    process.env.E2E === "true"
      ? createAuvpClient({
          store: dbCredentialStore(db),
          key: E2E_AUVP_KEY,
          fetch: fakeAnalyticsFetch,
        })
      : createAuvpClient({
          store: dbCredentialStore(db),
          key: parseSecretKey(process.env.AUVP_SECRET_KEY),
        });
  return client;
}
