# Native SVG rendering samples

The `examples/go/cmd/rendercheck` app opens a real NSGo window, captures its
native surface with `core.Scope.Capture`, checks basic drawing evidence, and
saves the PNG plus measured icon frames. It uses the example's pinned NSGo
dependency and records the actual module/toolchain version and target platform.
This is separate from headless parsing and Go compilation.

```sh
cd examples/go
# Keep the window open for manual inspection:
go run ./cmd/rendercheck
# Or capture, validate basic pixels, and exit:
go run ./cmd/rendercheck -output /tmp/nsgo-iconify-native
```

CI runs the same app on macOS, Windows and Linux, with GTK/Cairo under Xvfb on
Linux. Each platform uploads a `native-rendering-PLATFORM` artifact containing
PNG/JSON evidence. A 45-second watchdog fails a stalled native capture. The PNG
is retained even when a pixel assertion fails.

## Sample matrix and attribution

| Case | Actual source | Check |
| --- | --- | --- |
| Monochrome | `lucide:search` | Stroke shape is visible on white. |
| Inherited `currentColor` | `lucide:search`, colored only on the parent view | Pink drawing inherits the parent color; the pixel check requires red-dominant pixels. |
| Multicolor | `noto:grinning-face` | Source face, eyes, mouth and highlight colors remain distinct. |
| Gradients | `logos:firefox` | Linear/radial gradient artwork remains visible and blended. |
| Clip paths and offset viewBox | `logos:marko-icon` | Colored bands stay inside the mark; the offset frame is preserved. |
| Opacity | `struq:adjust` | Half-opacity knobs remain lighter than the full-opacity rails. |
| Non-square and SVG `use` transforms | `flag:cn-4x3` | Four-to-three flag proportions and star placements remain intact. |
| Alias source fixture | Original 30×10 blue rectangle with an orange marker | Pixel bounds retain the source 3:1 ratio. |
| Alias flip/rotation fixture | Same drawing wrapped in the exact flip/quarter-turn transform asserted by the generator regression | Bounds become 1:3 and the marker moves to the lower right. This is an explicitly controlled fixture, not an additional bundled collection. |

The screenshot contains third-party icon artwork under the same terms as its
source packs. Attribution and full license text are preserved in
[`lucide`](../icons/lucide/ATTRIBUTION.md),
[`noto`](../icons/noto/ATTRIBUTION.md),
[`logos`](../icons/logos/ATTRIBUTION.md),
[`struq`](../icons/struq/ATTRIBUTION.md) and
[`flag`](../icons/flag/ATTRIBUTION.md). The two geometry fixtures are original
project test drawings. The library license does not replace artwork terms.

## Recorded review

On 2026-11-29 the macOS arm64 capture was inspected visually: all nine cases are
visible, labels fit, inherited tint works, the flag keeps its proportions, the
Marko clip bands stay inside its shape, Firefox shows blended color transitions,
the opacity sample shows lighter knobs, and the controlled transform moves the
orange marker from the upper left to the lower right.

- [macOS screenshot](native-rendering/darwin-arm64.png)
- [macOS measurements](native-rendering/darwin-arm64.json)

Linux and Windows use the same matrix in CI. Their artifacts must be reviewed
before claiming those platforms' visual results; build/test success alone is
insufficient. Cross-platform screenshot review is recorded here after the native
CI runs finish.

## Interpretation limits

The automated checks require a mounted, unclipped icon box and nonempty drawing
for every case, inherited tint for the color sample, and the expected ratios for
the flag and alias fixtures. They do not test all pixels, all icons or every SVG
feature. Gradients, clipping, opacity and marker placement also require visual
inspection. Backend antialiasing, font metrics, color management, gradient
fallbacks and group-opacity overlap may differ. Do not use the screenshots as a
promise of identical pixels or broaden the generator's accepted SVG features
merely because these nine samples pass.
