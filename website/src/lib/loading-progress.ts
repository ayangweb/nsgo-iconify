import ProgressBar from "@badrap/bar-of-progress";

interface ProgressDriver {
  start(): void;
  finish(): void;
}

interface ProgressOptions {
  delay: number;
  minVisible: number;
  finishDelay: number;
  taskTimeout: number;
}

type Timer = ReturnType<typeof setTimeout>;

interface LoadingProgressOptions {
  /** Explicit view changes acknowledge the interaction even on a cache hit. */
  immediate?: boolean;
}

/** One bar for overlapping foreground tasks, without subscribing React to it. */
export class LoadingProgressController {
  private readonly tasks = new Map<symbol, Timer>();
  private readonly options: ProgressOptions;
  private startTimer: Timer | undefined;
  private finishTimer: Timer | undefined;
  private visible = false;
  private shownAt = 0;

  constructor(
    private readonly driver: ProgressDriver,
    options: Partial<ProgressOptions> = {},
  ) {
    this.options = {
      delay: 120,
      minVisible: 200,
      finishDelay: 60,
      taskTimeout: 30_000,
      ...options,
    };
  }

  start({ immediate = false }: LoadingProgressOptions = {}): () => void {
    const token = Symbol();
    const release = () => {
      const timer = this.tasks.get(token);
      if (timer === undefined) return;
      clearTimeout(timer);
      this.tasks.delete(token);
      if (!this.tasks.size) this.scheduleFinish();
    };
    // A cancelled navigation or never-settling request must not strand the bar.
    this.tasks.set(token, setTimeout(release, this.options.taskTimeout));
    clearTimeout(this.finishTimer);
    this.finishTimer = undefined;
    // A new explicit interaction needs its own feedback interval, including
    // when it reuses a bar that has already been visible for a slower request.
    if (immediate && this.visible) this.shownAt = Date.now();
    if (!this.visible) {
      if (immediate) this.show();
      else if (this.startTimer === undefined)
        this.startTimer = setTimeout(() => this.show(), this.options.delay);
    }
    return release;
  }

  private show(): void {
    clearTimeout(this.startTimer);
    this.startTimer = undefined;
    if (!this.tasks.size || this.visible) return;
    this.visible = true;
    this.shownAt = Date.now();
    this.driver.start();
  }

  reset(): void {
    for (const timer of this.tasks.values()) clearTimeout(timer);
    this.tasks.clear();
    clearTimeout(this.startTimer);
    clearTimeout(this.finishTimer);
    this.startTimer = undefined;
    this.finishTimer = undefined;
    if (this.visible) {
      this.visible = false;
      this.driver.finish();
    }
  }

  private scheduleFinish(): void {
    clearTimeout(this.startTimer);
    this.startTimer = undefined;
    if (!this.visible) return;
    const delay = Math.max(
      this.options.finishDelay,
      this.options.minVisible - (Date.now() - this.shownAt),
    );
    this.finishTimer = setTimeout(() => {
      this.finishTimer = undefined;
      if (this.tasks.size || !this.visible) return;
      this.visible = false;
      this.driver.finish();
    }, delay);
  }
}

let controller: LoadingProgressController | undefined;

export function startLoadingProgress(options?: LoadingProgressOptions): () => void {
  if (typeof window === "undefined") return () => {};
  controller ??= new LoadingProgressController(
    new ProgressBar({
      size: 2,
      color: "var(--primary)",
      className: "loading-progress",
      delay: 0,
    }),
  );
  return controller.start(options);
}

export function resetLoadingProgress(): void {
  controller?.reset();
}
