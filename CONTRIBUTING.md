# Contributing

[中文](CONTRIBUTING.zh-CN.md) · English

## Development setup

Fork the repository and create a branch for your change. Use the Go version declared in [go.mod](go.mod). Verification scripts require Python 3; `make` is optional for the native example. Source generation and collection verification need network access.

Run commands from the repository root unless stated otherwise:

```sh
go test ./...
go vet ./...
```

To run the native icon showcase:

```sh
make example
```

## Where to make changes

| Path | Purpose |
| --- | --- |
| `cmd/iconiforge` | Generator, SVG compatibility checks and focused tests |
| `data/collections.json` / `data/source.json` | Collection catalog and pinned Iconify source commit |
| `data/licenses` | Locked upstream license text and metadata |
| `icons/<prefix>` | Generated packs, each with its own Go module |
| `examples/go` / `examples/tsx` | Native showcase and static SVG example |
| `scripts` | Generation, module, installation and linked-payload verification |

## Code and generated packs

- Change generator code and regenerate affected packs. Do not hand-edit files under `icons/<prefix>`, including accessors, SVG assets, cache/test support, licenses or provenance.
- Keep one exported accessor and its SVG payload per icon file, with a separate zero-value cache. Avoid runtime registries or package initializers that retain an entire collection; exhaustive accessor lists belong only in tests.
- Preserve source geometry, offsets, transforms and paint data. Validate selected SVGs with the compatibility checks and `core.ParseSVG`; do not strip unsupported features to make an icon pass.
- Add focused regression tests when changing name conversion, alias transforms, SVG generation or file pruning. Keep output deterministic for a fixed source pin and format Go changes with `gofmt`.
- Update source pins and provenance through the generator. `generate` uses the current pin; `catalog` refreshes the catalog and pin; `update` refreshes them before generating. Avoid `update -all` for routine work.

See [README](README.md#generate-icons) for generation commands.

## Adding or updating a collection

1. Review its author, license and upstream terms against `data/collections.json` and the actual upstream license text. Catalog license labels alone do not establish redistribution rights.
2. Generate from the pinned source. First generation locks the upstream license; refresh an existing snapshot explicitly with `go run ./cmd/iconiforge licenses -set PREFIX`. Preserve attribution, provenance and any required `LICENSE-TERMS`.
3. For a partially compatible collection, use `audit -set PREFIX -list-compatible` and select the compatible names explicitly with `-icons` or `-icons-file`. Keep its subset scope visible in generated metadata and documentation.
4. For every new pack, add its import and a representative icon to `showcases` in `examples/go/main.go`, plus matching `require` and `replace` entries in `examples/go/go.mod`.
5. Review the complete generated diff, including accessor additions, removals and renames. Update both READMEs when collection totals or documented behavior change.

The project’s [Apache-2.0 license](LICENSE) does not replace icon-data licenses. Review source metadata, license changes and SVG compatibility when updating Iconify or NSGo, then run the relevant checks below.

## Verification

For Go code or generated-pack changes, run:

```sh
go test ./...
go vet ./...
go test -race ./cmd/iconiforge
```

Root-module tests do not cover the nested icon modules. Run additional checks according to the change:

| Change | Additional verification |
| --- | --- |
| Generated packs | `python3 scripts/verify-packs.py` for tests and vet in every pack; build the generator with `go build ./cmd/iconiforge`, then run `python3 scripts/verify-generation.py` for regeneration checks |
| Cross-collection generation or SVG compatibility | `python3 scripts/verify-collections.py` |
| Per-icon layout, caches or linker reachability | `python3 scripts/verify-treeshaking.py` |
| Verification scripts | `python3 -m unittest discover -s scripts -p 'test_*.py' -v` |
| Go example | `make example-build` and inspect the showcase with `make example` |
| TSX example or asset handling | `go test ./...`, including the SVG asset bundling tests |
| Documentation only | Check both languages, commands, relative links and anchors |

Generation and collection checks download pinned source data. Scripts write reports to the ignored `reports/` directory; CI uploads reports as artifacts. Native rendering checks cover selected samples, not every icon or identical pixels across platforms. Run `go run ./cmd/rendercheck -output /tmp/nsgo-iconify-native` from `examples/go` to capture native samples.

After pushing changes to pack contents or dependencies, run `python3 scripts/verify-installation.py --revision REVISION` to check public installation of every bundled module. The report records its proxy/checksum policy and does not establish availability under a different policy. Each nested pack needs its own `icons/PREFIX/vX.Y.Z` tag for a versioned release; a root tag alone does not version all packs.

## Issues and pull requests

For a bug report, include the Go and NSGo versions, operating system and architecture, affected collection and icon names, a minimal reproduction, and expected versus actual behavior. For generation failures, include the source pin and error output; for rendering differences, include a screenshot when useful.

Keep pull requests focused. Describe the problem, resulting behavior, tests run and any checks not completed. Call out public accessor removals or renames, source-pin changes and license changes. Follow Conventional Commits, for example `fix: preserve alias transforms` or `docs: clarify subset generation`.

Keep [README.md](README.md) and [README.zh-CN.md](README.zh-CN.md), as well as both contribution guides, consistent when updating documentation.
