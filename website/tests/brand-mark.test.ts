import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { githubMark } from "../src/lib/brand-mark";
import { parseAccessor } from "../scripts/export-data.mjs";

describe("header brand mark", () => {
  it("stays identical to the generated simple-icons pack", async () => {
    const source = await readFile(
      new URL("../../icons/simple-icons/github.go", import.meta.url),
      "utf8",
    );
    expect(githubMark).toBe(parseAccessor(source, "github").svg);
  });
});
