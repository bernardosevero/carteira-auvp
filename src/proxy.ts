// Next 16 renamed middleware.ts to proxy.ts. Protects everything except /login,
// /api/auth/** and static files (see `authorized` in src/auth.ts).
export { auth as proxy } from "@/auth";

export const config = {
  matcher: [
    "/((?!login|api/auth|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
