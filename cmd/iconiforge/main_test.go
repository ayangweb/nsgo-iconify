package main

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/nsgo-dev/nsgo/core"
)

func TestProvenanceHashesExactDownloadedBytes(t *testing.T) {
	source := []byte("{\n  \"prefix\": \"fixture\", \"extra_metadata\": true\n}\n")
	dir := t.TempDir()
	if err := writeSet("commit", "fixture", collection{}, iconSet{}, source, nil, dir, "source-url", licenseSnapshot{}, false, false); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(dir, "fixture", "upstream.json"))
	if err != nil {
		t.Fatal(err)
	}
	var meta provenance
	if err := json.Unmarshal(data, &meta); err != nil {
		t.Fatal(err)
	}
	if want := fmt.Sprintf("%x", sha256.Sum256(source)); meta.SourceSHA256 != want {
		t.Fatalf("source digest = %s, want SHA-256 of raw response %s", meta.SourceSHA256, want)
	}
}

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
	got := transformIcon(resolvedIcon{Body: body, Width: 30, Height: 10}, true, false, 1)
	if !strings.Contains(got.Body, `rotate(90 5 5) translate(30 0) scale(-1 1)`) || !strings.Contains(got.Body, body) {
		t.Fatalf("alias transforms were not encoded around the source body: %s", got.Body)
	}
	item := transformIcon(resolvedIcon{Body: body, Width: 30, Height: 10}, false, false, 1)
	if item.Width != 10 || item.Height != 30 || item.Left != 0 || item.Top != 0 {
		t.Fatalf("quarter-turn frame = (%g,%g,%g,%g), want (0,0,10,30)", item.Left, item.Top, item.Width, item.Height)
	}
}

func TestResolveIconifyDefaultsAndAliasProperties(t *testing.T) {
	var set iconSet
	if err := json.Unmarshal([]byte(`{
		"left": -2, "top": 3,
		"icons": {"base": {"body": "<path d=\"M0 0h30v10z\"/>", "width": 30, "height": 10, "rotate": 1, "hidden": true},
			"default": {"body": "<path/>"}, "zero": {"body": "<path/>", "width": 0}},
		"aliases": {"flip": {"parent": "base", "hFlip": true, "width": 40},
			"cancel": {"parent": "flip", "hFlip": true, "rotate": -1, "hidden": false, "left": 0}}
	}`), &set); err != nil {
		t.Fatal(err)
	}
	resolve := newResolver(set)
	item, err := resolve("default")
	if err != nil || item.Width != 16 || item.Height != 16 || item.Left != -2 || item.Top != 3 {
		t.Fatalf("Iconify defaults = %+v, %v", item, err)
	}
	item, err = resolve("cancel")
	if err != nil || item.Width != 40 || item.Height != 10 || item.Left != 0 || item.Top != 3 || item.Hidden || item.HFlip || item.Rotate != 0 || strings.Contains(item.Body, "transform") {
		t.Fatalf("alias chain must merge properties before transforming: %+v, %v", item, err)
	}
	if _, err := resolve("zero"); err == nil {
		t.Fatal("an explicit zero width must not fall back to the default")
	}
}

func TestAliasCyclesAndMissingParents(t *testing.T) {
	set := iconSet{Aliases: map[string]aliasData{
		"a": {Parent: "b"}, "b": {Parent: "a"}, "missing": {Parent: "unknown"},
	}}
	for _, name := range []string{"a", "missing"} {
		if _, err := newResolver(set)(name); err == nil {
			t.Errorf("%s: expected an alias resolution error", name)
		}
	}
}

func TestTransformMatchesIconifyOffsetFrames(t *testing.T) {
	for _, tc := range []struct {
		name      string
		h, v      bool
		r         int
		frame     string
		transform string
	}{
		{"quarter", false, false, 1, "3 -2 10 30", "rotate(90 8 8)"},
		{"negative", false, false, -1, "3 -2 10 30", "rotate(-90 13 13)"},
		{"horizontal", true, false, 0, "0 0 30 10", "translate(28 -3) scale(-1 1)"},
		{"vertical", false, true, 0, "0 0 30 10", "translate(2 13) scale(1 -1)"},
		{"both", true, true, 0, "-2 3 30 10", "rotate(180 13 8)"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			item := transformIcon(resolvedIcon{Width: 30, Height: 10, Left: -2, Top: 3,
				Body: `<defs><path id="p" d="M0 0h1"/></defs><use href="#p"/>`}, tc.h, tc.v, tc.r)
			svg := makeSVG(item)
			if !strings.Contains(svg, `viewBox="`+tc.frame+`"`) || !strings.Contains(svg, `transform="`+tc.transform+`"`) || !strings.Contains(svg, `</defs><g`) {
				t.Fatalf("unexpected transformed SVG: %s", svg)
			}
			if _, err := core.ParseSVG([]byte(svg)); err != nil {
				t.Fatal(err)
			}
		})
	}
}

func TestReadLimitedRejectsOversizedResponse(t *testing.T) {
	data, err := readLimited(strings.NewReader("12345"), 5)
	if err != nil {
		t.Fatalf("exact limit rejected: %v", err)
	}
	if string(data) != "12345" {
		t.Fatalf("data = %q", data)
	}
	if _, err := readLimited(strings.NewReader("123456"), 5); err == nil {
		t.Fatal("oversized response accepted")
	}
	if _, err := readLimited(strings.NewReader("123456"), 100); err != nil {
		t.Fatalf("small response rejected: %v", err)
	}
}

func BenchmarkIdentifier(b *testing.B) {
	for b.Loop() {
		if _, err := identifier("arrow-down-left-24"); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkTransformIcon(b *testing.B) {
	icon := resolvedIcon{Width: 24, Height: 16, Body: `<defs><path id="p" d="M0 0h24v16z"/></defs><use href="#p"/>`}
	for b.Loop() {
		transformIcon(icon, true, false, 1)
	}
}

func TestDeepAliasChainsHaveBoundedErrorsAndRecover(t *testing.T) {
	set := iconSet{Aliases: make(map[string]aliasData)}
	const depth = 2000
	for i := range depth {
		set.Aliases[fmt.Sprintf("alias-%d", i)] = aliasData{Parent: fmt.Sprintf("alias-%d", i+1)}
	}
	resolve := newResolver(set)
	for _, name := range []string{"alias-0", "alias-1"} {
		_, err := resolve(name)
		if err == nil || !strings.Contains(err.Error(), `unknown icon "alias-2000"`) {
			t.Fatalf("missing parent was not reported: %v", err)
		}
		if len(err.Error()) > 512 {
			t.Fatalf("alias failure expanded to %d bytes", len(err.Error()))
		}
	}
	// Resolvers cache results for one immutable source snapshot. Refresh after
	// changing that source, and ensure failures do not leak between snapshots.
	set.Aliases["alias-2000"] = aliasData{Parent: "alias-1000"}
	resolve = newResolver(set)
	if _, err := resolve("alias-0"); err == nil || !strings.Contains(err.Error(), "cycle") {
		t.Fatalf("cycle was not reported: %v", err)
	}
	set.Icons = map[string]iconData{"base": {Body: "<path/>"}}
	set.Aliases["alias-2000"] = aliasData{Parent: "base"}
	// newResolver takes the source by value; create a fresh resolver after adding
	// the canonical map, and exercise a chain far beyond ordinary source depth.
	resolve = newResolver(set)
	if icon, err := resolve("alias-0"); err != nil || icon.Body != "<path/>" || icon.Width != 16 {
		t.Fatalf("valid deep chain failed: %+v, %v", icon, err)
	}
}

func TestAliasFailureCachePreservesCallerAndValidBranches(t *testing.T) {
	zero, width := 0.0, 24.0
	set := iconSet{
		Icons: map[string]iconData{"base": {Body: "<path/>", iconProperties: iconProperties{Width: &zero}}},
		Aliases: map[string]aliasData{
			"missing": {Parent: "unknown"}, "branch": {Parent: "missing"},
			"cycle-a": {Parent: "cycle-b"}, "cycle-b": {Parent: "cycle-a"},
			"valid": {Parent: "base", iconProperties: iconProperties{Width: &width}},
		},
	}
	resolve := newResolver(set)
	for range 2 {
		for _, name := range []string{"missing", "branch", "cycle-a", "cycle-b"} {
			_, err := resolve(name)
			if err == nil || !strings.HasPrefix(err.Error(), fmt.Sprintf("resolving %q:", name)) || len(err.Error()) > 256 {
				t.Fatalf("failure for %s lost its caller or grew: %v", name, err)
			}
		}
	}
	// Invalid dimensions are not structural failures: a child can override them.
	if _, err := resolve("base"); err == nil {
		t.Fatal("zero-width base was accepted")
	}
	if item, err := resolve("valid"); err != nil || item.Width != 24 {
		t.Fatalf("valid override was poisoned by another resolution: %+v, %v", item, err)
	}
}

func BenchmarkResolveInvalidAliasCollection(b *testing.B) {
	for _, cycle := range []bool{false, true} {
		b.Run(fmt.Sprintf("cycle=%t", cycle), func(b *testing.B) {
			const count = 2000
			set := iconSet{Aliases: make(map[string]aliasData, count)}
			names := make([]string, count)
			for i := range count {
				names[i] = fmt.Sprintf("alias-%d", i)
				set.Aliases[names[i]] = aliasData{Parent: fmt.Sprintf("alias-%d", i+1)}
			}
			if cycle {
				set.Aliases[names[count-1]] = aliasData{Parent: names[0]}
			}
			b.ResetTimer()
			for b.Loop() {
				resolve := newResolver(set)
				for _, name := range names {
					if _, err := resolve(name); err == nil {
						b.Fatalf("invalid alias %q was accepted", name)
					}
				}
			}
		})
	}
}
