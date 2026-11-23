import type { NextRequest } from "next/server";
import { auth } from "@/auth";
import { auvp, isAuvpModule } from "@/server/auvp";
import { errorResponse } from "@/server/auvp/http";

// Read-only proxy: /api/auvp/analytics/api/codes?code=WEGE3 → analitica.auvp.com.br/api/codes?code=WEGE3

type Context = RouteContext<"/api/auvp/[module]/[...path]">;

async function proxy(request: NextRequest, ctx: Context, method: "GET" | "POST") {
  if (!(await auth())?.user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { module, path } = await ctx.params;
  if (!isAuvpModule(module)) return Response.json({ error: "unknown_module" }, { status: 404 });

  try {
    const body = method === "POST" ? await request.json().catch(() => ({})) : undefined;
    const result = await auvp().request({
      module,
      method,
      path: `/${path.map(encodeURIComponent).join("/")}`,
      query: request.nextUrl.searchParams,
      body,
    });
    return typeof result.data === "string"
      ? new Response(result.data, {
          status: result.status,
          headers: { "content-type": result.contentType || "text/plain" },
        })
      : Response.json(result.data, { status: result.status });
  } catch (error) {
    return errorResponse(error);
  }
}

export function GET(request: NextRequest, ctx: Context) {
  return proxy(request, ctx, "GET");
}

/** Only the Analítica BFF (read-only aggregation); everything else answers 405. */
export function POST(request: NextRequest, ctx: Context) {
  return proxy(request, ctx, "POST");
}
