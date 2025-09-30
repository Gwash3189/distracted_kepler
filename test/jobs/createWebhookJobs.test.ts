import { expect, describe, it, beforeEach, afterEach } from 'vitest'
import { db } from '../../src/db/client'
import { job } from '../../src/jobs/createWebhookJob'
import { usersTable } from '../../src/db/schema/users'
import { webhooksTable } from '../../src/db/schema/webhooks'
import { contactsTable } from '../../src/db/schema/contacts'
import { priorityModifiersTable } from '../../src/db/schema/priorityModifiers'
import { messagesTable } from '../../src/db/schema/messages'
import { messageCategoriesTable } from '../../src/db/schema/messageCategories'
import { categoriesTable } from '../../src/db/schema/categories'

describe('createWebhookJob', () => {
  describe('job', () => {
    describe('when given valid data', () => {
      let userId: number

      beforeEach(async () => {
        // Clear database in correct order
        await db.delete(messageCategoriesTable).run()
        await db.delete(messagesTable).run()
        await db.delete(webhooksTable).run()
        await db.delete(categoriesTable).run()
        await db.delete(contactsTable).run()
        await db.delete(priorityModifiersTable).run()
        await db.delete(usersTable).run()

        const [user] = await db.insert(usersTable).values({
          email: 'test@example.com'
        }).returning()
        userId = user.id
      })

      afterEach(async () => {
        await db.delete(messageCategoriesTable).run()
        await db.delete(messagesTable).run()
        await db.delete(webhooksTable).run()
        await db.delete(categoriesTable).run()
        await db.delete(contactsTable).run()
        await db.delete(priorityModifiersTable).run()
        await db.delete(usersTable).run()
      })

      it('inserts a webhook record', async () => {
        const webhookJson = {
          data: {
            source: 'sms',
            userId,
            message: 'Test message',
            contactInformation: { email: 'contact@test.com' }
          }
        }

        await job(webhookJson)

        const webhooks = await db.select().from(webhooksTable)
        expect(webhooks.length).toBe(1)
        expect(webhooks[0].data).toBe('Test message')
        expect(webhooks[0].source).toBe('sms')
      })

      describe('when the contact does not already exist', () => {
        it('inserts a contact record', async () => {
          const webhookJson = {
            data: {
              source: 'sms',
              userId,
              message: 'Test message',
              contactInformation: {
                email: 'newcontact@test.com',
                name: 'New Contact'
              }
            }
          }

          await job(webhookJson)

          const contacts = await db.select().from(contactsTable)
          expect(contacts.length).toBe(1)
          expect(contacts[0].email).toBe('newcontact@test.com')
          expect(contacts[0].name).toBe('New Contact')
        })
      })
    })
  })
})
