import { describe, expect, it } from "vitest";
import { generateCode, installationCommand } from "../src/lib/codegen";
import { decodeIcon, type Collection, type IconRecord } from "../src/lib/types";

const icon: IconRecord = {
  id: "ant-design:search-outlined",
  prefix: "ant-design",
  name: "search-outlined",
  accessor: "SearchOutlined",
  packageName: "antdesign",
  label: "搜索",
  terms: "查找",
  chunk: "/data/chunk.json",
};

describe("real NSGo code snippets", () => {
  it("uses the actual Go accessor with an explicit import alias", () => {
    const go = generateCode(icon, "go");
    expect(go).toContain(
      'iconpack "github.com/ayangweb/nsgo-iconify/icons/ant-design"',
    );
    expect(go).toContain("SVG:   iconpack.SearchOutlined()");
    expect(go).toContain("core.Icon{");
    expect(go).toContain("core.Style{FontSize: 24}");
    expect(installationCommand(icon, "go")).toBe(
      "go get github.com/ayangweb/nsgo-iconify/icons/ant-design@latest",
    );
  });

  it("generates the documented NSGo ImageAsset route for TSX", () => {
    const tsx = generateCode(icon, "tsx");
    expect(tsx).toContain('import { Image } from "nsgo"');
    expect(tsx).toContain("./assets/icons/ant-design/search-outlined.svg");
    expect(tsx).toContain("src={IconAsset}");
    expect(installationCommand(icon, "tsx")).toContain(
      "-set ant-design -icons search-outlined -svg-assets -out ../my-app/src/assets/icons",
    );
  });

  it("returns the original SVG without transforming the source", () => {
    const svg = '<svg viewBox="0 0 24 24"></svg>';
    expect(generateCode(icon, "svg", svg)).toBe(svg);
  });

  it("expands compact wire records into stable icon identifiers", () => {
    const collection = {
      prefix: "lucide",
      packageName: "lucide",
      svgChunks: ["/data/one.json"],
    } as Collection;
    const result = decodeIcon(["search", "Search", [0], 0], collection, [
      { label: "搜索", keywords: "查找 放大镜", english: ["search"] },
    ]);
    expect(result.id).toBe("lucide:search");
    expect(result.label).toBe("搜索");
    expect(result.terms).toContain("放大镜");
    expect(result.chunk).toBe("/data/one.json");
  });
});
