"use client";

// Also wraps the sibling routes of the (app) group, so the copy is generic.

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <section role="alert" className="flex flex-col items-start gap-3">
      <h1 className="text-xl font-semibold">Algo deu errado</h1>
      <p className="text-sm text-muted-foreground">Tente de novo em alguns instantes.</p>
      <Button onClick={() => retry()}>Tentar de novo</Button>
    </section>
  );
}
