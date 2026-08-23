import { listTickers } from '../utils/queries'

export default defineEventHandler(async (event) => {
  const db = useDatabase(event)
  return { tickers: await listTickers(db) }
})
