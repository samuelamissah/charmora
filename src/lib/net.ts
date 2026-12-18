/**
 * Small helpers for riding out bad connections: wait until the device is back
 * online, and recognise errors that mean "the network failed" rather than
 * "the request was wrong".
 */

export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** Errors thrown by fetch (and model downloads) when the connection drops. */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") return false;
  if (error instanceof TypeError) return true;
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /failed to fetch|networkerror|network error|load failed|err_internet|err_network|connection|timed out|did not finish loading|offline/i.test(
    message,
  );
}

export function abortError() {
  return new DOMException("Aborted", "AbortError");
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Resolves straight away when online, otherwise when the connection returns. */
export function waitForOnline(signal?: AbortSignal): Promise<void> {
  if (!isOffline()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const done = () => {
      window.removeEventListener("online", done);
      signal?.removeEventListener("abort", onAbort);
      resolve();
    };
    const onAbort = () => {
      window.removeEventListener("online", done);
      reject(abortError());
    };
    window.addEventListener("online", done);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Wait for the connection, then a growing pause (1s, 2s, 4s … up to 30s). */
export async function backoff(attempt: number, signal?: AbortSignal) {
  await waitForOnline(signal);
  await sleep(Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5)), signal);
}
