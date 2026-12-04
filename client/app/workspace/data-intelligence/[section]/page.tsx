import { notFound } from "next/navigation";
import { DataIntelligence } from "@/components/workspace/DataIntelligence";
import { metadataSections } from "@/lib/data-intelligence";

export default async function MetadataPage({
  params, searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ kind?: string; asset?: string }>;
}) {
  const [{ section }, query] = await Promise.all([params, searchParams]);
  const item = metadataSections.find(([slug]) => slug === section && slug !== "overview");
  if (!item) notFound();
  return <DataIntelligence section={item[0]} initialKind={query.kind} initialAsset={query.asset} />;
}
