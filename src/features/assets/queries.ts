import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { assets, classes } from "@/db/schema";
import type { Asset, AssetClass, Questionnaire } from "@/domain/types";
import { logoUrl } from "./logos";

/** An asset with the logo to show next to its ticker (#25). */
export type ListedAsset = Asset & { logoUrl: string | null };

export async function listAssets(): Promise<ListedAsset[]> {
  const rows = await db.select().from(assets).orderBy(asc(assets.ticker));
  return rows.map((a) => ({ ...a, logoUrl: logoUrl(a) }));
}

export async function getAsset(id: number): Promise<Asset | undefined> {
  const [asset] = await db.select().from(assets).where(eq(assets.id, id));
  return asset;
}

export interface TagSuggestions {
  /** Sectors used by assets whose class has each questionnaire, so a FII is not offered "Bancos" (#23). */
  sector: Record<Questionnaire, string[]>;
  exposure: string[];
  tag: string[];
}

/** Values already used in each tag field, for the form's suggestions (#18). */
export async function listTagSuggestions(): Promise<TagSuggestions> {
  const rows = await db
    .select({
      sector: assets.sector,
      exposure: assets.exposure,
      tag: assets.tag,
      questionnaire: classes.questionnaire,
    })
    .from(assets)
    .leftJoin(classes, eq(assets.classId, classes.id));
  const distinct = (values: (string | null)[]) =>
    [...new Set(values.filter((v): v is string => !!v))].sort((a, b) =>
      a.localeCompare(b, "pt-BR"),
    );
  const sectorsOf = (q: Questionnaire) =>
    distinct(rows.filter((r) => r.questionnaire === q).map((r) => r.sector));
  return {
    sector: { stocks: sectorsOf("stocks"), real_estate: sectorsOf("real_estate") },
    exposure: distinct(rows.map((r) => r.exposure)),
    tag: distinct(rows.map((r) => r.tag)),
  };
}

export async function listClassOptions(): Promise<AssetClass[]> {
  return db.select().from(classes).orderBy(asc(classes.sortOrder), asc(classes.id));
}
