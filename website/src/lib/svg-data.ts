import { validateSvg } from "./svg-safety.mjs";

export type SvgChunk = Record<string, string>;
type ChunkState =
  | { status: "pending"; version: 0 }
  | { status: "ready"; version: number; value: SvgChunk }
  | { status: "error"; version: number };
type Listener = () => void;

export interface SvgSnapshot {
  svgs: SvgChunk;
  loading: boolean;
  error: boolean;
}

const pendingState: ChunkState = { status: "pending", version: 0 };
const emptySnapshot: SvgSnapshot = { svgs: {}, loading: false, error: false };
const loadingSnapshot: SvgSnapshot = { svgs: {}, loading: true, error: false };

/** Shared by the grid and detail, with bounded storage and request concurrency. */
export class SvgDataCache {
  private readonly settled = new Map<string, ChunkState>();
  private readonly pending = new Map<string, { started: boolean }>();
  private readonly listeners = new Map<string, Set<Listener>>();
  private readonly queue: string[] = [];
  private active = 0;
  private version = 0;

  constructor(
    private readonly capacity = 48,
    private readonly concurrency = 4,
    private readonly fetcher: typeof fetch = (...args) => fetch(...args),
  ) {}

  get(url: string): ChunkState | undefined {
    if (this.pending.has(url)) return pendingState;
    const state = this.settled.get(url);
    if (state) {
      this.settled.delete(url);
      this.settled.set(url, state);
    }
    return state;
  }

  subscribe(urls: readonly string[], listener: Listener): () => void {
    for (const url of urls) {
      let listeners = this.listeners.get(url);
      if (!listeners) this.listeners.set(url, (listeners = new Set()));
      listeners.add(listener);
      this.request(url);
    }
    this.drain();
    return () => {
      for (const url of urls) {
        const listeners = this.listeners.get(url);
        listeners?.delete(listener);
        if (listeners?.size) continue;
        this.listeners.delete(url);
        // A fast scroll may leave queued chunks behind. Only fetch chunks that
        // still have a consumer; started requests remain shared and cacheable.
        if (this.pending.get(url)?.started === false) this.pending.delete(url);
      }
    };
  }

  retry(urls: readonly string[]): void {
    for (const url of urls) {
      this.settled.delete(url);
      this.request(url);
      this.notify(url);
    }
    this.drain();
  }

  private request(url: string): void {
    if (this.settled.has(url) || this.pending.has(url)) return;
    this.pending.set(url, { started: false });
    this.queue.push(url);
  }

  private drain(): void {
    while (this.active < this.concurrency && this.queue.length) {
      const url = this.queue.shift()!;
      const request = this.pending.get(url);
      if (!request || request.started) continue;
      if (!this.listeners.has(url)) {
        this.pending.delete(url);
        continue;
      }
      request.started = true;
      this.active++;
      void this.fetcher(url)
        .then(async (response): Promise<SvgChunk> => {
          if (!response.ok)
            throw new Error(`Preview request failed (${response.status})`);
          if (url.endsWith(".svg"))
            return { [url]: validateSvg(await response.text(), url) };
          return (await response.json()) as SvgChunk;
        })
        .then(
          (value) =>
            this.finish(url, {
              status: "ready",
              value,
              version: ++this.version,
            }),
          () =>
            this.finish(url, { status: "error", version: ++this.version }),
        );
    }
  }

  private finish(url: string, state: ChunkState): void {
    this.pending.delete(url);
    this.settled.set(url, state);
    while (this.settled.size > this.capacity) {
      const oldest = this.settled.keys().next().value;
      if (oldest === undefined) break;
      this.settled.delete(oldest);
    }
    this.active--;
    this.notify(url);
    this.drain();
  }

  private notify(url: string): void {
    this.listeners.get(url)?.forEach((listener) => listener());
  }
}

/** A stable external-store snapshot containing only requested icon payloads. */
export function createSvgSelection(
  cache: SvgDataCache,
  icons: readonly (readonly [id: string, chunk: string])[],
) {
  const groups = new Map<string, string[]>();
  for (const [id, chunk] of icons) {
    const ids = groups.get(chunk);
    if (ids) ids.push(id);
    else groups.set(chunk, [id]);
  }
  const urls = [...groups.keys()];
  // Retain only selected SVG strings when the shared LRU evicts a chunk; a
  // mounted viewport must neither hold the entire chunk nor lose its previews.
  type SelectionState = SvgSnapshot & { version: number };
  let states: SelectionState[] | undefined;
  let snapshot = icons.length ? loadingSnapshot : emptySnapshot;

  return {
    subscribe: (listener: Listener) => cache.subscribe(urls, listener),
    getServerSnapshot: () => (icons.length ? loadingSnapshot : emptySnapshot),
    getSnapshot: (): SvgSnapshot => {
      const next = urls.map((url, index): SelectionState => {
        const state = cache.get(url);
        const previous = states?.[index];
        if (previous && (!state || state.version === previous.version))
          return previous;
        if (state?.status === "ready") {
          const svgs: SvgChunk = {};
          let error = false;
          const ids = groups.get(url)!;
          if (url.endsWith(".svg")) {
            const svg = state.value[url];
            if (ids.length === 1 && typeof svg === "string")
              svgs[ids[0]] = svg;
            else error = true;
          } else {
            for (const id of ids) {
              if (typeof state.value[id] === "string") svgs[id] = state.value[id];
              else error = true;
            }
          }
          return { svgs, loading: false, error, version: state.version };
        }
        return {
          svgs: previous?.svgs ?? {},
          loading: state?.status !== "error",
          error: state?.status === "error",
          version: state?.version ?? 0,
        };
      });
      if (states && next.every((state, index) => state === states![index]))
        return snapshot;
      states = next;
      snapshot = {
        svgs: Object.assign({}, ...states.map((state) => state.svgs)),
        loading: states.some((state) => state.loading),
        error: states.some((state) => state.error),
      };
      return snapshot;
    },
    retry: () => cache.retry(urls.filter((_, index) => states?.[index].error)),
  };
}
