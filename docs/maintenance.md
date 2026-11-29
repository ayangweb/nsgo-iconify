# Maintenance and release verification

## Cadence

Every push and pull request runs generator tests, race checks, tests and vet for
every bundled pack, Staticcheck and test-inclusive govulncheck for the root and
native example modules, independent regeneration, the complete pinned catalog audit,
the Go example and linked-payload checks. Linux, macOS and Windows each run the
pack and build checks; the network generation/audit job runs on Linux.

The **Review upstream updates** workflow runs on the first day of every month
at 03:00 UTC (11:00 Asia/Shanghai), and can be run manually. It uploads a comparison
of the current Iconify source/catalog and NSGo version against the repository
pins. A successful workflow means the comparison succeeded, not that upstream
changes were accepted. It has read-only repository permissions and creates no
commits, pull requests, issues, license snapshots or generated packs.

Review the report monthly, and run an extra review for a relevant SVG/parser fix,
license correction or dependency security advisory. A metadata comparison cannot
detect every changed SVG body or changed license text. The full review below
remains necessary even when the catalog comparison is empty.

## Source or dependency update

1. Start from a clean branch and record the current source pin and passing CI.
   Run `python3 scripts/check-upstream.py` to record the candidate revisions.
2. For an Iconify update, run `go run ./cmd/iconiforge catalog` on the review
   branch. Inspect all metadata changes before generation, especially license,
   author, removed prefixes and version changes. Recheck excluded collections
   against [license-review.md](license-review.md); a catalog label does not
   override the actual upstream license.
3. For an NSGo update, read its versioned SVG support documentation and parser
   implementation, update the dependency deliberately, and adjust source
   compatibility checks only with focused regression fixtures. Keep every pack
   and the example's NSGo requirement consistent with the reviewed version.
4. Refresh a license only with `licenses -set PREFIX [-url URL]`. Preserve the
   upstream copyright and terms; inspect the exact immutable source and scope.
   Do not replace an icon license with the library's license or a generic MIT
   text. Review changed hashes even when the SPDX label stays the same.
5. Run `audit -all` into a temporary report, inspect changed rejected names and
   reasons, and obtain explicit compatible-name lists for subsets. Regenerate
   only the intended collections. Never use routine `update -all` to bypass
   license exclusions. Review the full generated diff for public accessor
   additions, removals and renames, provenance, module files and license notices.
6. Keep the Go showcase import, representative accessor and require/replace
   entries synchronized for every added module. Tidy new module sums before
   checking them with read-only module mode.
7. Run the commands below and inspect the native rendering samples. Commit and
   push each reviewed module separately; a failed check must be fixed before
   continuing with another module.

```sh
python3 -m unittest discover -s scripts -p 'test_*.py' -v
go test ./...
go vet ./...
go test -race ./cmd/iconiforge
go run honnef.co/go/tools/cmd/staticcheck@v0.8.2 ./...
go run golang.org/x/vuln/cmd/govulncheck@v1.10.0 -test ./...
(cd examples/go && go run honnef.co/go/tools/cmd/staticcheck@v0.8.2 ./...)
(cd examples/go && go run golang.org/x/vuln/cmd/govulncheck@v1.10.0 -test ./...)
python3 scripts/verify-packs.py
go build -o /tmp/iconiforge ./cmd/iconiforge
ICONIFORGE=/tmp/iconiforge python3 scripts/verify-generation.py
python3 scripts/verify-collections.py
python3 scripts/verify-treeshaking.py
make example-build
go run ./cmd/iconiforge audit -all > /tmp/compatibility-audit-results.json
```

## Public installation and releases

After pushing the implementation revision, run
`python3 scripts/verify-installation.py --revision REVISION` for **all** bundled
modules. It uses an independent consumer, `GOWORK=off`, no local replacement,
public `go get`, and one accessor per module. Commit the resulting installation
report separately, so its recorded implementation commit is already public.
Installation uses batches of 16 modules and prints each completed batch, with
a 1,800-second timeout per batch. Use `--batch-size` or `--timeout` for a slower
network; no single total timeout covers all modules. A failed run can be retried
at the same revision using Go's completed download cache. A report is written
only after the complete consumer and all module checks succeed.
Transient network failures retry the same batch up to three times, with a
60-second pause for proxy/checksum-service error caches; `--attempts` changes
that bound. Unknown revisions and checksum mismatches fail immediately. Retries
keep the configured checksum verification enabled.
The installation report records the effective Go proxy and checksum settings.
When a public service outage requires `GOPROXY=direct` and a project-scoped
`GONOSUMDB`, record that qualification with the result: it checks installation
from the public Git source, but does not prove default proxy/checksum-service
availability. Keep third-party dependency verification enabled.
Confirm the report's module count matches the manifests, compare the current
repository archive to Go's 500 MiB direct-download limit, and wait for every
platform job on the final pushed revision. A report does not prove later commits
unless their relevant generated pack content is unchanged.

Pseudo-versions from a pushed revision are supported. No release tag is implied
by a passing install check. If a versioned release is prepared, every pack is a
nested module and needs its own `icons/PREFIX/vX.Y.Z` tag to publish that version;
a root `vX.Y.Z` tag alone does not version all packs. Check the documented
import and the exact tagged revision through the public install verifier before
announcing a release.

## Upstream-dependent follow-up

The rejected SVG entries remain excluded until NSGo supports their source
features and a new complete audit passes. Collections with unresolved,
conflicting or excluded licenses remain unbundled until the exact source scope
has suitable documented terms. These conditions do not justify stripping SVG
features, substituting licenses or claiming complete/native visual coverage.
