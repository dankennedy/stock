import {
  OAUTH_STATE_COOKIE,
  STATE_TTL_SECONDS,
  buildAuthorizeUrl,
  cookieOptions,
  issueStateToken,
  useAuthConfig,
} from '../../utils/auth'
import { callbackUrl, safeRedirect } from '../../utils/urls'

/** Starts the Google sign-in flow. */
export default defineEventHandler(async (event) => {
  const config = useAuthConfig(event)

  const state = crypto.randomUUID()
  const nonce = crypto.randomUUID()
  const redirect = safeRedirect(getQuery(event).redirect, '/admin')

  // state and nonce travel in a signed, short-lived cookie so the callback can
  // verify both without any server-side storage.
  const stateToken = await issueStateToken({ state, nonce, redirect }, config)
  setCookie(event, OAUTH_STATE_COOKIE, stateToken, cookieOptions(event, STATE_TTL_SECONDS))

  return sendRedirect(
    event,
    buildAuthorizeUrl({
      clientId: config.clientId,
      redirectUri: callbackUrl(event),
      state,
      nonce,
      loginHint: config.allowedEmail,
    }),
  )
})
