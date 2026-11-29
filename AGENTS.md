# Repository Guide

## Project structure

- This Go module (`github.com/ayangweb/nsgo-iconify`) generates offline Iconify icon packs for NSGo. The public Go API returns `*core.SVG`; the optional TSX workflow uses the generated standalone SVG assets.
- `cmd/iconiforge` is the generator, `data/collections.json` is the collection metadata catalog, and `data/source.json` pins the Iconify `icon-sets` source commit.
- `icons/<prefix>` is one Go package per Iconify prefix. README lists the complete collections checked in as importable packages; additional collections can be generated on demand.
- Each generated pack contains `cache_gen.go` for zero-value, per-icon SVG caching and a test-only accessor catalog in `icons_gen_test.go`. Packs can be generated directly into other modules without an internal import dependency. `examples` contains Go and TSX usage examples; `scripts/verify-treeshaking.py` checks linked SVG payloads.

## Generated files and source data

- Treat files under `icons/<prefix>` as generated. Do not hand-edit icon accessors, SVG assets, cache/test support, `LICENSE`, `ATTRIBUTION.md`, or `upstream.json`; change `cmd/iconiforge` and regenerate the affected pack instead. Upstream license snapshots are locked in `data/licenses`; refresh them with the `licenses` command.
- `generate` uses the pinned source commit. `update` refreshes the catalog and pin before generating. `catalog` refreshes only the catalog and pin. Use the documented commands in `README.md` and review the full Git diff after generation because it can add, remove, or rename public accessors.
- Keep provenance and per-collection licensing intact. Before generating or redistributing another collection, check its license and author in `data/collections.json` and preserve the generated attribution and upstream metadata. The module's Apache-2.0 license does not replace icon-data licenses.
- `update -all` can generate hundreds of thousands of files and consume substantial disk space; do not run it for routine checks.

## Implementation conventions

- Keep one exported accessor and its SVG payload in each icon's Go file. Use a separate zero-value `iconCache` per accessor and keep the SVG literal referenced from that accessor so Go can discard unused icons at link time. Do not add an eager registry or package initializer that references the whole collection. Exhaustive accessor lists belong only in test files.
- Every newly added icon pack under `icons/<prefix>` must also be added to `examples/go`: an import, one `showcases` entry with a representative icon that exists in that pack, and the matching `require` and `replace` lines in `examples/go/go.mod`. The example is the manual check that every integrated set still renders; updating it is part of adding the pack, not optional cleanup.
- Generated SVG must retain source geometry, offsets, transforms, and paint data, and must parse with NSGo's `core.ParseSVG`. Add or update focused tests in `cmd/iconiforge` when changing name conversion, alias transforms, SVG generation, or file pruning.
- Keep generation deterministic for a fixed source pin. Update `data/source.json` and generated provenance through the generator rather than editing pinned commits or hashes by hand.
- Use `go.mod` as the Go version and dependency source of truth. Network access is needed for catalog or icon-set generation, not for normal runtime icon use.

## Verification

- For Go code or generated-pack changes, run `go test ./...` and `go vet ./...`.
- When changing per-icon layout or linker reachability, also run `python3 scripts/verify-treeshaking.py`. It rebuilds sample programs and updates `reports/tree-shaking-results.json`; review that generated report with the code change.
- The TSX asset behavior is covered by `TestTSXBundlesOnlyImportedSVGAssets` in the root test package; run the Go test suite after changes to examples or asset handling.
- `python3 scripts/verify-collections.py` downloads pinned data, generates representative packs in a temporary independent module, checks regeneration, and runs their tests and vet. It updates `reports/collection-compatibility-results.json` and requires the checked-in license snapshots. Run it when changing cross-collection generation or SVG compatibility rules.

## Commit messages

- Follow Conventional Commits, using a relevant type such as `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, or `chore:` and a concise, specific summary.
