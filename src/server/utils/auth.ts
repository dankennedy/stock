import type { H3Event } from 'h3'
import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose'

/**
 * Google sign-in restricted to a single account.
 *
 * The admin area is gated by a first-party session cookie. It is issued only
 * after Google asserts an identity whose verified email matches the configured
 * allow-list of exactly one address.
 *
 * The allowed address is configuration, not source: this repository is public,
 * and a personal email address does not belong in it.
 */

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs'
/** Google mints tokens under both spellings; accept either. */
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com']

export const SESSION_COOKIE = 'stock_session'
export const OAUTH_STATE_COOKIE = 'stock_oauth'

/** Sessions are deliberately short — this guards a write surface. */
const SESSION_TTL_SECONDS = 12 * 60 * 60
const STATE_TTL_SECONDS = 10 * 60

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined

function googleJwks() {
  // createRemoteJWKSet caches and rotates keys internally.
  jwks ??= createRemoteJWKSet(new URL(GOOGLE_JWKS_URL))
  return jwks
}

export interface AuthConfig {
  clientId: string
  clientSecret: string
  sessionSecret: Uint8Array
  allowedEmail: string
}

/**
 * Reads and validates auth configuration. Throws 503 when anything is missing,
 * so an unconfigured deployment fails closed rather than exposing the admin
 * surface.
 */
export function useAuthConfig(event: H3Event): AuthConfig {
  const config = useRuntimeConfig(event)

  const clientId = config.googleClientId
  const clientSecret = config.googleClientSecret
  const sessionSecret = config.sessionSecret
  const allowedEmail = config.allowedEmail

  if (!clientId || !clientSecret || !sessionSecret || !allowedEmail) {
    throw createError({
      statusCode: 503,
      statusMessage:
        'Admin sign-in is not configured. Set NUXT_GOOGLE_CLIENT_ID, NUXT_GOOGLE_CLIENT_SECRET, NUXT_SESSION_SECRET and NUXT_ALLOWED_EMAIL. See docs/operations.md.',
    })
  }

  if (sessionSecret.length < 32) {
    throw createError({
      statusCode: 503,
      statusMessage: 'NUXT_SESSION_SECRET must be at least 32 characters.',
    })
  }

  return {
    clientId,
    clientSecret,
    sessionSecret: new TextEncoder().encode(sessionSecret),
    allowedEmail: allowedEmail.trim().toLowerCase(),
  }
}

export interface Identity {
  email: string
  name?: string
  picture?: string
}

/** True when this is the one account permitted to administer the app. */
function isAllowed(email: string | undefined, allowedEmail: string): boolean {
  return typeof email === 'string' && email.trim().toLowerCase() === allowedEmail
}

export function buildAuthorizeUrl(options: {
  clientId: string
  redirectUri: string
  state: string
  nonce: string
  loginHint: string
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT)
  url.searchParams.set('client_id', options.clientId)
  url.searchParams.set('redirect_uri', options.redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'openid email profile')
  url.searchParams.set('state', options.state)
  url.searchParams.set('nonce', options.nonce)
  // Only one account may sign in, so offer it directly rather than making the
  // user pick, but still allow switching if they are signed in as someone else.
  url.searchParams.set('login_hint', options.loginHint)
  url.searchParams.set('prompt', 'select_account')
  return url.toString()
}

/** Exchanges the authorization code and returns the verified Google identity. */
export async function exchangeCodeForIdentity(options: {
  code: string
  redirectUri: string
  nonce: string
  config: AuthConfig
}): Promise<Identity> {
  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: options.code,
      client_id: options.config.clientId,
      client_secret: options.config.clientSecret,
      redirect_uri: options.redirectUri,
      grant_type: 'authorization_code',
    }),
  })

  if (!response.ok) {
    throw createError({
      statusCode: 502,
      statusMessage: `Google token exchange failed with HTTP ${response.status}`,
    })
  }

  const tokens = (await response.json()) as { id_token?: string }
  if (!tokens.id_token) {
    throw createError({ statusCode: 502, statusMessage: 'Google returned no id_token' })
  }

  let claims
  try {
    const verified = await jwtVerify(tokens.id_token, googleJwks(), {
      issuer: GOOGLE_ISSUERS,
      audience: options.config.clientId,
    })
    claims = verified.payload as {
      email?: string
      email_verified?: boolean
      name?: string
      picture?: string
      nonce?: string
    }
  } catch (error) {
    throw createError({ statusCode: 403, statusMessage: 'Invalid Google token', cause: error })
  }

  // Binding the nonce ties this id_token to the redirect we initiated.
  if (claims.nonce !== options.nonce) {
    throw createError({ statusCode: 403, statusMessage: 'Google token nonce mismatch' })
  }

  // An unverified address could be claimed by someone who does not own it.
  if (claims.email_verified !== true) {
    throw createError({ statusCode: 403, statusMessage: 'Google account email is not verified' })
  }

  if (!isAllowed(claims.email, options.config.allowedEmail)) {
    throw createError({ statusCode: 403, statusMessage: 'This account is not permitted' })
  }

  return { email: claims.email!, name: claims.name, picture: claims.picture }
}

export async function issueSession(identity: Identity, config: AuthConfig): Promise<string> {
  return new SignJWT({ email: identity.email, name: identity.name })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer('stock')
    .setAudience('stock-admin')
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(config.sessionSecret)
}

/** Signs the OAuth state and nonce so the callback can trust them. */
export async function issueStateToken(
  payload: { state: string; nonce: string; redirect: string },
  config: AuthConfig,
): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer('stock')
    .setAudience('stock-oauth')
    .setExpirationTime(`${STATE_TTL_SECONDS}s`)
    .sign(config.sessionSecret)
}

export async function readStateToken(
  token: string,
  config: AuthConfig,
): Promise<{ state: string; nonce: string; redirect: string }> {
  try {
    const { payload } = await jwtVerify(token, config.sessionSecret, {
      issuer: 'stock',
      audience: 'stock-oauth',
    })
    return payload as unknown as { state: string; nonce: string; redirect: string }
  } catch (error) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid or expired sign-in state',
      cause: error,
    })
  }
}

/** Returns the signed-in identity, or null. Never throws for anonymous callers. */
export async function getAdminSession(event: H3Event): Promise<Identity | null> {
  const token = getCookie(event, SESSION_COOKIE)
  if (!token) return null

  let config: AuthConfig
  try {
    config = useAuthConfig(event)
  } catch {
    // Unconfigured means nobody is signed in, not an error for this caller.
    return null
  }

  try {
    const { payload } = await jwtVerify(token, config.sessionSecret, {
      issuer: 'stock',
      audience: 'stock-admin',
    })

    // Re-check the allow-list on every request, so changing it immediately
    // invalidates a session that was valid when it was issued.
    if (!isAllowed(payload.email as string | undefined, config.allowedEmail)) return null

    return { email: payload.email as string, name: payload.name as string | undefined }
  } catch {
    return null
  }
}

/** Guards every admin route. Throws 401 when not signed in. */
export async function requireAdmin(event: H3Event): Promise<Identity> {
  // Calling this first means a misconfigured deployment 503s rather than 401s,
  // which is the difference between "broken" and "sign in".
  useAuthConfig(event)

  const identity = await getAdminSession(event)
  if (!identity) {
    throw createError({ statusCode: 401, statusMessage: 'Sign-in required' })
  }
  return identity
}

/** Cookie attributes shared by the session and state cookies. */
export function cookieOptions(event: H3Event, maxAge: number) {
  const secure = getRequestURL(event).protocol === 'https:'
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  }
}

export { SESSION_TTL_SECONDS, STATE_TTL_SECONDS }
