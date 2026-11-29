package main

import (
	"context"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"testing"
)

func TestGenerationDoesNotFollowOutputSymlinks(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("creating symlinks requires Windows developer mode or administrator privileges")
	}
	for _, name := range []string{"first.go", "cache_gen.go", "upstream.json", "LICENSE", "svg", "."} {
		t.Run(name, func(t *testing.T) {
			commit, info, lic := fixtureSet(t, fixtureSource)
			dir, outside := t.TempDir(), t.TempDir()
			ctx := context.Background()
			if err := generateSet(ctx, commit, "fixture", info, nil, dir, lic, true, false); err != nil {
				t.Fatal(err)
			}
			path := filepath.Join(dir, "fixture", name)
			if err := os.RemoveAll(path); err != nil {
				t.Fatal(err)
			}
			target := outside
			if name != "." && name != "svg" {
				target = filepath.Join(outside, name)
				content := "user data"
				if name == "upstream.json" {
					content = `{"prefix":"fixture","generated_files":["first","second","third"]}`
				}
				if err := os.WriteFile(target, []byte(content), 0644); err != nil {
					t.Fatal(err)
				}
			}
			if err := os.Symlink(target, path); err != nil {
				t.Fatal(err)
			}
			before := snapshotFiles(t, outside)
			err := generateSet(ctx, commit, "fixture", info, nil, dir, lic, true, false)
			if err == nil || !strings.Contains(err.Error(), "symlink") {
				t.Fatalf("expected a symlink error, got %v", err)
			}
			if !reflect.DeepEqual(before, snapshotFiles(t, outside)) {
				t.Fatal("generation modified files outside the pack")
			}
			if entry, err := os.Lstat(path); err != nil || entry.Mode()&os.ModeSymlink == 0 {
				t.Fatalf("generation replaced the original symlink: %v", err)
			}
		})
	}
}

func TestReadOnlyCheckRejectsOutputSymlinks(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("creating symlinks requires Windows developer mode or administrator privileges")
	}
	for _, name := range []string{"first.go", "cache_gen.go", "upstream.json", "LICENSE", "svg", "."} {
		t.Run(name, func(t *testing.T) {
			commit, info, lic := fixtureSet(t, fixtureSource)
			dir, outside := t.TempDir(), t.TempDir()
			ctx := context.Background()
			if err := generateSet(ctx, commit, "fixture", info, nil, dir, lic, true, false); err != nil {
				t.Fatal(err)
			}
			path := filepath.Join(dir, "fixture", name)
			target := filepath.Join(outside, "original")
			if err := os.Rename(path, target); err != nil {
				t.Fatal(err)
			}
			if err := os.Symlink(target, path); err != nil {
				t.Fatal(err)
			}
			before := snapshotFiles(t, outside)
			if err := checkSet(ctx, commit, "fixture", info, nil, dir, lic, true, false); err == nil || !strings.Contains(err.Error(), "symlink") {
				t.Fatalf("read-only check accepted a linked output with identical bytes: %v", err)
			}
			if !reflect.DeepEqual(before, snapshotFiles(t, outside)) {
				t.Fatal("read-only check changed the linked files")
			}
		})
	}
}

func TestGenerationPreservesConflictingUnmanagedFiles(t *testing.T) {
	for _, name := range []string{"first.go", "cache_gen.go", "icons_gen_test.go", "svg/first.svg", "LICENSE", "ATTRIBUTION.md", "go.mod"} {
		t.Run(name, func(t *testing.T) {
			commit, info, lic := fixtureSet(t, fixtureSource)
			dir := t.TempDir()
			path := filepath.Join(dir, "fixture", name)
			if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(path, []byte("user-owned content\n"), 0644); err != nil {
				t.Fatal(err)
			}
			before := snapshotFiles(t, dir)
			err := generateSet(context.Background(), commit, "fixture", info, nil, dir, lic, true, true)
			if err == nil || !strings.Contains(err.Error(), "unmanaged") {
				t.Fatalf("expected an unmanaged-file conflict, got %v", err)
			}
			if !reflect.DeepEqual(before, snapshotFiles(t, dir)) {
				t.Fatal("generation overwrote a user file")
			}
		})
	}
}

func TestRegenerationDoesNotPruneHandwrittenReplacement(t *testing.T) {
	commit, info, lic := fixtureSet(t, fixtureSource)
	dir := t.TempDir()
	ctx := context.Background()
	if err := generateSet(ctx, commit, "fixture", info, nil, dir, lic, false, false); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "fixture", "second.go"), []byte("package fixture\n// Handwritten replacement.\n"), 0644); err != nil {
		t.Fatal(err)
	}
	before := snapshotFiles(t, dir)
	if err := generateSet(ctx, commit, "fixture", info, []string{"first"}, dir, lic, false, false); err == nil || !strings.Contains(err.Error(), "unmanaged") {
		t.Fatalf("expected a pruning conflict, got %v", err)
	}
	if !reflect.DeepEqual(before, snapshotFiles(t, dir)) {
		t.Fatal("failed regeneration changed the existing pack")
	}
}

func TestRegenerationPreservesUnrelatedSymlink(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("creating symlinks requires Windows developer mode or administrator privileges")
	}
	commit, info, lic := fixtureSet(t, fixtureSource)
	dir := t.TempDir()
	ctx := context.Background()
	if err := generateSet(ctx, commit, "fixture", info, nil, dir, lic, false, false); err != nil {
		t.Fatal(err)
	}
	link := filepath.Join(dir, "fixture", "notes")
	if err := os.Symlink("../notes", link); err != nil {
		t.Fatal(err)
	}
	if err := generateSet(ctx, commit, "fixture", info, nil, dir, lic, false, false); err != nil {
		t.Fatal(err)
	}
	if target, err := os.Readlink(link); err != nil || target != "../notes" {
		t.Fatalf("unrelated symlink changed: %q, %v", target, err)
	}
}
