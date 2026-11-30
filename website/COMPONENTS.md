# Component sources

The website keeps a small set of source components in the repository and imports the animation primitives it uses. It does not install overlapping full component libraries.

- `src/components/ui/`: local shadcn/ui-style components built with Radix UI's accessible primitives, Tailwind CSS and class-variance-authority. Dialog focus containment, keyboard navigation, dismissal, and tabs semantics are provided by Radix. The mobile collection drawer in `icon-explorer.tsx` also uses Radix Dialog for focus management and dismissal. Reference: https://ui.shadcn.com/docs/components; https://www.radix-ui.com/primitives.
- `src/components/ui/button.tsx` and `src/components/animate-ui/favorite-button.tsx`: use the actual stable Animate UI React Button primitive, `@animate-ui/react/primitives/buttons/button`. Animate UI supplies its spring press interaction and reduced-motion support. Favorite-state feedback and content transitions are implemented with Motion. Reference: https://animate-ui.com/docs/primitives/animate-ui/button.
- Additional short entrances and transitions use Motion. Grid cards use CSS hover transitions and no continuously running animation.

## Interface conventions

The explorer uses a compact persistent search bar, a single collection/navigation sidebar, and a dense virtual grid. Cards have no persistent border; hover, focus, favorite, and copy states provide feedback. Collection labels are omitted when the collection is already selected. Interface language is independent of search language and is stored locally.

Layout references are Lucide's official icon browser (https://lucide.dev/icons/) and the open-source Icônes project (https://github.com/antfu-collective/icones). These inform search and browsing interactions; they are not additional component dependencies. Icon data retains each collection's generated license and attribution independently of these UI sources.
