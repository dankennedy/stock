import { requireAccess } from '../../../utils/access'

export default defineEventHandler(async (event) => {
  await requireAccess(event)
  const db = useDatabase(event)

  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'Missing ticker id' })

  // Soft delete by default: history is expensive to re-fetch and the unofficial
  // provider may not always be available to rebuild it. `?purge=true` is the
  // explicit opt-in to drop the stored bars as well (ON DELETE CASCADE).
  const purge = getQuery(event).purge === 'true'

  const result = purge
    ? await db.prepare('DELETE FROM tickers WHERE id = ?').bind(id).run()
    : await db.prepare('UPDATE tickers SET enabled = 0 WHERE id = ?').bind(id).run()

  if (result.meta.changes === 0) {
    throw createError({ statusCode: 404, statusMessage: `Unknown ticker: ${id}` })
  }

  return { id, purged: purge }
})
