"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { assets } from "@/db/schema";
import { requireUser } from "@/server/auth/session";
import { applyPurchase } from "./register-calc";
import { quantityError, registerLineSchema, type RegisterLineInput } from "./register-schema";

export type RegisterResult =
  { ok: true; quantity: number; price: number } | { ok: false; error: string };

/**
 * Records one purchase (#24): quantity + average price, or manualValue. The
 * revalidation refreshes the rest of the app; /aporte keeps its suggestion
 * frozen on the client, so the remaining rows do not move (see ContributionPlan).
 */
export async function registerPurchase(line: RegisterLineInput): Promise<RegisterResult> {
  await requireUser();
  const parsed = registerLineSchema.safeParse(line);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { assetId, quantity, price } = parsed.data;

  const error = await db.transaction(async (tx) => {
    const [asset] = await tx.select().from(assets).where(eq(assets.id, assetId)).for("update");
    if (!asset) return "Ativo não encontrado";
    const invalid = quantityError(asset.source, quantity);
    if (invalid) return invalid;
    await tx
      .update(assets)
      .set(applyPurchase(asset, quantity, price))
      .where(eq(assets.id, asset.id));
    return null;
  });
  if (error) return { ok: false, error };

  revalidatePath("/", "layout");
  return { ok: true, quantity, price };
}
