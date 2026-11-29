# NSGo Iconify

[中文](README.zh-CN.md) · English

An offline Iconify icon library and Go code generator for [NSGo](https://github.com/nsgo-dev/nsgo). Icon accessors return `*core.SVG` directly for use with NSGo’s `core.Icon` and `core.SVGView`.

## Core features

- **Install by collection**: each `icons/<prefix>` is an independent Go module, ready to import without generating code first.
- **Offline use**: SVG data is embedded in Go source, parsed and cached on first use, with no runtime network access.
- **Link only referenced icons**: each icon has its own accessor and cache, allowing Go’s linker to remove unreferenced functions and their SVG data.
- **Generate as needed**: generate complete collections, selected subsets, or standalone SVG files for NSGo TSX imports.
- **Traceable sources**: generation uses a pinned Iconify commit, records data digests, and preserves each collection’s license and attribution.

The repository contains **259 icon modules and 552,192 accessors**: 182 complete packs and 77 explicitly labelled compatible subsets. See the [collection inventory](docs/collections.md) for every collection, count and license.

## Installation and usage

The stack is Go, NSGo and Iconify JSON data. The current `go.mod` declares Go **1.27.4** and NSGo **v0.4.0**; the generator uses the Go standard library and NSGo’s SVG parser.

Install the pack you need in your NSGo project, for example Lucide:

```sh
go get github.com/ayangweb/nsgo-iconify/icons/lucide@latest
```

```go
import (
	"github.com/ayangweb/nsgo-iconify/icons/lucide"
	"github.com/nsgo-dev/nsgo/core"
)

var search core.Node = core.Icon{
	SVG:   lucide.Search(),
	Label: "Search",
	Style: core.Style{FontSize: 20},
}
```

SVG `currentColor` in `core.Icon` inherits the surrounding text color, and `Label` supplies an accessibility description. Use `core.SVGView` to display the SVG at its authored dimensions and colors.

Other collections follow the same import pattern: `github.com/ayangweb/nsgo-iconify/icons/<prefix>`. Go package names omit hyphens: for example, `ant-design` declares `antdesign`. Import aliases can distinguish accessors with the same name across collections.

Installation evidence: the [all-module installation report](docs/installation-results.json) from November 29, 2026 used direct Git downloads and a project-scoped checksum exclusion; the [default proxy and checksum-service check](docs/installation-default-service-results.json) for the same recorded revision failed. The report therefore does not establish that all modules are available through the default public services. See the [maintenance guide](docs/maintenance.md#public-installation-and-releases) for troubleshooting.

## Generate icons

Run the following commands from this repository’s root. Generation needs network access to download Iconify source data; `generate` uses the commit pinned in `data/source.json`.

Generate a complete collection, writing to `icons/<prefix>` by default:

```sh
go run ./cmd/iconiforge generate -set lucide
```

Generate selected icons into another Go project:

```sh
go run ./cmd/iconiforge generate -set lucide -icons search,house -out ../my-app/icons
```

Replace `../my-app` with your project’s path and import the generated package using that project’s module path, for example `<your-module>/icons/lucide`. The destination module needs the NSGo dependency declared in this repository’s `go.mod`. External output consists of plain Go packages without dependencies on this repository’s internal packages.

Common commands and options:

| Command or option | Purpose |
| --- | --- |
| `generate -set lucide,mdi,tabler` | Generate several complete collections from the pinned source |
| `generate -set lucide -check` | Check reproducibility of a complete pack without modifying files; subsets need the same icon selection |
| `generate -set lucide -icons-file names.json` | Read names from a non-empty JSON array of strings to avoid command-line length limits; cannot be combined with `-icons` |
| `audit -set logos -list-compatible` | Emit a compatibility JSON report and compatible names without generating icons or acquiring licenses |
| `catalog` | Refresh only the collection catalog and source pin |
| `update -set lucide` | Refresh the catalog and source pin, then generate the selected collection |
| `licenses -set lucide` | Refresh the locked upstream license text |
| `-out PATH` / `-data PATH` | Set the output directory / directory containing catalog metadata, source pin and license snapshots |

Run the commands in the table after `go run ./cmd/iconiforge`. Subset selection applies to one collection at a time. First generation acquires and locks the upstream license; later runs verify and reuse the snapshot. `-check` does not create snapshots. Review the Git diff after updates for added, removed or renamed accessors.

## TSX usage

Bundled Go packs do not include standalone `.svg` files by default. Generate the assets you need inside your TSX application’s source tree:

```sh
go run ./cmd/iconiforge generate -set lucide -icons search,house -svg-assets -out ../my-app/src/assets/icons
```

Import from `../my-app/src/App.tsx`:

```tsx
import { Image } from "nsgo";
import Search from "./assets/icons/lucide/search.svg";

export function SearchIcon() {
  return <Image src={Search} alt="Search" style={{ width: 20, height: 20 }} />;
}
```

NSGo TSX bundles local SVGs as `ImageAsset`s, and esbuild removes unused imports. This route uses `Image` asset rendering and does not guarantee Go `core.Icon`’s inherited text-color behavior for `currentColor` on every native backend. Use Go accessors with `core.Icon` when you need that behavior. See the [TSX example](examples/tsx).

## Compatibility and licensing

The generator checks for known unsupported SVG features before calling `core.ParseSVG`. Unsupported content such as filters, masks and animation fails generation; use `audit` to inspect compatibility and explicitly select a compatible subset. Successful parsing and builds do not establish identical pixels for every icon across native backends. See the [compatibility notes](docs/design-and-limitations.md) and [compatibility audit](docs/compatibility-audit-results.json) for the scope.

Project code is licensed under [Apache-2.0](LICENSE); icon data retains its respective upstream licenses. Before use or distribution, read the pack’s `LICENSE`, `ATTRIBUTION.md` and, where present, `LICENSE-TERMS`. `upstream.json` records provenance and generation scope. Catalog license labels do not replace actual upstream terms; see the [license review](docs/license-review.md) for decisions about excluded collections.

## Examples and development

Run the Go showcase containing every integrated collection:

```sh
make example
```

Basic checks:

```sh
go test ./...
go vet ./...
python3 scripts/verify-packs.py
```

Root-module tests do not cover the independent icon modules; `verify-packs.py` runs tests and vet in each module. See the [maintenance guide](docs/maintenance.md) for full validation after source, generator or dependency updates, the [rendering checks](docs/native-rendering.md) for native samples, and the [verification report](docs/tree-shaking-results.json) for the linked-payload experiment.

See the [contribution guide](CONTRIBUTING.md) for development conventions, adding collections and submitting changes.
