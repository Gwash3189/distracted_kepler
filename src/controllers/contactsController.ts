import type { Context } from 'hono'
import type { BlankEnv, BlankInput } from 'hono/types'
import { desc, eq } from 'drizzle-orm'
import { db } from '../db/client'
import { contactsTable } from '../db/schema/contacts'
import * as z from 'zod'

type ContactsRow = typeof contactsTable.$inferSelect

export const ValidContactsPayload = z.object({
  data: z.object({
    email: z.email().optional(),
    name: z.string(),
    phoneNumber: z.string().optional(),
    priorityModifierId: z.number().optional()
  })
})

export const post = async (c: Context<BlankEnv, '/:userId/contact', BlankInput>): Promise<any> => {
  const userId = c.req.param('userId')
  const body = await c.req.json()
  const parsed = ValidContactsPayload.safeParse(body)

  if (!parsed.success) {
    return c.json({ error: 'Invalid payload', details: parsed.error }, 400)
  }

  const { email, name, phoneNumber } = parsed.data.data

  const [contact] = await db.insert(contactsTable).values({
    userId: Number(userId),
    email: email ?? null,
    name,
    phoneNumber: phoneNumber ?? null,
    priorityModifierId: parsed.data.data.priorityModifierId ?? null
  }).returning()

  return c.json({ contact })
}

export const get = async (c: Context<BlankEnv, '/:userId/contacts', BlankInput>): Promise<any> => {
  // we should protect against NaN etc. here too
  const userId = c.req.param('userId')

  const contacts: ContactsRow[] = await db.query.contacts.findMany({
    where: eq(contactsTable.userId, Number(userId)),
    orderBy: desc(contactsTable.createdAt)
  })

  return c.json({ contacts })
}
