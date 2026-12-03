function decodeEntities(value) {
  return value
    .replace(/&#(x[\da-f]+|\d+);?/gi, (_, code) =>
      String.fromCodePoint(
        code[0].toLowerCase() === "x"
          ? Number.parseInt(code.slice(1), 16)
          : Number.parseInt(code, 10),
      ),
    )
    .replace(/&colon;/gi, ":")
    .replace(/&Tab;/gi, "\t")
    .replace(/&NewLine;/gi, "\n");
}

/** Reject active SVG content while leaving valid authored markup unchanged. */
export function validateSvg(svg, id = "icon") {
  if (!/^<svg\s/i.test(svg) || !/<\/svg>\s*$/.test(svg))
    throw new Error(`${id}: invalid SVG root`);
  const decoded = decodeEntities(svg)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\\([\da-f]{1,6})\s?/gi, (_, code) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/\\(.)/g, "$1");
  if (
    /<\s*\/?\s*(?:[\w-]+:)?(?:script|foreignobject|iframe|object|embed|audio|video|link|meta|animate|animatetransform|animatemotion|set)\b/i.test(
      decoded,
    ) ||
    /\son[\w-]*\s*=/i.test(decoded) ||
    /<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|@import/i.test(decoded) ||
    /(?:javascript|vbscript)\s*:/i.test(decoded)
  ) {
    throw new Error(`${id}: unsafe SVG content`);
  }
  for (const match of decoded.matchAll(
    /(?:^|[\s])(?:[\w-]+:)?href\s*=\s*(["'])([\s\S]*?)\1/gi,
  )) {
    if (!match[2].startsWith("#"))
      throw new Error(`${id}: external SVG reference`);
  }
  for (const match of decoded.matchAll(/url\(\s*["']?([^\s)'";]+)/gi)) {
    if (!match[1].startsWith("#"))
      throw new Error(`${id}: external SVG paint reference`);
  }
  return svg;
}
