package main

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
)

// License text is a separate, locked generation input: Iconify's catalog gives
// a URL, not the copyright notices or the full terms needed for redistribution.
type licenseSnapshot struct {
	SPDX        string `json:"spdx"`
	CatalogURL  string `json:"catalog_url"`
	SourceURL   string `json:"source_url"`
	SHA256      string `json:"sha256"`
	TermsURL    string `json:"terms_source_url,omitempty"`
	TermsSHA256 string `json:"terms_sha256,omitempty"`
	Text        []byte `json:"-"`
	Terms       []byte `json:"-"`
}

const apacheTermsURL = "https://www.apache.org/licenses/LICENSE-2.0.txt"

func licenses(args []string) error {
	fs := flag.NewFlagSet("licenses", flag.ContinueOnError)
	setsFlag := fs.String("set", "", "Iconify prefixes, comma-separated")
	dataDir := fs.String("data", "data", "catalog and license snapshot directory")
	urlFlag := fs.String("url", "", "plain-text upstream license URL (one set only)")
	if err := fs.Parse(args); err != nil {
		return err
	}
	prefixes := split(*setsFlag)
	if fs.NArg() != 0 || len(prefixes) == 0 || (*urlFlag != "" && len(prefixes) != 1) {
		return errors.New("use licenses -set PREFIX[,PREFIX...] [-url plain-text-license-URL]")
	}
	_, collections, err := loadCatalog(*dataDir)
	if err != nil {
		return err
	}
	// Validate the entire request before refreshing the first snapshot. A typo
	// late in a comma-separated selection must not leave earlier locks changed.
	seen := make(map[string]bool, len(prefixes))
	for _, prefix := range prefixes {
		if !validIconName(prefix) || seen[prefix] {
			return fmt.Errorf("invalid or duplicate name %q", prefix)
		}
		if _, ok := collections[prefix]; !ok {
			return fmt.Errorf("unknown Iconify prefix %q", prefix)
		}
		seen[prefix] = true
	}
	for _, prefix := range prefixes {
		info := collections[prefix]
		sourceURL := *urlFlag
		if sourceURL == "" {
			sourceURL = info.License.URL
		}
		snapshot, err := fetchLicense(context.Background(), info.License, sourceURL)
		if err != nil {
			return fmt.Errorf("%s license: %w", prefix, err)
		}
		if err := saveLicense(*dataDir, prefix, snapshot); err != nil {
			return err
		}
		fmt.Printf("Locked %s license (%s) from %s\n", prefix, snapshot.SPDX, snapshot.SourceURL)
	}
	return nil
}

func loadLicense(dataDir, prefix string, info license) (licenseSnapshot, error) {
	var snapshot licenseSnapshot
	path := filepath.Join(dataDir, "licenses", prefix)
	data, err := os.ReadFile(path + ".json")
	if err != nil {
		return snapshot, err
	}
	if err := json.Unmarshal(data, &snapshot); err != nil {
		return snapshot, err
	}
	if snapshot.SPDX != info.SPDX || snapshot.CatalogURL != info.URL {
		return snapshot, fmt.Errorf("%s license metadata changed; run iconiforge licenses -set %s", prefix, prefix)
	}
	snapshot.Text, err = os.ReadFile(path + ".txt")
	if err != nil {
		return snapshot, fmt.Errorf("license snapshot text: %w", err)
	}
	if digest := fmt.Sprintf("%x", sha256.Sum256(snapshot.Text)); digest != snapshot.SHA256 {
		return snapshot, fmt.Errorf("%s license snapshot digest mismatch", prefix)
	}
	if err := validateLicenseText(snapshot.Text); err != nil {
		return snapshot, err
	}
	if info.SPDX == "Apache-2.0" {
		if snapshot.TermsURL != apacheTermsURL {
			return snapshot, fmt.Errorf("missing full Apache terms; run iconiforge licenses -set %s", prefix)
		}
		snapshot.Terms, err = os.ReadFile(path + ".terms.txt")
		if err != nil {
			return snapshot, fmt.Errorf("full license terms: %w", err)
		}
		if digest := fmt.Sprintf("%x", sha256.Sum256(snapshot.Terms)); digest != snapshot.TermsSHA256 {
			return snapshot, fmt.Errorf("%s full license terms digest mismatch", prefix)
		}
	}
	return snapshot, nil
}

func prepareLicense(ctx context.Context, dataDir, prefix string, info license, check bool) (licenseSnapshot, error) {
	snapshot, err := loadLicense(dataDir, prefix, info)
	if err == nil {
		return snapshot, err
	}
	// Only a missing lock allows acquisition. Missing/corrupt files belonging to
	// an existing lock must fail instead of silently replacing the locked input.
	if _, statErr := os.Stat(filepath.Join(dataDir, "licenses", prefix+".json")); !os.IsNotExist(statErr) {
		return snapshot, err
	}
	if check {
		return snapshot, fmt.Errorf("missing license snapshot; run iconiforge licenses -set %s", prefix)
	}
	snapshot, err = fetchLicense(ctx, info, info.URL)
	if err != nil {
		return snapshot, err
	}
	return snapshot, saveLicense(dataDir, prefix, snapshot)
}

func saveLicense(dataDir, prefix string, snapshot licenseSnapshot) error {
	data, err := json.MarshalIndent(snapshot, "", "  ")
	if err != nil {
		return err
	}
	return replaceInputs(filepath.Join(dataDir, "licenses"), map[string][]byte{
		prefix + ".json":      append(data, '\n'),
		prefix + ".txt":       snapshot.Text,
		prefix + ".terms.txt": snapshot.Terms,
	})
}

func fetchLicense(ctx context.Context, info license, sourceURL string) (licenseSnapshot, error) {
	// The catalog occasionally identifies an SPDX license without a URL. An
	// explicit -url may supply the missing text source; automatic acquisition
	// still requires a catalog URL.
	if info.SPDX == "" || sourceURL == "" {
		return licenseSnapshot{}, errors.New("incomplete license metadata")
	}
	pinnedURL, err := pinLicenseURL(ctx, sourceURL)
	if err != nil {
		return licenseSnapshot{}, err
	}
	text, err := getData(ctx, pinnedURL)
	if err != nil {
		return licenseSnapshot{}, err
	}
	if err := validateLicenseText(text); err != nil {
		return licenseSnapshot{}, err
	}
	snapshot := licenseSnapshot{SPDX: info.SPDX, CatalogURL: info.URL, SourceURL: pinnedURL, SHA256: fmt.Sprintf("%x", sha256.Sum256(text)), Text: text}
	if info.SPDX == "Apache-2.0" {
		// Some upstream LICENSE files are only short Apache notices. Preserve
		// those notices and distribute the complete standard terms alongside.
		snapshot.Terms, err = getData(ctx, apacheTermsURL)
		if err != nil {
			return snapshot, err
		}
		if err := validateLicenseText(snapshot.Terms); err != nil {
			return snapshot, err
		}
		snapshot.TermsURL = apacheTermsURL
		snapshot.TermsSHA256 = fmt.Sprintf("%x", sha256.Sum256(snapshot.Terms))
	}
	return snapshot, nil
}

func validateLicenseText(text []byte) error {
	trimmed := strings.TrimSpace(string(text))
	lower := strings.ToLower(trimmed)
	if trimmed == "" || strings.Contains(lower, "<html") || strings.Contains(lower, "<!doctype html") {
		return errors.New("license URL must return nonempty license text; use licenses -set PREFIX -url URL for the upstream text")
	}
	return nil
}

// Convert GitHub blob/raw URLs to immutable commit URLs. Other hosts are locked
// by downloaded bytes and SHA-256; generation never refetches an existing lock.
func pinLicenseURL(ctx context.Context, sourceURL string) (string, error) {
	u, err := url.Parse(sourceURL)
	if err != nil || u.Scheme != "https" || u.Host == "" {
		return "", fmt.Errorf("invalid HTTPS license URL %q", sourceURL)
	}
	parts := strings.Split(strings.Trim(u.Path, "/"), "/")
	if u.Host == "github.com" && len(parts) >= 5 && parts[2] == "blob" {
		parts = append(parts[:2], parts[3:]...)
	} else if u.Host != "raw.githubusercontent.com" || len(parts) < 4 {
		return sourceURL, nil
	}
	commit := parts[2]
	if !validCommit(commit) {
		var response struct {
			SHA string `json:"sha"`
		}
		apiURL := "https://api.github.com/repos/" + parts[0] + "/" + parts[1] + "/commits/" + url.PathEscape(commit)
		if err := getJSON(ctx, apiURL, &response); err != nil {
			return "", err
		}
		if !validCommit(response.SHA) {
			return "", errors.New("GitHub returned an invalid license source commit")
		}
		commit = response.SHA
	}
	return "https://raw.githubusercontent.com/" + strings.Join(parts[:2], "/") + "/" + commit + "/" + strings.Join(parts[3:], "/"), nil
}
