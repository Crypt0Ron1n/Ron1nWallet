/**
 * Bounded-retry, timeout-protected fetch across an ordered list of candidate
 * endpoints for the same chain/network. Tries each candidate in order; a
 * network error, timeout, or non-2xx response moves to the next candidate
 * rather than failing the whole read. Only throws once every candidate has
 * been exhausted - callers already treat that as "provider unavailable"
 * (the same failure they'd see today with a single endpoint), so this is
 * purely additive reliability, never a new failure mode.
 *
 * This does not change what data is trusted once a response arrives - each
 * provider is still responsible for validating the shape/content of what
 * it gets back (e.g. EVM's existing chain-identity checks at construction
 * time). A short, fixed backoff is used between attempts, not unbounded
 * retry - a single slow/unreachable endpoint can delay a read by at most
 * `timeoutMs * candidates.length`, never hang indefinitely.
 */

const DEFAULT_TIMEOUT_MS = 8_000;
const RETRY_BACKOFF_MS = 150;

export type ResilientFetchOptions = {
  timeoutMs?: number;
  init?: RequestInit;
};

export class ResilientFetchError extends Error {
  constructor(
    public readonly attempts: Array<{ url: string; reason: string }>
  ) {
    super(
      `All ${attempts.length} candidate endpoint(s) failed: ` +
        attempts.map((a) => `${a.url} (${a.reason})`).join('; ')
    );
    this.name = 'ResilientFetchError';
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tries each URL in order, returning the first Response that isn't a server
 * error. A 4xx response (e.g. Stellar/Algorand's 404 for a not-yet-funded
 * account) is a meaningful, deterministic answer from the chain's own
 * indexer - not a sign the endpoint itself is broken - so it is returned
 * immediately rather than triggering failover; callers already handle
 * those status codes themselves. Only a network error, a timeout, or a 5xx
 * response moves on to the next candidate. Throws ResilientFetchError (with
 * every attempt's failure reason) only if none succeed.
 */
export async function resilientFetch(
  urls: readonly string[],
  options: ResilientFetchOptions = {}
): Promise<Response> {
  if (urls.length === 0) {
    throw new Error('resilientFetch: no candidate endpoints configured.');
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const attempts: Array<{ url: string; reason: string }> = [];

  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];

    try {
      const response = await fetchWithTimeout(url, options.init, timeoutMs);

      if (response.status >= 500) {
        attempts.push({ url, reason: `HTTP ${response.status}` });
      } else {
        return response;
      }
    } catch (error) {
      const reason =
        error instanceof Error && error.name === 'AbortError'
          ? 'timeout'
          : error instanceof Error
            ? error.message
            : 'unknown error';
      attempts.push({ url, reason });
    }

    if (i < urls.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_BACKOFF_MS));
    }
  }

  throw new ResilientFetchError(attempts);
}

/** Convenience wrapper for the common "POST JSON, parse JSON" pattern. */
export async function resilientFetchJson<T = unknown>(
  urls: readonly string[],
  init?: RequestInit,
  timeoutMs?: number
): Promise<T> {
  const response = await resilientFetch(urls, { init, timeoutMs });
  return response.json();
}
