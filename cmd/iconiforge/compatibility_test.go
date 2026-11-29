package main

import (
	"strings"
	"testing"

	"github.com/nsgo-dev/nsgo/core"
)

func TestRejectFeaturesThatNSGoSilentlyIgnores(t *testing.T) {
	for _, body := range []string{
		`<mask id="m"><path d="M0 0h24v24z"/></mask><path mask="url(#m)"/>`,
		`<filter id="f"><feGaussianBlur stdDeviation="2"/></filter>`,
		`<pattern id="p"/><path fill="url(#p)"/>`,
		`<image href="data:image/png;base64,AAAA"/>`,
		`<path><animate attributeName="opacity"/></path>`,
		`<path style="filter:url(#f)"/>`,
		`<path style="/* effect */filter:url(#f)"/>`,
		`<path style="FILTER:url(#f)"/>`,
		`<path style="Stroke-Miterlimit:10"/>`,
		`<path transform="rotate(90)" transform-origin="12 12" d="M0 0h24v12z"/>`,
		`<path style="transform-box:fill-box;transform-origin:center;transform:rotate(90deg)" d="M0 0h24v12z"/>`,
		`<path style="translate:10px 5px" d="M0 0h24v12z"/>`,
		`<path style="rotate:90deg" d="M0 0h24v12z"/>`,
		`<path style="scale:2" d="M0 0h24v12z"/>`,
		`<style>path {RoTaTe:90deg}</style><path d="M0 0h24v12z"/>`,
		`<path style="FiLl:var(--color)"/>`,
		`<path style="fill:/* paint */red" d="M0 0h24v24z"/>`,
		`<path fill="blue" style="/* paint */fill:red" d="M0 0h24v24z"/>`,
		`<g color="r\65d"><path fill="currentColor" d="M0 0h24v24z"/></g>`,
		`<linearGradient id="g"><stop stop-color="r\65d"/></linearGradient><path fill="url(#g)" d="M0 0h24v24z"/>`,
		`<path stroke="red" stroke-linejoin="miter-clip" d="M0 0l10 10l10 -10"/>`,
		`<path style="stroke-linejoin:arcs" stroke="red" d="M0 0l10 10l10 -10"/>`,
		`<path fill="NONE" d="M0 0h24v24z"/>`,
		`<path fill="URL(#g)" d="M0 0h24v24z"/>`,
		`<path fill="u\72l(#g)" d="M0 0h24v24z"/>`,
		`<path style="f\69ll:red" d="M0 0h24v24z"/>`,
		`<path stroke="var(--color)"/>`,
		`<path stroke-miterlimit="10"/>`,
		`<clipPath clipPathUnits="objectBoundingBox"><rect width="1" height="1"/></clipPath>`,
		`<linearGradient id="g"><stop stop-color="currentColor"/></linearGradient>`,
		`<use href="https://example.org/icons.svg#p"/>`,
		`<path fill="url(https://example.org/paint.svg#g) red" d="M0 0h1v1z"/>`,
		`<path style="stroke:url('other.svg#g') blue"/>`,
		`<g clip-path="url(other.svg#c)"><path/></g>`,
		`<path marker-end="url(other.svg#m)"/>`,
		`<style>path {marker:url(other.svg#m)}</style><path/>`,
		`<defs><symbol id="s" viewBox="0 0 10 10"><path/></symbol></defs><use href="#s"/>`,
		`<symbol id="s" transform="scale(2)"><path/></symbol><use href="#s"/>`,
		`<switch><path systemLanguage="zh"/><path/></switch>`,
		`<g requiredFeatures="http://www.w3.org/TR/SVG11/feature#Shape"><path/></g>`,
		`<path requiredExtensions="urn:fixture"/>`,
		`<svg viewBox="0 0 10 10"><path/></svg>`,
		`<style>.a > path {fill:red}</style><path class="a"/>`,
		`<style>path/* comment */.a {fill:red}</style><path class="a" fill="blue" d="M0 0h24v24z"/>`,
		`<style>@media screen {path{fill:red}}</style><path/>`,
		`<style>path {fill:red!important}</style><path/>`,
		`<style>path {mask:url(#m)}</style><path/>`,
		`<style>path {MaSk:url(#m)}</style><path/>`,
		`<style>path {STROKE:url(other.svg#g)}</style><path/>`,
		`<style>.\61 {fill:red}</style><path class="a"/>`,
	} {
		t.Run(body, func(t *testing.T) {
			svg := makeSVG(resolvedIcon{Width: 24, Height: 24, Body: body})
			// This succeeds: parser success alone cannot establish compatibility.
			if _, err := core.ParseSVG([]byte(svg)); err != nil {
				t.Fatalf("expected a silently accepted NSGo feature, got %v", err)
			}
			if err := validateSVG(svg); err == nil {
				t.Fatal("unsupported SVG passed compatibility validation")
			}
		})
	}
}

func TestInlineStyleCommentsCannotChangeTheDeclaredPaintSilently(t *testing.T) {
	source := makeSVG(resolvedIcon{Width: 24, Height: 24,
		Body: `<path fill="blue" style="/* comment */fill:red" d="M0 0h24v24z"/>`})
	parsed, err := core.ParseSVG([]byte(source))
	if err != nil {
		t.Fatal(err)
	}
	var drawing core.Drawing
	parsed.Draw(&drawing, core.Size{Width: 24, Height: 24}, core.RGB(0x000000))
	blue := false
	for _, op := range drawing.Ops {
		if op.Kind == core.DrawFillColor && op.Color == core.RGB(0x0000ff) {
			blue = true
		}
	}
	if !blue {
		t.Fatal("recheck the compatibility rule: this NSGo version no longer ignores the commented declaration")
	}
	if err := validateSVG(source); err == nil {
		t.Fatal("source validator approved a red drawing that NSGo paints blue")
	}
}

func TestSVGSourceValidationBoundsNestingBeforeParsing(t *testing.T) {
	for _, depth := range []int{255, 256, 10000} {
		source := `<svg viewBox="0 0 24 24">` + strings.Repeat("<g>", depth) + strings.Repeat("</g>", depth) + "</svg>"
		err := validateSVG(source)
		_, parseErr := core.ParseSVG([]byte(source))
		if (err == nil) != (parseErr == nil) {
			t.Fatalf("depth %d: source check = %v, NSGo = %v", depth, err, parseErr)
		}
	}
}

func TestSVGMetadataCannotIntroduceActiveContent(t *testing.T) {
	for _, wrapper := range []string{"metadata", "title", "desc"} {
		for _, content := range []string{
			`<style>path{filter:url(#f)}</style>`,
			`<style>path{fill:red}</style>`,
			`<path id="hidden" d="M0 0h24v24z" style="filter:url(#f)"/>`,
			`<custom:record xmlns:custom="urn:fixture"><style>path{fill:red}</style></custom:record>`,
		} {
			body := "<" + wrapper + ">" + content + "</" + wrapper + `><path d="M0 0h12v12z"/><use href="#hidden"/>`
			svg := makeSVG(resolvedIcon{Width: 24, Height: 24, Body: body})
			if _, err := core.ParseSVG([]byte(svg)); err != nil {
				t.Fatal(err)
			}
			if err := validateSVG(svg); err == nil {
				t.Fatalf("metadata hid active SVG from validation: %s", body)
			}
		}
	}
}

func TestSupportedLocalReferencesAndUnconditionalSwitch(t *testing.T) {
	svg := makeSVG(resolvedIcon{Width: 24, Height: 24, Body: `
		<defs>
		<linearGradient id="g"><stop stop-color="red"/></linearGradient>
		<clipPath id="c"><rect width="24" height="24"/></clipPath>
		<symbol id="s"><path fill="url('#g') blue" d="M0 0h10v10z"/></symbol>
		<marker id="m"><path d="M0 0h1v1z"/></marker>
		</defs>
		<switch><g clip-path="url( '#c' )"><use href="#s"/></g></switch>
		<path marker-end="url(#m)" d="M0 0h10"/>
		<a href="https://example.org"><path d="M0 0h1"/></a>`})
	if err := validateSVG(svg); err != nil {
		t.Fatal(err)
	}
	if _, err := core.ParseSVG([]byte(svg)); err != nil {
		t.Fatal(err)
	}
}

func TestSupportedSVGGeometryPaintAndCSS(t *testing.T) {
	svg := makeSVG(resolvedIcon{Width: 24, Height: 16, Left: -2, Top: 3, Body: `
		<metadata><custom:record xmlns:custom="urn:fixture">license</custom:record></metadata>
		<title>Example</title><desc>Paint and geometry</desc>
		<style>/* comment */ path.a, #p {FiLl:currentColor;fill-rule:evenodd}</style>
		<defs><linearGradient id="g"><stop stop-color="#ff0000"/><stop offset="1" stop-color="blue"/></linearGradient>
		<clipPath id="c"><rect width="24" height="16"/></clipPath></defs>
		<g clip-path="url(#c)" transform="translate(1 2)"><path class="a" d="M0 0h10v10z"/>
		<circle cx="5" cy="5" r="2" fill="url(#g)"/><path id="p" d="M0 0h1"/></g>
		<text x="1" y="12" rotate="15">SVG</text>`})
	if err := validateSVG(svg); err != nil {
		t.Fatal(err)
	}
	if _, err := core.ParseSVG([]byte(svg)); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(svg, `viewBox="-2 3 24 16"`) {
		t.Fatal("source frame was lost")
	}
}

func TestSVGValidationRequiresOneCompleteDocument(t *testing.T) {
	for _, source := range []string{
		"", " ", "<path/>", `<svg/><svg/>`, `<svg/>trailing text`, `leading text<svg/>`,
		`<svg>`, `<svg></path>`,
		// An untrusted body must not terminate the generated wrapper and hide
		// the actual drawing in another document that NSGo never parses.
		makeSVG(resolvedIcon{Width: 24, Height: 24, Body: `</svg><svg><path d="M0 0h24v24z"/></svg><svg>`}),
	} {
		t.Run(source, func(t *testing.T) {
			if err := validateSVG(source); err == nil {
				t.Fatal("accepted an incomplete or multiple-root SVG document")
			}
		})
	}
	if err := validateSVG(" \n<svg><path/></svg>\n "); err != nil {
		t.Fatalf("valid document with surrounding whitespace rejected: %v", err)
	}
}
