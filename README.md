# NSGo Iconify

An offline, generated Iconify icon library for NSGo. Each icon is an independent Go source file, each Iconify prefix is its own Go package, and the generated API returns the `*core.SVG` value NSGo already renders. The complete collections listed below are included as importable Go packages; the generator accepts additional prefixes from the pinned Iconify catalog and checks their SVG compatibility before emitting a pack.

Use the Go version and NSGo dependency declared in `go.mod` (currently Go 1.27.3 and NSGo v0.3.4). Install the included pack with:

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
	Label: "搜索",
	Style: core.Style{FontSize: 20},
}
```

`core.Icon` inherits the surrounding text color for SVG `currentColor`; it preserves the source aspect ratio and accepts a label for accessibility. Use `core.SVGView` when the document should be sized and colored as authored. The SVG is parsed locally and cached on first use. No network access or Icônes service is involved at runtime.

## Why Go packages work this way

NSGo's `core.Icon` accepts `*core.SVG`, and `core.ParseSVG`/`core.MustParseSVG` provide the existing SVG path. The generator follows the same per-accessor lazy-cache pattern documented by NSGo's Lucide pack, but writes one Go file per icon. Each file has its own zero-value cache and function-local SVG string; there is no icon registry or package initializer containing the collection.

Go does not have JavaScript-style package tree shaking, but its linker removes unreachable functions and their associated data. `scripts/verify-treeshaking.py` builds and runs 0-, 1-, 10- and 100-icon programs and checks that the exact SVG payloads for unused accessors are absent from each executable. The zero-icon control blank-imports the pack while keeping the SVG renderer reachable. The measured sizes and checked payload counts are in [`docs/tree-shaking-results.json`](docs/tree-shaking-results.json). This verifies the generated Go package behavior on the recorded Go toolchain; other Go versions and build modes can change absolute binary size.

Measured with Go 1.27.4 on macOS arm64 using `-trimpath -buildvcs=false -ldflags='-s -w'`:

| Accessors used | Executable bytes | Unique pack SVGs retained | Unique pack SVGs absent |
| ---: | ---: | ---: | ---: |
| 0 | 3,693,522 | 0 | 2,208 |
| 1 | 3,693,522 | 1 | 2,207 |
| 10 | 3,693,522 | 10 | 2,198 |
| 100 | 3,759,570 | 90 | 2,118 |

Some names share SVG data. Section alignment explains equal file sizes for small counts; inspecting the payloads establishes removal directly.

## Included collections

These complete packs are checked in and can be installed directly with `go get github.com/ayangweb/nsgo-iconify/icons/<prefix>@latest`. No generation step is required to use them. Counts include canonical entries and aliases, including hidden upstream entries.

| Collection | Import path suffix | Accessors | Icon-data license |
| --- | --- | ---: | --- |
| Ant Design Icons | `icons/ant-design` | 1,888 | MIT |
| Bootstrap Icons | `icons/bi` | 2,090 | MIT |
| BoxIcons | `icons/bx` | 2,423 | MIT |
| Carbon | `icons/carbon` | 2,808 | Apache-2.0 |
| Charm Icons | `icons/charm` | 263 | MIT |
| Clarity | `icons/clarity` | 1,105 | MIT |
| Codicons | `icons/codicon` | 665 | CC-BY-4.0 |
| Feather | `icons/feather` | 286 | MIT |
| Font Awesome Solid | `icons/fa7-solid` | 2,000 | CC-BY-4.0 |
| Heroicons | `icons/heroicons` | 1,297 | MIT |
| Lucide | `icons/lucide` | 2,457 | ISC, with inherited Feather MIT notices |
| Material Design Icons | `icons/mdi` | 14,001 | Apache-2.0 |
| Material Symbols | `icons/material-symbols` | 24,701 | Apache-2.0 |
| Octicons | `icons/octicon` | 988 | MIT |
| Phosphor | `icons/ph` | 9,198 | MIT |
| Prime Icons | `icons/prime` | 313 | MIT |
| Remix Icon | `icons/ri` | 3,244 | Apache-2.0 |
| Simple Icons | `icons/simple-icons` | 3,757 | CC0-1.0 |
| Tabler | `icons/tabler` | 6,806 | MIT |

The bundled packs contain 80,290 accessors in total. The [installation report](docs/installation-results.json) records a public `go get` of all eighteen bundled packages at commit `5cac64042a78` and execution of one accessor from each in an independent consumer module; newly added packs require a post-push rerun. `icons/simple-icons` declares the Go package name `simpleicons`, `icons/ant-design` declares `antdesign`, `icons/fa7-solid` declares `fa7solid`, and the other package names match their prefixes. Each pack includes its own `LICENSE`, `ATTRIBUTION.md`, `upstream.json`, SVG assets and test-only accessor catalog. MDI, Remix Icon, Carbon and Material Symbols also include the complete Apache terms as `LICENSE-TERMS`.

For example, install and use two different collections directly:

```sh
go get github.com/ayangweb/nsgo-iconify/icons/mdi@latest github.com/ayangweb/nsgo-iconify/icons/tabler@latest
```

```go
import (
	"github.com/ayangweb/nsgo-iconify/icons/mdi"
	"github.com/ayangweb/nsgo-iconify/icons/tabler"
	"github.com/nsgo-dev/nsgo/core"
)

var home core.Node = core.Icon{SVG: mdi.Home(), Label: "Home"}
var searchTabler core.Node = core.Icon{SVG: tabler.Search(), Label: "Search"}
```

`icons/lucide` contains the pinned Iconify Lucide set: 2,209 canonical JSON entries and 248 aliases at the recorded source revision. This includes hidden upstream entries; the generated metadata separates canonical entries, aliases and hidden entries. Every accessor is a file such as `icons/lucide/search.go`, and its static source SVG is beside it under `icons/lucide/svg/search.svg`.

The checked-in catalog lists 281 Iconify collections and their author, license, SPDX identifier, version, tags and category. At the pinned revision those collections report 564,705 icons in total. Collections outside the table can be generated on demand, subject to their individual licenses and SVG compatibility.

The [additional collection verification report](docs/collection-compatibility-results.json) records generation, read-only regeneration, compilation, exhaustive accessor tests and vet in an independent module:

| Collection | Verified scope | Generated accessors |
| --- | --- | ---: |
| Ant Design Icons | Complete collection, including aliases | 1,888 |
| Bootstrap Icons | Complete collection, including aliases | 2,090 |
| Charm Icons | Complete collection, including aliases | 263 |
| Feather | Complete collection, including aliases | 286 |
| Heroicons | Complete collection, including aliases | 1,297 |
| Tabler | Complete collection, including aliases | 6,806 |
| MDI | Complete collection, including aliases | 14,001 |
| Octicons | Complete collection, including aliases | 988 |
| Phosphor | Complete collection, including aliases | 9,198 |
| Prime Icons | Complete collection, including aliases | 313 |
| Remix Icon | Complete collection, including aliases | 3,244 |
| Simple Icons | Complete collection, including aliases | 3,757 |
| Logos | `google-icon`, `vue`, `github-icon` | 3 |
| Noto | `red-heart`, `grinning-face` | 2 |
| Flag | `cn-4x3`, `us-4x3` | 2 |

These 44,138 accessors are also generated in a temporary independent module during verification. The table under **Included collections** identifies which complete packs ship in the repository. Color/gradient/flag samples establish the listed samples' parser and build compatibility, not entire-collection coverage or visual equivalence on every native backend.

The separate [complete collection audit](docs/compatibility-audit-results.json) inspects all 83,378 canonical entries and aliases in twenty-seven collections through the source checks and NSGo parser:

| Collection | Entries checked | Compatible | Rejected |
| --- | ---: | ---: | ---: |
| Ant Design Icons | 1,888 | 1,888 | 0 |
| Akar Icons | 464 | 454 | 10 |
| Bootstrap Icons | 2,090 | 2,090 | 0 |
| BoxIcons | 2,423 | 2,423 | 0 |
| Carbon | 2,808 | 2,808 | 0 |
| Charm Icons | 263 | 263 | 0 |
| Clarity | 1,105 | 1,105 | 0 |
| Codicons | 665 | 665 | 0 |
| css.gg | 705 | 705 | 0 |
| Devicon | 1,180 | 1,152 | 28 |
| Feather | 286 | 286 | 0 |
| Font Awesome Solid | 2,000 | 2,000 | 0 |
| Heroicons | 1,297 | 1,297 | 0 |
| Iconoir | 2,020 | 1,980 | 40 |
| IonIcons | 2,607 | 2,390 | 217 |
| Logos | 2,341 | 2,254 | 87 |
| Material Symbols | 24,701 | 24,701 | 0 |
| MingCute | 4,574 | 4,572 | 2 |
| Noto | 4,123 | 3,660 | 463 |
| Octicons | 988 | 988 | 0 |
| Phosphor | 9,198 | 9,198 | 0 |
| Prime Icons | 313 | 313 | 0 |
| Radix Icons | 345 | 339 | 6 |
| Remix Icon | 3,244 | 3,244 | 0 |
| Flag | 548 | 532 | 16 |
| Solar | 10,002 | 9,981 | 21 |
| Teenyicons | 1,200 | 1,198 | 2 |

The audit records every rejected name and reason, including masks, filters and unread stroke attributes. These are conservative rejections, including attributes whose values might happen to match a backend default. It does not compile those compatible subsets or prove their native rendering. Feather, Octicons, Phosphor and Remix Icon pass the full audit and ship as complete packs with locked license snapshots. Charm and Prime Icons also ship as complete packs with locked MIT notices. BoxIcons, Carbon, Clarity, Codicons, Font Awesome Solid and Material Symbols pass the full audit and have locked license snapshots. css.gg passes parsing but is withheld because its current upstream license conflicts with the catalog MIT label. Akar Icons, Devicon, Iconoir, IonIcons, MingCute, Radix Icons and Teenyicons require explicit compatible subsets; their complete collections cannot currently be generated. Feather's catalog license URL uses an obsolete branch, so its lock preserves the catalog URL and pins the upstream `main` license. Solar's license is identified in the catalog but its upstream license text is not locked here; audit results alone do not make a pack ready to distribute.

## Generate a collection

The generator uses only the Go standard library plus NSGo's existing SVG parser. It downloads JSON from the official [`iconify/icon-sets`](https://github.com/iconify/icon-sets) repository and pins each generation to the 40-character commit in `data/source.json`.

```sh
# Generate a whole set (canonical icons and aliases)
go run ./cmd/iconiforge generate -set mdi

# Generate only named icons from one set
go run ./cmd/iconiforge generate -set tabler -icons search,home,arrow-left -out generated-subset

# Generate several complete sets
go run ./cmd/iconiforge generate -set lucide,mdi,tabler

# Refresh the catalog and pin, then regenerate a set from the latest commit
go run ./cmd/iconiforge update -set lucide

# Refresh only the catalog and source pin
go run ./cmd/iconiforge catalog

# Explicitly refresh a collection's locked upstream license text
go run ./cmd/iconiforge licenses -set lucide

# Verify a complete generated pack without changing files
go run ./cmd/iconiforge generate -set lucide -check

# Inspect entire collections without generating files or fetching licenses
go run ./cmd/iconiforge audit -set logos,noto,flag

# Also list every compatible name, for selecting a subset
go run ./cmd/iconiforge audit -set logos -list-compatible > logos-audit.json
```

`audit` emits JSON with the pinned source digest, actual NSGo dependency version, author/license metadata, existing license snapshot verification, compatible counts and every incompatible icon's reason. It shares alias resolution, SVG validation and `core.ParseSVG` with generation, and continues after individual icon failures. It changes no input or pack files and does not acquire missing license snapshots. A completed report exits successfully even when it contains incompatible icons; invalid arguments, source downloads and malformed source JSON fail the command. Check `incompatible_icons` before requesting a complete pack. Parser compatibility does not establish native visual equivalence or license suitability.

To generate the reported compatible subset, use Python to invoke the generator from a saved report:

```sh
python3 - <<'PY'
import json
import subprocess

with open("logos-audit.json") as source:
    report = json.load(source)
with open("data/source.json") as source:
    if json.load(source)["commit"] != report["source_commit"]:
        raise SystemExit("Source pin changed; rerun the audit first")
row = report["collections"][0]
names = row.get("compatible_names", [])
if not names:
    raise SystemExit("No compatible names listed; audit with -list-compatible first")
subprocess.run(["go", "run", "./cmd/iconiforge", "generate", "-set", row["prefix"],
                "-icons", ",".join(names)], check=True)
PY
```

Review the collection's terms and lock its license before distributing the generated pack. The saved report describes its recorded source pin; rerun the audit after changing `data/source.json`. `audit -all` inspects the complete catalog without emitting icon source files, but downloads every collection and may take substantial time.

The output is `icons/<prefix>` by default. A prefix gives the Go import namespace, so same-named icons in different sets do not collide:

```go
import (
	mdi "github.com/ayangweb/nsgo-iconify/icons/mdi"
	tabler "github.com/ayangweb/nsgo-iconify/icons/tabler"
)

core.Icon{SVG: mdi.Home()}
core.Icon{SVG: tabler.Home()}
```

The optional `-out` and `-data` flags let you direct generation to another tree. Generation writes `.go` accessors, individual `.svg` assets, `LICENSE`, `ATTRIBUTION.md` and `upstream.json`. Each pack includes its own unexported cache helper, so `-out` also works inside another Go module: the generated code depends only on NSGo, with no import of this repository's internal packages. For example, from this repository, run `go run ./cmd/iconiforge generate -set lucide -icons search,house -out ../my-app/icons`, then import the generated package using **your app's actual module path**. The destination module needs the NSGo dependency from this repository's `go.mod`.

Each collection is prepared in a temporary sibling directory before replacing its existing pack. Validation, formatting and pruning errors preserve the previous pack; unmanaged files are copied into the replacement. Stale files are pruned only when named in that pack's prior generated manifest, and malformed manifests fail explicitly. This is per-collection replacement, not a transaction across several collections or the catalog/license locks. Avoid concurrent generation into the same pack. Review API removals or renames in the Git diff before updating an app.

On first generation of a collection, the tool obtains its upstream license text and locks it under `data/licenses/<prefix>.txt` and `.json`. GitHub license URLs are resolved to immutable commit URLs; other hosts are locked by the downloaded text and SHA-256. Later generation reuses the lock and verifies its digest, so it does not depend on a moving license URL. Keep these snapshots in version control. `licenses -set PREFIX` explicitly refreshes them; if a catalog URL serves HTML, use `licenses -set PREFIX -url https://.../LICENSE` with the actual upstream text URL. A changed catalog license requires a refreshed lock. `-check` never creates snapshots.

Some upstream license files contain only short Apache notices. For Apache-2.0 collections the tool also locks the [complete Apache terms](https://www.apache.org/licenses/LICENSE-2.0.txt) as `<prefix>.terms.txt` and distributes them in `LICENSE-TERMS`, alongside the original upstream notices. Catalog URLs can become stale: the checked Tabler and Logos snapshots use their verified `main` branch paths, Noto uses its moved `2D/svg/LICENSE`, and Bootstrap Icons uses `LICENSE` rather than the catalog's `LICENSE.md`. The snapshot metadata retains both the catalog URL and the actual pinned text URL.

Catalog license labels also need review against the actual terms. css.gg is labeled MIT at the pinned catalog revision, but its [current upstream license](https://github.com/astrit/css.gg/blob/ad0428df5491082b29a81d64dbdc59b9602cc059/LICENSE.md) states that versions from 2.1.2 restrict commercial use and derivative works; the catalog reports 2.1.4. No css.gg license lock or generated pack is included. Resolve the terms for the exact source data before generating or redistributing it; parsing compatibility does not resolve that conflict.

`update -all` refreshes and generates every collection in the catalog. That may create hundreds of thousands of files and consume substantial disk space. Iconify collections do not all share a license: generated packs record their own SPDX license, author, source URL and upstream commit. Review the pack's `ATTRIBUTION.md` and upstream terms before distributing or using it commercially; the library's Apache-2.0 license does not relicense icon data. This includes collections with non-commercial, share-alike or copyleft terms.

Generation checks for known SVG features that NSGo silently ignores, then validates the document with the actual `core.ParseSVG`. Unsupported elements (including filters, masks, patterns, images and animation), unsupported paint/CSS features, external drawing references and nested SVG viewports fail with the icon name before any pack files are written. This conservative check protects source fidelity; it cannot prove identical pixels across native backends. To use a compatible subset of a collection, pass `-icons` explicitly. See [NSGo's SVG support notes](https://github.com/nsgo-dev/nsgo/blob/v0.3.4/docs/architecture/icons.md#svg-documents).

## TSX use

NSGo TSX can import local `.svg` files as `ImageAsset`s. The generator emits each SVG separately, so copy the required SVGs into the TSX app's source tree (or point `-out` at a directory in that tree) and import only what the app uses:

```tsx
import { Image } from "nsgo";
import Search from "./assets/icons/lucide/search.svg";

export function SearchIcon() {
  return <Image src={Search} alt="Search" style={{ width: 20, height: 20 }} />;
}
```

The NSGo TSX bundler embeds local SVG assets in the application bundle and esbuild omits unused imports. The test `TestTSXBundlesOnlyImportedSVGAssets` verifies that behavior. This route uses NSGo's `Image` asset handling, not `core.Icon`; it does not offer Go's inherited text-color behavior for `currentColor` on every native backend. For a recolorable vector icon with NSGo `core.Icon` semantics, call the generated Go accessor from Go code.

## Development checks

```sh
go test ./...
go vet ./...
go test -race ./cmd/iconiforge ./icons/...
python3 scripts/verify-treeshaking.py
# Downloads pinned collection JSON and tests temporary independent packs:
python3 scripts/verify-collections.py
# After pushing a revision, verify public installation (requires network):
python3 scripts/verify-installation.py --revision HEAD
# Records whole-collection findings, including unsupported icons:
go run ./cmd/iconiforge audit -set akar-icons,ant-design,bi,charm,feather,flag,gg,heroicons,iconoir,ion,logos,mingcute,noto,octicon,ph,prime,radix-icons,ri,solar,teenyicons > docs/compatibility-audit-results.json
```

The generator validates all selected SVGs before writing a pack. `icons/lucide/upstream.json` records the exact source commit, the SHA-256 of the **raw downloaded JSON bytes**, and the license snapshot URL and digest; `data/source.json` pins the catalog revision. The source data and per-set license/author details are kept independently from this library's own license. Lucide's bundled `LICENSE` preserves both its ISC terms and the inherited Feather MIT notices.

GitHub Actions runs the Go suite, vet, race checks, pinned regeneration and executable payload checks on Linux and macOS. Linux also verifies the additional collections and repeats the complete collection audit. Measured reports are uploaded as workflow artifacts; binary sizes are measurements, not fixed cross-platform thresholds. Normal Go tests use local fixtures and dependency caches; source regeneration and collection verification require network access.

## Verified upstream references

- [NSGo Icons architecture and `core.Icon`](https://github.com/nsgo-dev/nsgo/blob/main/docs/architecture/icons.md)
- [NSGo's existing Lucide generator](https://github.com/nsgo-dev/nsgo/blob/main/tools/lucidegen/main.go)
- [Iconify icon sets and collection metadata](https://github.com/iconify/icon-sets)
- [Iconify icon JSON format](https://iconify.design/docs/types/iconify-json.html)
- [Official Iconify collection metadata](https://github.com/iconify/icon-sets/blob/master/collections.json)
- [Icônes dependency manifest (`@iconify/json`)](https://github.com/antfu-collective/icones/blob/main/package.json)
