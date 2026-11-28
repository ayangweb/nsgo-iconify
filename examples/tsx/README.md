# TSX static SVG example

`App.tsx` imports one local SVG as an NSGo `ImageAsset`. In a TSX app, generated SVG files must live inside the app source tree; use `iconiforge generate -set lucide -out examples/tsx/assets/icons` or copy only the needed file(s) there. The Go package remains available independently for `core.Icon` users.
