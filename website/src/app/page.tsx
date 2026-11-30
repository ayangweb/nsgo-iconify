import fs from "node:fs/promises";
import path from "node:path";
import { IconExplorer } from "@/components/icon-explorer";
import { githubMark } from "@/lib/brand-mark";
import type { Manifest } from "@/lib/types";

export default async function Home() {
  // The manifest is generated before dev/build. SVGs and indexes stay outside JS.
  // Only files inside this project are readable on Vercel, so the header mark is
  // imported from source instead of parsed from the icon packs at request time.
  const manifest = JSON.parse(
    await fs.readFile(
      path.join(process.cwd(), "public/data/manifest.json"),
      "utf8",
    ),
  ) as Manifest;
  return <IconExplorer manifest={manifest} githubSvg={githubMark} />;
}
