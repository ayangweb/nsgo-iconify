package main

import (
	"github.com/ayangweb/nsgo-iconify/icons/bi"
	"github.com/ayangweb/nsgo-iconify/icons/heroicons"
	"github.com/ayangweb/nsgo-iconify/icons/lucide"
	"github.com/ayangweb/nsgo-iconify/icons/mdi"
	simpleicons "github.com/ayangweb/nsgo-iconify/icons/simple-icons"
	"github.com/ayangweb/nsgo-iconify/icons/tabler"
	"github.com/nsgo-dev/nsgo"
	"github.com/nsgo-dev/nsgo/core"
)

func main() { nsgo.Run(Root) }

func Root(*core.Scope) core.Node {
	return core.View{
		Style: core.Style{Padding: core.All(24), Gap: 12, Direction: core.Row, AlignItems: core.AlignCenter},
		Children: []core.Node{
			core.Icon{SVG: lucide.Search(), Label: "Search", Style: core.Style{FontSize: 24}},
			core.Icon{SVG: bi.Search(), Label: "Search (Bootstrap)", Style: core.Style{FontSize: 24}},
			core.Icon{SVG: heroicons.MagnifyingGlass(), Label: "Search (Heroicons)", Style: core.Style{FontSize: 24}},
			core.Icon{SVG: mdi.Magnify(), Label: "Search (MDI)", Style: core.Style{FontSize: 24}},
			core.Icon{SVG: tabler.Search(), Label: "Search (Tabler)", Style: core.Style{FontSize: 24}},
			core.Icon{SVG: simpleicons.Github(), Label: "GitHub", Style: core.Style{FontSize: 24}},
			core.Text{Content: "Offline icons"},
		},
	}
}
