import type { H3Event } from 'h3'
import { createRemoteJWKSet, jwtVerify } from 'jose'

/**
 * Cloudflare Access puts a signed JWT on every request that passes its policy.
 * The edge already enforces the policy, but the Worker verifies the token too:
 * without that, anyone who reaches the Worker directly (a preview URL, a
 * misconfigured policy, a custom hostname added later) would bypass the check.
 */
const JWKS_CACHE = new Map<string, ReturnType<typeof createRemoteJWKSet>>()

function jwks(teamDomain: string) {
  const url = `https://${teamDomain}/cdn-cgi/access/certs`
  let cached = JWKS_CACHE.get(url)
  if (!cached) {
    // createRemoteJWKSet caches and rotates keys internally.
    cached = createRemoteJWKSet(new URL(url))
    JWKS_CACHE.set(url, cached)
  }
  return cached
}

export interface AccessIdentity {
  email: string
  subject: string
}

/**
 * Verifies the Access JWT and returns the caller's identity. Throws 401/403 on
 * any failure, and 503 if Access is not configured — failing closed, so a
 * missing secret can never silently expose the admin routes.
 */
export async function requireAccess(event: H3Event): Promise<AccessIdentity> {
  const config = useRuntimeConfig(event)
  const teamDomain = config.accessTeamDomain
  const audience = config.accessAud

  if (!teamDomain || !audience) {
    throw createError({
      statusCode: 503,
      statusMessage:
        'Admin routes are disabled: NUXT_ACCESS_TEAM_DOMAIN and NUXT_ACCESS_AUD are not set. See docs/operations.md.',
    })
  }

  const token =
    getHeader(event, 'cf-access-jwt-assertion') ?? getCookie(event, 'CF_Authorization') ?? null

  if (!token) {
    throw createError({ statusCode: 401, statusMessage: 'Missing Cloudflare Access token' })
  }

  try {
    const { payload } = await jwtVerify(token, jwks(teamDomain), {
      issuer: `https://${teamDomain}`,
      audience,
    })

    return {
      email: typeof payload.email === 'string' ? payload.email : 'unknown',
      subject: payload.sub ?? 'unknown',
    }
  } catch (error) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Invalid Cloudflare Access token',
      cause: error,
    })
  }
}
