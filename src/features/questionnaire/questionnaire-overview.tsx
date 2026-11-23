"use client";

import { ChevronRight, ListChecks } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AuvpLink } from "@/components/asset-chips";
import { AssetLogo } from "@/components/asset-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Questionnaire, ScoreOrigin } from "@/domain/types";
import { previewAuvpSuggestionsForIncomplete } from "./actions";
import { AuvpSuggestDialog } from "./auvp-suggest-dialog";
import { ORIGIN_LABELS, QUESTIONNAIRE_TABS } from "./labels";
import type { QuestionnaireAsset } from "./queries";

const ORIGIN_VARIANT: Record<ScoreOrigin, "secondary" | "outline" | "destructive"> = {
  answers: "secondary",
  imported: "outline",
  incomplete: "destructive",
};

export function QuestionnaireOverview({
  lists,
  initialTab,
}: {
  lists: Record<Questionnaire, QuestionnaireAsset[]>;
  initialTab: Questionnaire;
}) {
  const [tab, setTab] = useState<Questionnaire>(initialTab);
  const [pendingOnly, setPendingOnly] = useState(false);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Questionário</h1>
        <Button asChild variant="outline">
          <Link href={`/questionario/perguntas?q=${tab}`}>
            <ListChecks /> Perguntas
          </Link>
        </Button>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Questionnaire)}>
        <div className="flex items-center justify-between gap-2">
          <TabsList>
            {QUESTIONNAIRE_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <Button
            variant={pendingOnly ? "default" : "outline"}
            size="sm"
            aria-pressed={pendingOnly}
            onClick={() => setPendingOnly((v) => !v)}
          >
            Pendentes
          </Button>
        </div>
        <div className="flex justify-end">
          <AuvpSuggestDialog
            key={tab}
            label="Sugerir para todos os incompletos"
            size="sm"
            load={() => previewAuvpSuggestionsForIncomplete(tab)}
          />
        </div>

        {QUESTIONNAIRE_TABS.map((t) => {
          const items = lists[t.value].filter(
            (i) => !pendingOnly || i.evaluation.origin !== "answers",
          );
          return (
            <TabsContent key={t.value} value={t.value} className="mt-2">
              {items.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum ativo.</p>
              ) : (
                <ul className="flex flex-col divide-y rounded-xl border">
                  {items.map(({ asset, className, classColor, logoUrl, evaluation }) => (
                    <li
                      key={asset.id}
                      className="flex items-center transition-colors hover:bg-muted/50"
                    >
                      <Link
                        href={`/questionario/${asset.id}`}
                        aria-label={asset.ticker}
                        className="flex min-w-0 flex-1 items-center gap-3 p-3"
                      >
                        <AssetLogo ticker={asset.ticker} src={logoUrl} color={classColor} />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">{asset.ticker}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span>{className}</span>
                            <Badge
                              variant={ORIGIN_VARIANT[evaluation.origin]}
                              data-testid="score-origin"
                            >
                              {ORIGIN_LABELS[evaluation.origin]}
                            </Badge>
                            {evaluation.missing > 0 && (
                              <span>
                                {evaluation.missing === 1
                                  ? "falta 1 resposta"
                                  : `faltam ${evaluation.missing} respostas`}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-lg font-semibold tabular-nums" data-testid="score">
                          {evaluation.score ?? "—"}
                        </span>
                        <ChevronRight className="size-4 text-muted-foreground" />
                      </Link>
                      <AuvpLink
                        asset={asset}
                        className="w-10 shrink-0 items-center justify-center self-stretch"
                      />
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          );
        })}
      </Tabs>
    </section>
  );
}
