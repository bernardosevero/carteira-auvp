import { notFound } from "next/navigation";
import { AssetForm } from "@/features/assets/asset-form";
import { getAsset, listClassOptions, listTagSuggestions } from "@/features/assets/queries";

export default async function EditAssetPage({ params }: PageProps<"/ativos/[id]">) {
  const id = Number((await params).id);
  const [asset, classes, suggestions] = await Promise.all([
    Number.isInteger(id) ? getAsset(id) : undefined,
    listClassOptions(),
    listTagSuggestions(),
  ]);
  if (!asset) notFound();

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Editar {asset.ticker}</h1>
      <AssetForm asset={asset} classes={classes} suggestions={suggestions} />
    </section>
  );
}
