import { IconExplorer } from "@/components/icon-explorer";
import { githubMark } from "@/lib/brand-mark";
import type { Manifest } from "@/lib/types";
import staticManifest from "../../public/data/manifest.json";

export default async function Home() {
  // Catalog assets are checked in under public/data, so dev/build never parse
  // the repository's Go icon packs. Individual additions are served from /icons.
  const source = staticManifest as Manifest;
  const addedIcons = source.addedIcons ?? [];
  const additionsByPrefix = new Map<string, number>();
  for (const icon of addedIcons) {
    additionsByPrefix.set(
      icon.prefix,
      (additionsByPrefix.get(icon.prefix) ?? 0) + 1,
    );
  }
  const manifest: Manifest = {
    ...source,
    addedIcons,
    totalIcons: source.totalIcons + addedIcons.length,
    collections: source.collections.map((collection) => ({
      ...collection,
      count: collection.count + (additionsByPrefix.get(collection.prefix) ?? 0),
    })),
  };
  return <IconExplorer manifest={manifest} githubSvg={githubMark} />;
}
