package main

import (
	"context"
	"crypto/sha256"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

type fixtureTransport func(*http.Request) (*http.Response, error)

func (f fixtureTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

// No generator regression test uses the network. Unexpected requests fail.
func fixtureHTTP(t *testing.T, fixtures map[string]string) {
	t.Helper()
	previous := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = previous })
	http.DefaultTransport = fixtureTransport(func(r *http.Request) (*http.Response, error) {
		data, ok := fixtures[r.URL.String()]
		if !ok {
			return nil, fmt.Errorf("unexpected request: %s", r.URL)
		}
		return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(strings.NewReader(data)), Header: make(http.Header)}, nil
	})
}

func TestLicenseSnapshotPinsAndPreservesCopyrightNotices(t *testing.T) {
	commit := strings.Repeat("a", 40)
	text := "ISC License\nCopyright Fixture Authors\nPermission notice\n\nMIT License\nCopyright Inherited Authors\n"
	info := license{Title: "ISC", SPDX: "ISC", URL: "https://github.com/fixture/icons/blob/main/LICENSE"}
	sourceURL := "https://raw.githubusercontent.com/fixture/icons/" + commit + "/LICENSE"
	fixtureHTTP(t, map[string]string{
		"https://api.github.com/repos/fixture/icons/commits/main": `{"sha":"` + commit + `"}`,
		sourceURL: text,
	})
	dir := t.TempDir()
	snapshot, err := prepareLicense(context.Background(), dir, "fixture", info, false)
	if err != nil {
		t.Fatal(err)
	}
	if snapshot.SourceURL != sourceURL || snapshot.SHA256 != fmt.Sprintf("%x", sha256.Sum256([]byte(text))) || string(snapshot.Text) != text {
		t.Fatalf("unexpected license snapshot: %+v", snapshot)
	}
	// Existing locks are reused without HTTP, including in read-only checks.
	fixtureHTTP(t, nil)
	loaded, err := prepareLicense(context.Background(), dir, "fixture", info, true)
	if err != nil || string(loaded.Text) != text {
		t.Fatalf("load locked license: %v", err)
	}
	if err := os.WriteFile(filepath.Join(dir, "licenses", "fixture.txt"), []byte("changed"), 0644); err != nil {
		t.Fatal(err)
	}
	if _, err := loadLicense(dir, "fixture", info); err == nil || !strings.Contains(err.Error(), "digest mismatch") {
		t.Fatalf("tampered license was not rejected: %v", err)
	}
	if err := os.Remove(filepath.Join(dir, "licenses", "fixture.txt")); err != nil {
		t.Fatal(err)
	}
	if _, err := prepareLicense(context.Background(), dir, "fixture", info, false); err == nil || strings.Contains(err.Error(), "unexpected request") {
		t.Fatalf("an incomplete existing snapshot must fail without refetching: %v", err)
	}
}

func TestLicenseMetadataChangeRequiresRefresh(t *testing.T) {
	dir := t.TempDir()
	info := license{SPDX: "MIT", URL: "https://example.org/LICENSE"}
	text := []byte("MIT License\nCopyright Fixture Authors\n")
	snapshot := licenseSnapshot{SPDX: "ISC", CatalogURL: info.URL, SourceURL: info.URL, SHA256: fmt.Sprintf("%x", sha256.Sum256(text)), Text: text}
	if err := saveLicense(dir, "fixture", snapshot); err != nil {
		t.Fatal(err)
	}
	if _, err := loadLicense(dir, "fixture", info); err == nil || !strings.Contains(err.Error(), "metadata changed") {
		t.Fatalf("changed SPDX license was not rejected: %v", err)
	}
	if _, err := prepareLicense(context.Background(), t.TempDir(), "missing", info, true); err == nil {
		t.Fatal("check mode must not download or create missing license locks")
	}
}

func TestApacheNoticeAlsoBundlesFullTerms(t *testing.T) {
	info := license{SPDX: "Apache-2.0", URL: "https://example.org/LICENSE"}
	notice, terms := "Copyright Fixture Authors\nLicensed under Apache 2.0\n", "Apache License\nVersion 2.0\nFull fixture terms\n"
	fixtureHTTP(t, map[string]string{info.URL: notice, apacheTermsURL: terms})
	dir := t.TempDir()
	snapshot, err := prepareLicense(context.Background(), dir, "fixture", info, false)
	if err != nil {
		t.Fatal(err)
	}
	if string(snapshot.Text) != notice || string(snapshot.Terms) != terms || snapshot.TermsURL != apacheTermsURL {
		t.Fatalf("license snapshot lost upstream notices or standard terms: %+v", snapshot)
	}
	if _, err := loadLicense(dir, "fixture", info); err != nil {
		t.Fatal(err)
	}
	if err := writeSet("commit", "fixture", collection{License: info}, iconSet{}, nil, nil, filepath.Join(dir, "icons"), "source-url", snapshot, false, false); err != nil {
		t.Fatal(err)
	}
	for name, want := range map[string]string{"LICENSE": notice, "LICENSE-TERMS": terms} {
		data, err := os.ReadFile(filepath.Join(dir, "icons", "fixture", name))
		if err != nil || string(data) != want {
			t.Fatalf("%s = %q, %v", name, data, err)
		}
	}
}

func TestExplicitLicenseURLWhenCatalogOmitsURL(t *testing.T) {
	// Some catalog entries carry an SPDX identifier but no license URL. The
	// explicit -url path must still lock the supplied upstream text, while
	// automatic acquisition remains unavailable.
	info := license{Title: "MIT", SPDX: "MIT"}
	explicit := "https://example.org/explicit-license.txt"
	text := "MIT License\nCopyright Fixture Authors\n"
	fixtureHTTP(t, map[string]string{explicit: text})
	snapshot, err := fetchLicense(context.Background(), info, explicit)
	if err != nil {
		t.Fatal(err)
	}
	if snapshot.CatalogURL != "" || snapshot.SourceURL != explicit || string(snapshot.Text) != text {
		t.Fatalf("explicit license URL was not preserved: %+v", snapshot)
	}
	if _, err := prepareLicense(context.Background(), t.TempDir(), "fixture", info, false); err == nil || !strings.Contains(err.Error(), "incomplete license metadata") {
		t.Fatalf("automatic acquisition without a catalog URL must fail: %v", err)
	}
}

func TestLicenseTextRejectsHTMLAndEmptyDocuments(t *testing.T) {
	for _, text := range []string{"", " \n", "<!DOCTYPE html><html>License page</html>"} {
		if err := validateLicenseText([]byte(text)); err == nil {
			t.Errorf("accepted invalid license text %q", text)
		}
	}
}

func TestInvalidLicenseSelectionsFailBeforeAcquisitionOrWrites(t *testing.T) {
	commit, info, _ := fixtureSet(t, fixtureSource)
	dir := t.TempDir()
	if err := saveCatalog(dir, commit, map[string]collection{"fixture": info}); err != nil {
		t.Fatal(err)
	}
	before := snapshotFiles(t, dir)
	fixtureHTTP(t, nil)
	for _, selected := range []string{"fixture,unknown", "fixture,fixture", "fixture,../escape"} {
		err := licenses([]string{"-set", selected, "-data", dir})
		if err == nil || strings.Contains(err.Error(), "unexpected request") {
			t.Fatalf("invalid license selection should fail before HTTP: %q: %v", selected, err)
		}
		if !reflect.DeepEqual(before, snapshotFiles(t, dir)) {
			t.Fatal("invalid license selection changed existing inputs")
		}
	}
}

func TestLicenseCommandRefreshesEveryValidatedSelection(t *testing.T) {
	commit, info, _ := fixtureSet(t, fixtureSource)
	dir := t.TempDir()
	if err := saveCatalog(dir, commit, map[string]collection{"fixture": info, "other": info}); err != nil {
		t.Fatal(err)
	}
	text := "MIT License\nCopyright Fixture Authors\n"
	fixtureHTTP(t, map[string]string{info.License.URL: text})
	if err := licenses([]string{"-set", "fixture,other", "-data", dir}); err != nil {
		t.Fatal(err)
	}
	for _, prefix := range []string{"fixture", "other"} {
		loaded, err := loadLicense(dir, prefix, info.License)
		if err != nil || string(loaded.Text) != text {
			t.Fatalf("%s: missing or invalid refreshed lock: %v", prefix, err)
		}
	}
}
