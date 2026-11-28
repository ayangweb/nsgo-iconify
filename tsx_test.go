package nsgoiconify_test

import (
	"encoding/base64"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/nsgo-dev/nsgo/tsx/bundler"
)

func TestTSXBundlesOnlyImportedSVGAssets(t *testing.T) {
	used := `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24z"/></svg>`
	unused := `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11"/></svg>`
	files := fstest.MapFS{
		"App.tsx": &fstest.MapFile{Data: []byte(`import { Image } from "nsgo";
import Search from "./icons/search.svg";
import Unused from "./icons/unused.svg";
export function App() { return <Image src={Search} alt="Search" />; }
`)},
		"icons/search.svg": &fstest.MapFile{Data: []byte(used)},
		"icons/unused.svg": &fstest.MapFile{Data: []byte(unused)},
	}
	bundle, err := bundler.Compile(files, "App.tsx")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(bundle, base64.StdEncoding.EncodeToString([]byte(used))) {
		t.Fatal("the imported SVG asset was not included in the TSX bundle")
	}
	if strings.Contains(bundle, base64.StdEncoding.EncodeToString([]byte(unused))) {
		t.Fatal("an unused SVG asset was included in the TSX bundle")
	}
}
