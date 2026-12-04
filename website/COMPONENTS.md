# Component sources

The website uses shadcn/ui as its component foundation. `components.json` selects the official `radix-luma` registry style. All installed components use Luma, including their variants, sizes, radii, surfaces and focus states. Source components live in `src/components/ui/`; Radix UI provides the underlying interaction and accessibility behavior. Standard component animations come from `shadcn/tailwind.css` and `tw-animate-css`; Motion adds short application feedback.

| Interface                          | Shared components                  |
| ---------------------------------- | ---------------------------------- |
| Actions and links                  | Button; `asChild` for links        |
| Search and shortcuts               | Input Group, Input, Kbd            |
| Language and theme menus | Dropdown Menu, Button, Tooltip     |
| Settings and copy format | Select, Toggle Group               |
| Mobile collection navigation       | Sheet                              |
| Icon details and format panels     | Dialog, Tabs, Tabs Content         |
| Preview settings                   | Slider, Toggle Group               |
| Code and installation commands     | Code Block, Code Block Copy Button |
| Hints and notifications            | Tooltip, Alert, Sonner             |
| Loading and empty results          | Shared top progress bar, Empty     |

Foreground navigation and data loading share the top progress bar through `useLoadingProgress`. Collection switches show progress immediately, including cache hits; other brief tasks use a short display delay. Keep the previous complete collection visible until the next index and visible SVGs are ready, then commit its title, count and icons together. Background index warming and SVG prefetching do not start the bar.

Code Block uses the official `useHighlightedCode` hook and Shiki for language-aware Go, TSX and SVG highlighting. The highlighter loads only Go, TSX, XML and shell grammars as needed. Code longer than 100,000 characters stays selectable as plain text to avoid excessive token rendering. Raw code, copied SVG and downloaded SVG remain independent of preview size and color settings.

Keep local changes to registry components small when updating them: Code Block Copy Button adds localized labels and success/error callbacks, and Slider forwards its accessible name to the thumb. Failed clipboard writes must report an error without displaying success. Import `cn` directly from the standalone `cn` dependency; do not add a local wrapper or re-export. No separate `clsx` or `tailwind-merge` dependency is needed.

Component sources: [shadcn/ui documentation](https://ui.shadcn.com/docs/components), [official Luma registry](https://ui.shadcn.com/r/styles/radix-luma/), and [Radix Primitives](https://www.radix-ui.com/primitives). shadcn/ui source is distributed under its [MIT license](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md).

Interface icons use the installed Lucide library. The repository link uses the existing `simple-icons:github` brand SVG from `icons/simple-icons/github.go`, read through the same validated accessor parser during static page generation. Its geometry and CC0-1.0 provenance remain in the original pack; no duplicate SVG path or extra icon dependency is maintained.

## Component conventions

- Reuse installed shadcn/ui components first. Add a component from the official registry when the site needs an existing capability. Keep Radix imports inside the shared UI components so application code uses one API.
- Use `radix-luma` for every new or updated shadcn/ui component. Do not copy components or visual variants from other registry styles. Keep the site's shared color tokens and application layout separate from the registry style; use component size and variant props instead of overriding control shapes or surfaces.
- Keep static `className` values as plain strings. Use `cn(...)` for conditional class composition instead of template strings. ESLint disallows template strings inside `className` across `src/`.
- Compose existing components directly. Add a wrapper only when it removes repeated application behavior; avoid a parallel set of button, menu, dialog, tooltip or code-preview implementations.
- Keep component variants, focus indicators and disabled states in `src/components/ui/`. Application classes should primarily handle layout and domain-specific presentation, such as SVG size and color swatches.
- Use Dropdown Menu radio groups for language and theme icon buttons, Tabs with matching Tabs Content for panels, Select for other settings, and a single-selection Toggle Group for persistent format and color choices. Preserve their keyboard navigation and accessible labels.
- Use Dialog and Sheet for focus containment, Escape dismissal and focus return. Controlled dialogs opened from virtualized cards must still restore focus to the opening control when it remains mounted.
- Use Tooltip for contextual hints and keep an accessible name on icon-only controls. Place a shared Tooltip Provider at the application boundary.
- Restrict Motion to transitions and interaction feedback. Honor reduced-motion preferences; leave focus management, selection, dismissal and clipboard behavior to the shared components.

## Interface conventions

The explorer uses a compact persistent search bar, a fixed collection/navigation sidebar, and a dense virtual grid. The sidebar always keeps the complete manifest order, count, and scroll position. A nonempty query temporarily shows global results on the right, using the existing Tabs for icons and collections in the same toolbar space. Switching result types keeps the query; clearing or Escape restores the prior collection or favorites context. Navigation or a collection result ends search and opens the target. Cards have no persistent border; hover, focus, favorite, and copy states provide feedback. Collection labels are omitted during single-collection browsing and shown for global results. Interface language is independent of search language and is stored locally. The collection list and the icon grid each are a full-bleed scroll container: their content gutter is padding on the scroller itself (`--sidebar-gutter`, `--content-gutter`), so padding never moves the scrollbar, which keeps only a small intentional inset (`--scrollbar-inset`) from the column edge.

Layout references are [Lucide's official icon browser](https://lucide.dev/icons/) and the open-source [Icônes project](https://github.com/antfu-collective/icones). These inform search and browsing interactions; they are not additional component dependencies. Icon data retains each collection's generated license and attribution independently of these UI sources.
