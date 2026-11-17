import { AssetList } from "@/features/assets/asset-list";
import { listAssets, listClassOptions } from "@/features/assets/queries";

export default async function AssetsPage() {
  const [assets, classes] = await Promise.all([listAssets(), listClassOptions()]);
  return <AssetList assets={assets} classes={classes} />;
}
