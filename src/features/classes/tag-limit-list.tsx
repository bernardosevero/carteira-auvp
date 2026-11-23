"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { TagField, TagLimit } from "@/domain/types";
import { formatPct } from "@/lib/format";
import { deleteTagLimit } from "./actions";
import { TAG_FIELD_LABELS } from "./schema";
import { TagLimitFormDialog } from "./tag-limit-form-dialog";

function DeleteTagLimitButton({ limit }: { limit: TagLimit }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  const confirm = () =>
    startTransition(async () => {
      const result = await deleteTagLimit(limit.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Limite excluído");
      setOpen(false);
    });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {/* The row name stays out of the label: e2e matches names by substring. */}
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Excluir limite"
          title={`Excluir limite de ${limit.value}`}
        >
          <Trash2 />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Excluir limite de {limit.value}?</DialogTitle>
          <DialogDescription>O aporte volta a comprar esses ativos sem teto.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            Excluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "Limites por tag" (#27): caps per sector/exposure/tag value, below the class targets. */
export function TagLimitList({
  limits,
  values,
}: {
  limits: TagLimit[];
  values: Record<TagField, string[]>;
}) {
  return (
    <section aria-labelledby="tag-limits-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="tag-limits-title" className="font-semibold">
          Limites por tag
        </h2>
        <TagLimitFormDialog
          values={values}
          trigger={
            <Button variant="outline">
              <Plus /> Novo limite
            </Button>
          }
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Teto do patrimônio por setor, exposição ou tag. Ao atingir o teto, o aporte vai para os
        outros ativos da classe; nunca sugere venda.
      </p>
      {limits.length === 0 ? (
        <p className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
          Nenhum limite.
        </p>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border">
          {limits.map((limit) => (
            <li
              key={limit.id}
              aria-label={`${limit.value} (${TAG_FIELD_LABELS[limit.field]})`}
              className="flex items-center gap-2 p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{limit.value}</p>
                <Badge variant="secondary" className="mt-1">
                  {TAG_FIELD_LABELS[limit.field]}
                </Badge>
              </div>
              <span className="text-sm tabular-nums" data-testid="tag-limit-max">
                máx. <strong>{formatPct(limit.maxPct, 2)}</strong>
              </span>
              <TagLimitFormDialog
                limit={limit}
                values={values}
                trigger={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Editar limite"
                    title={`Editar limite de ${limit.value}`}
                  >
                    <Pencil />
                  </Button>
                }
              />
              <DeleteTagLimitButton limit={limit} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
