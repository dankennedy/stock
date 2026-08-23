import type { H3Event } from 'h3'

/** The OAuth redirect URI. Must match the Google client exactly. */
export function callbackUrl(event: H3Event): string {
  return new URL('/api/auth/callback', getRequestURL(event).origin).toString()
}

/**
 * Restricts post-login redirects to same-site absolute paths, so `?redirect=`
 * cannot be used to bounce a signed-in user to another origin.
 */
export function safeRedirect(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || value.length === 0) return fallback
  // Reject anything that could be interpreted as a scheme or a protocol-relative
  // URL: "//evil.com", "https://evil.com", "\\evil.com".
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback
  return value
}
