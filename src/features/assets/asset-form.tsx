"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Controller, useForm, useWatch, type Control } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { defaultTaxExempt } from "@/domain/fixed-income";
import type { Asset, AssetClass } from "@/domain/types";
import { formatBRL } from "@/lib/format";
import { createAsset, updateAsset } from "./actions";
import { DeleteAssetButton } from "./delete-asset-button";
import type { TagSuggestions } from "./queries";
import {
  assetFormSchema,
  INDEXER_LABELS,
  SOURCE_LABELS,
  type AssetFormInput,
  type AssetFormValues,
} from "./schema";

const NO_CLASS = "none";
const NO_INDEXER = "none";
const toText = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

function defaults(asset?: Asset): AssetFormInput {
  return {
    ticker: asset?.ticker ?? "",
    description: asset?.description ?? "",
    type: asset?.type ?? "",
    classId: asset?.classId ? String(asset.classId) : "",
    source: asset?.source ?? "B3",
    quoteId: asset?.quoteId ?? "",
    currency: asset?.currency ?? "BRL",
    quantity: asset ? toText(asset.quantity) : "0",
    averagePrice: toText(asset?.averagePrice ?? null),
    manualValue: toText(asset?.manualValue ?? null),
    manualWeight: toText(asset?.manualWeight ?? null),
    acceptsContribution: asset?.acceptsContribution ?? true,
    tag: asset?.tag ?? "",
    sector: asset?.sector ?? "",
    exposure: asset?.exposure ?? "",
    importedScore: toText(asset?.importedScore ?? null),
    maturityDate: asset?.maturityDate ?? "",
    purchaseDate: asset?.purchaseDate ?? "",
    indexer: asset?.indexer ?? "",
    rate:
      asset?.rate === null || asset?.rate === undefined
        ? ""
        : toText(Number((asset.rate * 100).toPrecision(12))),
    taxExempt: asset?.taxExempt ?? defaultTaxExempt(asset?.type, asset?.ticker),
    minPurchase: toText(asset?.minPurchase ?? null),
  };
}

type TextName = Exclude<
  keyof AssetFormInput,
  "acceptsContribution" | "source" | "currency" | "classId" | "indexer" | "taxExempt"
>;

function TextField({
  control,
  name,
  label,
  description,
  inputMode,
  type,
  placeholder,
  suggestions,
}: {
  control: Control<AssetFormInput, unknown, AssetFormValues>;
  name: TextName;
  label: string;
  description?: string;
  inputMode?: "decimal" | "numeric";
  type?: "date";
  placeholder?: string;
  /** Values offered in a datalist (the field stays free text). */
  suggestions?: string[];
}) {
  const id = `asset-${name}`;
  const listId = suggestions?.length ? `${id}-suggestions` : undefined;
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <Input
            id={id}
            type={type}
            inputMode={inputMode}
            placeholder={placeholder}
            list={listId}
            {...field}
            aria-invalid={fieldState.invalid}
          />
          {listId && (
            <datalist id={listId}>
              {suggestions!.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
          {description && <FieldDescription>{description}</FieldDescription>}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}

const NOT_SET = "__not_set";
const OTHER = "__other";

/** Select over the values already in use, plus "Outro…" to type a new one. */
function ChoiceField({
  control,
  name,
  label,
  description,
  options,
  otherLabel,
}: {
  control: Control<AssetFormInput, unknown, AssetFormValues>;
  name: "sector" | "exposure";
  label: string;
  description?: string;
  options: string[];
  /** Accessible name of the free-text input shown for "Outro…". */
  otherLabel: string;
}) {
  // Set when "Outro…" is picked, so typing a value that happens to be in the list keeps the input open.
  const [typing, setTyping] = useState(false);
  const id = `asset-${name}`;
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => {
        // A value outside the list (typed before, or from another questionnaire) shows as "Outro…".
        const custom = typing || (field.value !== "" && !options.includes(field.value));
        return (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={id}>{label}</FieldLabel>
            <Select
              value={custom ? OTHER : field.value || NOT_SET}
              onValueChange={(v) => {
                setTyping(v === OTHER);
                field.onChange(v === OTHER || v === NOT_SET ? "" : v);
              }}
            >
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NOT_SET}>Não informado</SelectItem>
                {options.map((o) => (
                  <SelectItem key={o} value={o}>
                    {o}
                  </SelectItem>
                ))}
                <SelectItem value={OTHER}>Outro…</SelectItem>
              </SelectContent>
            </Select>
            {custom && (
              <Input aria-label={otherLabel} {...field} aria-invalid={fieldState.invalid} />
            )}
            {description && <FieldDescription>{description}</FieldDescription>}
            <FieldError errors={[fieldState.error]} />
          </Field>
        );
      }}
    />
  );
}

export function AssetForm({
  asset,
  classes,
  suggestions,
}: {
  asset?: Asset;
  classes: AssetClass[];
  suggestions: TagSuggestions;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<AssetFormInput, unknown, AssetFormValues>({
    resolver: zodResolver(assetFormSchema),
    defaultValues: defaults(asset),
  });
  const { control } = form;
  const source = useWatch({ control, name: "source" });
  const isManual = source === "Manual";
  const [type, ticker, classId] = useWatch({ control, name: ["type", "ticker", "classId"] });
  // Bond fields only for Manual assets or assets in a fixed-income class.
  const selectedClass = classes.find((c) => String(c.id) === classId);
  const className = selectedClass?.name ?? "";
  // The class minimum shows as the hint of an empty field.
  const classMin = selectedClass?.minPurchase ? formatBRL(selectedClass.minPurchase) : null;
  const isFixedIncome = isManual || /renda fixa/i.test(className);

  // A new asset suggests the income-tax exemption from its type/ticker until the user ticks the box.
  useEffect(() => {
    if (!asset && !form.getFieldState("taxExempt").isDirty)
      form.setValue("taxExempt", defaultTaxExempt(type, ticker));
  }, [asset, form, type, ticker]);
  // Sectors follow the class questionnaire; a class without one is offered every sector.
  const questionnaire = classes.find((c) => String(c.id) === classId)?.questionnaire;
  const sectorOptions = questionnaire
    ? suggestions.sector[questionnaire]
    : [...new Set(Object.values(suggestions.sector).flat())].sort((a, b) =>
        a.localeCompare(b, "pt-BR"),
      );

  // The action re-validates the raw input with the same schema.
  const onSubmit = form.handleSubmit(() => {
    const raw = form.getValues();
    startTransition(async () => {
      const result = asset ? await updateAsset(asset.id, raw) : await createAsset(raw);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(asset ? "Ativo atualizado" : "Ativo criado");
      router.push("/ativos");
    });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <FieldGroup>
        <TextField control={control} name="ticker" label="Ticker" />
        <TextField control={control} name="description" label="Descrição" />
        <TextField
          control={control}
          name="type"
          label="Tipo"
          description="Ex.: Ação BR, FII, ETF EUA, Cripto, Fundo"
        />
        <Controller
          name="classId"
          control={control}
          render={({ field }) => (
            <Field>
              <FieldLabel htmlFor="asset-classId">Classe</FieldLabel>
              <Select
                value={field.value || NO_CLASS}
                onValueChange={(v) => field.onChange(v === NO_CLASS ? "" : v)}
              >
                <SelectTrigger id="asset-classId" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_CLASS}>Sem classe</SelectItem>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        />
        <div className="grid grid-cols-2 gap-4">
          <Controller
            name="source"
            control={control}
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="asset-source">Fonte</FieldLabel>
                <Select
                  value={field.value}
                  onValueChange={(v) => {
                    field.onChange(v);
                    form.setValue("currency", v === "US" ? "USD" : "BRL");
                  }}
                >
                  <SelectTrigger id="asset-source" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(SOURCE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
          <Controller
            name="currency"
            control={control}
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="asset-currency">Moeda</FieldLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="asset-currency" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="BRL">BRL</SelectItem>
                    <SelectItem value="USD">USD</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
        </div>

        {isManual ? (
          <TextField control={control} name="manualValue" label="Valor (R$)" inputMode="decimal" />
        ) : (
          <>
            <TextField
              control={control}
              name="quoteId"
              label={source === "Fund" ? "CNPJ do fundo" : "Id da cotação"}
              description={
                source === "Fund"
                  ? "A cota vem da CVM, com 1 a 3 dias úteis de atraso"
                  : "Ticker na B3/EUA ou id do CoinGecko (ex.: bitcoin)"
              }
            />
            <div className="grid grid-cols-2 gap-4">
              <TextField control={control} name="quantity" label="Quantidade" inputMode="decimal" />
              <TextField
                control={control}
                name="averagePrice"
                label="Preço médio"
                inputMode="decimal"
              />
            </div>
          </>
        )}

        {isFixedIncome && (
          <fieldset className="flex flex-col gap-4 rounded-xl border p-3">
            <legend className="px-1 text-sm font-medium">Renda fixa</legend>
            <div className="grid grid-cols-2 gap-4">
              <Controller
                name="indexer"
                control={control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel htmlFor="asset-indexer">Indexador</FieldLabel>
                    <Select
                      value={field.value || NO_INDEXER}
                      onValueChange={(v) => field.onChange(v === NO_INDEXER ? "" : v)}
                    >
                      <SelectTrigger id="asset-indexer" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_INDEXER}>Nenhum</SelectItem>
                        {Object.entries(INDEXER_LABELS).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
              <TextField
                control={control}
                name="rate"
                label="Taxa (%)"
                description="a.a.; spread no IPCA+; % do CDI"
                inputMode="decimal"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <TextField control={control} name="purchaseDate" label="Aplicação" type="date" />
              <TextField control={control} name="maturityDate" label="Vencimento" type="date" />
            </div>
            {isManual && (
              <TextField
                control={control}
                name="averagePrice"
                label="Valor aplicado (R$)"
                description="Base do IR sobre o ganho"
                inputMode="decimal"
              />
            )}
            <Controller
              name="taxExempt"
              control={control}
              render={({ field }) => (
                <Field orientation="horizontal">
                  <input
                    id="asset-taxExempt"
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={field.value}
                    onChange={(e) => field.onChange(e.target.checked)}
                  />
                  <FieldLabel htmlFor="asset-taxExempt">
                    Isento de IR (LCA, LCI, CRI, CRA)
                  </FieldLabel>
                </Field>
              )}
            />
          </fieldset>
        )}

        <div className="grid grid-cols-2 gap-4">
          <TextField
            control={control}
            name="importedScore"
            label="Nota importada"
            description="Usada enquanto o questionário estiver incompleto"
            inputMode="numeric"
          />
          <TextField
            control={control}
            name="manualWeight"
            label="Peso manual"
            description="Usado em classes no modo Manual"
            inputMode="decimal"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <ChoiceField
            control={control}
            name="sector"
            label="Setor"
            description="Ações BR e FIIs"
            options={sectorOptions}
            otherLabel="Novo setor"
          />
          <ChoiceField
            control={control}
            name="exposure"
            label="Exposição"
            description="País/mercado (internacional)"
            options={suggestions.exposure}
            otherLabel="Nova exposição"
          />
        </div>
        <TextField control={control} name="tag" label="Tag" suggestions={suggestions.tag} />
        <TextField
          control={control}
          name="minPurchase"
          label="Compra mínima (R$)"
          description={
            classMin
              ? `Vazio = o da classe (${classMin}); 0 = sem mínimo`
              : "Vazio = o da classe; 0 = sem mínimo"
          }
          placeholder={classMin ? `${classMin} (classe)` : "Sem mínimo"}
          inputMode="decimal"
        />
        <Controller
          name="acceptsContribution"
          control={control}
          render={({ field }) => (
            <Field orientation="horizontal">
              <input
                id="asset-acceptsContribution"
                type="checkbox"
                className="size-4 accent-primary"
                checked={field.value}
                onChange={(e) => field.onChange(e.target.checked)}
              />
              <FieldLabel htmlFor="asset-acceptsContribution">Aceita aporte</FieldLabel>
            </Field>
          )}
        />
      </FieldGroup>

      <div className="flex items-center justify-between gap-2">
        {asset ? <DeleteAssetButton id={asset.id} ticker={asset.ticker} /> : <span />}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => router.push("/ativos")}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pending}>
            Salvar
          </Button>
        </div>
      </div>
    </form>
  );
}
