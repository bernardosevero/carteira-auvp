import { asc, count, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { assets, classes, tagLimits } from "@/db/schema";
import type { AssetClass, TagField, TagLimit } from "@/domain/types";

export type ClassWithCount = AssetClass & { assetCount: number };

export async function listClasses(): Promise<ClassWithCount[]> {
  return db
    .select({
      id: classes.id,
      name: classes.name,
      target: classes.target,
      mode: classes.mode,
      questionnaire: classes.questionnaire,
      sortOrder: classes.sortOrder,
      color: classes.color,
      minPurchase: classes.minPurchase,
      assetCount: count(assets.id),
    })
    .from(classes)
    .leftJoin(assets, eq(assets.classId, classes.id))
    .groupBy(classes.id)
    .orderBy(asc(classes.sortOrder), asc(classes.id));
}

export async function listTagLimits(): Promise<TagLimit[]> {
  return db.select().from(tagLimits).orderBy(asc(tagLimits.field), asc(tagLimits.value));
}

/** Values already used by the assets in each tag field, for the limit form (#27). */
export async function listTagValues(): Promise<Record<TagField, string[]>> {
  const values: Record<TagField, string[]> = { sector: [], exposure: [], tag: [] };
  const fields = ["sector", "exposure", "tag"] as const;
  const rows = await Promise.all(
    fields.map((field) =>
      db
        .selectDistinct({ value: assets[field] })
        .from(assets)
        .where(isNotNull(assets[field]))
        .orderBy(asc(assets[field])),
    ),
  );
  fields.forEach((field, i) => (values[field] = rows[i].map((r) => r.value!)));
  return values;
}
