import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { relations, sql } from 'drizzle-orm'
import { contactsTable } from './contacts'
import { webhooksTable } from './webhooks'

// Represents a very basic user (direct customer) table
export const usersTable = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email').notNull(),
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch('now'))`),
  updatedAt: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch('now'))`)
})

export const usersRelations = relations(usersTable, ({ many }) => ({
  contacts: many(contactsTable),
  webhooks: many(webhooksTable)
}))
