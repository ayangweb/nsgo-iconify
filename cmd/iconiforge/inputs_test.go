package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"testing"
)

func TestCatalogWriteFailurePreservesPreviousInputs(t *testing.T) {
	dir := t.TempDir()
	old := []byte("previous catalog\n")
	if err := os.WriteFile(filepath.Join(dir, "collections.json"), old, 0644); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Join(dir, "source.json"), 0755); err != nil {
		t.Fatal(err)
	}
	if err := saveCatalog(dir, strings.Repeat("b", 40), map[string]collection{"fixture": {Name: "New"}}); err == nil {
		t.Fatal("expected a conflicting source pin path to fail")
	}
	got, err := os.ReadFile(filepath.Join(dir, "collections.json"))
	if err != nil || string(got) != string(old) {
		t.Fatalf("failed catalog refresh destroyed the previous catalog: %q, %v", got, err)
	}
}

func TestLicenseWriteFailurePreservesPreviousInputs(t *testing.T) {
	dir := t.TempDir()
	locks := filepath.Join(dir, "licenses")
	if err := os.MkdirAll(filepath.Join(locks, "fixture.json"), 0755); err != nil {
		t.Fatal(err)
	}
	text := filepath.Join(locks, "fixture.txt")
	if err := os.WriteFile(text, []byte("previous license\n"), 0644); err != nil {
		t.Fatal(err)
	}
	before := snapshotFiles(t, locks)
	if err := saveLicense(dir, "fixture", licenseSnapshot{Text: []byte("new license\n")}); err == nil {
		t.Fatal("expected a conflicting license lock path to fail")
	}
	if !reflect.DeepEqual(before, snapshotFiles(t, locks)) {
		t.Fatal("failed license refresh destroyed the previous license text")
	}
}

func TestInputRefreshRefusesSymlinks(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("creating symlinks requires Windows developer mode or administrator privileges")
	}
	for _, name := range []string{"collections.json", "source.json"} {
		t.Run(name, func(t *testing.T) {
			dir, outside := t.TempDir(), t.TempDir()
			target := filepath.Join(outside, "user.json")
			if err := os.WriteFile(target, []byte("user data\n"), 0644); err != nil {
				t.Fatal(err)
			}
			if err := os.Symlink(target, filepath.Join(dir, name)); err != nil {
				t.Fatal(err)
			}
			if err := saveCatalog(dir, strings.Repeat("b", 40), nil); err == nil {
				t.Fatal("input refresh followed a symlink")
			}
			got, err := os.ReadFile(target)
			if err != nil || string(got) != "user data\n" {
				t.Fatalf("refresh changed a linked file: %q, %v", got, err)
			}
		})
	}
}

func TestInputInstallFailureRollsBackTheWholeGroup(t *testing.T) {
	for _, failAt := range []int{1, 2, 3, 4} {
		t.Run(fmt.Sprint(failAt), func(t *testing.T) {
			dir := t.TempDir()
			for _, name := range []string{"first", "second"} {
				if err := os.WriteFile(filepath.Join(dir, name), []byte("old "+name), 0644); err != nil {
					t.Fatal(err)
				}
			}
			before := snapshotFiles(t, dir)
			calls := 0
			err := replaceInputsUsing(dir, map[string][]byte{"first": []byte("new first"), "second": []byte("new second")}, func(from, to string) error {
				calls++
				if calls == failAt {
					return errors.New("injected rename failure")
				}
				return os.Rename(from, to)
			})
			if err == nil || !strings.Contains(err.Error(), "injected rename failure") {
				t.Fatalf("expected the install failure, got %v", err)
			}
			if !reflect.DeepEqual(before, snapshotFiles(t, dir)) {
				t.Fatal("failed group replacement changed previous inputs or left staging files")
			}
		})
	}
}

func TestInputRefreshRemovesObsoleteTermsAndKeepsOtherFiles(t *testing.T) {
	dir := t.TempDir()
	if err := saveLicense(dir, "fixture", licenseSnapshot{Text: []byte("license"), Terms: []byte("old terms")}); err != nil {
		t.Fatal(err)
	}
	note := filepath.Join(dir, "licenses", "notes.txt")
	if err := os.WriteFile(note, []byte("user notes"), 0644); err != nil {
		t.Fatal(err)
	}
	if err := saveLicense(dir, "fixture", licenseSnapshot{Text: []byte("new license")}); err != nil {
		t.Fatal(err)
	}
	files := snapshotFiles(t, filepath.Join(dir, "licenses"))
	if files["fixture.txt"] != "new license" || files["notes.txt"] != "user notes" {
		t.Fatal("refresh lost license or unrelated content")
	}
	if _, ok := files["fixture.terms.txt"]; ok || len(files) != 3 {
		t.Fatal("refresh left stale terms or temporary files")
	}
}

func TestInputRollbackRemovesNewFilesAndRestoresDeletedInputs(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "deleted"), []byte("old terms"), 0644); err != nil {
		t.Fatal(err)
	}
	before := snapshotFiles(t, dir)
	err := replaceInputsUsing(dir, map[string][]byte{"created": []byte("new"), "deleted": nil, "failure": []byte("new")}, func(from, to string) error {
		if filepath.Base(from) == "failure" && filepath.Base(filepath.Dir(from)) == "new" {
			return errors.New("injected install failure")
		}
		return os.Rename(from, to)
	})
	if err == nil || !reflect.DeepEqual(before, snapshotFiles(t, dir)) {
		t.Fatalf("failed replacement did not restore the old group: %v", err)
	}
}

func TestInputRollbackFailurePreservesRecoveryFiles(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "input"), []byte("original"), 0644); err != nil {
		t.Fatal(err)
	}
	calls := 0
	err := replaceInputsUsing(dir, map[string][]byte{"input": []byte("replacement")}, func(from, to string) error {
		calls++
		if calls > 1 {
			return errors.New("injected install and recovery failure")
		}
		return os.Rename(from, to)
	})
	if err == nil || !strings.Contains(err.Error(), "recovery files preserved at") {
		t.Fatalf("missing recovery diagnostic: %v", err)
	}
	backups, globErr := filepath.Glob(filepath.Join(dir, ".iconiforge-inputs-*", "old", "input"))
	if globErr != nil || len(backups) != 1 {
		t.Fatalf("lost previous input: %v, %v", backups, globErr)
	}
	data, readErr := os.ReadFile(backups[0])
	if readErr != nil || string(data) != "original" || !strings.Contains(err.Error(), filepath.Dir(filepath.Dir(backups[0]))) {
		t.Fatalf("recovery file or reported path is incorrect: %q, %v, %v", data, readErr, err)
	}
}
