import type { CodeFormat, IconRecord } from "./types";

function goString(value: string): string {
  return JSON.stringify(value)
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** Use an explicit alias so Go keywords and the core import cannot collide. */
export function generateCode(
  icon: IconRecord,
  format: CodeFormat,
  svg = "",
): string {
  if (format === "svg") return svg;
  if (format === "go") {
    return `import (\n\ticonpack "github.com/ayangweb/nsgo-iconify/icons/${icon.prefix}"\n\t"github.com/nsgo-dev/nsgo/core"\n)\n\nvar icon core.Node = core.Icon{\n\tSVG:   iconpack.${icon.accessor}(),\n\tLabel: ${goString(icon.name)},\n\tStyle: core.Style{FontSize: 24},\n}`;
  }
  const component = /^[A-Z][A-Za-z0-9]*$/.test(icon.accessor)
    ? icon.accessor
    : "Selected";
  return `import { Image } from "nsgo";\nimport IconAsset from "./assets/icons/${icon.prefix}/${icon.name}.svg";\n\nexport function ${component}Icon() {\n  return (\n    <Image\n      src={IconAsset}\n      alt=${JSON.stringify(icon.name)}\n      style={{ width: 24, height: 24 }}\n    />\n  );\n}`;
}

export function installationCommand(
  icon: IconRecord,
  format: CodeFormat,
): string {
  if (format === "svg") return "";
  if (format === "go")
    return `go get github.com/ayangweb/nsgo-iconify/icons/${icon.prefix}@latest`;
  return `go run ./cmd/iconiforge generate -set ${icon.prefix} -icons ${icon.name} -svg-assets -out ../my-app/src/assets/icons`;
}
