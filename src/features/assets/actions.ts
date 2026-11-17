"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { assets } from "@/db/schema";
import { requireUser } from "@/server/auth/session";
import { assetFormSchema, type ActionResult, type AssetFormInput } from "./schema";

async function save(input: AssetFormInput, id?: number): Promise<ActionResult> {
  await requireUser();
  const parsed = assetFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const values = parsed.data;

  // Case-insensitive uniqueness (the column's unique index is case-sensitive).
  const sameTicker = sql`lower(${assets.ticker}) = lower(${values.ticker})`;
  const [duplicate] = await db
    .select({ id: assets.id })
    .from(assets)
    .where(id === undefined ? sameTicker : and(sameTicker, ne(assets.id, id)));
  if (duplicate) return { ok: false, error: `Já existe um ativo com o ticker ${values.ticker}` };

  if (id === undefined) await db.insert(assets).values(values);
  else await db.update(assets).set(values).where(eq(assets.id, id));

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function createAsset(input: AssetFormInput) {
  return save(input);
}

export async function updateAsset(id: number, input: AssetFormInput) {
  return save(input, id);
}

/** Deletes the asset; its answers go with it (on delete cascade). */
export async function deleteAsset(id: number): Promise<ActionResult> {
  await requireUser();
  await db.delete(assets).where(eq(assets.id, id));
  revalidatePath("/", "layout");
  return { ok: true };
}
