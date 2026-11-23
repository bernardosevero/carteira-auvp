"use client";

import { ClipboardCheck, HandCoins, Layers, PieChart, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

// Shared contract (#2): M1 routes (URLs and labels are pt-BR on purpose).
export const NAV_ITEMS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Alocação", icon: PieChart },
  { href: "/aporte", label: "Aporte", icon: HandCoins },
  { href: "/ativos", label: "Ativos", icon: Wallet },
  { href: "/classes", label: "Classes", icon: Layers },
  { href: "/questionario", label: "Questionário", icon: ClipboardCheck },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Bottom bar on phones; strip below the header from md up. */
export function AppNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:bottom-auto md:border-t-0 md:border-b"
    >
      <ul className="mx-auto grid max-w-5xl grid-cols-5 md:flex md:gap-1 md:px-4">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 px-1 py-2 text-[11px] text-muted-foreground transition-colors md:flex-row md:gap-2 md:px-3 md:py-3 md:text-sm",
                  active ? "font-medium text-foreground" : "hover:text-foreground",
                )}
              >
                <Icon className="size-5 md:size-4" aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
