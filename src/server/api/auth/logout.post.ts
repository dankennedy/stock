import { SESSION_COOKIE, cookieOptions } from '../../utils/auth'

export default defineEventHandler((event) => {
  deleteCookie(event, SESSION_COOKIE, cookieOptions(event, 0))
  return { signedOut: true }
})
