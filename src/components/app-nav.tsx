"use client";

import {
  ClipboardCheck,
  HandCoins,
  Info,
  Layers,
  PieChart,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: LucideIcon };

// Shared contract (#2): M1 routes (URLs and labels are pt-BR on purpose).
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Alocação", icon: PieChart },
  { href: "/aporte", label: "Aporte", icon: HandCoins },
  { href: "/ativos", label: "Ativos", icon: Wallet },
  { href: "/classes", label: "Classes", icon: Layers },
  { href: "/questionario", label: "Questionário", icon: ClipboardCheck },
];

/** Secondary item (#44): icon only on phones so the five main tabs keep their width. */
export const ABOUT_ITEM: NavItem = { href: "/sobre", label: "Sobre", icon: Info };

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Bottom bar on phones; strip below the header from md up. */
export function AppNav() {
  const pathname = usePathname();
  const items = [
    ...NAV_ITEMS.map((item) => ({ item, compact: false })),
    { item: ABOUT_ITEM, compact: true },
  ];
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:bottom-auto md:border-t-0 md:border-b"
    >
      <ul className="mx-auto grid max-w-5xl grid-cols-[repeat(5,minmax(0,1fr))_2.75rem] md:flex md:gap-1 md:px-4">
        {items.map(({ item: { href, label, icon: Icon }, compact }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href} className={cn(compact && "md:ml-auto")}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] text-muted-foreground transition-colors md:flex-row md:gap-2 md:px-3 md:py-3 md:text-sm",
                  active ? "font-medium text-foreground" : "hover:text-foreground",
                )}
              >
                <Icon className="size-5 md:size-4" aria-hidden />
                <span className={cn(compact && "sr-only md:not-sr-only")}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
