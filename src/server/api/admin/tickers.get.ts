import { requireAccess } from '../../utils/access'
import { listTickers } from '../../utils/queries'

export default defineEventHandler(async (event) => {
  const identity = await requireAccess(event)
  const db = useDatabase(event)
  // Includes disabled tickers, which the public endpoint hides.
  return { tickers: await listTickers(db, true), identity }
})
