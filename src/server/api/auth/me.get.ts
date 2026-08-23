import { getAdminSession } from '../../utils/auth'

/**
 * Who, if anyone, is signed in. Returns 200 with `identity: null` for anonymous
 * callers so the admin page can render a sign-in prompt without handling a 401.
 */
export default defineEventHandler(async (event) => {
  return { identity: await getAdminSession(event) }
})
