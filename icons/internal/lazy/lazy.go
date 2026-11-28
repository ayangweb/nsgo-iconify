// Package lazy contains the per-icon, zero-value cache used by generated packs.
package lazy

import (
	"sync"

	"github.com/nsgo-dev/nsgo/core"
)

// Cache parses an icon only when its accessor is called, then reuses the SVG.
// A separate zero-value Cache is emitted beside each generated icon accessor.
type Cache struct {
	once sync.Once
	svg  *core.SVG
}

// Get parses source at most once for this cache.
func (c *Cache) Get(source string) *core.SVG {
	c.once.Do(func() { c.svg = core.MustParseSVG([]byte(source)) })
	return c.svg
}
