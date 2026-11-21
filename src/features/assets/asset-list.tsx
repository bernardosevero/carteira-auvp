"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AssetTags, AuvpLink, ClassDot } from "@/components/asset-chips";
import { AssetLogo } from "@/components/asset-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AssetClass } from "@/domain/types";
import { formatBRL, formatQuantity } from "@/lib/format";
import type { ListedAsset } from "./queries";

/** Assets grouped by strategic class (in class order), plus "Sem classe". */
export function AssetList({ assets, classes }: { assets: ListedAsset[]; classes: AssetClass[] }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toUpperCase();
  const visible = q ? assets.filter((a) => a.ticker.toUpperCase().includes(q)) : assets;

  const groups = [
    ...classes.map((c) => ({
      key: String(c.id),
      name: c.name,
      color: c.color,
      items: visible.filter((a) => a.classId === c.id),
    })),
    {
      key: "none",
      name: "Sem classe",
      color: null,
      items: visible.filter((a) => a.classId === null),
    },
  ].filter((g) => g.items.length > 0);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Ativos</h1>
        <Button asChild>
          <Link href="/ativos/novo">
            <Plus /> Novo ativo
          </Link>
        </Button>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Buscar por ticker"
          placeholder="Buscar por ticker"
          className="pl-8"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {groups.length === 0 && (
        <p className="text-sm text-muted-foreground">Nenhum ativo encontrado.</p>
      )}

      {groups.map((g) => (
        <section key={g.key} aria-label={g.name} className="flex flex-col gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <ClassDot color={g.color} />
            <span>
              {g.name} <span className="font-normal">({g.items.length})</span>
            </span>
          </h2>
          <ul className="flex flex-col divide-y rounded-xl border">
            {g.items.map((a) => (
              <li key={a.id} className="flex items-center transition-colors hover:bg-muted/50">
                <Link
                  href={`/ativos/${a.id}`}
                  aria-label={a.ticker}
                  className="flex min-w-0 flex-1 items-center gap-3 p-3"
                >
                  <AssetLogo
                    ticker={a.ticker}
                    src={a.logoUrl}
                    color={g.color}
                    manual={a.source === "Manual"}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{a.ticker}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span>{a.type}</span>
                      <AssetTags asset={a} />
                      {!a.acceptsContribution && <Badge variant="outline">Não aceita aporte</Badge>}
                    </div>
                  </div>
                  <span className="text-right text-sm tabular-nums" data-testid="asset-quantity">
                    {a.source === "Manual" ? formatBRL(a.manualValue) : formatQuantity(a.quantity)}
                  </span>
                </Link>
                <AuvpLink asset={a} className="w-10 items-center justify-center self-stretch" />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
