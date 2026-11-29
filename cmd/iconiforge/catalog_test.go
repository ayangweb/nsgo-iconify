package main

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func TestCatalogPreservesOptionalLicenseURLs(t *testing.T) {
	commit := strings.Repeat("a", 40)
	fixtureHTTP(t, map[string]string{
		rawBase + "/" + commit + "/collections.json": `{"fixture":{"name":"Fixture","author":{"name":"Authors"},"license":{"title":"MIT","spdx":"MIT"}}}`,
	})
	collections, err := fetchCatalog(commit)
	if err != nil {
		t.Fatal("the official catalog permits an omitted license URL:", err)
	}
	info, ok := collections["fixture"]
	if !ok || info.License.URL != "" || info.License.SPDX != "MIT" {
		t.Fatalf("catalog metadata changed: %+v", collections)
	}
	dir := t.TempDir()
	if err := saveCatalog(dir, commit, collections); err != nil {
		t.Fatal(err)
	}
	if _, loaded, err := loadCatalog(dir); err != nil || loaded["fixture"].License.SPDX != "MIT" {
		t.Fatalf("cannot reload catalog with an omitted URL: %v", err)
	}
}

func TestInvalidCatalogCannotProduceAnEmptySuccessfulAudit(t *testing.T) {
	fixtureHTTP(t, nil)
	for _, catalog := range []string{
		"null", "{}", `{"../escape":{"name":"Bad"}}`,
		`{"fixture":{"name":"Fixture","author":{"name":"Authors"},"license":{}}}`,
	} {
		t.Run(catalog, func(t *testing.T) {
			dir := t.TempDir()
			pin, err := json.Marshal(sourcePin{Commit: strings.Repeat("a", 40)})
			if err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(filepath.Join(dir, "source.json"), pin, 0644); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(filepath.Join(dir, "collections.json"), []byte(catalog), 0644); err != nil {
				t.Fatal(err)
			}
			before := snapshotFiles(t, dir)
			var report bytes.Buffer
			if err := audit([]string{"-all", "-data", dir}, &report); err == nil || strings.Contains(err.Error(), "unexpected request") {
				t.Fatalf("invalid catalog must fail before downloads: %v", err)
			}
			if report.Len() != 0 || !reflect.DeepEqual(before, snapshotFiles(t, dir)) {
				t.Fatal("invalid catalog produced a report or modified inputs")
			}
		})
	}
}
