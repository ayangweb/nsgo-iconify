package main

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestRepositoryIconTreeDetection(t *testing.T) {
	root := t.TempDir()
	icons := filepath.Join(root, "icons")
	if err := os.MkdirAll(filepath.Join(icons, "lucide"), 0755); err != nil {
		t.Fatal(err)
	}
	goMod := "module " + moduleRoot + "\n\ngo " + packGo + "\n"
	if err := os.WriteFile(filepath.Join(root, "go.mod"), []byte(goMod), 0644); err != nil {
		t.Fatal(err)
	}
	if !isRepositoryIconTree(icons) {
		t.Fatal("repository icons directory was not detected")
	}
	if isRepositoryIconTree(filepath.Join(icons, "lucide")) {
		t.Fatal("a pack inside the icons directory must not be treated as the icons directory")
	}
	if isRepositoryIconTree(filepath.Join(root, "elsewhere")) {
		t.Fatal("a non-icons output directory was treated as the published pack tree")
	}

	other := t.TempDir()
	if err := os.MkdirAll(filepath.Join(other, "icons"), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(other, "go.mod"), []byte("module example.org/app\n"), 0644); err != nil {
		t.Fatal(err)
	}
	if isRepositoryIconTree(filepath.Join(other, "icons")) {
		t.Fatal("another module's icons directory must stay plain packages")
	}
}

func TestPackModuleConstantsMatchRepository(t *testing.T) {
	data, err := os.ReadFile(filepath.Join("..", "..", "go.mod"))
	if err != nil {
		t.Fatal(err)
	}
	text := string(data)
	if declaredModulePath(data) != moduleRoot {
		t.Fatalf("go.mod module is %q, want %q", declaredModulePath(data), moduleRoot)
	}
	if !strings.Contains(text, "\ngo "+packGo+"\n") {
		t.Fatalf("go.mod does not declare go %s", packGo)
	}
	if !strings.Contains(text, "github.com/nsgo-dev/nsgo "+packNSGo) {
		t.Fatalf("go.mod does not require NSGo %s", packNSGo)
	}
}

func TestGeneratedPackModuleOwnsItsGoMod(t *testing.T) {
	commit, info, lic := fixtureSet(t, fixtureSource)
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "go.mod"), []byte("module "+moduleRoot+"\n\ngo "+packGo+"\n"), 0644); err != nil {
		t.Fatal(err)
	}
	icons := filepath.Join(root, "icons")
	ctx := context.Background()
	if err := generateSet(ctx, commit, "fixture", info, nil, icons, lic, false, true); err != nil {
		t.Fatal(err)
	}
	want := "module " + moduleRoot + "/" + packDir + "/fixture\n\ngo " + packGo + "\n\nrequire github.com/nsgo-dev/nsgo " + packNSGo + "\n" + packIndirect + "\n"
	got, err := os.ReadFile(filepath.Join(icons, "fixture", "go.mod"))
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != want {
		t.Fatalf("pack go.mod = %q, want %q", got, want)
	}
	if err := checkSet(ctx, commit, "fixture", info, nil, icons, lic, false, true); err != nil {
		t.Fatal(err)
	}
	if err := generateSet(ctx, commit, "fixture", info, nil, icons, lic, false, true); err != nil {
		t.Fatal(err)
	}
	again, err := os.ReadFile(filepath.Join(icons, "fixture", "go.mod"))
	if err != nil {
		t.Fatal(err)
	}
	if string(again) != want {
		t.Fatalf("regenerated pack go.mod = %q, want %q", again, want)
	}
}
