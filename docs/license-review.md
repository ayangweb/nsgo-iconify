# Distribution decisions at the pinned source

Reviewed on 2026-11-29 against Iconify source
`2f52b4c291f69e6a5de6515a6188f1a5f63ff576`. This records this repository's
distribution policy and source evidence; it is not a legal opinion about every
possible use. Parser compatibility and a catalog SPDX value do not establish
permission to redistribute a drawing. No excluded collection received a generic
replacement license or a misleading verified license lock.

## Resolved compatible subsets

| Collection | Evidence and distribution decision |
| --- | --- |
| Flat Color Icons | Icons8's locked upstream `LICENSE.md` explicitly offers MIT or Good Boy License. Preserve the full dual-license text and distribute the 324 compatible entries under MIT. |
| IconOven | The official versioned `@iconoven/svg@1.0.1` package contains the 18,236 source SVGs and distinguishes the MIT Stroke set from paid styles and separately licensed brand logos. Preserve its exact notices and distribute the 8,577 compatible Stroke entries. |
| Teenyicons | The catalog's GitHub `master/LICENSE` URL returns 404, but the official `teenyicons@0.4.1` npm distribution includes 1,200 SVGs and the complete MIT license, with Anja van Staden's copyright. The package version matches the catalog. Preserve the versioned [license](https://cdn.jsdelivr.net/npm/teenyicons@0.4.1/LICENSE) and distribute the 1,198 compatible entries. |
| Struq Icons | The official `@struq/icons@1.2.1` distribution contains MIT text with Roy Heilbron's copyright and `dist/iconify.json` with the same 347 names and 24×24 grid as the pinned source, including `-draw` animation variants. Iconify optimizes the SVG bodies; they are not claimed to be byte-identical. Versions 1.0.0 and `@deckdot/struq-icons@1.0.0` contain only 182 entries and are insufficient evidence for the later animation set. Preserve the [1.2.1 license](https://cdn.jsdelivr.net/npm/@struq/icons@1.2.1/LICENSE) and distribute the 207 compatible entries. |

For each shipped pack, `data/licenses/PREFIX.json` records the actual license
URL and SHA-256, and the generated `upstream.json` records the icon-data source
and digest separately. The original notices ship with each nested module.

## Excluded by distribution policy

| Prefixes | Decision and condition for reconsideration |
| --- | --- |
| `icomoon-free`, `wordpress`, `dashicons`, `gridicons`, `et`, `gala` | The pinned catalog identifies GPL licenses. Keep them out of this general-purpose library's default redistribution until their individual license obligations and intended packaging are reviewed. GPL does not automatically mean that every independent consumer is covered; the scope depends on the work and distribution. No blanket legal conclusion is used as a substitute for that review. |
| `cbi`, `ps` | The catalog identifies CC BY-NC-SA 4.0 and CC BY-NC 4.0 respectively. The library's default packs are intended to remain usable in commercial applications, so these collections remain excluded. A separate non-commercial distribution would require its own explicit scope and notices. |
| `gg` | The catalog reports MIT/2.1.4, but [upstream terms](https://github.com/astrit/css.gg/blob/ad0428df5491082b29a81d64dbdc59b9602cc059/LICENSE.md) restrict commercial use and derivative works from 2.1.2 onward. Keep it excluded until the exact pinned icon data has a verified applicable grant. |

## Conflicting or insufficient source evidence

| Prefix | Evidence checked | Decision |
| --- | --- | --- |
| `wpf` | [Icons8 WPF-UI-Framework LICENSE.md](https://github.com/icons8/WPF-UI-Framework/blob/ced6038f576ffc23e9ae149198d5248397c09ea1/LICENSE.md) licenses the icon pack under Good Boy License, including its nonstandard prohibitions; it does not offer the MIT alternative found in the separate Flat Color Icons repository. | Catalog MIT is insufficient. Keep excluded until an applicable MIT grant or a separately reviewed distribution under the actual terms is available. |
| `unjs` | The pinned catalog reports Apache-2.0 without a license URL. The official [website license](https://github.com/unjs/website/blob/fe51311e828fe1a2ce6ecc8ebffa72f7190d44f8/LICENSE) is CC BY-NC-SA 4.0, while its [design kit](https://github.com/unjs/website/blob/fe51311e828fe1a2ce6ecc8ebffa72f7190d44f8/content/design-kit.md#package-logos) says many package logos derive from Noto. The website contains the package logo assets; Apache licensing of a package's code does not establish the artwork's terms. | Keep the 50 parser-compatible entries unbundled until exact artwork provenance and applicable grants are established. Do not stamp the website artwork with the catalog's Apache label. |
| `foundation` | The [catalog-linked repository](https://github.com/zurb/foundation-icon-fonts/tree/afed003521ff971bc614de68bba2676e16ce39f4) and its README contain the font/SVG distribution but no complete license text. The npm `foundation-icon-fonts@0.1.1` metadata is not a grant for the catalog's 3.0.0 source. | Keep excluded until the relevant upstream copyright notice and full license can be locked. |
| `weui` | The [official repository](https://github.com/weui/weui-icon/tree/c9dc64ea1a9c4ba87c018bed214eb8731e6e2e04) and the official `weui-icon@1.0.2` tarball contain no license file. The package declares MIT in metadata. | Do not invent a copyright notice or borrow one from a different WeUI project; retain exclusion pending complete applicable text. |
| `raphael` | The catalog links the [Raphaël JavaScript drawing library](https://github.com/DmitryBaranovskiy/raphael/tree/b5fdbdc9850827eb49622cd0bc81b26025f8128a), whose MIT license covers its code. That is insufficient by itself to establish the origin and notices for the separate 266-icon collection. | Retain exclusion pending a license tied to these icon assets. |
| `marketeq` | The pinned collection supplies an author name and MIT label but no upstream project, license URL or copyright text. | Retain exclusion pending an identifiable rights holder's applicable license text. |
| `il` | The hidden Icalicons 0.0.1 entry names Icalia Labs but supplies no upstream URL or license text; the expected `IcaliaLabs/icalicons` repository was unavailable. | Retain exclusion pending an authoritative source tied to the 84-icon set. |

These are completed decisions to **withhold** the recorded sources, not claims
that no suitable license can ever exist. Revisit them during a source update or
when upstream provides concrete new evidence. Do not block supported packs on
these excluded collections, and do not remove them from the audit report.
