import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// AES-256-GCM for the AUVP credentials at rest. Format: "v1.<iv>.<tag>.<ciphertext>" (base64url).

const VERSION = "v1";

/** AUVP_SECRET_KEY: 32 bytes in base64 (generate with `openssl rand -base64 32`). */
export function parseSecretKey(value: string | undefined): Buffer {
  if (!value) throw new Error("AUVP_SECRET_KEY não definida (gere com: openssl rand -base64 32)");
  const key = Buffer.from(value, "base64");
  if (key.length !== 32) throw new Error("AUVP_SECRET_KEY deve ter 32 bytes em base64");
  return key;
}

export function encryptSecret(plaintext: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const parts = [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url"));
  return [VERSION, ...parts].join(".");
}

/** Throws when the payload was tampered with or the key is wrong (GCM auth tag). */
export function decryptSecret(payload: string, key: Buffer): string {
  const [version, iv, tag, ciphertext] = payload.split(".");
  if (version !== VERSION || !iv || !tag || ciphertext === undefined)
    throw new Error("Credencial AUVP em formato inválido");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
