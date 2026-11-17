"use client";

import { RefreshCw } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { refreshQuotes } from "@/server/quotes/actions";

export function RefreshQuotesButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          try {
            await refreshQuotes();
            toast.success("Cotações atualizadas");
          } catch {
            toast.error("Não foi possível atualizar as cotações");
          }
        })
      }
    >
      <RefreshCw className={cn(pending && "animate-spin")} /> Atualizar cotações
    </Button>
  );
}
