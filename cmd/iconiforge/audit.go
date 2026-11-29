package main

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"runtime"
	"runtime/debug"
	"sort"
)

type auditReport struct {
	SourceCommit string            `json:"source_commit"`
	NSGoModule   string            `json:"nsgo_module"`
	GoVersion    string            `json:"go_version"`
	Limitations  string            `json:"limitations"`
	Collections  []collectionAudit `json:"collections"`
}

type collectionAudit struct {
	Prefix          string         `json:"prefix"`
	Scope           string         `json:"scope"`
	SourceURL       string         `json:"source_url"`
	SourceSHA256    string         `json:"source_sha256"`
	Author          author         `json:"author"`
	License         license        `json:"license"`
	LicenseLocked   bool           `json:"license_snapshot_verified"`
	LicenseError    string         `json:"license_snapshot_error,omitempty"`
	CanonicalCount  int            `json:"canonical_entries_in_source"`
	AliasCount      int            `json:"aliases_in_source"`
	CheckedCount    int            `json:"checked_icons"`
	CompatibleCount int            `json:"compatible_icons"`
	Incompatible    []auditFailure `json:"incompatible_icons"`
	CompatibleNames []string       `json:"compatible_names,omitempty"`
}

type auditFailure struct {
	Name   string `json:"name"`
	Reason string `json:"reason"`
}

// audit never generates a pack, updates the pin, or acquires license text.
// Incompatible icons are findings in a successful report. Bad input, download
// failures and invalid source documents fail the command without a partial report.
func audit(args []string, output io.Writer) error {
	fs := flag.NewFlagSet("audit", flag.ContinueOnError)
	setsFlag := fs.String("set", "", "Iconify prefixes, comma-separated")
	iconsFlag := fs.String("icons", "", "icon names in one set (default: all canonical icons and aliases)")
	dataDir := fs.String("data", "data", "catalog, source pin and existing license snapshot directory")
	all := fs.Bool("all", false, "inspect every collection without generating packs")
	listCompatible := fs.Bool("list-compatible", false, "include compatible icon names in the JSON report")
	if err := fs.Parse(args); err != nil {
		return err
	}
	prefixes, names := split(*setsFlag), split(*iconsFlag)
	if flagProvided(fs, "icons") && len(names) == 0 {
		return errors.New("-icons requires a non-empty list of icon names; omit the flag to select every icon")
	}
	if fs.NArg() != 0 || (*all && len(prefixes) != 0) || (!*all && len(prefixes) == 0) {
		return errors.New("use audit -set PREFIX[,PREFIX...] or audit -all")
	}
	if len(names) > 0 && (*all || len(prefixes) != 1) {
		return errors.New("-icons applies to one set at a time")
	}
	for _, group := range [][]string{prefixes, names} {
		seen := map[string]bool{}
		for _, value := range group {
			if !validIconName(value) || seen[value] {
				return fmt.Errorf("invalid or duplicate name %q", value)
			}
			seen[value] = true
		}
	}
	pin, collections, err := loadCatalog(*dataDir)
	if err != nil {
		return err
	}
	if *all {
		for prefix := range collections {
			prefixes = append(prefixes, prefix)
		}
	}
	sort.Strings(prefixes)
	// Validate all prefixes before making the first request.
	for _, prefix := range prefixes {
		if _, ok := collections[prefix]; !ok || !validIconName(prefix) {
			return fmt.Errorf("unknown Iconify prefix %q", prefix)
		}
	}
	report := auditReport{
		SourceCommit: pin, NSGoModule: nsgoModule(), GoVersion: runtime.Version(),
		Limitations: "Source checks and NSGo ParseSVG only; no native visual equivalence or legal suitability assessment. A missing license snapshot is reported without acquisition. Compatible subsets still require generation and compilation checks.",
		Collections: make([]collectionAudit, 0, len(prefixes)),
	}
	for _, prefix := range prefixes {
		info := collections[prefix]
		set, source, url, err := fetchSet(context.Background(), pin, prefix)
		if err != nil {
			return fmt.Errorf("%s: %w", prefix, err)
		}
		row := inspectSet(set, names, *listCompatible)
		row.SourceURL, row.SourceSHA256 = url, fmt.Sprintf("%x", sha256.Sum256(source))
		row.Author, row.License = info.Author, info.License
		_, err = loadLicense(*dataDir, prefix, info.License)
		row.LicenseLocked = err == nil
		if err != nil {
			row.LicenseError = err.Error()
		}
		report.Collections = append(report.Collections, row)
	}
	encoder := json.NewEncoder(output)
	encoder.SetIndent("", "  ")
	return encoder.Encode(report)
}

func inspectSet(set iconSet, names []string, listCompatible bool) collectionAudit {
	row := collectionAudit{
		Prefix: set.Prefix, Scope: "complete collection including aliases",
		CanonicalCount: len(set.Icons), AliasCount: len(set.Aliases),
		Incompatible: []auditFailure{},
	}
	if len(names) > 0 {
		row.Scope = "selected icons"
	}
	names = selectedNames(set, names)
	row.CheckedCount = len(names)
	resolve := newResolver(set)
	// Check the entire namespace first so every participant in a collision is
	// excluded from the compatible subset, independent of traversal order.
	owners := map[string][]string{}
	for _, name := range names {
		if symbol, err := identifier(name); err == nil {
			owners[symbol] = append(owners[symbol], name)
		}
	}
	for _, name := range names {
		icon, err := renderIcon(name, resolve)
		if err == nil && len(owners[icon.symbol]) > 1 {
			err = fmt.Errorf("generated Go name collision: %v all become %s", owners[icon.symbol], icon.symbol)
		}
		if err != nil {
			row.Incompatible = append(row.Incompatible, auditFailure{name, err.Error()})
			continue
		}
		row.CompatibleCount++
		if listCompatible {
			row.CompatibleNames = append(row.CompatibleNames, name)
		}
	}
	return row
}

func nsgoModule() string {
	const path = "github.com/nsgo-dev/nsgo"
	if info, ok := debug.ReadBuildInfo(); ok {
		for _, dep := range info.Deps {
			if dep.Path == path {
				if dep.Replace != nil {
					return dep.Replace.Path + "@" + dep.Replace.Version
				}
				return dep.Path + "@" + dep.Version
			}
		}
	}
	return path + " (build metadata unavailable)"
}
