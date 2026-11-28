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
		`<path stroke="var(--color)"/>`,
		`<path stroke-miterlimit="10"/>`,
		`<clipPath clipPathUnits="objectBoundingBox"><rect width="1" height="1"/></clipPath>`,
		`<linearGradient id="g"><stop stop-color="currentColor"/></linearGradient>`,
		`<use href="https://example.org/icons.svg#p"/>`,
		`<svg viewBox="0 0 10 10"><path/></svg>`,
		`<style>.a > path {fill:red}</style><path class="a"/>`,
		`<style>@media screen {path{fill:red}}</style><path/>`,
		`<style>path {fill:red!important}</style><path/>`,
		`<style>path {mask:url(#m)}</style><path/>`,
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

func TestSupportedSVGGeometryPaintAndCSS(t *testing.T) {
	svg := makeSVG(resolvedIcon{Width: 24, Height: 16, Left: -2, Top: 3, Body: `
		<metadata><custom:record xmlns:custom="urn:fixture">license</custom:record></metadata>
		<title>Example</title><desc>Paint and geometry</desc>
		<style>/* comment */ path.a, #p {fill:currentColor;fill-rule:evenodd}</style>
		<defs><linearGradient id="g"><stop stop-color="#ff0000"/><stop offset="1" stop-color="blue"/></linearGradient>
		<clipPath id="c"><rect width="24" height="16"/></clipPath></defs>
		<g clip-path="url(#c)" transform="translate(1 2)"><path class="a" d="M0 0h10v10z"/>
		<circle cx="5" cy="5" r="2" fill="url(#g)"/><path id="p" d="M0 0h1"/></g>`})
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
