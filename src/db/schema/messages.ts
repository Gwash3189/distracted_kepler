import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { relations, sql } from 'drizzle-orm'
import { contactsTable } from './contacts'
import { usersTable } from './users'
import { webhooksTable } from './webhooks'
import { messageCategoriesTable } from './messageCategories'
import { priorityModifiersTable } from './priorityModifiers'

// Represents a very basic user (direct customer) table
export const messagesTable = sqliteTable('messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  contactId: integer('contact_id').references(() => contactsTable.id).notNull(),
  webhookId: integer('webhook_id').references(() => webhooksTable.id).notNull(),
  userId: integer('user_id').references(() => usersTable.id).notNull(),
  content: text('content').notNull(),
  source: text('source').notNull(),
  priorityScore: integer('priority_score').notNull().default(50), // 0-100, higher = more urgent
  priorityCalculatedAt: integer('priority_calculated_at'),
  priorityModifierId: integer('priority_modifier_id').references(() => priorityModifiersTable.id), // optional override
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch('now'))`),
  updatedAt: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch('now'))`)
})

export const messagesRelations = relations(messagesTable, ({ one, many }) => ({
  contact: one(contactsTable, {
    fields: [messagesTable.contactId],
    references: [contactsTable.id]
  }),
  user: one(usersTable, {
    fields: [messagesTable.userId],
    references: [usersTable.id]
  }),
  webhook: one(webhooksTable, {
    fields: [messagesTable.webhookId],
    references: [webhooksTable.id]
  }),
  priorityModifier: one(priorityModifiersTable, {
    fields: [messagesTable.priorityModifierId],
    references: [priorityModifiersTable.id]
  }),
  categories: many(messageCategoriesTable)
}))
