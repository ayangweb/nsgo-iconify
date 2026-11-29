// rendercheck captures real NSGo backend output for a small, explicit SVG matrix.
// Run without -output for a manual visual review; with -output it saves PNG/JSON,
// checks basic pixels and dimensions, and exits. It is not a golden-image test.
package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"image"
	"image/png"
	"math"
	"os"
	"path/filepath"
	"runtime"
	"runtime/debug"
	"time"

	flagicons "github.com/ayangweb/nsgo-iconify/icons/flag"
	"github.com/ayangweb/nsgo-iconify/icons/logos"
	"github.com/ayangweb/nsgo-iconify/icons/lucide"
	"github.com/ayangweb/nsgo-iconify/icons/noto"
	"github.com/ayangweb/nsgo-iconify/icons/struq"
	"github.com/nsgo-dev/nsgo"
	"github.com/nsgo-dev/nsgo/core"
)

type sample struct {
	Name   string     `json:"name"`
	Source string     `json:"source"`
	SVG    *core.SVG  `json:"-"`
	Color  core.Color `json:"-"`
	Ref    core.Ref   `json:"-"`
	Card   core.Ref   `json:"-"`
}

type measurement struct {
	Name      string          `json:"name"`
	Source    string          `json:"source"`
	SVGSize   [2]float32      `json:"svg_size"`
	Frame     core.Bounds     `json:"frame_points"`
	CardFrame core.Bounds     `json:"card_frame_points"`
	InkBounds image.Rectangle `json:"nonwhite_pixel_bounds"`
	InkPixels int             `json:"nonwhite_pixels"`
	RedPixels int             `json:"red_pixels"`
}

// This controlled alias fixture uses the exact horizontal-flip + quarter-turn
// wrapper asserted by TestAliasTransformKeepsBodyAndChangesOrientation. The two
// fixtures are our own drawings, not a claim about additional bundled icons.
const fixtureBody = `<path fill="#2563eb" d="M0 0h30v10H0z"/><circle fill="#f97316" cx="4" cy="3" r="2"/>`

func fixtures() []sample {
	parse := func(width, height int, body string) *core.SVG {
		return core.MustParseSVG([]byte(fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">%s</svg>`, width, height, width, height, body)))
	}
	return []sample{
		{Name: "Monochrome", Source: "lucide:search", SVG: lucide.Search()},
		{Name: "Inherited currentColor", Source: "lucide:search (parent color)", SVG: lucide.Search(), Color: core.RGB(0xd12669)},
		{Name: "Multicolor", Source: "noto:grinning-face", SVG: noto.GrinningFace()},
		{Name: "Gradients", Source: "logos:firefox", SVG: logos.Firefox()},
		{Name: "Clip paths + offset viewBox", Source: "logos:marko-icon", SVG: logos.MarkoIcon()},
		{Name: "Opacity", Source: "struq:adjust", SVG: struq.Adjust()},
		{Name: "Non-square + use transforms", Source: "flag:cn-4x3", SVG: flagicons.Cn_4x3()},
		{Name: "Alias fixture: source", Source: "controlled 30x10 fixture", SVG: parse(30, 10, fixtureBody)},
		{Name: "Alias fixture: flip + rotate", Source: "generator regression wrapper", SVG: parse(10, 30, `<g transform="rotate(90 5 5) translate(30 0) scale(-1 1)">`+fixtureBody+`</g>`)},
	}
}

func main() {
	output := flag.String("output", "", "output prefix for .png and .json; capture and exit when set")
	flag.Parse()
	var captureError error
	if *output != "" {
		// A missing display/backend callback must fail rather than hang in CI.
		watchdog := time.AfterFunc(45*time.Second, func() {
			fmt.Fprintln(os.Stderr, "native capture timed out")
			os.Exit(1)
		})
		defer watchdog.Stop()
	}
	nsgo.Run(func(cx *core.Scope) core.Node {
		cases := fixtures()
		var root core.Ref
		cards := make([]core.Node, 0, len(cases))
		for i := range cases {
			s := &cases[i]
			color := s.Color
			if color == 0 {
				color = core.RGB(0x182033)
			}
			cards = append(cards, core.View{
				Ref: &s.Card,
				Style: core.Style{Direction: core.Column, AlignItems: core.AlignCenter,
					JustifyContent: core.JustifyCenter, Gap: 8, Height: core.Pt(164),
					Background: core.RGB(0xffffff), Color: color, BorderWidth: 1,
					BorderColor: core.RGB(0xdce2eb), CornerRadius: 8},
				Children: []core.Node{
					core.Icon{SVG: s.SVG, Ref: &s.Ref, Label: s.Name,
						Style: core.Style{Width: core.Pt(96), Height: core.Pt(96)}},
					core.Text{Content: s.Name, Style: core.Style{FontSize: 13, FontWeight: core.FontWeightBold}},
					core.Text{Content: s.Source, Style: core.Style{FontSize: 11, Color: core.RGB(0x64748b)}},
				},
			})
		}
		if *output != "" {
			cx.AfterFunc(2*time.Second, func() {
				cx.Capture(nil, func(data []byte, err error) {
					if err == nil {
						err = saveCapture(*output, data, &root, cases)
					}
					captureError = err
					cx.Quit()
				})
			})
		}
		return core.View{Ref: &root, Style: core.Style{Direction: core.Column,
			Width: core.Pct(100), Height: core.Pct(100), Padding: core.All(20),
			Gap: 12, Background: core.RGB(0xf3f5f9)}, Children: []core.Node{
			core.Text{Content: "NSGo Iconify · Native SVG checks", Style: core.Style{FontSize: 22, FontWeight: core.FontWeightBold}},
			core.Text{Content: runtime.GOOS + "/" + runtime.GOARCH + " · source/parser checks do not prove identical native pixels", Style: core.Style{FontSize: 12}},
			core.View{Style: core.Style{Display: core.DisplayGrid, GridTemplateColumns: "repeat(3, 1fr)", Gap: 12, Width: core.Pct(100)}, Children: cards},
		}}
	}, nsgo.WindowSize(1000, 660), nsgo.Appearance(core.AppearanceLight))
	if captureError != nil {
		fmt.Fprintln(os.Stderr, captureError)
		os.Exit(1)
	}
}

func saveCapture(prefix string, data []byte, root *core.Ref, cases []sample) error {
	picture, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		return err
	}
	// Preserve the actual pixels even if a later assertion fails, so CI failures
	// can be inspected instead of producing an empty artifact directory.
	if err := os.MkdirAll(filepath.Dir(prefix), 0755); err != nil {
		return err
	}
	if err := os.WriteFile(prefix+".png", data, 0644); err != nil {
		return err
	}
	frame, ok := root.Bounds()
	if !ok || frame.Size.Width <= 0 || frame.Size.Height <= 0 {
		return fmt.Errorf("root has no native layout")
	}
	scaleX := float64(picture.Bounds().Dx()) / float64(frame.Size.Width)
	scaleY := float64(picture.Bounds().Dy()) / float64(frame.Size.Height)
	rows := make([]measurement, 0, len(cases))
	for i := range cases {
		s := &cases[i]
		bounds, mounted := s.Ref.Bounds()
		if !mounted {
			return fmt.Errorf("%s is not mounted", s.Name)
		}
		card, mounted := s.Card.Bounds()
		if !mounted || card.Origin.X < frame.Origin.X || card.Origin.Y < frame.Origin.Y ||
			card.Origin.X+card.Size.Width > frame.Origin.X+frame.Size.Width ||
			card.Origin.Y+card.Size.Height > frame.Origin.Y+frame.Size.Height {
			return fmt.Errorf("%s card is clipped by the native surface: %+v", s.Name, card)
		}
		x := float64(bounds.Origin.X - frame.Origin.X)
		y := float64(bounds.Origin.Y - frame.Origin.Y)
		area := image.Rect(int(math.Round(x*scaleX)), int(math.Round(y*scaleY)),
			int(math.Round((x+float64(bounds.Size.Width))*scaleX)),
			int(math.Round((y+float64(bounds.Size.Height))*scaleY)))
		if !area.In(picture.Bounds()) || area.Empty() {
			return fmt.Errorf("%s is clipped by the native surface: %v", s.Name, area)
		}
		w, h := s.SVG.Size()
		row := measurement{Name: s.Name, Source: s.Source, SVGSize: [2]float32{float32(w), float32(h)}, Frame: bounds, CardFrame: card}
		for py := area.Min.Y; py < area.Max.Y; py++ {
			for px := area.Min.X; px < area.Max.X; px++ {
				r, g, b, a := picture.At(px, py).RGBA()
				if a < 0xff00 || (r > 0xf000 && g > 0xf000 && b > 0xf000) {
					continue
				}
				row.InkPixels++
				row.InkBounds = row.InkBounds.Union(image.Rect(px, py, px+1, py+1))
				if r > 0x9000 && r > g*2 && r > b*3/2 {
					row.RedPixels++
				}
			}
		}
		if row.InkPixels < 20 {
			return fmt.Errorf("%s produced no meaningful native pixels", s.Name)
		}
		if s.Name == "Inherited currentColor" && row.RedPixels < 20 {
			return fmt.Errorf("currentColor was not inherited from its parent")
		}
		if s.Name == "Non-square + use transforms" || s.Name == "Alias fixture: source" || s.Name == "Alias fixture: flip + rotate" {
			ratio := float64(row.InkBounds.Dx()) / float64(row.InkBounds.Dy())
			if math.Abs(ratio-float64(w/h)) > 0.1 {
				return fmt.Errorf("%s changed aspect ratio: %g vs %g", s.Name, ratio, w/h)
			}
		}
		rows = append(rows, row)
	}
	report := struct {
		GOOS        string        `json:"goos"`
		GOARCH      string        `json:"goarch"`
		GoVersion   string        `json:"go_version"`
		NSGoModule  string        `json:"nsgo_module"`
		PNG         string        `json:"png"`
		PixelSize   [2]int        `json:"pixel_size"`
		Samples     []measurement `json:"samples"`
		Limitations string        `json:"limitations"`
	}{runtime.GOOS, runtime.GOARCH, runtime.Version(), nsgoModule(), filepath.Base(prefix) + ".png",
		[2]int{picture.Bounds().Dx(), picture.Bounds().Dy()}, rows,
		"Real native backend capture. Checks nonempty drawing, inherited tint and selected aspect ratios; requires visual review for gradients, clipping, opacity and transform fidelity. Not a pixel-equivalence or all-icons guarantee."}
	encoded, err := json.MarshalIndent(report, "", "  ")
	if err != nil {
		return err
	}
	if err := os.WriteFile(prefix+".json", append(encoded, '\n'), 0644); err != nil {
		return err
	}
	fmt.Printf("Captured %d native SVG samples: %s.png\n", len(rows), prefix)
	return nil
}

func nsgoModule() string {
	if info, ok := debug.ReadBuildInfo(); ok {
		for _, module := range info.Deps {
			if module.Path == "github.com/nsgo-dev/nsgo" {
				return module.Path + " " + module.Version
			}
		}
	}
	return "unknown"
}
