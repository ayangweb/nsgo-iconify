// Command iconiforge generates per-icon Go accessors from Iconify's official
// icon-sets JSON data. It intentionally has no runtime registry.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"go/format"
	"go/token"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/nsgo-dev/nsgo/core"
)

const (
	repository = "https://github.com/iconify/icon-sets"
	rawBase    = "https://raw.githubusercontent.com/iconify/icon-sets"
)

type collection struct {
	Name     string   `json:"name"`
	Total    int      `json:"total"`
	Version  string   `json:"version,omitempty"`
	Author   author   `json:"author"`
	License  license  `json:"license"`
	Height   float64  `json:"height,omitempty"`
	Category string   `json:"category,omitempty"`
	Tags     []string `json:"tags,omitempty"`
	Palette  bool     `json:"palette,omitempty"`
}

type author struct {
	Name string `json:"name"`
	URL  string `json:"url,omitempty"`
}

type license struct {
	Title string `json:"title"`
	SPDX  string `json:"spdx"`
	URL   string `json:"url"`
}

type sourcePin struct {
	Repository     string `json:"repository"`
	Commit         string `json:"commit"`
	CollectionsURL string `json:"collections_url"`
}

type iconSet struct {
	Prefix       string               `json:"prefix"`
	Info         collection           `json:"info"`
	LastModified int64                `json:"lastModified"`
	Width        float64              `json:"width"`
	Height       float64              `json:"height"`
	Icons        map[string]iconData  `json:"icons"`
	Aliases      map[string]aliasData `json:"aliases"`
}

type iconData struct {
	Body   string  `json:"body"`
	Width  float64 `json:"width,omitempty"`
	Height float64 `json:"height,omitempty"`
	Left   float64 `json:"left,omitempty"`
	Top    float64 `json:"top,omitempty"`
	HFlip  bool    `json:"hFlip,omitempty"`
	VFlip  bool    `json:"vFlip,omitempty"`
	Rotate int     `json:"rotate,omitempty"`
	Hidden bool    `json:"hidden,omitempty"`
}

type aliasData struct {
	Parent string   `json:"parent"`
	Width  *float64 `json:"width,omitempty"`
	Height *float64 `json:"height,omitempty"`
	Left   *float64 `json:"left,omitempty"`
	Top    *float64 `json:"top,omitempty"`
	HFlip  bool     `json:"hFlip,omitempty"`
	VFlip  bool     `json:"vFlip,omitempty"`
	Rotate int      `json:"rotate,omitempty"`
}

type resolvedIcon struct {
	Body   string
	Width  float64
	Height float64
	Left   float64
	Top    float64
	Hidden bool
}

type provenance struct {
	Repository     string   `json:"repository"`
	SourceURL      string   `json:"source_url"`
	Commit         string   `json:"commit"`
	SourceSHA256   string   `json:"source_sha256"`
	Prefix         string   `json:"prefix"`
	Name           string   `json:"name"`
	Version        string   `json:"version,omitempty"`
	CanonicalCount int      `json:"canonical_icon_count"`
	AliasCount     int      `json:"alias_count"`
	HiddenCount    int      `json:"hidden_icon_count"`
	GeneratedCount int      `json:"generated_icon_count"`
	GeneratedFiles []string `json:"generated_files"`
	Author         author   `json:"author"`
	License        license  `json:"license"`
	Height         float64  `json:"height,omitempty"`
	Category       string   `json:"category,omitempty"`
	Tags           []string `json:"tags,omitempty"`
	Palette        bool     `json:"palette"`
}

func main() {
	if len(os.Args) < 2 {
		usage()
	}
	var err error
	switch os.Args[1] {
	case "catalog":
		err = catalog(os.Args[2:])
	case "generate":
		err = generate(os.Args[2:], false)
	case "update":
		err = generate(os.Args[2:], true)
	default:
		usage()
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "iconiforge:", err)
		os.Exit(1)
	}
}

func usage() {
	fmt.Fprintln(os.Stderr, `Usage:
  iconiforge catalog [-data data] [-commit SHA]
  iconiforge generate -set PREFIX[,PREFIX...] [-icons name[,name...]] [-out icons] [-data data]
  iconiforge update -set PREFIX[,PREFIX...] [-icons name[,name...]] [-out icons] [-data data]
  iconiforge update -all [-out icons] [-data data]

"generate" uses the pinned commit in data/source.json. "update" refreshes the official
Iconify collections catalog and regenerates the selected set(s) from its new commit.
Use -icons to generate a named subset; otherwise every canonical icon and alias in each
selected set is generated.`)
	os.Exit(2)
}

func catalog(args []string) error {
	fs := flag.NewFlagSet("catalog", flag.ContinueOnError)
	dataDir := fs.String("data", "data", "catalog and source pin directory")
	commit := fs.String("commit", "", "optional exact icon-sets Git commit SHA")
	if err := fs.Parse(args); err != nil {
		return err
	}
	pin := *commit
	if pin == "" {
		var err error
		pin, err = latestCommit(context.Background())
		if err != nil {
			return err
		}
	}
	return writeCatalog(*dataDir, pin)
}

func generate(args []string, update bool) error {
	name := "generate"
	if update {
		name = "update"
	}
	fs := flag.NewFlagSet(name, flag.ContinueOnError)
	setsFlag := fs.String("set", "", "Iconify prefixes, comma-separated")
	iconsFlag := fs.String("icons", "", "icon names, comma-separated (default: all in selected set)")
	outDir := fs.String("out", "icons", "output directory")
	dataDir := fs.String("data", "data", "catalog and source pin directory")
	all := fs.Bool("all", false, "generate every collection in the official catalog")
	check := fs.Bool("check", false, "verify generated files without writing (generate only)")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if fs.NArg() != 0 {
		return fmt.Errorf("unexpected arguments: %s", strings.Join(fs.Args(), " "))
	}
	if update && *check {
		return errors.New("-check applies to generate; run update first, then check the pinned result")
	}

	pin, collections, err := loadCatalog(*dataDir)
	if err != nil {
		return err
	}
	if update {
		pin, err = latestCommit(context.Background())
		if err != nil {
			return err
		}
		if err := writeCatalog(*dataDir, pin); err != nil {
			return err
		}
		_, collections, err = loadCatalog(*dataDir)
		if err != nil {
			return err
		}
	}

	var prefixes []string
	if *all {
		if !update {
			return errors.New("-all is supported only with update")
		}
		for prefix := range collections {
			prefixes = append(prefixes, prefix)
		}
	} else {
		prefixes = split(*setsFlag)
		if len(prefixes) == 0 {
			return errors.New("provide -set or use update -all")
		}
	}
	sort.Strings(prefixes)
	requestedIcons := split(*iconsFlag)
	if len(prefixes) > 1 && len(requestedIcons) > 0 {
		return errors.New("-icons applies to one set at a time")
	}
	for _, prefix := range prefixes {
		info, ok := collections[prefix]
		if !ok {
			return fmt.Errorf("unknown Iconify prefix %q; see data/collections.json", prefix)
		}
		if *check {
			err = checkSet(context.Background(), pin, prefix, info, requestedIcons, *outDir)
		} else {
			err = generateSet(context.Background(), pin, prefix, info, requestedIcons, *outDir)
		}
		if err != nil {
			return fmt.Errorf("%s: %w", prefix, err)
		}
	}
	return nil
}

func checkSet(ctx context.Context, commit, prefix string, info collection, names []string, outDir string) error {
	tmp, err := os.MkdirTemp("", "iconiforge-check-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(tmp)
	if err := generateSet(ctx, commit, prefix, info, names, tmp); err != nil {
		return err
	}
	expectedRoot := filepath.Join(tmp, prefix)
	actualRoot := filepath.Join(outDir, prefix)
	var files []string
	if err := filepath.Walk(expectedRoot, func(path string, entry os.FileInfo, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() {
			return nil
		}
		rel, err := filepath.Rel(expectedRoot, path)
		if err != nil {
			return err
		}
		files = append(files, rel)
		want, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		got, err := os.ReadFile(filepath.Join(actualRoot, rel))
		if err != nil || !bytes.Equal(got, want) {
			return fmt.Errorf("%s is missing or not up to date", filepath.Join(actualRoot, rel))
		}
		return nil
	}); err != nil {
		return err
	}
	// A prior generated manifest lets check mode detect stale API files too.
	if oldBytes, err := os.ReadFile(filepath.Join(actualRoot, "upstream.json")); err == nil {
		var old provenance
		var current provenance
		if json.Unmarshal(oldBytes, &old) == nil {
			if data, readErr := os.ReadFile(filepath.Join(expectedRoot, "upstream.json")); readErr == nil && json.Unmarshal(data, &current) == nil {
				currentNames := make(map[string]bool, len(current.GeneratedFiles))
				for _, name := range current.GeneratedFiles {
					currentNames[name] = true
				}
				for _, name := range old.GeneratedFiles {
					if validIconName(name) && !currentNames[name] {
						return fmt.Errorf("stale generated icon %s", filepath.Join(actualRoot, name+".go"))
					}
				}
			}
		}
	} else if !os.IsNotExist(err) {
		return err
	}
	sort.Strings(files)
	fmt.Printf("Checked %d generated files in %s\n", len(files), actualRoot)
	return nil
}

func split(value string) []string {
	var out []string
	for _, part := range strings.Split(value, ",") {
		part = strings.TrimSpace(part)
		if part != "" {
			out = append(out, part)
		}
	}
	return out
}

func latestCommit(ctx context.Context) (string, error) {
	var response struct {
		SHA string `json:"sha"`
	}
	if err := getJSON(ctx, "https://api.github.com/repos/iconify/icon-sets/commits/master", &response); err != nil {
		return "", err
	}
	if !regexp.MustCompile(`^[0-9a-f]{40}$`).MatchString(response.SHA) {
		return "", fmt.Errorf("GitHub returned invalid commit SHA %q", response.SHA)
	}
	return response.SHA, nil
}

func writeCatalog(dataDir, commit string) error {
	url := rawBase + "/" + commit + "/collections.json"
	var collections map[string]collection
	if err := getJSON(context.Background(), url, &collections); err != nil {
		return err
	}
	for prefix, info := range collections {
		if info.Name == "" || info.License.SPDX == "" || info.License.URL == "" {
			return fmt.Errorf("collection %q has incomplete author/license metadata", prefix)
		}
	}
	b, err := json.MarshalIndent(collections, "", "  ")
	if err != nil {
		return err
	}
	pin := sourcePin{repository, commit, url}
	pinBytes, err := json.MarshalIndent(pin, "", "  ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(dataDir, 0755); err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(dataDir, "collections.json"), append(b, '\n'), 0644); err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(dataDir, "source.json"), append(pinBytes, '\n'), 0644); err != nil {
		return err
	}
	fmt.Printf("Updated %d collections at %s\n", len(collections), commit)
	return nil
}

func loadCatalog(dataDir string) (string, map[string]collection, error) {
	pinBytes, err := os.ReadFile(filepath.Join(dataDir, "source.json"))
	if err != nil {
		return "", nil, err
	}
	var pin sourcePin
	if err := json.Unmarshal(pinBytes, &pin); err != nil {
		return "", nil, err
	}
	if !regexp.MustCompile(`^[0-9a-f]{40}$`).MatchString(pin.Commit) {
		return "", nil, fmt.Errorf("%s/source.json has an invalid commit", dataDir)
	}
	catalogBytes, err := os.ReadFile(filepath.Join(dataDir, "collections.json"))
	if err != nil {
		return "", nil, err
	}
	var collections map[string]collection
	if err := json.Unmarshal(catalogBytes, &collections); err != nil {
		return "", nil, err
	}
	return pin.Commit, collections, nil
}

func generateSet(ctx context.Context, commit, prefix string, info collection, names []string, outDir string) error {
	url := rawBase + "/" + commit + "/json/" + prefix + ".json"
	var set iconSet
	if err := getJSON(ctx, url, &set); err != nil {
		return err
	}
	if set.Prefix != prefix {
		return fmt.Errorf("source prefix %q does not match requested prefix", set.Prefix)
	}
	if len(set.Icons) == 0 {
		return errors.New("source set has no icons")
	}
	resolved := make(map[string]resolvedIcon, len(set.Icons)+len(set.Aliases))
	state := make(map[string]uint8, len(set.Icons)+len(set.Aliases))
	var resolve func(string) (resolvedIcon, error)
	resolve = func(iconName string) (resolvedIcon, error) {
		if item, ok := resolved[iconName]; ok {
			return item, nil
		}
		if state[iconName] == 1 {
			return resolvedIcon{}, fmt.Errorf("alias cycle at %q", iconName)
		}
		state[iconName] = 1
		if icon, ok := set.Icons[iconName]; ok {
			w, h := icon.Width, icon.Height
			if w == 0 {
				w = set.Width
			}
			if h == 0 {
				h = set.Height
			}
			if w <= 0 || h <= 0 {
				return resolvedIcon{}, fmt.Errorf("%q has invalid dimensions %gx%g", iconName, w, h)
			}
			item := resolvedIcon{Body: icon.Body, Width: w, Height: h, Left: icon.Left, Top: icon.Top, Hidden: icon.Hidden}
			item = transformIcon(item, icon.HFlip, icon.VFlip, icon.Rotate)
			resolved[iconName], state[iconName] = item, 2
			return item, nil
		}
		alias, ok := set.Aliases[iconName]
		if !ok {
			return resolvedIcon{}, fmt.Errorf("unknown icon %q", iconName)
		}
		parent, err := resolve(alias.Parent)
		if err != nil {
			return resolvedIcon{}, fmt.Errorf("alias %q parent: %w", iconName, err)
		}
		item := parent
		if alias.Width != nil {
			item.Width = *alias.Width
		}
		if alias.Height != nil {
			item.Height = *alias.Height
		}
		if alias.Left != nil {
			item.Left = *alias.Left
		}
		if alias.Top != nil {
			item.Top = *alias.Top
		}
		item = transformIcon(item, alias.HFlip, alias.VFlip, alias.Rotate)
		resolved[iconName], state[iconName] = item, 2
		return item, nil
	}

	if len(names) == 0 {
		for name := range set.Icons {
			names = append(names, name)
		}
		for name := range set.Aliases {
			names = append(names, name)
		}
	} else {
		names = append([]string(nil), names...)
	}
	sort.Strings(names)
	seen := map[string]bool{}
	identifiers := map[string]string{}
	outputs := make([]struct {
		name, symbol, svg string
		hidden            bool
	}, 0, len(names))
	hash := sha256.New()
	for _, name := range names {
		if seen[name] {
			return fmt.Errorf("duplicate icon name %q", name)
		}
		seen[name] = true
		if !validIconName(name) {
			return fmt.Errorf("invalid Iconify icon name %q", name)
		}
		symbol, err := identifier(name)
		if err != nil {
			return err
		}
		if previous := identifiers[symbol]; previous != "" {
			return fmt.Errorf("Go name collision: %q and %q both become %s", previous, name, symbol)
		}
		identifiers[symbol] = name
		item, err := resolve(name)
		if err != nil {
			return err
		}
		svg := makeSVG(item)
		if _, err := core.ParseSVG([]byte(svg)); err != nil {
			return fmt.Errorf("%q SVG is incompatible with NSGo core.ParseSVG: %w", name, err)
		}
		fmt.Fprintf(hash, "%s\x00%s\x00", name, svg)
		outputs = append(outputs, struct {
			name, symbol, svg string
			hidden            bool
		}{name, symbol, svg, item.Hidden})
	}

	packageName := packageIdentifier(prefix)
	packageDir := filepath.Join(outDir, prefix)
	if err := os.MkdirAll(packageDir, 0755); err != nil {
		return err
	}
	for _, icon := range outputs {
		code := fmt.Sprintf(`// Code generated by iconiforge; DO NOT EDIT.
// Iconify icon: %s:%s
package %s

import (
	"github.com/ayangweb/nsgo-iconify/icons/internal/lazy"
	"github.com/nsgo-dev/nsgo/core"
)

var cache%s lazy.Cache

// %s returns the %s icon from the %s collection.
func %s() *core.SVG { return cache%s.Get(%s) }
`, prefix, icon.name, packageName, icon.symbol, icon.symbol, icon.name, info.Name, icon.symbol, icon.symbol, strconv.Quote(icon.svg))
		formatted, err := format.Source([]byte(code))
		if err != nil {
			return fmt.Errorf("format %q: %w", icon.name, err)
		}
		fileName := filepath.Join(packageDir, icon.name+".go")
		if err := os.WriteFile(fileName, formatted, 0644); err != nil {
			return err
		}
		svgDir := filepath.Join(packageDir, "svg")
		if err := os.MkdirAll(svgDir, 0755); err != nil {
			return err
		}
		if err := os.WriteFile(filepath.Join(svgDir, icon.name+".svg"), []byte(icon.svg+"\n"), 0644); err != nil {
			return err
		}
	}
	setDigest := sha256.Sum256(mustJSON(set))
	generatedFiles := make([]string, 0, len(outputs))
	var hiddenCount int
	for _, icon := range outputs {
		generatedFiles = append(generatedFiles, icon.name)
		if icon.hidden {
			hiddenCount++
		}
	}
	meta := provenance{
		Repository: repository, SourceURL: url, Commit: commit, SourceSHA256: hex.EncodeToString(setDigest[:]),
		Prefix: prefix, Name: info.Name, Version: info.Version, CanonicalCount: len(set.Icons), AliasCount: len(set.Aliases),
		HiddenCount: hiddenCount, GeneratedCount: len(outputs), GeneratedFiles: generatedFiles,
		Author: info.Author, License: info.License, Height: info.Height,
		Category: info.Category, Tags: info.Tags, Palette: info.Palette,
	}
	metaJSON, err := json.MarshalIndent(meta, "", "  ")
	if err != nil {
		return err
	}
	// Remove stale files written by an earlier generator run. The manifest only
	// names validated icon names, so no files outside this pack are touched.
	if oldBytes, readErr := os.ReadFile(filepath.Join(packageDir, "upstream.json")); readErr == nil {
		var old provenance
		if json.Unmarshal(oldBytes, &old) == nil {
			current := make(map[string]bool, len(generatedFiles))
			for _, iconName := range generatedFiles {
				current[iconName] = true
			}
			for _, iconName := range old.GeneratedFiles {
				if validIconName(iconName) && !current[iconName] {
					_ = os.Remove(filepath.Join(packageDir, iconName+".go"))
					_ = os.Remove(filepath.Join(packageDir, "svg", iconName+".svg"))
				}
			}
		}
	} else if !os.IsNotExist(readErr) {
		return readErr
	}
	if err := os.WriteFile(filepath.Join(packageDir, "upstream.json"), append(metaJSON, '\n'), 0644); err != nil {
		return err
	}
	attr := fmt.Sprintf("# %s\n\n- Iconify prefix: `%s`\n- Author: [%s](%s)\n- License: **%s** ([source license](%s))\n- Iconify source: [%s](%s)\n- Pinned icon-sets commit: `%s`\n\nThe SVG data in this package is redistributed under the license above. Check the upstream license and attribution requirements before redistribution or commercial use. The library's own Go code license does not relicense icon data.\n", info.Name, prefix, info.Author.Name, info.Author.URL, info.License.SPDX, info.License.URL, prefix, url, commit)
	if err := os.WriteFile(filepath.Join(packageDir, "ATTRIBUTION.md"), []byte(attr), 0644); err != nil {
		return err
	}
	fmt.Printf("Generated %d accessors in %s (%d canonical, %d aliases; %s, %s)\n", len(outputs), packageDir, len(set.Icons), len(set.Aliases), info.License.SPDX, commit)
	return nil
}

func mustJSON(value any) []byte {
	b, err := json.Marshal(value)
	if err != nil {
		panic(err)
	}
	return b
}

func getJSON(ctx context.Context, url string, target any) error {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	request.Header.Set("User-Agent", "nsgo-iconify-iconiforge/0.1")
	client := &http.Client{Timeout: 45 * time.Second}
	response, err := client.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("GET %s: %s", url, response.Status)
	}
	decoder := json.NewDecoder(io.LimitReader(response.Body, 64<<20))
	if err := decoder.Decode(target); err != nil {
		return fmt.Errorf("decode %s: %w", url, err)
	}
	return nil
}

func validIconName(name string) bool {
	return regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`).MatchString(name)
}

func identifier(name string) (string, error) {
	if !validIconName(name) {
		return "", fmt.Errorf("invalid Iconify icon name %q", name)
	}
	var symbol strings.Builder
	for i, part := range strings.Split(name, "-") {
		if part[0] >= '0' && part[0] <= '9' {
			if i == 0 {
				symbol.WriteString("Icon__")
			} else {
				symbol.WriteByte('_')
			}
			symbol.WriteString(strings.ToUpper(part[:1]))
			symbol.WriteString(part[1:])
			continue
		}
		symbol.WriteString(strings.ToUpper(part[:1]))
		symbol.WriteString(part[1:])
	}
	result := symbol.String()
	if !token.IsIdentifier(result) {
		return "", fmt.Errorf("invalid Go identifier %q", result)
	}
	return result, nil
}

func packageIdentifier(prefix string) string {
	var b strings.Builder
	for _, r := range prefix {
		if r >= 'a' && r <= 'z' || r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	name := b.String()
	if name == "" || name[0] >= '0' && name[0] <= '9' {
		name = "set" + name
	}
	return name
}

func makeSVG(icon resolvedIcon) string {
	left, top, width, height := icon.Left, icon.Top, icon.Width, icon.Height
	return fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" width="%s" height="%s" viewBox="%s %s %s %s">%s</svg>`, number(width), number(height), number(left), number(top), number(width), number(height), icon.Body)
}

func number(value float64) string { return strconv.FormatFloat(value, 'f', -1, 64) }

// Iconify aliases may mirror or rotate a parent icon. Keep the raw body and
// express those operations as a centered SVG transform, preserving its frame.
func applyTransform(body string, left, top, width, height float64, hFlip, vFlip bool, rotate int) string {
	rotate = ((rotate % 4) + 4) % 4
	if !hFlip && !vFlip && rotate == 0 {
		return body
	}
	cx, cy := left+width/2, top+height/2
	sx, sy := 1.0, 1.0
	if hFlip {
		sx = -1
	}
	if vFlip {
		sy = -1
	}
	transform := fmt.Sprintf("translate(%s %s) rotate(%d) scale(%s %s) translate(%s %s)", number(cx), number(cy), rotate*90, number(sx), number(sy), number(-cx), number(-cy))
	return `<g transform="` + transform + `">` + body + `</g>`
}

func transformIcon(item resolvedIcon, hFlip, vFlip bool, rotate int) resolvedIcon {
	oldLeft, oldTop, oldWidth, oldHeight := item.Left, item.Top, item.Width, item.Height
	item.Body = applyTransform(item.Body, oldLeft, oldTop, oldWidth, oldHeight, hFlip, vFlip, rotate)
	if rotate%2 != 0 {
		cx, cy := oldLeft+oldWidth/2, oldTop+oldHeight/2
		item.Width, item.Height = oldHeight, oldWidth
		item.Left, item.Top = cx-item.Width/2, cy-item.Height/2
	}
	return item
}
