import { LogOut } from "lucide-react";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { AppNav } from "@/components/app-nav";
import { ThemeToggle } from "@/components/theme";
import { Button } from "@/components/ui/button";

// Shared contract (#2): signed-in layout for every M1 route.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4">
          <span className="font-semibold">Carteira</span>
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm text-muted-foreground" data-testid="user-email">
              {session.user.email}
            </span>
            <ThemeToggle />
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <Button type="submit" variant="ghost" size="icon" aria-label="Sair">
                <LogOut />
              </Button>
            </form>
          </div>
        </div>
      </header>
      <AppNav />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-24 md:pb-8">{children}</main>
    </div>
  );
}
