import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { relations, sql } from 'drizzle-orm'
import { usersTable } from './users'
import { webhooksTable } from './webhooks'
import { messagesTable } from './messages'
import { priorityModifiersTable } from './priorityModifiers'

export const contactsTable = sqliteTable('contacts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email'),
  name: text('name'),
  phoneNumber: text('phone_number'),
  priorityModifierId: integer('priority_modifier_id').references(() => priorityModifiersTable.id), // nullable, defaults to no modifier
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch('now'))`),
  updatedAt: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch('now'))`),
  userId: integer('user_id').references(() => usersTable.id).notNull()
})

export const contactsRelations = relations(contactsTable, ({ one, many }) => ({
  user: one(usersTable, {
    fields: [contactsTable.userId],
    references: [usersTable.id]
  }),
  priorityModifier: one(priorityModifiersTable, {
    fields: [contactsTable.priorityModifierId],
    references: [priorityModifiersTable.id]
  }),
  webhooks: many(webhooksTable),
  messages: many(messagesTable)
}))
