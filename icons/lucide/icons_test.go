package lucide

import "testing"

func TestSearchParsesAndCaches(t *testing.T) {
	first, second := Search(), Search()
	if first == nil || first != second {
		t.Fatal("Search should return one shared parsed SVG")
	}
	w, h := first.Size()
	if w != 24 || h != 24 {
		t.Fatalf("Search size = %gx%g, want 24x24", w, h)
	}
}
