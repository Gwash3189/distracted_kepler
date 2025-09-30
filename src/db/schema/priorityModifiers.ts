import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { relations, sql } from 'drizzle-orm'
import { contactsTable } from './contacts'
import { categoriesTable } from './categories'
import { messagesTable } from './messages'

export const priorityModifiersTable = sqliteTable('priority_modifiers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(), // e.g., "Normal", "Important", "VIP", "Critical", "Urgent Category", "Low Priority"
  value: integer('value').notNull(), // -50 to +50 adjustment value
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch('now'))`),
  updatedAt: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch('now'))`)
})

export const priorityModifiersRelations = relations(priorityModifiersTable, ({ many }) => ({
  contacts: many(contactsTable),
  categories: many(categoriesTable),
  messages: many(messagesTable)
}))
