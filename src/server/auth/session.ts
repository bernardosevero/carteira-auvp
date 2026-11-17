import { auth } from "@/auth";

/** Server actions are reachable by direct POST: every one must check the session. */
export async function requireUser() {
  const session = await auth();
  if (!session?.user) throw new Error("Não autorizado");
  return session.user;
}
