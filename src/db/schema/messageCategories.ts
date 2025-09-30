import { sqliteTable, integer, primaryKey } from 'drizzle-orm/sqlite-core'
import { relations, sql } from 'drizzle-orm'
import { messagesTable } from './messages'
import { categoriesTable } from './categories'

export const messageCategoriesTable = sqliteTable('message_categories', {
  messageId: integer('message_id').references(() => messagesTable.id).notNull(),
  categoryId: integer('category_id').references(() => categoriesTable.id).notNull(),
  confidence: integer('confidence').notNull().default(100), // 0-100, if using ML classification
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch('now'))`)
}, (table) => ({
  pk: primaryKey({ columns: [table.messageId, table.categoryId] })
}))

export const messageCategoriesRelations = relations(messageCategoriesTable, ({ one }) => ({
  message: one(messagesTable, {
    fields: [messageCategoriesTable.messageId],
    references: [messagesTable.id]
  }),
  category: one(categoriesTable, {
    fields: [messageCategoriesTable.categoryId],
    references: [categoriesTable.id]
  })
}))
