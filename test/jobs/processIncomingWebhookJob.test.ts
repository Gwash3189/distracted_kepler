import { expect, describe, it, beforeEach, vi, afterEach } from 'vitest'
import { db } from '../../src/db/client'
import { job } from '../../src/jobs/processIncomingWebhooksJob'
import { usersTable } from '../../src/db/schema/users'
import { webhooksTable } from '../../src/db/schema/webhooks'
import { contactsTable } from '../../src/db/schema/contacts'
import * as CreateUserMessageJob from '../../src/jobs/createUserMessageJob'
import { priorityModifiersTable } from '../../src/db/schema/priorityModifiers'
import { messagesTable } from '../../src/db/schema/messages'
import { messageCategoriesTable } from '../../src/db/schema/messageCategories'
import { categoriesTable } from '../../src/db/schema/categories'

describe('processIncomingWebhookJob', () => {
  describe('job', () => {
    let userId: number
    let webhookId: number

    beforeEach(async () => {
      vi.spyOn(CreateUserMessageJob, 'performLater').mockImplementation(() => {})

      const [user] = await db.insert(usersTable).values({
        email: 'testy@mctestface.com'
      }).returning()
      userId = user.id

      const webhookJson = {
        data: {
          source: 'slack',
          userId,
          message: 'Hello, world!',
          contactInformation: { email: 'contact@testy.com' }
        }
      }

      const [contact] = await db.insert(contactsTable).values({
        email: 'contact@testy.com',
        userId
      }).returning()

      const [webhook] = await db.insert(webhooksTable).values({
        data: webhookJson.data.message,
        source: webhookJson.data.source,
        userId: webhookJson.data.userId,
        contactId: contact.id,
        originalData: JSON.stringify(webhookJson)
      }).returning()
      webhookId = webhook.id
    })

    afterEach(async () => {
      vi.restoreAllMocks()
      await db.delete(messageCategoriesTable).run()
      await db.delete(messagesTable).run()
      await db.delete(webhooksTable).run()
      await db.delete(categoriesTable).run()
      await db.delete(contactsTable).run()
      await db.delete(priorityModifiersTable).run()
      await db.delete(usersTable).run()
    })

    it('calls CreateUserMessageJob.performLater on each webhook', async () => {
      await job()

      expect(CreateUserMessageJob.performLater).toHaveBeenCalledTimes(1)
      expect(CreateUserMessageJob.performLater).toHaveBeenCalledWith({ webhookId })
    })
  })
})
