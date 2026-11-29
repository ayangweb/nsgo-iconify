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

	// moduleRoot is this library's own module path. A pack under
	// <moduleRoot>/icons/<prefix> is published as its own module so `go get`
	// only has to fetch that pack instead of the whole repository.
	moduleRoot = "github.com/ayangweb/nsgo-iconify"
	packDir    = "icons"
	packGo     = "1.27.4"
	packNSGo   = "v0.4.0"
	// A pack module builds with its own go.mod in read-only module mode. Go
	// records the modules that NSGo's package graph pulls in for every target
	// platform as indirect requirements, so the same entries are written
	// for every pack. Keep this block in step with NSGo when packNSGo changes.
	packIndirect = `
require (
	golang.org/x/net v0.63.0 // indirect
	golang.org/x/sys v0.50.0 // indirect
	golang.org/x/xerrors v0.0.0-20240903120638-7835f813f4da // indirect
)`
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
	iconProperties
	Prefix       string               `json:"prefix"`
	Info         collection           `json:"info"`
	LastModified int64                `json:"lastModified"`
	Icons        map[string]iconData  `json:"icons"`
	Aliases      map[string]aliasData `json:"aliases"`
}

type iconData struct {
	iconProperties
	Body string `json:"body"`
}

type aliasData struct {
	iconProperties
	Parent string `json:"parent"`
}

// Pointers distinguish omitted properties from explicit zero/false overrides.
type iconProperties struct {
	Width  *float64 `json:"width,omitempty"`
	Height *float64 `json:"height,omitempty"`
	Left   *float64 `json:"left,omitempty"`
	Top    *float64 `json:"top,omitempty"`
	HFlip  bool     `json:"hFlip,omitempty"`
	VFlip  bool     `json:"vFlip,omitempty"`
	Rotate int      `json:"rotate,omitempty"`
	Hidden *bool    `json:"hidden,omitempty"`
}

type resolvedIcon struct {
	Body   string
	Width  float64
	Height float64
	Left   float64
	Top    float64
	Hidden bool
	HFlip  bool
	VFlip  bool
	Rotate int
}

type generatedIcon struct {
	name, symbol, svg string
	hidden            bool
}

type provenance struct {
	Repository         string   `json:"repository"`
	SourceURL          string   `json:"source_url"`
	Commit             string   `json:"commit"`
	SourceSHA256       string   `json:"source_sha256"`
	Prefix             string   `json:"prefix"`
	Name               string   `json:"name"`
	Version            string   `json:"version,omitempty"`
	CanonicalCount     int      `json:"canonical_icon_count"`
	AliasCount         int      `json:"alias_count"`
	HiddenCount        int      `json:"hidden_icon_count"`
	GeneratedCount     int      `json:"generated_icon_count"`
	GenerationScope    string   `json:"generation_scope,omitempty"`
	GeneratedFiles     []string `json:"generated_files"`
	Author             author   `json:"author"`
	License            license  `json:"license"`
	LicenseURL         string   `json:"license_source_url"`
	LicenseSHA256      string   `json:"license_sha256"`
	LicenseTermsURL    string   `json:"license_terms_source_url,omitempty"`
	LicenseTermsSHA256 string   `json:"license_terms_sha256,omitempty"`
	Height             float64  `json:"height,omitempty"`
	Category           string   `json:"category,omitempty"`
	Tags               []string `json:"tags,omitempty"`
	Palette            bool     `json:"palette"`
}

func main() {
	if len(os.Args) < 2 {
		usage()
	}
	var err error
	switch os.Args[1] {
	case "catalog":
		err = catalog(os.Args[2:])
	case "licenses":
		err = licenses(os.Args[2:])
	case "audit":
		err = audit(os.Args[2:], os.Stdout)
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
  iconiforge licenses -set PREFIX[,PREFIX...] [-data data] [-url URL]
  iconiforge audit (-set PREFIX[,PREFIX...] | -all) [-icons name[,name...]] [-data data] [-list-compatible]
  iconiforge generate -set PREFIX[,PREFIX...] [-icons name[,name...] | -icons-file FILE] [-out icons] [-data data] [-check] [-svg-assets]
  iconiforge update -set PREFIX[,PREFIX...] [-icons name[,name...] | -icons-file FILE] [-out icons] [-data data] [-svg-assets]
  iconiforge update -all [-out icons] [-data data] [-svg-assets]

"generate" uses the pinned commit in data/source.json. "update" refreshes the official
Iconify collections catalog and regenerates the selected set(s) from its new commit.
Use -icons or -icons-file (a JSON array of names) to generate a named subset;
otherwise every canonical icon and alias in each
selected set is generated. The accessor literal is the only SVG source kept by default;
-svg-assets also writes a standalone .svg file per icon for TSX bundlers.`)
	os.Exit(2)
}

func catalog(args []string) error {
	fs := flag.NewFlagSet("catalog", flag.ContinueOnError)
	dataDir := fs.String("data", "data", "catalog and source pin directory")
	commit := fs.String("commit", "", "optional exact icon-sets Git commit SHA")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if fs.NArg() != 0 {
		return fmt.Errorf("unexpected arguments: %s", strings.Join(fs.Args(), " "))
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
	iconsFile := fs.String("icons-file", "", "JSON array of icon names, instead of -icons (avoids command-line length limits)")
	outDir := fs.String("out", "icons", "output directory")
	dataDir := fs.String("data", "data", "catalog and source pin directory")
	all := fs.Bool("all", false, "generate every collection in the official catalog")
	check := fs.Bool("check", false, "verify generated files without writing (generate only)")
	assets := fs.Bool("svg-assets", false, "also write standalone .svg files next to each accessor for TSX bundlers")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if fs.NArg() != 0 {
		return fmt.Errorf("unexpected arguments: %s", strings.Join(fs.Args(), " "))
	}
	if update && *check {
		return errors.New("-check applies to generate; run update first, then check the pinned result")
	}
	packModules := isRepositoryIconTree(*outDir)
	prefixes := split(*setsFlag)
	requestedIcons := split(*iconsFlag)
	iconsProvided, fileProvided := flagProvided(fs, "icons"), flagProvided(fs, "icons-file")
	if fileProvided {
		if iconsProvided {
			return errors.New("use either -icons or -icons-file, not both")
		}
		if *iconsFile == "" {
			return errors.New("-icons-file requires a non-empty filename")
		}
		data, err := os.ReadFile(*iconsFile)
		if err != nil {
			return fmt.Errorf("read -icons-file: %w", err)
		}
		if err := json.Unmarshal(data, &requestedIcons); err != nil {
			return fmt.Errorf("parse -icons-file: %w", err)
		}
		if len(requestedIcons) == 0 {
			return errors.New("-icons-file must contain a non-empty JSON array of icon names")
		}
	} else if iconsProvided && len(requestedIcons) == 0 {
		return errors.New("-icons requires a non-empty list of icon names; omit the flag to select every icon")
	}
	if *all && (!update || len(prefixes) > 0) {
		return errors.New("use update -all without -set")
	}
	if !*all && len(prefixes) == 0 {
		return errors.New("provide -set or use update -all")
	}
	if (*all || len(prefixes) > 1) && len(requestedIcons) > 0 {
		return errors.New("-icons and -icons-file apply to one set at a time")
	}
	for _, group := range [][]string{prefixes, requestedIcons} {
		seen := map[string]bool{}
		for _, value := range group {
			if !validIconName(value) || seen[value] {
				return fmt.Errorf("invalid or duplicate name %q", value)
			}
			seen[value] = true
		}
	}

	var pin string
	var collections map[string]collection
	var err error
	if update {
		pin, err = latestCommit(context.Background())
		if err != nil {
			return err
		}
		collections, err = fetchCatalog(pin)
	} else {
		pin, collections, err = loadCatalog(*dataDir)
	}
	if err != nil {
		return err
	}

	if *all {
		for prefix := range collections {
			prefixes = append(prefixes, prefix)
		}
	}
	sort.Strings(prefixes)
	for _, prefix := range prefixes {
		info, ok := collections[prefix]
		if !ok || !validIconName(prefix) {
			return fmt.Errorf("unknown Iconify prefix %q; see data/collections.json", prefix)
		}
		if info.Name == "" || info.Author.Name == "" || info.License.Title == "" {
			return fmt.Errorf("%s has incomplete author/license metadata", prefix)
		}
	}
	if update {
		if err := saveCatalog(*dataDir, pin, collections); err != nil {
			return err
		}
	}
	for _, prefix := range prefixes {
		info := collections[prefix]
		licenseText, licenseErr := prepareLicense(context.Background(), *dataDir, prefix, info.License, *check)
		if licenseErr != nil {
			return fmt.Errorf("%s license: %w", prefix, licenseErr)
		}
		if *check {
			err = checkSet(context.Background(), pin, prefix, info, requestedIcons, *outDir, licenseText, *assets, packModules)
		} else {
			err = generateSet(context.Background(), pin, prefix, info, requestedIcons, *outDir, licenseText, *assets, packModules)
		}
		if err != nil {
			return fmt.Errorf("%s: %w", prefix, err)
		}
	}
	return nil
}

func checkSet(ctx context.Context, commit, prefix string, info collection, names []string, outDir string, licenseText licenseSnapshot, assets, packModule bool) error {
	tmp, err := os.MkdirTemp("", "iconiforge-check-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(tmp)
	if err := generateSet(ctx, commit, prefix, info, names, tmp, licenseText, assets, packModule); err != nil {
		return err
	}
	expectedRoot := filepath.Join(tmp, prefix)
	actualRoot := filepath.Join(outDir, prefix)
	// A byte match through a symlink is not a reproducible generated pack.
	// Apply the same ownership and file-type checks as the writing path.
	if _, err := validateOutputFiles(actualRoot, prefix, nil, assets, packModule); err != nil {
		return err
	}
	files := map[string]bool{}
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
		files[rel] = true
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
	// Detect orphaned accessors and SVG assets even if they are no longer produced.
	if err := filepath.Walk(actualRoot, func(path string, entry os.FileInfo, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() || !(strings.HasSuffix(path, ".go") || strings.HasSuffix(path, ".svg")) {
			return nil
		}
		rel, err := filepath.Rel(actualRoot, path)
		if err != nil || files[rel] {
			return err
		}
		if strings.HasSuffix(path, ".svg") {
			return fmt.Errorf("stale generated SVG asset %s", path)
		}
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		if bytes.HasPrefix(data, []byte("// Code generated by iconiforge;")) {
			return fmt.Errorf("stale generated Go file %s", path)
		}
		return nil
	}); err != nil {
		return err
	}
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

func flagProvided(fs *flag.FlagSet, name string) bool {
	provided := false
	fs.Visit(func(f *flag.Flag) {
		if f.Name == name {
			provided = true
		}
	})
	return provided
}

func latestCommit(ctx context.Context) (string, error) {
	var response struct {
		SHA string `json:"sha"`
	}
	if err := getJSON(ctx, "https://api.github.com/repos/iconify/icon-sets/commits/master", &response); err != nil {
		return "", err
	}
	if !validCommit(response.SHA) {
		return "", fmt.Errorf("GitHub returned invalid commit SHA %q", response.SHA)
	}
	return response.SHA, nil
}

func writeCatalog(dataDir, commit string) error {
	collections, err := fetchCatalog(commit)
	if err != nil {
		return err
	}
	return saveCatalog(dataDir, commit, collections)
}

func fetchCatalog(commit string) (map[string]collection, error) {
	if !validCommit(commit) {
		return nil, fmt.Errorf("catalog requires an exact 40-character commit SHA, got %q", commit)
	}
	url := rawBase + "/" + commit + "/collections.json"
	var collections map[string]collection
	if err := getJSON(context.Background(), url, &collections); err != nil {
		return nil, err
	}
	if err := validateCatalog(collections); err != nil {
		return nil, err
	}
	return collections, nil
}

func validateCatalog(collections map[string]collection) error {
	if len(collections) == 0 {
		return errors.New("empty collections catalog")
	}
	for prefix, info := range collections {
		// Official entries may omit the license URL. Keep their metadata;
		// generation still requires a verified snapshot or an explicit URL.
		if !validIconName(prefix) || info.Name == "" || info.Author.Name == "" || info.License.SPDX == "" {
			return fmt.Errorf("collection %q has incomplete author/license metadata", prefix)
		}
	}
	return nil
}

func saveCatalog(dataDir, commit string, collections map[string]collection) error {
	b, err := json.MarshalIndent(collections, "", "  ")
	if err != nil {
		return err
	}
	pin := sourcePin{repository, commit, rawBase + "/" + commit + "/collections.json"}
	pinBytes, err := json.MarshalIndent(pin, "", "  ")
	if err != nil {
		return err
	}
	if err := replaceInputs(dataDir, map[string][]byte{
		"collections.json": append(b, '\n'),
		"source.json":      append(pinBytes, '\n'),
	}); err != nil {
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
	if !validCommit(pin.Commit) {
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
	if err := validateCatalog(collections); err != nil {
		return "", nil, err
	}
	return pin.Commit, collections, nil
}

func generateSet(ctx context.Context, commit, prefix string, info collection, names []string, outDir string, licenseText licenseSnapshot, assets, packModule bool) error {
	set, source, url, err := fetchSet(ctx, commit, prefix)
	if err != nil {
		return err
	}
	resolve := newResolver(set)
	names = selectedNames(set, names)
	seen := map[string]bool{}
	identifiers := map[string]string{}
	outputs := make([]generatedIcon, 0, len(names))
	for _, name := range names {
		if seen[name] {
			return fmt.Errorf("duplicate icon name %q", name)
		}
		seen[name] = true
		icon, err := renderIcon(name, resolve)
		if err != nil {
			return err
		}
		if previous := identifiers[icon.symbol]; previous != "" {
			return fmt.Errorf("generated Go name collision: %q and %q both become %s", previous, name, icon.symbol)
		}
		identifiers[icon.symbol] = name
		outputs = append(outputs, icon)
	}

	return writeSet(commit, prefix, info, set, source, outputs, outDir, url, licenseText, assets, packModule)
}

func fetchSet(ctx context.Context, commit, prefix string) (iconSet, []byte, string, error) {
	url := rawBase + "/" + commit + "/json/" + prefix + ".json"
	source, err := getData(ctx, url)
	if err != nil {
		return iconSet{}, nil, url, err
	}
	var set iconSet
	if err := json.Unmarshal(source, &set); err != nil {
		return set, nil, url, err
	}
	if set.Prefix != prefix {
		return set, nil, url, fmt.Errorf("source prefix %q does not match requested prefix", set.Prefix)
	}
	if len(set.Icons) == 0 {
		return set, nil, url, errors.New("source set has no icons")
	}
	return set, source, url, nil
}

func selectedNames(set iconSet, names []string) []string {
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
	return names
}

func renderIcon(name string, resolve func(string) (resolvedIcon, error)) (generatedIcon, error) {
	symbol, err := identifier(name)
	if err != nil {
		return generatedIcon{}, err
	}
	// The generated tests share the pack's namespace to exercise its private
	// cache. An accessor with either name would make an otherwise valid pack
	// fail to compile under go test; audit and generation must both reject it.
	switch symbol {
	case "TestGeneratedIconsParseAndCache", "TestGeneratedCacheConcurrentFirstUse":
		return generatedIcon{}, fmt.Errorf("icon %q uses reserved generated test name %s", name, symbol)
	}
	item, err := resolve(name)
	if err != nil {
		return generatedIcon{}, err
	}
	item = transformIcon(item, item.HFlip, item.VFlip, item.Rotate)
	svg := makeSVG(item)
	if err := validateSVG(svg); err != nil {
		return generatedIcon{}, fmt.Errorf("%q SVG is incompatible with NSGo: %w", name, err)
	}
	if _, err := core.ParseSVG([]byte(svg)); err != nil {
		return generatedIcon{}, fmt.Errorf("%q SVG is incompatible with NSGo core.ParseSVG: %w", name, err)
	}
	return generatedIcon{name, symbol, svg, item.Hidden}, nil
}

// Resolve properties before rendering: Iconify XORs flips and adds rotations
// across the entire alias chain, then transforms the body exactly once.
// See @iconify/utils icon/merge.ts and icon-set/get-icon.ts.
func newResolver(set iconSet) func(string) (resolvedIcon, error) {
	resolved := make(map[string]resolvedIcon, len(set.Icons)+len(set.Aliases))
	// Like successful resolutions, structural failures are invariant for this
	// source snapshot. Share their causes so auditing every node of one invalid
	// chain does not repeat quadratic work or retain nested error strings.
	failed := make(map[string]error)
	return func(name string) (resolvedIcon, error) {
		// Iterate rather than recursing through source-controlled alias depth.
		// Wrapping an error once per parent also used quadratic memory and could
		// produce megabytes of diagnostics for a single invalid source icon.
		var chain []string
		seen := map[string]bool{}
		current := name
		var item resolvedIcon
		fail := func(cause error) (resolvedIcon, error) {
			failed[current] = cause
			for _, alias := range chain {
				failed[alias] = cause
			}
			return resolvedIcon{}, fmt.Errorf("resolving %q: %w", name, cause)
		}
		for {
			if cached, ok := resolved[current]; ok {
				item = cached
				break
			}
			if cause, ok := failed[current]; ok {
				return fail(cause)
			}
			if icon, ok := set.Icons[current]; ok {
				item = mergeProperties(resolvedIcon{Body: icon.Body, Width: 16, Height: 16}, set.iconProperties)
				item = mergeProperties(item, icon.iconProperties)
				resolved[current] = item
				break
			}
			if seen[current] {
				return fail(fmt.Errorf("alias cycle at %q", current))
			}
			alias, ok := set.Aliases[current]
			if !ok {
				return fail(fmt.Errorf("unknown icon %q", current))
			}
			seen[current] = true
			chain = append(chain, current)
			current = alias.Parent
		}
		for i := len(chain) - 1; i >= 0; i-- {
			aliasName := chain[i]
			item = mergeProperties(item, set.Aliases[aliasName].iconProperties)
			resolved[aliasName] = item
		}
		if item.Width <= 0 || item.Height <= 0 {
			return item, fmt.Errorf("%q has invalid dimensions %gx%g", name, item.Width, item.Height)
		}
		return item, nil
	}
}

func mergeProperties(item resolvedIcon, props iconProperties) resolvedIcon {
	for _, pair := range []struct {
		dst *float64
		src *float64
	}{{&item.Width, props.Width}, {&item.Height, props.Height}, {&item.Left, props.Left}, {&item.Top, props.Top}} {
		if pair.src != nil {
			*pair.dst = *pair.src
		}
	}
	if props.Hidden != nil {
		item.Hidden = *props.Hidden
	}
	item.HFlip = item.HFlip != props.HFlip
	item.VFlip = item.VFlip != props.VFlip
	item.Rotate = (item.Rotate + props.Rotate) % 4
	return item
}

func writeSet(commit, prefix string, info collection, set iconSet, source []byte, outputs []generatedIcon, outDir, url string, licenseText licenseSnapshot, assets, packModule bool) error {
	// Build beside the target, preserving unmanaged files. Validation, formatting
	// and pruning failures leave the prior pack intact. Renames stay on one volume.
	if err := os.MkdirAll(outDir, 0755); err != nil {
		return err
	}
	stage, err := os.MkdirTemp(outDir, ".iconiforge-")
	if err != nil {
		return err
	}
	defer func() {
		if stage != "" {
			_ = os.RemoveAll(stage)
		}
	}()
	target := filepath.Join(outDir, prefix)
	entry, statErr := os.Lstat(target)
	if statErr == nil {
		if entry.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("refuse output pack symlink %s", target)
		}
		if !entry.IsDir() {
			return fmt.Errorf("output pack %s is not a directory", target)
		}
		if err := os.CopyFS(filepath.Join(stage, prefix), os.DirFS(target)); err != nil {
			return fmt.Errorf("stage existing pack: %w", err)
		}
	} else if !os.IsNotExist(statErr) {
		return statErr
	}
	if err := writeSetFiles(commit, prefix, info, set, source, outputs, stage, url, licenseText, assets, packModule); err != nil {
		return err
	}
	backup := filepath.Join(stage, ".previous")
	if statErr == nil {
		if err := os.Rename(target, backup); err != nil {
			return err
		}
	}
	if err := os.Rename(filepath.Join(stage, prefix), target); err != nil {
		if statErr == nil {
			if restoreErr := os.Rename(backup, target); restoreErr != nil {
				// Preserve the backup if the target cannot be restored.
				recovery := stage
				stage = ""
				return fmt.Errorf("install pack: %v; restore: %v; previous pack preserved at %s", err, restoreErr, filepath.Join(recovery, ".previous"))
			}
		}
		return err
	}
	fmt.Printf("Generated %d accessors in %s (%d canonical, %d aliases; %s, %s)\n", len(outputs), target, len(set.Icons), len(set.Aliases), info.License.SPDX, commit)
	return nil
}

// isRepositoryIconTree reports whether outDir is the icons directory of this
// repository, where each pack is published as its own module. Generating into
// another module keeps plain packages so the documented -out flow still works.
func isRepositoryIconTree(outDir string) bool {
	abs, err := filepath.Abs(outDir)
	if err != nil {
		return false
	}
	for root := abs; ; {
		data, err := os.ReadFile(filepath.Join(root, "go.mod"))
		if err == nil {
			if declaredModulePath(data) != moduleRoot {
				return false
			}
			rel, err := filepath.Rel(root, abs)
			return err == nil && rel == packDir
		}
		parent := filepath.Dir(root)
		if parent == root {
			return false
		}
		root = parent
	}
}

func declaredModulePath(data []byte) string {
	for _, line := range strings.Split(string(data), "\n") {
		fields := strings.Fields(line)
		if len(fields) == 2 && fields[0] == "module" {
			return fields[1]
		}
	}
	return ""
}

func writeSetFiles(commit, prefix string, info collection, set iconSet, source []byte, outputs []generatedIcon, outDir, url string, licenseText licenseSnapshot, assets, packModule bool) error {
	packageName := packageIdentifier(prefix)
	packageDir := filepath.Join(outDir, prefix)
	if err := os.MkdirAll(packageDir, 0755); err != nil {
		return err
	}
	old, err := validateOutputFiles(packageDir, prefix, outputs, assets, packModule)
	if err != nil {
		return err
	}
	if packModule {
		content := fmt.Sprintf("module %s/%s/%s\n\ngo %s\n\nrequire github.com/nsgo-dev/nsgo %s\n%s\n", moduleRoot, packDir, prefix, packGo, packNSGo, packIndirect)
		if err := os.WriteFile(filepath.Join(packageDir, "go.mod"), []byte(content), 0644); err != nil {
			return err
		}
	}
	for _, icon := range outputs {
		code := fmt.Sprintf(`// Code generated by iconiforge; DO NOT EDIT.
// Iconify icon: %s:%s
package %s

import "github.com/nsgo-dev/nsgo/core"

var cache%s iconCache

// %s returns the %s icon from the %s collection.
func %s() *core.SVG { return cache%s.get(%s) }
`, prefix, icon.name, packageName, icon.symbol, icon.symbol, icon.name, strings.Join(strings.Fields(info.Name), " "), icon.symbol, icon.symbol, strconv.Quote(icon.svg))
		formatted, err := format.Source([]byte(code))
		if err != nil {
			return fmt.Errorf("format %q: %w", icon.name, err)
		}
		fileName := filepath.Join(packageDir, icon.name+".go")
		if err := os.WriteFile(fileName, formatted, 0644); err != nil {
			return err
		}
		if assets {
			svgDir := filepath.Join(packageDir, "svg")
			if err := os.MkdirAll(svgDir, 0755); err != nil {
				return err
			}
			if err := os.WriteFile(filepath.Join(svgDir, icon.name+".svg"), []byte(icon.svg+"\n"), 0644); err != nil {
				return err
			}
		}
	}
	if !assets {
		// The accessor literal is the source of truth; drop SVG assets copied
		// from a pack that was generated with -svg-assets.
		svgDir := filepath.Join(packageDir, "svg")
		for _, iconName := range old.GeneratedFiles {
			if !validIconName(iconName) {
				continue
			}
			if err := os.Remove(filepath.Join(svgDir, iconName+".svg")); err != nil && !os.IsNotExist(err) {
				return fmt.Errorf("remove SVG asset: %w", err)
			}
		}
		if err := os.Remove(svgDir); err != nil && !os.IsNotExist(err) {
			// A directory with user-owned files is left in place.
		}
	}
	if err := writePackSupport(packageDir, packageName, outputs); err != nil {
		return err
	}
	setDigest := sha256.Sum256(source)
	generatedFiles := make([]string, 0, len(outputs))
	var hiddenCount int
	for _, icon := range outputs {
		generatedFiles = append(generatedFiles, icon.name)
		if icon.hidden {
			hiddenCount++
		}
	}
	// A pack may deliberately carry a named subset: the recorded scope keeps
	// that visible instead of letting generated_icon_count imply a complete
	// collection without checking the source counts.
	scope := ""
	if len(outputs) != len(set.Icons)+len(set.Aliases) {
		scope = "subset"
	}
	meta := provenance{
		Repository: repository, SourceURL: url, Commit: commit, SourceSHA256: hex.EncodeToString(setDigest[:]),
		Prefix: prefix, Name: info.Name, Version: info.Version, CanonicalCount: len(set.Icons), AliasCount: len(set.Aliases),
		HiddenCount: hiddenCount, GeneratedCount: len(outputs), GenerationScope: scope, GeneratedFiles: generatedFiles,
		Author: info.Author, License: info.License, Height: info.Height,
		LicenseURL: licenseText.SourceURL, LicenseSHA256: licenseText.SHA256,
		LicenseTermsURL: licenseText.TermsURL, LicenseTermsSHA256: licenseText.TermsSHA256,
		Category: info.Category, Tags: info.Tags, Palette: info.Palette,
	}
	metaJSON, err := json.MarshalIndent(meta, "", "  ")
	if err != nil {
		return err
	}
	// Remove stale files written by an earlier generator run. The manifest only
	// names validated icon names, so no files outside this pack are touched.
	current := make(map[string]bool, len(generatedFiles))
	for _, iconName := range generatedFiles {
		current[iconName] = true
	}
	for _, iconName := range old.GeneratedFiles {
		if validIconName(iconName) && !current[iconName] {
			for _, path := range []string{filepath.Join(packageDir, iconName+".go"), filepath.Join(packageDir, "svg", iconName+".svg")} {
				if err := os.Remove(path); err != nil && !os.IsNotExist(err) {
					return fmt.Errorf("prune stale icon: %w", err)
				}
			}
		}
	}
	if err := os.WriteFile(filepath.Join(packageDir, "upstream.json"), append(metaJSON, '\n'), 0644); err != nil {
		return err
	}
	attr := fmt.Sprintf("# %s\n\n- Iconify prefix: `%s`\n- Author: [%s](%s)\n- License: **%s** ([source license](%s))\n- Iconify source: [%s](%s)\n- Pinned icon-sets commit: `%s`\n\nThe SVG data in this package is redistributed under the license above. Check the upstream license and attribution requirements before redistribution or commercial use. The library's own Go code license does not relicense icon data.\n", info.Name, prefix, info.Author.Name, info.Author.URL, info.License.SPDX, info.License.URL, prefix, url, commit)
	attr += fmt.Sprintf("\nThe complete upstream license and copyright notices are in [LICENSE](LICENSE).\n\n- License snapshot source: [%s](%s)\n- License SHA-256: `%s`\n", licenseText.SourceURL, licenseText.SourceURL, licenseText.SHA256)
	if total := len(set.Icons) + len(set.Aliases); total != len(outputs) {
		attr += fmt.Sprintf("\nThis package is a subset: %d of the collection's %d canonical entries and aliases are included; %d entries are omitted by the explicit selection. Omission alone does not establish SVG incompatibility. The exact included names and pinned Iconify source are recorded in `upstream.json`. Run `iconiforge audit` against that source for compatibility findings before changing the selection.\n", len(outputs), total, total-len(outputs))
	}
	if len(licenseText.Terms) > 0 {
		attr += fmt.Sprintf("\nFull Apache 2.0 terms are included in [LICENSE-TERMS](LICENSE-TERMS).\n\n- Terms source: [%s](%s)\n- Terms SHA-256: `%s`\n", licenseText.TermsURL, licenseText.TermsURL, licenseText.TermsSHA256)
	}
	if err := os.WriteFile(filepath.Join(packageDir, "ATTRIBUTION.md"), []byte(attr), 0644); err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(packageDir, "LICENSE"), licenseText.Text, 0644); err != nil {
		return err
	}
	if len(licenseText.Terms) > 0 {
		if err := os.WriteFile(filepath.Join(packageDir, "LICENSE-TERMS"), licenseText.Terms, 0644); err != nil {
			return err
		}
	} else if err := os.Remove(filepath.Join(packageDir, "LICENSE-TERMS")); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}

func getJSON(ctx context.Context, url string, target any) error {
	data, err := getData(ctx, url)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(data, target); err != nil {
		return fmt.Errorf("decode %s: %w", url, err)
	}
	return nil
}

func getData(ctx context.Context, url string) ([]byte, error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	if request.URL.Scheme != "https" {
		return nil, fmt.Errorf("source downloads require HTTPS: %s", url)
	}
	request.Header.Set("User-Agent", "nsgo-iconify-iconiforge/0.1")
	client := &http.Client{
		Timeout: 2 * time.Minute,
		CheckRedirect: func(request *http.Request, via []*http.Request) error {
			if request.URL.Scheme != "https" {
				return errors.New("source redirects must preserve HTTPS")
			}
			if len(via) >= 10 {
				return errors.New("stopped after 10 redirects")
			}
			return nil
		},
	}
	response, err := client.Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("GET %s: %s", url, response.Status)
	}
	data, err := readLimited(response.Body, maxSourceSize)
	if err != nil {
		return nil, fmt.Errorf("GET %s: %w", url, err)
	}
	return data, nil
}

// maxSourceSize bounds one downloaded source response. Iconify's largest
// official collections are already close to 100 MB (Fluent Emoji), so the
// limit allows growth while still rejecting runaway responses.
const maxSourceSize = 256 << 20

// readLimited reads at most limit bytes and reports an oversize response
// instead of silently truncating it.
func readLimited(body io.Reader, limit int64) ([]byte, error) {
	data, err := io.ReadAll(io.LimitReader(body, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(data)) > limit {
		return nil, fmt.Errorf("response exceeds %d bytes", limit)
	}
	return data, nil
}

var (
	iconNamePattern = regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`)
	commitPattern   = regexp.MustCompile(`^[0-9a-f]{40}$`)
	svgDefsPattern  = regexp.MustCompile(`(?s)<defs\b[^>]*>.*?</defs\s*>`)
)

func validIconName(name string) bool {
	return iconNamePattern.MatchString(name)
}

func validCommit(commit string) bool {
	return commitPattern.MatchString(commit)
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
	if token.Lookup(name).IsKeyword() {
		name = "set" + name
	}
	return name
}

func makeSVG(icon resolvedIcon) string {
	left, top, width, height := icon.Left, icon.Top, icon.Width, icon.Height
	return fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" width="%s" height="%s" viewBox="%s %s %s %s">%s</svg>`, number(width), number(height), number(left), number(top), number(width), number(height), icon.Body)
}

func number(value float64) string {
	if value == 0 {
		return "0"
	}
	return strconv.FormatFloat(value, 'f', -1, 64)
}

// Follow Iconify's iconToSVG frame convention (utils/src/svg/build.ts).
func transformIcon(item resolvedIcon, hFlip, vFlip bool, rotate int) resolvedIcon {
	var transforms []string
	if hFlip && vFlip {
		rotate += 2
	} else if hFlip {
		transforms = append(transforms, fmt.Sprintf("translate(%s %s) scale(-1 1)", number(item.Width+item.Left), number(-item.Top)))
		item.Left, item.Top = 0, 0
	} else if vFlip {
		transforms = append(transforms, fmt.Sprintf("translate(%s %s) scale(1 -1)", number(-item.Left), number(item.Height+item.Top)))
		item.Left, item.Top = 0, 0
	}
	rotate = ((rotate % 4) + 4) % 4
	var rotation string
	switch rotate {
	case 1:
		center := number(item.Height/2 + item.Top)
		rotation = "rotate(90 " + center + " " + center + ")"
	case 2:
		rotation = fmt.Sprintf("rotate(180 %s %s)", number(item.Width/2+item.Left), number(item.Height/2+item.Top))
	case 3:
		center := number(item.Width/2 + item.Left)
		rotation = "rotate(-90 " + center + " " + center + ")"
	}
	if rotation != "" {
		transforms = append([]string{rotation}, transforms...)
	}
	if rotate%2 != 0 {
		item.Width, item.Height = item.Height, item.Width
		item.Left, item.Top = item.Top, item.Left
	}
	if len(transforms) > 0 {
		// Definitions remain outside the transformed group, as in Iconify.
		definitions := strings.Join(svgDefsPattern.FindAllString(item.Body, -1), "")
		body := svgDefsPattern.ReplaceAllString(item.Body, "")
		item.Body = definitions + `<g transform="` + strings.Join(transforms, " ") + `">` + body + `</g>`
	}
	return item
}
