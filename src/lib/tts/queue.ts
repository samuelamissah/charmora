/**
 * Runs speech jobs one at a time, lowest priority number first.
 *
 * Generating several sentences at once makes each of them slower, so the
 * sentence the listener is waiting for would be held up by read-ahead work.
 * Jobs whose AbortSignal fires before they start are dropped.
 */
export interface QueueOptions {
  /** Lower runs first. Use the sentence index; previews use -1. */
  priority?: number;
  signal?: AbortSignal;
}

interface Job<T> {
  run: () => Promise<T>;
  priority: number;
  order: number;
  signal?: AbortSignal;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

export function abortError() {
  return new DOMException("Aborted", "AbortError");
}

export class SerialQueue {
  private jobs: Job<unknown>[] = [];
  private running = 0;
  private counter = 0;

  /** How many jobs may run at once (1 for on-device speech). */
  constructor(private readonly concurrency = 1) {}

  add<T>(run: () => Promise<T>, options: QueueOptions = {}): Promise<T> {
    if (options.signal?.aborted) return Promise.reject(abortError());
    return new Promise<T>((resolve, reject) => {
      const job: Job<T> = {
        run,
        priority: options.priority ?? 0,
        order: this.counter++,
        signal: options.signal,
        resolve,
        reject,
      };
      options.signal?.addEventListener(
        "abort",
        () => {
          const at = this.jobs.indexOf(job as Job<unknown>);
          if (at >= 0) {
            this.jobs.splice(at, 1);
            reject(abortError());
          }
        },
        { once: true },
      );
      this.jobs.push(job as Job<unknown>);
      this.jobs.sort((a, b) => a.priority - b.priority || a.order - b.order);
      void this.next();
    });
  }

  clear() {
    for (const job of this.jobs) job.reject(abortError());
    this.jobs = [];
  }

  private async next() {
    if (this.running >= this.concurrency) return;
    const job = this.jobs.shift();
    if (!job) return;
    this.running += 1;
    void this.next();
    try {
      job.resolve(await job.run());
    } catch (error) {
      job.reject(error);
    } finally {
      this.running -= 1;
      void this.next();
    }
  }
}
