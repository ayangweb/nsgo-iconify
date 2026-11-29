# Design and compatibility notes

## NSGo integration

This design was based on the published `github.com/nsgo-dev/nsgo` v0.4.0 module and its corresponding source, not on a guessed API:

- `core/icon.go` defines `core.Icon` with `SVG *core.SVG`, `SVGFunc`, `Label`, styling and interaction fields; `core.SVGView` draws the same SVG document at authored dimensions.
- `core/shared.go` exposes `ParseSVG`, and `core/icon.go` exposes `MustParseSVG` for embedded drawings.
- `docs/architecture/icons.md` describes sizing, inherited text color, `currentColor`, accessibility labels, and the parser's supported and unsupported static SVG features.
- `icons/lucide` and `tools/lucidegen` are the real bundled pack and generator. The pack already uses a per-accessor cache; its API returns `*core.SVG`.

Read-only generation checks verify file types and ownership as well as bytes, including rejecting symlinked packs or generated files.

The generated functions use that native contract: `icons/<prefix>.<PascalName>() *core.SVG`. The set name is an import package namespace, so callers can alias packages when two sets both export `Home`. No wrapper `Icon` type is added. Leading numeric tokens are encoded with underscores in exported names to avoid Go identifier collisions; collisions are detected and fail generation. Each pack has an unexported `iconCache` helper in `cache_gen.go`, with one zero-value cache per accessor. It has no dependency on this repository's internal packages, so the same output can be compiled within an independent application's module. Every generated accessor is exercised by `icons_gen_test.go`; its catalog exists only during tests. A cold-cache concurrency test covers shared first use under the race detector.

The official Iconify JSON record has a `prefix`, default dimensions, an `icons` object whose entries have SVG `body` and optional dimensions/offsets, plus `aliases`. Missing dimensions default to 16, as specified by Iconify. The resolver merges properties across the complete alias chain before rendering: flips combine by XOR, rotations add, and child dimensions, offsets and hidden flags override their parents. This matters when a rotated parent has a flipped alias, because applying separate transforms in sequence can produce a different drawing. Quarter-turns and flipped view boxes follow Iconify's own frame convention; definitions stay outside the transformed group. `currentColor`, strokes, explicit fills, and multi-color artwork are not normalized or recolored by the generator.

These rules were checked against Iconify's [`mergeIconData`](https://github.com/iconify/iconify/blob/main/packages/utils/src/icon/merge.ts), [`getIconData`](https://github.com/iconify/iconify/blob/main/packages/utils/src/icon-set/get-icon.ts), and [`iconToSVG`](https://github.com/iconify/iconify/blob/main/packages/utils/src/svg/build.ts). Regression fixtures cover omitted versus explicit dimensions, chained transforms, negative rotations, non-square offset frames, hidden overrides, missing parents and cycles.

## Parser compatibility

NSGo v0.4.0 intentionally skips unknown elements and unread paint without returning an error. Consequently a successful `core.ParseSVG` call alone does **not** establish that a drawing is supported. The generator first examines the SVG XML and CSS against documented parser gaps, then calls the real parser. Unknown rendering elements, masks, filters, patterns, embedded images, animation, nested SVG viewports, unsupported clipping/paint properties, CSS variables, unsupported selectors and external drawing references fail before any pack files are written. Definitions, gradients, user-space clip paths, simple type/class/id CSS selectors, fill rules, source colors and `currentColor` are retained.

This is conservative source validation, not a complete SVG implementation or a visual equivalence test. Unused unsupported definitions can also reject an icon. No unsupported features are stripped or approximated, and there is no switch to silently skip failing icons. Use `-icons` or `-icons-file` to request a known compatible subset. Renderer and platform limitations still apply, including group-opacity overlap, font availability for SVG text, gradient fallbacks and native drawing differences. Revisit the validation rules when changing the NSGo dependency. The source of truth is the [v0.4.0 Icons architecture](https://github.com/nsgo-dev/nsgo/blob/v0.4.0/docs/architecture/icons.md#svg-documents), `internal/driver/svg.go` and `svg_paint.go`.

The source check also rejects external `url(...)` paint, clip and marker references (including CSS declarations), conditional rendering attributes, and `symbol` view boxes or transforms. CSS property names are checked case-insensitively, matching NSGo, while the SVG payload is preserved unchanged. CSS escapes, uppercase `URL(...)`, and paint-keyword spellings that NSGo ignores are rejected explicitly. NSGo resolves drawing references only inside the document, picks the first drawable `switch` child without evaluating conditions, and renders symbols as groups without their viewport or transform. Local references, unconditional switches, plain symbols and hyperlink destinations remain supported.

SVG `transform-origin` and `transform-box`, plus CSS's independent `translate`, `rotate` and `scale` properties, are rejected because NSGo ignores them. Numeric SVG transform lists and the separate SVG text `rotate` attribute remain supported; this rule does not rewrite an authored transform into an approximation.

Drawing elements and style sheets inside `metadata`, `title` or `desc` are also rejected. NSGo indexes their IDs and collects their CSS even inside these otherwise non-rendering subtrees, so treating them as unchecked metadata could hide active drawing content. Plain descriptive text and foreign-namespace license records remain supported.

Stylesheet comments are replaced with whitespace during validation, matching NSGo's parser. This prevents a comment-separated selector from being approved as a compound selector when the renderer would skip it as an unsupported descendant selector.

## Go linker behavior

Go compilation is package-based, not a JavaScript module bundler. The linker can still drop unreachable function symbols and data that only those functions reference. Each icon source file keeps its SVG literal inside the corresponding accessor and gives that accessor a separate zero-value cache. The collection is not referenced by an initializer, map, reflection table or generated runtime registry.

The checked build confirms payload reachability for the recorded Go version: 0, 1, 10 and 100 calls retain only 0, 1, 10 and 90 distinct source SVG strings respectively. Some of the 100 selected names share identical SVG data. The zero-icon program blank-imports the pack and retains the same SVG parser using a separate tiny drawing, so it detects any eagerly initialized collection data. Every executable is also run to exercise its retained accessors. The 0-, 1- and 10-icon files have equal byte sizes in the recorded build; the binary's sections are aligned, so adding a small amount of SVG data need not cross a file-size boundary. At 100 calls the size grows by 66,048 bytes. This is not a promise that binary size is linear in icon count: Go runtime and NSGo dominate the base size, duplicate SVG strings may be shared, and alignment/build flags affect totals.

The experiment directly scans executables for every complete generated SVG string, and fails if an unused unique payload appears or a used one is absent. Raw output: [`tree-shaking-results.json`](tree-shaking-results.json); rerun with `python3 scripts/verify-treeshaking.py`.

## TSX behavior

The inspected `tsx/bundler` resolves app-relative `.svg` imports through `assetModule`, validates the SVG and emits an `ImageAsset` with a local data URL. The TypeScript declarations expose that asset in `ImageProps.src`. A local app can therefore import an individual generated SVG, stay offline and let esbuild remove unused imports. `TestTSXBundlesOnlyImportedSVGAssets` verifies that a used SVG is present and an unused imported SVG's data URL is absent.

This is an image-asset path, not a `core.Icon` JSX component or a live TSX import of Go functions. NSGo's image renderer handles SVG assets as images, so use Go's `core.Icon` when inherited `currentColor` tinting and native icon sizing are required. The static SVG route keeps vectors in the bundled asset; exact tint/rendering behavior remains target-specific.

## Provenance and license inputs

Iconify's `collections.json` supplies set names, authors, versions, SPDX license ids and upstream license URLs. The generator copies this metadata into each pack's `ATTRIBUTION.md` and `upstream.json`, with a pinned source commit and the SHA-256 of the complete downloaded JSON bytes (including fields the generator does not interpret). It also includes the complete upstream license text as `LICENSE`, preserving copyright and inherited-license notices. License snapshots are independent inputs stored in `data/licenses`, with their own source URL and SHA-256; the license source commit can differ from the Iconify data commit. GitHub URLs are pinned before downloading, and existing snapshots are reused until an explicit `licenses` refresh. Downloads require HTTPS throughout the redirect chain, retain a ten-redirect limit and a two-minute request timeout, and reject responses exceeding 256 MiB. The generator rejects changed license metadata, corrupted snapshots, empty license text and HTML license pages. It does not replace upstream license terms with the library license. Set-specific terms can include attribution, non-commercial restrictions, share-alike requirements and copyleft obligations; check them for the intended use.

`data/collections.json` is metadata for all listed sets, not a blanket grant to redistribute their icon data. The [collection inventory](collections.md) lists the complete packs and compatible subsets bundled as importable Go packages; every pack preserves its own license, attribution and pinned provenance. Generate another set only after reviewing its entry in the catalog and its upstream license. A full `update -all` can emit more than half a million icon entries and is intentionally documented rather than run as a default project setup step.

MDI and Noto's upstream files contain short Apache notices, so the generator also locks the complete Apache-2.0 terms from the Apache Software Foundation and includes them as `LICENSE-TERMS`, with an independent source URL and digest. The original notices are preserved unchanged in `LICENSE`. A snapshot with missing or modified text fails instead of being silently fetched again. The catalog's Feather, Tabler, Logos and Noto license URLs have stale branch/path components; the checked snapshots use actual verified upstream locations while retaining the original catalog URLs for traceability.

`license_snapshot_verified` checks stored metadata and digests; it does not
interpret terms or prove that a catalog SPDX label describes the actual grant.
The [license review](license-review.md) records source-specific distribution
decisions, including conflicting css.gg terms and the scope of compatible subsets.

## Verification scope

| Evidence | What it establishes |
| --- | --- |
| [Independent collection checks](collection-compatibility-results.json) | Selected complete collections and explicit color/emoji/flag samples generate deterministically, compile, and pass tests/vet in an independent module. |
| [Complete pinned catalog audit](compatibility-audit-results.json) | Every source entry is resolved, transformed, checked for known unsupported features and parsed by NSGo; failures retain names and reasons. |
| [Native rendering samples](native-rendering.md) | Nine explicit cases are captured on macOS, Linux and Windows, with basic pixel assertions and recorded visual review. |

The read-only `audit` command uses the same resolver, transforms, source checks
and parser as generation. It reports every icon failure rather than stopping at
the first, records the raw source digest and actual parser dependency, and checks
existing license snapshots without acquiring or changing them. Use
`audit -set PREFIX -list-compatible` to obtain an explicit subset; generation
still requires its license inputs and rechecks every selected icon. The complete
report is retained because excluded icon names and reasons guide future parser
and source updates.

Source/parser compatibility does not establish compilation, redistribution
rights or native visual equivalence. Independent collection tests cover their
recorded selection; each bundled pack is also tested and vetted separately by
CI on Linux, macOS and Windows. Current pack counts and subset scope belong in
the [collection inventory](collections.md); distribution exclusions and conditions
for reconsideration belong in the [license review](license-review.md).

The [maintenance guide](maintenance.md) owns update commands, public installation
verification, open release checks and nested-module release tagging. Installation
evidence covers its recorded revision and Go proxy/checksum policy, plus one
accessor call per installed pack; it does not prove exhaustive pack behavior or
later revisions.
