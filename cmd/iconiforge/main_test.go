package main

import (
	"strings"
	"testing"

	"github.com/nsgo-dev/nsgo/core"
)

func TestIdentifierKeepsNumericNamesDistinct(t *testing.T) {
	cases := map[string]string{
		"search":           "Search",
		"arrow-left-right": "ArrowLeftRight",
		"arrow-down-0-1":   "ArrowDown_0_1",
		"arrow-down-01":    "ArrowDown_01",
		"2d-box":           "Icon__2dBox",
		"icon-2d-box":      "Icon_2dBox",
	}
	seen := map[string]string{}
	for name, want := range cases {
		got, err := identifier(name)
		if err != nil {
			t.Fatalf("identifier(%q): %v", name, err)
		}
		if got != want {
			t.Errorf("identifier(%q) = %q, want %q", name, got, want)
		}
		if previous := seen[got]; previous != "" {
			t.Errorf("%q and %q both become %q", previous, name, got)
		}
		seen[got] = name
	}
}

func TestBuildSVGPreservesDimensionsAndCurrentColor(t *testing.T) {
	got := makeSVG(resolvedIcon{Body: `<path fill="currentColor" d="M0 0h24v24z"/>`, Width: 24, Height: 16, Left: -2, Top: 3})
	if !strings.Contains(got, `viewBox="-2 3 24 16"`) || !strings.Contains(got, `fill="currentColor"`) {
		t.Fatalf("SVG wrapper lost source geometry or paint: %s", got)
	}
	if _, err := core.ParseSVG([]byte(got)); err != nil {
		t.Fatalf("NSGo cannot parse generated SVG: %v", err)
	}
}

func TestAliasTransformKeepsBodyAndChangesOrientation(t *testing.T) {
	body := `<path d="M0 0h30v10z"/>`
	got := applyTransform(body, 0, 0, 30, 10, true, false, 1)
	if !strings.Contains(got, `rotate(90)`) || !strings.Contains(got, `scale(-1 1)`) || !strings.Contains(got, body) {
		t.Fatalf("alias transforms were not encoded around the source body: %s", got)
	}
	item := transformIcon(resolvedIcon{Body: body, Width: 30, Height: 10}, false, false, 1)
	if item.Width != 10 || item.Height != 30 || item.Left != 10 || item.Top != -10 {
		t.Fatalf("quarter-turn frame = (%g,%g,%g,%g), want (10,-10,10,30)", item.Left, item.Top, item.Width, item.Height)
	}
}
