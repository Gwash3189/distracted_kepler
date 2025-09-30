import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { relations, sql } from 'drizzle-orm'
import { messageCategoriesTable } from './messageCategories'
import { usersTable } from './users'
import { priorityModifiersTable } from './priorityModifiers'

export const categoriesTable = sqliteTable('categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(), // e.g., "urgent", "complaint", "billing", "technical-support"
  priorityModifierId: integer('priority_modifier_id').references(() => priorityModifiersTable.id), // nullable
  userId: integer('user_id').references(() => usersTable.id).notNull(),
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch('now'))`),
  updatedAt: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch('now'))`)
})

export const categoriesRelations = relations(categoriesTable, ({ one, many }) => ({
  user: one(usersTable),
  priorityModifier: one(priorityModifiersTable, {
    fields: [categoriesTable.priorityModifierId],
    references: [priorityModifiersTable.id]
  }),
  messageCategories: many(messageCategoriesTable)
}))
