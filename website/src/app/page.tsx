import fs from "node:fs/promises";
import path from "node:path";
import { IconExplorer } from "@/components/icon-explorer";
import type { Manifest } from "@/lib/types";

export const dynamic = "force-static";

export default async function Home() {
  // The manifest is generated before dev/build. SVGs and indexes stay outside JS.
  const manifest = JSON.parse(
    await fs.readFile(
      path.join(process.cwd(), "public/data/manifest.json"),
      "utf8",
    ),
  ) as Manifest;
  return <IconExplorer manifest={manifest} />;
}
