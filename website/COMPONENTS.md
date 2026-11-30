# Component sources

The website keeps a small set of source components in the repository and imports the animation primitives it uses. It does not install overlapping full component libraries.

- `src/components/ui/`: local shadcn/ui-style components built with Radix UI's accessible primitives, Tailwind CSS and class-variance-authority. Dialog focus containment, keyboard navigation, dismissal, and tabs semantics are provided by Radix. Reference: https://ui.shadcn.com/docs/components; https://www.radix-ui.com/primitives.
- `src/components/ui/button.tsx` and `src/components/animate-ui/favorite-button.tsx`: use the actual stable Animate UI React Button primitive, `@animate-ui/react/primitives/buttons/button`. Animate UI supplies its spring press interaction and reduced-motion support. Favorite-state feedback and content transitions are implemented with Motion. Reference: https://animate-ui.com/docs/primitives/animate-ui/button.
- `src/components/magicui/number-ticker.tsx`: adapted from the Magic UI Number Ticker registry component, with reduced-motion support and an accessible final count. Reference: https://magicui.design/docs/components/number-ticker; source: https://magicui.design/r/number-ticker.json.
- Additional short entrances and transitions use Motion. Grid cards use CSS hover transitions and no continuously running animation.

## Magic UI license

MIT License

Copyright (c) Magic UI

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
