import 'dotenv/config'
import { drizzle } from 'drizzle-orm/libsql'
import { webhooksRelations, webhooksTable as webhooks } from './schema/webhooks'
import { usersRelations, usersTable as users } from './schema/users'
import { contactsRelations, contactsTable as contacts } from './schema/contacts'
import { messagesRelations, messagesTable as messages } from './schema/messages'
import { messageCategoriesRelations, messageCategoriesTable as messageCategories } from './schema/messageCategories'
import { priorityModifiersTable as priorityModifiers, priorityModifiersRelations } from './schema/priorityModifiers'
import { priorityRulesTable as priorityRules, priorityRulesRelations } from './schema/priorityRules'
import { categoriesRelations, categoriesTable as categories } from './schema/categories'

// eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
const connection = process.env.VITEST
// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  ? process.env.DB_TEST_FILE_NAME!
// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  : process.env.DB_FILE_NAME!

export const db = drizzle(connection, {
  schema: {
    webhooks,
    webhooksRelations,
    users,
    usersRelations,
    contacts,
    contactsRelations,
    messages,
    messagesRelations,
    messageCategories,
    messageCategoriesRelations,
    priorityModifiers,
    priorityModifiersRelations,
    priorityRules,
    priorityRulesRelations,
    categories,
    categoriesRelations
  }
})
