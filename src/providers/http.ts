import { ProviderError } from './types'

/**
 * Yahoo's public endpoints reject requests without a browser-like User-Agent,
 * so every provider call sends one.
 */
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36'

const MAX_ATTEMPTS = 3

/**
 * GETs JSON with bounded retries. Retries 429 and 5xx with exponential backoff
 * because both providers are unofficial or rate-limited and transient failures
 * are expected during a multi-ticker backfill.
 */
export async function fetchJson<T>(url: string, provider: string, symbol: string): Promise<T> {
  let lastError: unknown

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
      })

      if (response.status === 429 || response.status >= 500) {
        throw new Error(`HTTP ${response.status}`)
      }
      if (!response.ok) {
        // 4xx other than 429 means a bad symbol or a changed API — do not retry.
        throw new ProviderError(provider, symbol, `HTTP ${response.status} (not retryable)`)
      }

      return (await response.json()) as T
    } catch (error) {
      if (error instanceof ProviderError) throw error
      lastError = error
      if (attempt < MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 2 ** attempt * 500))
      }
    }
  }

  throw new ProviderError(provider, symbol, `failed after ${MAX_ATTEMPTS} attempts`, lastError)
}
