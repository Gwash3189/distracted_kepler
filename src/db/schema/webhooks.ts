import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { relations, sql } from 'drizzle-orm'
import { usersTable } from './users'
import { contactsTable } from './contacts'

export const webhooksTable = sqliteTable('webhooks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  data: text('data').notNull(),
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch('now'))`),
  updatedAt: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch('now'))`),
  originalData: text('original_data').notNull(),
  source: text('source').notNull(),
  processedAt: integer('processed_at'),
  userId: integer('user_id').references(() => usersTable.id).notNull(),
  contactId: integer('contact_id').references(() => contactsTable.id).notNull()
})

export const webhooksRelations = relations(webhooksTable, ({ one }) => ({
  user: one(usersTable, {
    fields: [webhooksTable.userId],
    references: [usersTable.id]
  }),
  contact: one(contactsTable, {
    fields: [webhooksTable.contactId],
    references: [contactsTable.id]
  })
}))
