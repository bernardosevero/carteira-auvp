"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { allQuoteIds, getQuotes } from "./index";

/** Refetches every quote (ignores the 15-minute cache) and refreshes the screens. */
export async function refreshQuotes(): Promise<{ updatedAt: string }> {
  await requireUser();
  await getQuotes(await allQuoteIds(), { force: true });
  revalidatePath("/", "layout");
  return { updatedAt: new Date().toISOString() };
}
