import { AssetForm } from "@/features/assets/asset-form";
import { listClassOptions, listTagSuggestions } from "@/features/assets/queries";

export default async function NewAssetPage() {
  const [classes, suggestions] = await Promise.all([listClassOptions(), listTagSuggestions()]);
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Novo ativo</h1>
      <AssetForm classes={classes} suggestions={suggestions} />
    </section>
  );
}
