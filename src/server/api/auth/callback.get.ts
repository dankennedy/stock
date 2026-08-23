import {
  OAUTH_STATE_COOKIE,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  cookieOptions,
  exchangeCodeForIdentity,
  issueSession,
  readStateToken,
  useAuthConfig,
} from '../../utils/auth'
import { callbackUrl, safeRedirect } from '../../utils/urls'

/** Completes the Google sign-in flow and issues the session cookie. */
export default defineEventHandler(async (event) => {
  const config = useAuthConfig(event)
  const query = getQuery(event)

  // The user declined, or Google refused.
  if (typeof query.error === 'string') {
    throw createError({ statusCode: 403, statusMessage: `Google sign-in failed: ${query.error}` })
  }

  const code = typeof query.code === 'string' ? query.code : null
  const returnedState = typeof query.state === 'string' ? query.state : null
  const stateToken = getCookie(event, OAUTH_STATE_COOKIE)

  if (!code || !returnedState || !stateToken) {
    throw createError({ statusCode: 400, statusMessage: 'Incomplete sign-in callback' })
  }

  const expected = await readStateToken(stateToken, config)

  // CSRF check: the state Google echoed must match the one we issued.
  if (expected.state !== returnedState) {
    throw createError({ statusCode: 400, statusMessage: 'Sign-in state mismatch' })
  }

  // Single-use: clear it before doing anything else.
  deleteCookie(event, OAUTH_STATE_COOKIE, cookieOptions(event, 0))

  const identity = await exchangeCodeForIdentity({
    code,
    redirectUri: callbackUrl(event),
    nonce: expected.nonce,
    config,
  })

  const session = await issueSession(identity, config)
  setCookie(event, SESSION_COOKIE, session, cookieOptions(event, SESSION_TTL_SECONDS))

  return sendRedirect(event, safeRedirect(expected.redirect, '/admin'))
})
