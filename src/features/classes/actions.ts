"use server";

import { count, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { assets, classes, tagLimits } from "@/db/schema";
import { requireUser } from "@/server/auth/session";
import {
  classFormSchema,
  tagLimitFormSchema,
  targetsFormSchema,
  type ActionResult,
  type ClassFormInput,
  type TagLimitFormInput,
  type TargetsFormInput,
} from "./schema";

const UNIQUE_VIOLATION = "23505";

function isUniqueViolation(error: unknown) {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === UNIQUE_VIOLATION || e?.cause?.code === UNIQUE_VIOLATION;
}

async function save(input: ClassFormInput, id?: number): Promise<ActionResult> {
  await requireUser();
  const parsed = classFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    if (id === undefined) {
      const [{ last }] = await db.select({ last: max(classes.sortOrder) }).from(classes);
      await db.insert(classes).values({ ...parsed.data, sortOrder: (last ?? 0) + 1 });
    } else {
      await db.update(classes).set(parsed.data).where(eq(classes.id, id));
    }
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "Já existe uma classe com esse nome" };
    throw error;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function createClass(input: ClassFormInput) {
  return save(input);
}

export async function updateClass(id: number, input: ClassFormInput) {
  return save(input, id);
}

/** Saves every class target in one transaction. */
export async function updateTargets(input: TargetsFormInput): Promise<ActionResult> {
  await requireUser();
  const parsed = targetsFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  await db.transaction(async (tx) => {
    for (const { id, target } of parsed.data) {
      await tx.update(classes).set({ target }).where(eq(classes.id, id));
    }
  });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Deletes a class only when no asset belongs to it. */
export async function deleteClass(id: number): Promise<ActionResult> {
  await requireUser();
  const [{ n }] = await db.select({ n: count() }).from(assets).where(eq(assets.classId, id));
  if (n > 0) {
    return {
      ok: false,
      error: `Não é possível excluir: ${n} ${n === 1 ? "ativo pertence" : "ativos pertencem"} a esta classe`,
    };
  }
  await db.delete(classes).where(eq(classes.id, id));
  revalidatePath("/", "layout");
  return { ok: true };
}

async function saveTagLimit(input: TagLimitFormInput, id?: number): Promise<ActionResult> {
  await requireUser();
  const parsed = tagLimitFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  try {
    if (id === undefined) await db.insert(tagLimits).values(parsed.data);
    else await db.update(tagLimits).set(parsed.data).where(eq(tagLimits.id, id));
  } catch (error) {
    if (isUniqueViolation(error))
      return { ok: false, error: "Já existe um limite para esse valor" };
    throw error;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function createTagLimit(input: TagLimitFormInput) {
  return saveTagLimit(input);
}

export async function updateTagLimit(id: number, input: TagLimitFormInput) {
  return saveTagLimit(input, id);
}

export async function deleteTagLimit(id: number): Promise<ActionResult> {
  await requireUser();
  await db.delete(tagLimits).where(eq(tagLimits.id, id));
  revalidatePath("/", "layout");
  return { ok: true };
}
