/** Scope local paint/clip IDs per mounted preview; downloads keep the source. */
export function svgForPreview(svg: string, instance: string): string {
  const prefix = `preview-${instance.replace(/[^a-zA-Z0-9_-]/g, "_")}-`;
  const ids = new Map<string, string>();
  let result = svg.replace(
    /(\s)id=(['"])([^'"]+)\2/g,
    (_match, space: string, quote: string, id: string) => {
      const scoped = `${prefix}${id}`;
      ids.set(id, scoped);
      return `${space}id=${quote}${scoped}${quote}`;
    },
  );
  if (!ids.size) return svg;
  result = result.replace(
    /url\(\s*(['"]?)#([^\s)'";]+)\1\s*\)/g,
    (match, quote: string, id: string) =>
      ids.has(id) ? `url(${quote}#${ids.get(id)}${quote})` : match,
  );
  result = result.replace(
    /(\s(?:xlink:)?href=)(['"])#([^'"]+)\2/g,
    (match, start: string, quote: string, id: string) =>
      ids.has(id) ? `${start}${quote}#${ids.get(id)}${quote}` : match,
  );
  return result;
}
