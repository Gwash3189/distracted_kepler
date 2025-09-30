import type { Context } from 'hono'
import type { BlankEnv, BlankInput } from 'hono/types'
import { and, desc, eq, gte } from 'drizzle-orm'
import { messagesTable } from '../db/schema/messages'
import { db } from '../db/client'

type MessageRow = typeof messagesTable.$inferSelect

export const get = async (c: Context<BlankEnv, '/:userId/:contactId', BlankInput>): Promise<any> => {
  // we should protect against NaN etc. here too
  const userId = c.req.param('userId')
  const contactId = c.req.param('contactId')
  const from = c.req.query('from') // timestamp in unix timestamp
  const limit = c.req.query('limit') ?? '50' // we should cap this to a reasonable number

  const filters = [
    eq(messagesTable.userId, Number(userId)),
    eq(messagesTable.contactId, Number(contactId))
  ]

  // if from is provided, we filter to messages created at and after that timestamp
  // otherwise, we just get the latest 50 messages
  if (from !== undefined) {
    filters.push(gte(messagesTable.createdAt, Number(from)))
  }

  const messages: MessageRow[] = await db.query.messages.findMany({
    where: and(...filters),
    orderBy: desc(messagesTable.createdAt),
    limit: Number(limit)
  })

  return c.json({ messages })
}
