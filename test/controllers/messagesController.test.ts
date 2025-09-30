import { expect, describe, it, beforeAll } from 'vitest'
import { app } from '../../src/index'
import { db } from '../../src/db/client'
import { usersTable } from '../../src/db/schema/users'
import { contactsTable } from '../../src/db/schema/contacts'
import { webhooksTable } from '../../src/db/schema/webhooks'
import { messagesTable } from '../../src/db/schema/messages'

describe('/:userId/:contactId/messages', () => {
  let userId: number
  let contactId: number
  let messageId: number

  beforeAll(async () => {
    // Create test user
    const [user] = await db.insert(usersTable).values({
      email: 'messages-test@example.com'
    }).returning()
    userId = user.id

    // Create test contact
    const [contact] = await db.insert(contactsTable).values({
      email: 'contact@example.com',
      name: 'Test Contact',
      phoneNumber: '+1234567890',
      userId
    }).returning()
    contactId = contact.id

    // Create test webhook
    const [webhook] = await db.insert(webhooksTable).values({
      data: 'Test message content',
      source: 'sms',
      userId,
      contactId,
      originalData: JSON.stringify({ test: 'data' })
    }).returning()

    // Create test message
    const [message] = await db.insert(messagesTable).values({
      contactId,
      userId,
      webhookId: webhook.id,
      content: 'Test message content',
      source: 'sms',
      priorityScore: 50
    }).returning()
    messageId = message.id
  })

  describe('GET /:userId/:contactId/messages', () => {
    it('returns messages for the given user and contact', async () => {
      const res = await app.request(`/${userId}/${contactId}/messages`, {
        method: 'GET'
      })

      expect(res.status).toBe(200)
      const json = await res.json()
      expect(json.messages).toBeInstanceOf(Array)
      expect(json.messages.length).toBeGreaterThan(0)
      expect(json.messages[0]).toMatchObject({
        id: messageId,
        contactId,
        userId,
        content: 'Test message content',
        source: 'sms'
      })
    })

    it('respects the limit query parameter', async () => {
      // Create additional messages
      const webhook = await db.query.webhooks.findFirst({
        where: (webhooks, { eq }) => eq(webhooks.contactId, contactId)
      }) as { id: number }

      await db.insert(messagesTable).values([
        {
          contactId,
          userId,
          webhookId: webhook.id,
          content: 'Message 2',
          source: 'sms',
          priorityScore: 50
        },
        {
          contactId,
          userId,
          webhookId: webhook.id,
          content: 'Message 3',
          source: 'sms',
          priorityScore: 50
        }
      ])

      const res = await app.request(`/${userId}/${contactId}/messages?limit=2`, {
        method: 'GET'
      })

      expect(res.status).toBe(200)
      const json = await res.json()
      expect(json.messages).toBeInstanceOf(Array)
      expect(json.messages.length).toBeLessThanOrEqual(2)
    })

    it('filters by timestamp when from parameter is provided', async () => {
      const webhook = await db.query.webhooks.findFirst({
        where: (webhooks, { eq }) => eq(webhooks.contactId, contactId)
      }) as { id: number }

      // Create a message with a specific timestamp
      const futureTimestamp = Math.floor(Date.now() / 1000) + 3600 // 1 hour from now
      await db.insert(messagesTable).values({
        contactId,
        userId,
        webhookId: webhook.id,
        content: 'Future message',
        source: 'sms',
        priorityScore: 50,
        createdAt: futureTimestamp
      }).returning()

      const res = await app.request(`/${userId}/${contactId}/messages?from=${futureTimestamp}`, {
        method: 'GET'
      })

      expect(res.status).toBe(200)
      const json = await res.json()
      expect(json.messages).toBeInstanceOf(Array)

      // All returned messages should have createdAt >= futureTimestamp
      json.messages.forEach((msg: any) => {
        expect(msg.createdAt).toBeGreaterThanOrEqual(futureTimestamp)
      })
    })

    it('returns messages in descending order by createdAt', async () => {
      const res = await app.request(`/${userId}/${contactId}/messages`, {
        method: 'GET'
      })

      expect(res.status).toBe(200)
      const json = await res.json()

      if (json.messages.length > 1) {
        // Verify descending order
        for (let i = 0; i < json.messages.length - 1; i++) {
          expect(json.messages[i].createdAt).toBeGreaterThanOrEqual(
            json.messages[i + 1].createdAt
          )
        }
      }
    })

    it('returns empty array when no messages exist for contact', async () => {
      // Create a contact with no messages
      const [emptyContact] = await db.insert(contactsTable).values({
        email: 'empty@example.com',
        name: 'Empty Contact',
        userId
      }).returning()

      const res = await app.request(`/${userId}/${emptyContact.id}/messages`, {
        method: 'GET'
      })

      expect(res.status).toBe(200)
      const json = await res.json()
      expect(json.messages).toBeInstanceOf(Array)
      expect(json.messages.length).toBe(0)
    })
  })
})
