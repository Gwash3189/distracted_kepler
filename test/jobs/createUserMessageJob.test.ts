import { expect, describe, it, beforeEach, afterEach, vi } from 'vitest'
import { db } from '../../src/db/client'
import { job } from '../../src/jobs/createUserMessageJob'
import { usersTable } from '../../src/db/schema/users'
import { webhooksTable } from '../../src/db/schema/webhooks'
import { contactsTable } from '../../src/db/schema/contacts'
import { messagesTable } from '../../src/db/schema/messages'
import { priorityModifiersTable } from '../../src/db/schema/priorityModifiers'
import { messageCategoriesTable } from '../../src/db/schema/messageCategories'
import { categoriesTable } from '../../src/db/schema/categories'
import * as CalculateMessagePriority from '../../src/jobs/calculateMessagePriority'
import { count, eq } from 'drizzle-orm'

describe('createUserMessageJob', () => {
  describe('job', () => {
    let userId: number
    let contactId: number
    let webhookId: number

    beforeEach(async () => {
      vi.spyOn(CalculateMessagePriority, 'performLater').mockImplementation(() => {})

      // Create test data
      const [user] = await db.insert(usersTable).values({
        email: 'test@example.com'
      }).returning()
      userId = user.id

      const [contact] = await db.insert(contactsTable).values({
        email: 'contact@example.com',
        name: 'Test Contact',
        userId
      }).returning()
      contactId = contact.id

      const [webhook] = await db.insert(webhooksTable).values({
        data: 'Test message content',
        source: 'sms',
        userId,
        contactId,
        originalData: JSON.stringify({ test: 'data' })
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

    it('creates a message from the webhook', async () => {
      const [{ count: beforeJobCount }] = await db.select({ count: count() }).from(messagesTable)
      await job({ webhookId })
      const [{ count: afterJobCount }] = await db.select({ count: count() }).from(messagesTable)

      expect(afterJobCount).toBe(beforeJobCount + 1)
      expect(await db.select().from(messagesTable).where(eq(messagesTable.webhookId, webhookId))).toMatchObject([{
        contactId,
        userId,
        webhookId,
        content: 'Test message content',
        source: 'sms',
        priorityScore: 50
      }])
    })

    it('marks the webhook as processed', async () => {
      await job({ webhookId })

      const webhook = await db.query.webhooks.findFirst({
        where: eq(webhooksTable.id, webhookId)
      })

      expect(webhook?.processedAt).not.toBeNull()
      expect(webhook?.processedAt).toBeGreaterThan(0)
    })

    it('triggers priority calculation for the created message', async () => {
      await job({ webhookId })

      const messages = await db.select().from(messagesTable)
      expect(CalculateMessagePriority.performLater).toHaveBeenCalledTimes(1)
      expect(CalculateMessagePriority.performLater).toHaveBeenCalledWith({
        messageId: messages[0].id
      })
    })

    it('does not create a message if webhook does not exist', async () => {
      await job({ webhookId: 99999 })

      const messages = await db.select().from(messagesTable)
      expect(messages.length).toBe(0)
      expect(CalculateMessagePriority.performLater).not.toHaveBeenCalled()
    })

    it('creates message with correct default priority score', async () => {
      await job({ webhookId })

      const messages = await db.select().from(messagesTable)
      expect(messages[0].priorityScore).toBe(50)
      expect(messages[0].priorityCalculatedAt).toBeNull()
    })

    it('preserves source from webhook', async () => {
      // Create webhook with different source
      const [whatsappWebhook] = await db.insert(webhooksTable).values({
        data: 'WhatsApp message',
        source: 'whatsapp',
        userId,
        contactId,
        originalData: JSON.stringify({ test: 'whatsapp' })
      }).returning()

      await job({ webhookId: whatsappWebhook.id })

      const messages = await db.select().from(messagesTable)
        .where(eq(messagesTable.webhookId, whatsappWebhook.id))

      expect(messages[0].source).toBe('whatsapp')
    })
  })
})
