import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'
import { relations, sql } from 'drizzle-orm'
import { usersTable } from './users'

export const priorityRulesTable = sqliteTable('priority_rules', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').references(() => usersTable.id).notNull(),
  name: text('name').notNull(), // e.g., "Urgent keywords", "Payment issues"
  ruleType: text('rule_type').notNull(), // 'keyword', 'regex', 'contact_id', 'source'
  pattern: text('pattern').notNull(), // keyword or regex pattern
  priorityAdjustment: integer('priority_adjustment').notNull(), // -50 to +50
  enabled: integer('enabled').notNull().default(1), // 0=disabled, 1=enabled
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch('now'))`),
  updatedAt: integer('updated_at')
    .notNull()
    .default(sql`(unixepoch('now'))`)
})

export const priorityRulesRelations = relations(priorityRulesTable, ({ one }) => ({
  user: one(usersTable)
}))
