import { createHash } from "node:crypto";
import {
  readFile,
  writeFile,
  mkdir,
  readdir,
  rm,
  rename,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const websiteDirectory = path.dirname(scriptDirectory);
const repositoryDirectory = path.dirname(websiteDirectory);
const CHUNK_ICONS = 256;
const CHUNK_BYTES = 4 * 1024 * 1024;
const digest = (value) =>
  createHash("sha256").update(value).digest("hex").slice(0, 16);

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

/** Fail closed rather than altering upstream geometry, transforms, paint or paths. */
export function validateSvg(svg, id = "icon") {
  if (!/^<svg\s/i.test(svg) || !/<\/svg>\s*$/.test(svg))
    throw new Error(`${id}: invalid SVG root`);
  // CSS escapes/comments may disguise url() or @import inside style rules.
  // Decode only for validation; return the original authored SVG unchanged.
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

export function parseAccessor(source, expectedName) {
  const marker = source.match(/^\/\/ Iconify icon: ([^\s]+)$/m)?.[1];
  const packageName = source.match(/^package ([A-Za-z_][A-Za-z\d_]*)$/m)?.[1];
  const accessor = source.match(
    /^func ([A-Za-z_][A-Za-z\d_]*)\(\) \*core\.SVG \{/m,
  )?.[1];
  const quoted = source.match(
    /return cache[A-Za-z\d_]+\.get\(("(?:[^"\\]|\\.)*")\)/,
  )?.[1];
  if (
    !marker ||
    !packageName ||
    !accessor ||
    !quoted ||
    !marker.endsWith(`:${expectedName}`)
  ) {
    throw new Error(`Cannot read generated accessor for ${expectedName}`);
  }
  // strconv.Quote and JSON use the same escapes except Go's \xNN controls.
  const svg = JSON.parse(
    quoted.replace(/(?<!\\)\\x([\da-fA-F]{2})/g, "\\u00$1"),
  );
  return { id: marker, packageName, accessor, svg: validateSvg(svg, marker) };
}

function normalized(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z\d]+/g, "-")
    .replace(/^-|-$/g, "");
}

const conceptIndexes = new WeakMap();
export function conceptIds(name, concepts) {
  let matcher = conceptIndexes.get(concepts);
  if (!matcher) {
    const terms = new Map();
    let maximum = 1;
    concepts.forEach((concept, id) =>
      concept.english.forEach((term) => {
        const key = normalized(term);
        maximum = Math.max(maximum, key.split("-").length);
        terms.set(key, [...(terms.get(key) ?? []), id]);
      }),
    );
    matcher = { terms, maximum };
    conceptIndexes.set(concepts, matcher);
  }
  const words = normalized(name).split("-");
  const ids = new Set();
  for (let start = 0; start < words.length; start++) {
    for (
      let length = 1;
      length <= matcher.maximum && start + length <= words.length;
      length++
    ) {
      const matches = matcher.terms.get(
        words.slice(start, start + length).join("-"),
      );
      if (matches) for (const id of matches) ids.add(id);
    }
  }
  return [...ids].sort((a, b) => a - b);
}

async function mapLimited(values, limit, task) {
  const output = new Array(values.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, values.length) }, async () => {
      for (;;) {
        const index = cursor++;
        if (index >= values.length) return;
        output[index] = await task(values[index], index);
      }
    }),
  );
  return output;
}

export async function exportData({
  repository = repositoryDirectory,
  output = path.join(websiteDirectory, "public/data"),
} = {}) {
  const started = performance.now();
  const concepts = JSON.parse(
    await readFile(
      path.join(scriptDirectory, "semantic-concepts.json"),
      "utf8",
    ),
  );
  const catalog = JSON.parse(
    await readFile(path.join(repository, "data/collections.json"), "utf8"),
  );
  const directories = (
    await readdir(path.join(repository, "icons"), { withFileTypes: true })
  )
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const staging = `${output}.building`;
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  let bytes = 0;
  let files = 0;
  const written = new Set();
  async function asset(prefix, value, suffix = "json") {
    const content = typeof value === "string" ? value : JSON.stringify(value);
    const filename = `${prefix}.${digest(content)}.${suffix}`;
    if (!written.has(filename)) {
      await writeFile(path.join(staging, filename), content);
      written.add(filename);
      bytes += Buffer.byteLength(content);
      files++;
    }
    return `/data/${filename}`;
  }
  const collections = [];
  for (const prefix of directories) {
    const directory = path.join(repository, "icons", prefix);
    let upstream;
    try {
      upstream = JSON.parse(
        await readFile(path.join(directory, "upstream.json"), "utf8"),
      );
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    const names = [...upstream.generated_files].sort();
    if (
      names.length !== upstream.generated_icon_count ||
      new Set(names).size !== names.length
    ) {
      throw new Error(`${prefix}: generated files/count mismatch`);
    }
    const svgChunks = [];
    const tuples = [];
    let current = {};
    let currentBytes = 0;
    let currentCount = 0;
    let packageName = "";
    async function flush() {
      if (!currentCount) return;
      svgChunks.push(await asset(`${prefix}-svg-${svgChunks.length}`, current));
      current = {};
      currentBytes = 0;
      currentCount = 0;
    }
    // Bound open descriptors and memory even for the largest collection.
    for (let offset = 0; offset < names.length; offset += 512) {
      const batch = names.slice(offset, offset + 512);
      const records = await mapLimited(batch, 32, async (name) =>
        parseAccessor(
          await readFile(path.join(directory, `${name}.go`), "utf8"),
          name,
        ),
      );
      for (let i = 0; i < batch.length; i++) {
        const record = records[i];
        if (record.id !== `${prefix}:${batch[i]}`)
          throw new Error(`${prefix}: wrong generated id ${record.id}`);
        if (packageName && packageName !== record.packageName)
          throw new Error(`${prefix}: mixed Go packages`);
        packageName = record.packageName;
        const size =
          Buffer.byteLength(JSON.stringify(record.svg)) + record.id.length + 4;
        if (
          currentCount &&
          (currentCount >= CHUNK_ICONS || currentBytes + size > CHUNK_BYTES)
        )
          await flush();
        if (size > CHUNK_BYTES)
          throw new Error(`${record.id}: SVG exceeds chunk size budget`);
        current[record.id] = record.svg;
        currentBytes += size;
        currentCount++;
        tuples.push([
          batch[i],
          record.accessor,
          conceptIds(batch[i], concepts),
          svgChunks.length,
        ]);
      }
    }
    await flush();
    const index = await asset(`${prefix}-index`, { prefix, icons: tuples });
    const licenseText = await asset(
      `${prefix}-license`,
      await readFile(path.join(directory, "LICENSE"), "utf8"),
      "txt",
    );
    const attribution = await asset(
      `${prefix}-attribution`,
      await readFile(path.join(directory, "ATTRIBUTION.md"), "utf8"),
      "txt",
    );
    let licenseTerms;
    try {
      licenseTerms = await asset(
        `${prefix}-license-terms`,
        await readFile(path.join(directory, "LICENSE-TERMS"), "utf8"),
        "txt",
      );
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const samples = (catalog[prefix]?.samples ?? [])
      .filter((name) => names.includes(name))
      .slice(0, 4);
    for (const preferred of [
      "search",
      "home",
      "house",
      "star",
      "heart",
      "settings",
    ]) {
      if (samples.length >= 4) break;
      if (names.includes(preferred) && !samples.includes(preferred))
        samples.push(preferred);
    }
    if (!samples.length && names.length) samples.push(names[0]);
    collections.push({
      prefix,
      name: upstream.name,
      count: names.length,
      category: upstream.category ?? catalog[prefix]?.category ?? "Other",
      license: upstream.license,
      author: upstream.author,
      palette: Boolean(upstream.palette),
      subset: upstream.generation_scope === "subset",
      packageName,
      samples,
      index,
      svgChunks,
      licenseText,
      attribution,
      ...(licenseTerms ? { licenseTerms } : {}),
      source: {
        repository: upstream.repository,
        commit: upstream.commit,
        sourceUrl: upstream.source_url,
        sha256: upstream.source_sha256,
      },
    });
    if (collections.length % 25 === 0)
      console.log(
        `Exported ${collections.length}/${directories.length} collections · ${(bytes / 1024 ** 2).toFixed(0)} MiB`,
      );
  }
  // A version is a digest of all content-hashed assets, not a build timestamp.
  const version = digest(JSON.stringify({ concepts, collections }));
  const manifest = {
    version,
    totalIcons: collections.reduce(
      (count, collection) => count + collection.count,
      0,
    ),
    collections,
    searchShards: collections.map((collection) => collection.index),
    concepts,
  };
  const manifestContent = JSON.stringify(manifest);
  await writeFile(path.join(staging, "manifest.json"), manifestContent);
  bytes += Buffer.byteLength(manifestContent);
  files++;
  await rm(output, { recursive: true, force: true });
  await rename(staging, output);
  console.log(
    `Exported ${manifest.totalIcons.toLocaleString("en")} icons / ${collections.length} collections / ${files} files / ${(bytes / 1024 ** 2).toFixed(1)} MiB in ${((performance.now() - started) / 1000).toFixed(1)}s`,
  );
  return manifest;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  exportData().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
