# Design and compatibility notes

## NSGo integration

This design was based on the published `github.com/nsgo-dev/nsgo` v0.3.4 module and its corresponding source, not on a guessed API:

- `core/icon.go` defines `core.Icon` with `SVG *core.SVG`, `SVGFunc`, `Label`, styling and interaction fields; `core.SVGView` draws the same SVG document at authored dimensions.
- `core/shared.go` exposes `ParseSVG`, and `core/icon.go` exposes `MustParseSVG` for embedded drawings.
- `docs/architecture/icons.md` describes sizing, inherited text color, `currentColor`, accessibility labels, and the parser's supported and unsupported static SVG features.
- `icons/lucide` and `tools/lucidegen` are the real bundled pack and generator. The pack already uses a per-accessor cache; its API returns `*core.SVG`.

The generated functions use that native contract: `icons/<prefix>.<PascalName>() *core.SVG`. The set name is an import package namespace, so callers can alias packages when two sets both export `Home`. No wrapper `Icon` type is added. Leading numeric tokens are encoded with underscores in exported names to avoid Go identifier collisions; collisions are detected and fail generation. Each pack has an unexported `iconCache` helper in `cache_gen.go`, with one zero-value cache per accessor. It has no dependency on this repository's internal packages, so the same output can be compiled within an independent application's module. Every generated accessor is exercised by `icons_gen_test.go`; its catalog exists only during tests. A cold-cache concurrency test covers shared first use under the race detector.

The official Iconify JSON record has a `prefix`, default dimensions, an `icons` object whose entries have SVG `body` and optional dimensions/offsets, plus `aliases`. Missing dimensions default to 16, as specified by Iconify. The resolver merges properties across the complete alias chain before rendering: flips combine by XOR, rotations add, and child dimensions, offsets and hidden flags override their parents. This matters when a rotated parent has a flipped alias, because applying separate transforms in sequence can produce a different drawing. Quarter-turns and flipped view boxes follow Iconify's own frame convention; definitions stay outside the transformed group. `currentColor`, strokes, explicit fills, and multi-color artwork are not normalized or recolored by the generator.

These rules were checked against Iconify's [`mergeIconData`](https://github.com/iconify/iconify/blob/main/packages/utils/src/icon/merge.ts), [`getIconData`](https://github.com/iconify/iconify/blob/main/packages/utils/src/icon-set/get-icon.ts), and [`iconToSVG`](https://github.com/iconify/iconify/blob/main/packages/utils/src/svg/build.ts). Regression fixtures cover omitted versus explicit dimensions, chained transforms, negative rotations, non-square offset frames, hidden overrides, missing parents and cycles.

## Parser compatibility

NSGo v0.3.4 intentionally skips unknown elements and unread paint without returning an error. Consequently a successful `core.ParseSVG` call alone does **not** establish that a drawing is supported. The generator first examines the SVG XML and CSS against documented parser gaps, then calls the real parser. Unknown rendering elements, masks, filters, patterns, embedded images, animation, nested SVG viewports, unsupported clipping/paint properties, CSS variables, unsupported selectors and external drawing references fail before any pack files are written. Definitions, gradients, user-space clip paths, simple type/class/id CSS selectors, fill rules, source colors and `currentColor` are retained.

This is conservative source validation, not a complete SVG implementation or a visual equivalence test. Unused unsupported definitions can also reject an icon. No unsupported features are stripped or approximated, and there is no switch to silently skip failing icons. Use `-icons` to request a known compatible subset. Renderer and platform limitations still apply, including group-opacity overlap, font availability for SVG text, gradient fallbacks and native drawing differences. Revisit the validation rules when changing the NSGo dependency. The source of truth is the [v0.3.4 Icons architecture](https://github.com/nsgo-dev/nsgo/blob/v0.3.4/docs/architecture/icons.md#svg-documents), `internal/driver/svg.go` and `svg_paint.go`.

## Go linker behavior

Go compilation is package-based, not a JavaScript module bundler. The linker can still drop unreachable function symbols and data that only those functions reference. Each icon source file keeps its SVG literal inside the corresponding accessor and gives that accessor a separate zero-value cache. The collection is not referenced by an initializer, map, reflection table or generated runtime registry.

The checked build confirms payload reachability for the recorded Go version: 1, 10 and 100 calls retain only 1, 10 and 90 distinct source SVG strings respectively. Ten of the tested icon names resolve to 90 distinct payloads because some generated names share identical SVG data. The 1- and 10-icon files have equal byte sizes in the recorded build; the binary's sections are aligned, so adding a small amount of SVG data need not cross a file-size boundary. At 100 calls the size grows by 66,048 bytes. This is not a promise that binary size is linear in icon count: Go runtime and NSGo dominate the base size, duplicate SVG strings may be shared, and alignment/build flags affect totals.

The experiment directly scans executables for every complete generated SVG string, and fails if an unused unique payload appears or a used one is absent. Raw output: [`tree-shaking-results.json`](tree-shaking-results.json); rerun with `python3 scripts/verify-treeshaking.py`.

## TSX behavior

The inspected `tsx/bundler` resolves app-relative `.svg` imports through `assetModule`, validates the SVG and emits an `ImageAsset` with a local data URL. The TypeScript declarations expose that asset in `ImageProps.src`. A local app can therefore import an individual generated SVG, stay offline and let esbuild remove unused imports. `TestTSXBundlesOnlyImportedSVGAssets` verifies that a used SVG is present and an unused imported SVG's data URL is absent.

This is an image-asset path, not a `core.Icon` JSX component or a live TSX import of Go functions. NSGo's image renderer handles SVG assets as images, so use Go's `core.Icon` when inherited `currentColor` tinting and native icon sizing are required. The static SVG route keeps vectors in the bundled asset; exact tint/rendering behavior remains target-specific.

## License and updates

Iconify's `collections.json` supplies set names, authors, versions, SPDX license ids and upstream license URLs. The generator copies this metadata into each pack's `ATTRIBUTION.md` and `upstream.json`, with a pinned source commit and the SHA-256 of the complete downloaded JSON bytes (including fields the generator does not interpret). It also includes the complete upstream license text as `LICENSE`, preserving copyright and inherited-license notices. License snapshots are independent inputs stored in `data/licenses`, with their own source URL and SHA-256; the license source commit can differ from the Iconify data commit. GitHub URLs are pinned before downloading, and existing snapshots are reused until an explicit `licenses` refresh. The generator rejects changed license metadata, corrupted snapshots, empty license text and HTML license pages. It does not replace upstream license terms with the library license. Set-specific terms can include attribution, non-commercial restrictions, share-alike requirements and copyleft obligations; check them for the intended use.

`data/collections.json` is metadata for all listed sets, not a blanket grant to redistribute their icon data. Only Lucide data is initially bundled. Generate another set only after reviewing its entry in the catalog and its upstream license. A full `update -all` can emit more than half a million icon entries and is intentionally documented rather than run as a default project setup step.
