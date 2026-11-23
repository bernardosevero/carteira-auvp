"use client";

import { Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ContributionResultView } from "./contribution-result";
import type { ContributionSuggestion } from "./queries";
import type { RegisterAssetOption } from "./register-calc";
import { RegisterLine } from "./register-line";

/**
 * The suggestion as the user saw it, frozen while purchases are registered one
 * by one (#24). Each save revalidates the layout, so the page hands down a new
 * `suggestion` computed from the updated portfolio; showing it would reshuffle
 * the rows still to buy. The snapshot only moves forward on "Recalcular" (or
 * when the page remounts: a new amount, or leaving and coming back).
 */
export function ContributionPlan({ suggestion }: { suggestion: ContributionSuggestion }) {
  const [frozen, setFrozen] = useState({ suggestion, round: 0 });
  const [dirty, setDirty] = useState(false);

  const recalculate = () => {
    setFrozen((prev) => ({ suggestion, round: prev.round + 1 }));
    setDirty(false);
  };

  return (
    <div className="flex flex-col gap-4">
      {dirty && (
        <div role="status" className="flex items-center gap-3 rounded-lg bg-muted p-3 text-sm">
          <span className="flex-1 text-muted-foreground">
            A lista não muda enquanto você registra. Recalcule para ver a sugestão com a carteira
            atual.
          </span>
          <Button variant="outline" size="sm" onClick={recalculate}>
            <RefreshCw />
            Recalcular
          </Button>
        </div>
      )}
      <FrozenPlan
        key={frozen.round}
        suggestion={frozen.suggestion}
        onRegistered={() => setDirty(true)}
      />
    </div>
  );
}

function FrozenPlan({
  suggestion,
  onRegistered,
}: {
  suggestion: ContributionSuggestion;
  onRegistered: () => void;
}) {
  const byId = new Map(suggestion.assetOptions.map((o) => [o.id, o]));
  return (
    <ContributionResultView
      suggestion={suggestion}
      purchaseAction={(p) => {
        const option = byId.get(p.assetId);
        return (
          option && (
            <RegisterLine
              option={option}
              suggestedQuantity={p.quantity}
              onRegistered={onRegistered}
            />
          )
        );
      }}
    >
      <OutsidePurchases
        options={suggestion.assetOptions.filter(
          (o) => !suggestion.result.purchases.some((p) => p.assetId === o.id),
        )}
        onRegistered={onRegistered}
      />
    </ContributionResultView>
  );
}

/** Purchases of assets the suggestion did not include, also registered one at a time. */
function OutsidePurchases({
  options,
  onRegistered,
}: {
  options: RegisterAssetOption[];
  onRegistered: () => void;
}) {
  const [added, setAdded] = useState<RegisterAssetOption[]>([]);
  const addable = options.filter((o) => !added.some((a) => a.id === o.id));
  if (options.length === 0) return null;

  return (
    <section aria-label="Compras fora da sugestão" className="flex flex-col gap-2">
      {added.length > 0 && (
        <ul className="flex flex-col divide-y rounded-xl border">
          {added.map((option) => (
            <li
              key={option.id}
              aria-label={option.ticker}
              className="flex flex-col gap-2 p-3 text-sm"
            >
              <span className="font-medium">{option.ticker}</span>
              <RegisterLine
                option={option}
                suggestedQuantity={null}
                initiallyOpen
                onRegistered={onRegistered}
                onCancel={() => setAdded((prev) => prev.filter((a) => a.id !== option.id))}
              />
            </li>
          ))}
        </ul>
      )}
      {addable.length > 0 && (
        <Select
          value=""
          onValueChange={(value) => {
            const option = addable.find((o) => o.id === Number(value));
            if (option) setAdded((prev) => [...prev, option]);
          }}
        >
          <SelectTrigger aria-label="Incluir ativo" className="w-full">
            <Plus className="size-4" />
            <SelectValue placeholder="Registrar ativo fora da sugestão" />
          </SelectTrigger>
          <SelectContent>
            {addable.map((o) => (
              <SelectItem key={o.id} value={String(o.id)}>
                {o.ticker}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </section>
  );
}
