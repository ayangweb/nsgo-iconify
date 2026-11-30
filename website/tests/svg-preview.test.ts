import { describe, expect, it } from "vitest";
import { svgForPreview } from "../src/lib/svg-preview";

describe("inline SVG preview scoping", () => {
  it("isolates paint, clipping and use references in distinct mounted icons", () => {
    const source =
      '<svg><defs><linearGradient id="a"/><clipPath id="a-clip"/></defs><path fill="url(#a)" clip-path="url(\'#a-clip\')"/><use href="#a"/><use xlink:href="#a"/></svg>';
    const first = svgForPreview(source, ":r1:");
    const second = svgForPreview(source, ":r2:");
    expect(first).toContain('id="preview-_r1_-a"');
    expect(first).toContain("url(#preview-_r1_-a)");
    expect(first).toContain("url('#preview-_r1_-a-clip')");
    expect(first).toContain('href="#preview-_r1_-a"');
    expect(first).toContain('xlink:href="#preview-_r1_-a"');
    expect(second).not.toContain("preview-_r1_");
    expect(source).toContain('id="a"');
  });

  it("preserves SVG without local references exactly", () => {
    const svg =
      '<svg viewBox="-2 0 24 24"><g transform="rotate(90)"><path fill="currentColor" d="M0 1h2"/></g></svg>';
    expect(svgForPreview(svg, "any")).toBe(svg);
  });
});
