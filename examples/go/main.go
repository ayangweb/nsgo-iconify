package main

import (
	"github.com/ayangweb/nsgo-iconify/icons/lucide"
	"github.com/nsgo-dev/nsgo"
	"github.com/nsgo-dev/nsgo/core"
)

func main() { nsgo.Run(Root) }

func Root(*core.Scope) core.Node {
	return core.View{
		Style: core.Style{Padding: core.All(24), Gap: 12, Direction: core.Row, AlignItems: core.AlignCenter},
		Children: []core.Node{
			core.Icon{SVG: lucide.Search(), Label: "Search", Style: core.Style{FontSize: 24}},
			core.Text{Content: "Search"},
		},
	}
}
