import NextAuth from "next-auth";
import { isEmailAllowed } from "@/server/auth/config";
import { buildProviders } from "@/server/auth/providers";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: buildProviders(),
  session: { strategy: "jwt" },
  trustHost: true,
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    // Applies to every provider, the test one included.
    signIn: ({ user }) => isEmailAllowed(user.email),
    // Used by the proxy: no session → redirect to /login.
    authorized: ({ auth }) => !!auth?.user,
  },
});
