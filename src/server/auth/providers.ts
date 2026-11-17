import type { Provider } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import { isTestLoginEnabled, TEST_PROVIDER_ID } from "./config";

export function buildProviders(env: Record<string, string | undefined> = process.env): Provider[] {
  const providers: Provider[] = [GitHub];
  if (isTestLoginEnabled(env)) {
    providers.push(
      Credentials({
        id: TEST_PROVIDER_ID,
        name: "Login de teste",
        credentials: { email: { label: "E-mail", type: "email" } },
        authorize: (credentials) => {
          const email = typeof credentials?.email === "string" ? credentials.email : "";
          return email ? { id: email, email, name: "Teste E2E" } : null;
        },
      }),
    );
  }
  return providers;
}
