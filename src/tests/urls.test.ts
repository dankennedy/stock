import { describe, expect, it } from 'vitest'
import { safeRedirect } from '../server/utils/urls'

describe('safeRedirect', () => {
  it('allows same-site absolute paths', () => {
    expect(safeRedirect('/admin', '/fallback')).toBe('/admin')
    expect(safeRedirect('/admin?tab=tickers', '/fallback')).toBe('/admin?tab=tickers')
  })

  it('rejects anything that could leave the origin', () => {
    // Protocol-relative — the classic open-redirect payload.
    expect(safeRedirect('//evil.com', '/fallback')).toBe('/fallback')
    expect(safeRedirect('https://evil.com', '/fallback')).toBe('/fallback')
    expect(safeRedirect('http://evil.com', '/fallback')).toBe('/fallback')
    // Some browsers normalise a backslash to a slash, making this equivalent
    // to //evil.com.
    expect(safeRedirect('/\\evil.com', '/fallback')).toBe('/fallback')
    // Relative paths could still be same-site, but are not worth the ambiguity.
    expect(safeRedirect('admin', '/fallback')).toBe('/fallback')
  })

  it('falls back for empty and non-string input', () => {
    expect(safeRedirect('', '/fallback')).toBe('/fallback')
    expect(safeRedirect(undefined, '/fallback')).toBe('/fallback')
    expect(safeRedirect(null, '/fallback')).toBe('/fallback')
    expect(safeRedirect(['/admin'], '/fallback')).toBe('/fallback')
    expect(safeRedirect(42, '/fallback')).toBe('/fallback')
  })
})
