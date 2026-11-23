import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { auvpCredentials } from "@/db/schema";
import type { CredentialModule } from "./modules";

export type StoredCredential = {
  module: CredentialModule;
  ciphertext: string;
  expiresAt: Date | null;
  updatedAt: Date;
  rejectedAt: Date | null;
};

/** Persistence of the encrypted credentials; injectable so the client is testable without a database. */
export type CredentialStore = {
  read: (module: CredentialModule) => Promise<StoredCredential | undefined>;
  readAll: () => Promise<StoredCredential[]>;
  save: (credential: Omit<StoredCredential, "rejectedAt">) => Promise<void>;
  markRejected: (module: CredentialModule, at: Date) => Promise<void>;
};

/** Works with the app's db and with the one the login script opens. */
export function dbCredentialStore(
  db: PostgresJsDatabase<Record<string, unknown>>,
): CredentialStore {
  return {
    read: async (module) =>
      (await db.select().from(auvpCredentials).where(eq(auvpCredentials.module, module)))[0],
    readAll: () => db.select().from(auvpCredentials),
    save: async (credential) => {
      const row = { ...credential, rejectedAt: null };
      await db
        .insert(auvpCredentials)
        .values(row)
        .onConflictDoUpdate({ target: auvpCredentials.module, set: row });
    },
    markRejected: async (module, at) => {
      await db
        .update(auvpCredentials)
        .set({ rejectedAt: at })
        .where(eq(auvpCredentials.module, module));
    },
  };
}
