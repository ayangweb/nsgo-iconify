package main

import (
	"encoding/xml"
	"fmt"
	"io"
	"regexp"
	"strings"
)

// core.ParseSVG deliberately ignores unknown SVG elements and some paint data.
// Check the documented v0.4.0 gaps before parsing so those gaps cannot silently
// turn into incomplete generated icons. This is a conservative source check,
// not a claim of pixel equivalence on every NSGo backend.
func validateSVG(source string) error {
	decoder := xml.NewDecoder(strings.NewReader(source))
	var stack []string
	var css strings.Builder
	metadataDepth := 0
	rootSeen := false
	for {
		token, err := decoder.Token()
		if err == io.EOF {
			if !rootSeen {
				return fmt.Errorf("SVG document has no root element")
			}
			return nil
		}
		if err != nil {
			return err
		}
		switch token := token.(type) {
		case xml.StartElement:
			name := token.Name.Local
			// Match NSGo's 256-element tree limit before accumulating our own
			// stack, including ignored metadata. Deep input must fail here too.
			if len(stack) >= 256 {
				return fmt.Errorf("SVG elements nested too deeply (maximum 256)")
			}
			if len(stack) == 0 {
				if rootSeen || name != "svg" {
					return fmt.Errorf("SVG document must have exactly one <svg> root")
				}
				rootSeen = true
			}
			stack = append(stack, name)
			if metadataDepth > 0 || name == "metadata" || name == "title" || name == "desc" {
				// NSGo still collects styles and indexes IDs below metadata.
				// A hidden stylesheet can affect the whole drawing, and <use>
				// can render a hidden shape that skipped our property checks.
				if token.Name.Space == "" || token.Name.Space == "http://www.w3.org/2000/svg" {
					switch name {
					case "svg", "g", "a", "switch", "use", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan", "defs", "symbol", "linearGradient", "radialGradient", "stop", "clipPath", "marker", "style":
						return fmt.Errorf("NSGo can activate SVG <%s> inside metadata; keep drawing content outside metadata, title and desc", name)
					}
				}
				metadataDepth++
				continue
			}
			if token.Name.Space != "" && token.Name.Space != "http://www.w3.org/2000/svg" {
				return fmt.Errorf("unsupported SVG namespace %q on <%s>", token.Name.Space, name)
			}
			switch name {
			case "svg":
				if len(stack) > 1 {
					return fmt.Errorf("NSGo does not implement nested SVG viewports")
				}
			case "g", "a", "switch", "use", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan", "defs", "symbol", "linearGradient", "radialGradient", "stop", "clipPath", "marker", "style":
			default:
				return fmt.Errorf("NSGo does not render SVG <%s>", name)
			}
			for _, attr := range token.Attr {
				if attr.Name.Local == "style" {
					if err := validateDeclarations(attr.Value, name); err != nil {
						return err
					}
				} else if err := validateProperty(attr.Name.Local, attr.Value, name); err != nil {
					return err
				}
			}
		case xml.CharData:
			if len(stack) == 0 && strings.TrimSpace(string(token)) != "" {
				return fmt.Errorf("text outside SVG root element")
			}
			if metadataDepth == 0 && len(stack) > 0 && stack[len(stack)-1] == "style" {
				css.Write(token)
			}
		case xml.EndElement:
			if metadataDepth > 0 {
				metadataDepth--
			} else if token.Name.Local == "style" {
				if err := validateStylesheet(css.String()); err != nil {
					return err
				}
				css.Reset()
			}
			stack = stack[:len(stack)-1]
		}
	}
}

func validateProperty(name, value, element string) error {
	value = strings.TrimSpace(value)
	lower := strings.ToLower(value)
	// NSGo draws symbols as groups and always chooses the first drawable
	// switch child. Neither behavior implements these source semantics.
	if element == "symbol" && (name == "viewBox" || name == "transform") {
		return fmt.Errorf("NSGo does not implement SVG symbol %s", name)
	}
	switch name {
	case "requiredFeatures", "requiredExtensions", "systemLanguage":
		if value != "" {
			return fmt.Errorf("NSGo does not evaluate SVG conditional attribute %s", name)
		}
	case "mask", "filter", "mix-blend-mode", "isolation":
		if lower == "none" || lower == "normal" || lower == "auto" {
			return nil
		}
		return fmt.Errorf("NSGo does not implement SVG %s=%q", name, value)
	case "stroke-miterlimit", "paint-order", "vector-effect", "stroke-alignment", "textLength", "lengthAdjust", "writing-mode", "unicode-bidi", "transform-origin", "transform-box":
		return fmt.Errorf("NSGo does not implement SVG %s", name)
	case "stroke-linejoin":
		if lower == "arcs" || lower == "miter-clip" {
			return fmt.Errorf("NSGo approximates SVG stroke-linejoin=%q with miter", value)
		}
	case "clipPathUnits":
		if value == "objectBoundingBox" {
			return fmt.Errorf("NSGo does not implement objectBoundingBox clip paths")
		}
	case "fill", "stroke", "color", "stop-color":
		if strings.Contains(lower, "var(") {
			return fmt.Errorf("NSGo does not implement CSS variable paint %q", value)
		}
		if name == "stop-color" && lower == "currentcolor" {
			return fmt.Errorf("NSGo does not inherit currentColor in gradient stops")
		}
		if (name == "fill" || name == "stroke") && value != lower && (lower == "none" || lower == "context-fill" || lower == "context-stroke") {
			return fmt.Errorf("NSGo does not implement SVG paint keyword spelling %q", value)
		}
	case "href":
		if (element == "use" || element == "linearGradient" || element == "radialGradient") && value != "" && !strings.HasPrefix(value, "#") {
			return fmt.Errorf("external SVG reference %q is not supported", value)
		}
	}
	switch name {
	case "fill", "stroke", "color", "stop-color", "clip-path", "marker", "marker-start", "marker-mid", "marker-end":
		if strings.Contains(value, `\`) {
			return fmt.Errorf("NSGo does not implement CSS escapes in SVG %s", name)
		}
		for _, match := range svgURLReferences.FindAllStringSubmatch(value, -1) {
			if !strings.HasPrefix(match[0], "url(") {
				return fmt.Errorf("NSGo requires lowercase url() in SVG %s references", name)
			}
			ref := strings.Trim(strings.TrimSpace(match[1]), `"'`)
			if !strings.HasPrefix(ref, "#") || len(ref) == 1 {
				return fmt.Errorf("external or empty SVG %s reference %q is not supported", name, ref)
			}
		}
	}
	return nil
}

func validateDeclarations(source, element string) error {
	// NSGo strips comments from style sheets, but not style attributes. Do
	// not approve a cleaned declaration while sending the unchanged attribute
	// to a parser that will ignore it. Sheets are cleaned by validateStylesheet.
	if strings.Contains(source, "/*") {
		return fmt.Errorf("NSGo does not implement comments in SVG style attributes")
	}
	if strings.Contains(source, `\`) {
		return fmt.Errorf("NSGo does not implement CSS escapes in SVG declarations")
	}
	for _, declaration := range strings.Split(source, ";") {
		name, value, ok := strings.Cut(declaration, ":")
		if !ok {
			continue
		}
		if strings.Contains(strings.ToLower(value), "!important") {
			return fmt.Errorf("NSGo does not implement !important in SVG CSS")
		}
		name = strings.ToLower(strings.TrimSpace(name))
		// NSGo reads SVG transform lists, but ignores CSS's independent
		// transform properties. These cannot be approved as inert metadata.
		// Keep this CSS-only: rotate is also a supported SVG text attribute.
		switch name {
		case "translate", "rotate", "scale":
			return fmt.Errorf("NSGo does not implement SVG CSS %s", name)
		}
		// CSS property names are case-insensitive. Match NSGo's normalization
		// before applying the source checks; XML attribute names retain case.
		if err := validateProperty(name, value, element); err != nil {
			return err
		}
	}
	return nil
}

var cssComments = regexp.MustCompile(`(?s)/\*.*?\*/`)
var svgURLReferences = regexp.MustCompile(`(?i)url\(\s*([^)]*)\)`)

func validateStylesheet(source string) error {
	// Match NSGo's whitespace replacement. Removing comments outright could
	// approve a compound selector that NSGo reads as a skipped descendant rule.
	source = cssComments.ReplaceAllString(source, " ")
	for strings.TrimSpace(source) != "" {
		selectors, rest, ok := strings.Cut(source, "{")
		if !ok || strings.Contains(selectors, "@") {
			return fmt.Errorf("unsupported SVG CSS rule %q", strings.TrimSpace(selectors))
		}
		declarations, next, ok := strings.Cut(rest, "}")
		if !ok || strings.Contains(declarations, "{") {
			return fmt.Errorf("unsupported nested SVG CSS rule")
		}
		for _, selector := range strings.Split(selectors, ",") {
			if selector = strings.TrimSpace(selector); selector == "" || strings.ContainsAny(selector, " \t\n\r>+~:[()\\") {
				return fmt.Errorf("NSGo does not implement SVG CSS selector %q", selector)
			}
		}
		if err := validateDeclarations(declarations, "style"); err != nil {
			return err
		}
		source = next
	}
	return nil
}
