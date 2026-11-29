package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

func TestAuditIsDeterministicReadOnlyAndMatchesGeneration(t *testing.T) {
	source := strings.Replace(fixtureSource, `"second":{"body":"`, `"second":{"body":"<mask/>`, 1)
	commit, info, lic := fixtureSet(t, source)
	dir := t.TempDir()
	if err := saveCatalog(dir, commit, map[string]collection{"fixture": info}); err != nil {
		t.Fatal(err)
	}
	before := snapshotFiles(t, dir)
	var first, second bytes.Buffer
	args := []string{"-set", "fixture", "-data", dir, "-list-compatible"}
	if err := audit(args, &first); err != nil {
		t.Fatal(err)
	}
	if err := audit(args, &second); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(first.Bytes(), second.Bytes()) {
		t.Fatal("audit report is not deterministic")
	}
	if !reflect.DeepEqual(before, snapshotFiles(t, dir)) {
		t.Fatal("audit modified the catalog or created a license snapshot")
	}
	var report auditReport
	if err := json.Unmarshal(first.Bytes(), &report); err != nil {
		t.Fatal(err)
	}
	if report.SourceCommit != commit || len(report.Collections) != 1 {
		t.Fatalf("unexpected source or collections: %+v", report)
	}
	row := report.Collections[0]
	if row.CheckedCount != 3 || row.CompatibleCount != 2 || len(row.Incompatible) != 1 || row.Incompatible[0].Name != "second" {
		t.Fatalf("unexpected findings: %+v", row)
	}
	if row.LicenseLocked || row.LicenseError == "" || row.License != info.License || row.Author != info.Author {
		t.Fatalf("missing license/author evidence: %+v", row)
	}
	if row.SourceSHA256 != fmt.Sprintf("%x", sha256.Sum256([]byte(source))) {
		t.Fatal("audit lost the raw source digest")
	}
	if !reflect.DeepEqual(row.CompatibleNames, []string{"first", "third"}) || !strings.Contains(row.Incompatible[0].Reason, "<mask>") {
		t.Fatalf("unexpected names/reason: %+v", row)
	}
	// The exact compatible list must also pass the real generator, while the
	// complete collection still fails. No alternate SVG validation path exists.
	if err := generateSet(t.Context(), commit, "fixture", info, row.CompatibleNames, t.TempDir(), lic, false, false); err != nil {
		t.Fatal(err)
	}
	if err := generateSet(t.Context(), commit, "fixture", info, nil, t.TempDir(), lic, false, false); err == nil {
		t.Fatal("generation accepted the incompatible complete collection")
	}
	if err := saveLicense(dir, "fixture", lic); err != nil {
		t.Fatal(err)
	}
	before = snapshotFiles(t, dir)
	first.Reset()
	if err := audit([]string{"-all", "-data", dir}, &first); err != nil {
		t.Fatal(err)
	}
	report = auditReport{}
	if err := json.Unmarshal(first.Bytes(), &report); err != nil {
		t.Fatal(err)
	}
	if !report.Collections[0].LicenseLocked || report.Collections[0].LicenseError != "" || len(report.Collections[0].CompatibleNames) != 0 {
		t.Fatalf("existing snapshot/default name listing mishandled: %+v", report.Collections[0])
	}
	if !reflect.DeepEqual(before, snapshotFiles(t, dir)) {
		t.Fatal("audit changed an existing license snapshot")
	}
}

func TestAuditContinuesAfterBrokenAliasChains(t *testing.T) {
	set := iconSet{
		Prefix: "fixture",
		Icons:  map[string]iconData{"valid": {Body: `<path d="M0 0h1v1z"/>`}},
		Aliases: map[string]aliasData{
			"a": {Parent: "missing"}, "b": {Parent: "missing"},
			"c": {Parent: "d"}, "d": {Parent: "c"}, "works": {Parent: "valid"},
		},
	}
	row := inspectSet(set, nil, true)
	if row.CheckedCount != 6 || row.CompatibleCount != 2 || len(row.Incompatible) != 4 {
		t.Fatalf("audit stopped early or lost results: %+v", row)
	}
	for _, failure := range row.Incompatible[:2] {
		if !strings.Contains(failure.Reason, `unknown icon "missing"`) {
			t.Fatalf("failed resolution contaminated the next alias: %+v", failure)
		}
	}
	if !reflect.DeepEqual(row.CompatibleNames, []string{"valid", "works"}) {
		t.Fatal("valid icons after broken aliases were lost")
	}
	selected := inspectSet(set, []string{"works", "missing"}, true)
	if selected.Scope != "selected icons" || selected.CheckedCount != 2 || selected.CompatibleCount != 1 || selected.Incompatible[0].Name != "missing" {
		t.Fatalf("selected icon scope mishandled: %+v", selected)
	}
}

func TestAuditRejectsInvalidRequestsBeforeDownloadsAndOutput(t *testing.T) {
	commit, info, _ := fixtureSet(t, fixtureSource)
	dir := t.TempDir()
	if err := saveCatalog(dir, commit, map[string]collection{"fixture": info}); err != nil {
		t.Fatal(err)
	}
	// No downloads, license fetches or catalog refreshes are allowed here.
	fixtureHTTP(t, nil)
	before := snapshotFiles(t, dir)
	for _, args := range [][]string{
		{}, {"-all", "-set", "fixture"}, {"-all", "-icons", "first"},
		{"-set", "fixture,other", "-icons", "first"}, {"-set", "fixture,fixture"},
		{"-set", "../escape"}, {"-set", "fixture", "-icons", "first,first"},
		{"-set", "fixture,unknown"}, {"-set", "fixture", "unexpected"},
		{"-set", "fixture", "-icons", ""}, {"-set", "fixture", "-icons", " , "},
	} {
		var output bytes.Buffer
		err := audit(append(args, "-data", dir), &output)
		if err == nil || strings.Contains(err.Error(), "unexpected request") || output.Len() != 0 {
			t.Fatalf("invalid request downloaded or emitted a report: %v: %v", args, err)
		}
	}
	var output bytes.Buffer
	if err := audit([]string{"-set", "fixture", "-data", dir}, &output); err == nil || output.Len() != 0 {
		t.Fatal("download failure should fail without emitting a partial report")
	}
	if !reflect.DeepEqual(before, snapshotFiles(t, dir)) {
		t.Fatal("failed audit modified its inputs")
	}
}
