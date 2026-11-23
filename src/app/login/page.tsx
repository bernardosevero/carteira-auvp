import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { auth, signIn } from "@/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isTestLoginEnabled, TEST_PROVIDER_ID } from "@/server/auth/config";

const ERROR_MESSAGES: Record<string, string> = {
  AccessDenied: "Este e-mail não tem acesso.",
};

/** Keeps only path + query of callbackUrl (prevents redirecting to another host). */
function safeRedirectTarget(callbackUrl: string | string[] | undefined) {
  if (typeof callbackUrl !== "string") return "/";
  const url = new URL(callbackUrl, "http://local");
  return url.pathname.startsWith("/login") ? "/" : url.pathname + url.search;
}

async function signInWith(provider: string, options: Record<string, unknown>) {
  try {
    await signIn(provider, options);
  } catch (error) {
    // signIn redirects by throwing NEXT_REDIRECT; only Auth.js errors are handled here.
    if (error instanceof AuthError) redirect(`/login?error=${error.type}`);
    throw error;
  }
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error, callbackUrl } = await searchParams;
  const redirectTo = safeRedirectTarget(callbackUrl);
  if ((await auth())?.user) redirect(redirectTo);

  const errorMessage =
    typeof error === "string" ? (ERROR_MESSAGES[error] ?? "Não foi possível entrar.") : null;

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Carteira</CardTitle>
          <CardDescription>Notas &amp; Aportes</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {errorMessage && (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage}
            </p>
          )}
          <form
            action={async () => {
              "use server";
              await signInWith("github", { redirectTo });
            }}
          >
            <Button type="submit" className="w-full">
              Entrar com GitHub
            </Button>
          </form>

          {isTestLoginEnabled() && (
            <form
              className="flex flex-col gap-2 border-t pt-4"
              action={async (formData: FormData) => {
                "use server";
                await signInWith(TEST_PROVIDER_ID, { email: formData.get("email"), redirectTo });
              }}
            >
              <Label htmlFor="email">E-mail (login de teste)</Label>
              <Input id="email" name="email" type="email" required />
              <Button type="submit" variant="outline">
                Entrar (teste)
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
