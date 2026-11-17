import { auth } from "@/auth";
import { auvp } from "@/server/auvp";

/** Which AUVP modules have a usable session. */
export async function GET() {
  if (!(await auth())?.user) return Response.json({ error: "unauthorized" }, { status: 401 });
  return Response.json({ modules: await auvp().status() });
}
