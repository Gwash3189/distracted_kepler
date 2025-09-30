import { expect, describe, it, beforeEach, afterEach } from 'vitest'
import { db } from '../../src/db/client'
import { job } from '../../src/jobs/calculateMessagePriority'
import { usersTable } from '../../src/db/schema/users'
import { webhooksTable } from '../../src/db/schema/webhooks'
import { contactsTable } from '../../src/db/schema/contacts'
import { messagesTable } from '../../src/db/schema/messages'
import { priorityModifiersTable } from '../../src/db/schema/priorityModifiers'
import { messageCategoriesTable } from '../../src/db/schema/messageCategories'
import { categoriesTable } from '../../src/db/schema/categories'
import { priorityRulesTable } from '../../src/db/schema/priorityRules'
import { eq } from 'drizzle-orm'

describe('calculateMessagePriority', () => {
  describe('job', () => {
    let userId: number
    let contactId: number
    let webhookId: number
    let messageId: number

    beforeEach(async () => {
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

      const [message] = await db.insert(messagesTable).values({
        contactId,
        userId,
        webhookId,
        content: 'Test message content',
        source: 'sms',
        priorityScore: 50
      }).returning()
      messageId = message.id
    })

    afterEach(async () => {
      await db.delete(messageCategoriesTable).run()
      await db.delete(messagesTable).run()
      await db.delete(webhooksTable).run()
      await db.delete(categoriesTable).run()
      await db.delete(priorityRulesTable).run()
      await db.delete(contactsTable).run()
      await db.delete(priorityModifiersTable).run()
      await db.delete(usersTable).run()
    })

    it('calculates base priority from source', async () => {
      await job({ messageId })

      const message = await db.query.messages.findFirst({
        where: eq(messagesTable.id, messageId)
      })

      expect(message?.priorityScore).toBe(70)
      expect(message?.priorityCalculatedAt).not.toBeNull()
    })

    it('applies different base priorities for different sources', async () => {
      const [emailMessage] = await db.insert(messagesTable).values({
        contactId,
        userId,
        webhookId,
        content: 'Email message',
        source: 'email',
        priorityScore: 50
      }).returning()

      await job({ messageId: emailMessage.id })

      const message = await db.query.messages.findFirst({
        where: eq(messagesTable.id, emailMessage.id)
      })

      expect(message?.priorityScore).toBe(40)
    })

    it('applies contact priority modifier', async () => {
      // Create priority modifier for VIP contact
      const [priorityModifier] = await db.insert(priorityModifiersTable).values({
        name: 'VIP',
        value: 20
      }).returning()

      // Update contact with priority modifier
      await db.update(contactsTable).set({
        priorityModifierId: priorityModifier.id
      }).where(eq(contactsTable.id, contactId))

      await job({ messageId })

      const message = await db.query.messages.findFirst({
        where: eq(messagesTable.id, messageId)
      })

      // SMS base (70) + VIP modifier (20) = 90
      expect(message?.priorityScore).toBe(90)
    })

    it('applies message-level priority modifier over contact modifier', async () => {
      // Create contact priority modifier
      const [contactModifier] = await db.insert(priorityModifiersTable).values({
        name: 'VIP',
        value: 20
      }).returning()

      await db.update(contactsTable).set({
        priorityModifierId: contactModifier.id
      }).where(eq(contactsTable.id, contactId))

      // Create message priority modifier (higher priority)
      const [messageModifier] = await db.insert(priorityModifiersTable).values({
        name: 'Critical Override',
        value: 30
      }).returning()

      await db.update(messagesTable).set({
        priorityModifierId: messageModifier.id
      }).where(eq(messagesTable.id, messageId))

      await job({ messageId })

      const message = await db.query.messages.findFirst({
        where: eq(messagesTable.id, messageId)
      })

      // SMS base (70) + message modifier (30) = 100, contact modifier ignored
      expect(message?.priorityScore).toBe(100)
    })

    it('detects and assigns categories based on keywords', async () => {
      // Create category with priority modifier
      const [categoryModifier] = await db.insert(priorityModifiersTable).values({
        name: 'Urgent Category',
        value: 15
      }).returning()

      const [category] = await db.insert(categoriesTable).values({
        name: 'urgent',
        userId,
        priorityModifierId: categoryModifier.id
      }).returning()

      // Update message with urgent keyword
      await db.update(messagesTable).set({
        content: 'This is an urgent message'
      }).where(eq(messagesTable.id, messageId))

      await job({ messageId })

      const message = await db.query.messages.findFirst({
        where: eq(messagesTable.id, messageId)
      })

      // Check priority: SMS base (70) + urgent category (15) = 85
      expect(message?.priorityScore).toBe(85)

      // Check category was assigned
      const messageCategories = await db.select().from(messageCategoriesTable)
        .where(eq(messageCategoriesTable.messageId, messageId))

      expect(messageCategories.length).toBe(1)
      expect(messageCategories[0].categoryId).toBe(category.id)
      expect(messageCategories[0].confidence).toBe(100)
    })

    it('applies priority rules with keywords', async () => {
      // Create priority rule
      await db.insert(priorityRulesTable).values({
        userId,
        name: 'Emergency keywords',
        ruleType: 'keyword',
        pattern: 'emergency,critical',
        priorityAdjustment: 25,
        enabled: 1
      })

      // Update message with emergency keyword
      await db.update(messagesTable).set({
        content: 'This is an emergency situation'
      }).where(eq(messagesTable.id, messageId))

      await job({ messageId })

      const message = await db.query.messages.findFirst({
        where: eq(messagesTable.id, messageId)
      })

      // SMS base (70) + emergency rule (25) = 95
      expect(message?.priorityScore).toBe(95)
    })

    it('applies priority rules with regex', async () => {
      // Create regex priority rule
      await db.insert(priorityRulesTable).values({
        userId,
        name: 'Payment regex',
        ruleType: 'regex',
        pattern: 'payment.*failed',
        priorityAdjustment: 20,
        enabled: 1
      })

      await db.update(messagesTable).set({
        content: 'Your payment has failed'
      }).where(eq(messagesTable.id, messageId))

      await job({ messageId })

      const message = await db.query.messages.findFirst({
        where: eq(messagesTable.id, messageId)
      })

      // SMS base (70) + payment regex (20) = 90
      expect(message?.priorityScore).toBe(90)
    })

    it('ignores disabled priority rules', async () => {
      // Create disabled priority rule
      await db.insert(priorityRulesTable).values({
        userId,
        name: 'Disabled rule',
        ruleType: 'keyword',
        pattern: 'test',
        priorityAdjustment: 50,
        enabled: 0 // disabled
      })

      await db.update(messagesTable).set({
        content: 'This is a test message'
      }).where(eq(messagesTable.id, messageId))

      await job({ messageId })

      const message = await db.query.messages.findFirst({
        where: eq(messagesTable.id, messageId)
      })

      // Only SMS base priority (70), rule ignored
      expect(message?.priorityScore).toBe(70)
    })

    it('clamps priority score to maximum of 100', async () => {
      // Create very high modifiers
      const [modifier] = await db.insert(priorityModifiersTable).values({
        name: 'Super VIP',
        value: 50
      }).returning()

      await db.update(contactsTable).set({
        priorityModifierId: modifier.id
      }).where(eq(contactsTable.id, contactId))

      // SMS base (70) + modifier (50) = 120, should clamp to 100
      await job({ messageId })

      const message = await db.query.messages.findFirst({
        where: eq(messagesTable.id, messageId)
      })

      expect(message?.priorityScore).toBe(100)
    })

    it('clamps priority score to minimum of 0', async () => {
      // Create negative modifier
      const [modifier] = await db.insert(priorityModifiersTable).values({
        name: 'Low Priority',
        value: -80
      }).returning()

      await db.update(contactsTable).set({
        priorityModifierId: modifier.id
      }).where(eq(contactsTable.id, contactId))

      // SMS base (70) + modifier (-80) = -10, should clamp to 0
      await job({ messageId })

      const message = await db.query.messages.findFirst({
        where: eq(messagesTable.id, messageId)
      })

      expect(message?.priorityScore).toBe(0)
    })

    it('combines multiple categories and rules', async () => {
      // Create categories
      const [urgentModifier] = await db.insert(priorityModifiersTable).values({
        name: 'Urgent',
        value: 10
      }).returning()

      await db.insert(categoriesTable).values({
        name: 'urgent',
        userId,
        priorityModifierId: urgentModifier.id
      })

      const [billingModifier] = await db.insert(priorityModifiersTable).values({
        name: 'Billing',
        value: 5
      }).returning()

      await db.insert(categoriesTable).values({
        name: 'billing',
        userId,
        priorityModifierId: billingModifier.id
      })

      // Create priority rule
      await db.insert(priorityRulesTable).values({
        userId,
        name: 'Payment keywords',
        ruleType: 'keyword',
        pattern: 'payment,charge',
        priorityAdjustment: 10,
        enabled: 1
      })

      await db.update(messagesTable).set({
        content: 'Urgent: payment charge issue'
      }).where(eq(messagesTable.id, messageId))

      await job({ messageId })

      const message = await db.query.messages.findFirst({
        where: eq(messagesTable.id, messageId)
      })

      // SMS base (70) + urgent (10) + billing (5) + payment rule (10) = 95
      expect(message?.priorityScore).toBe(95)

      // Verify both categories assigned
      const messageCategories = await db.select().from(messageCategoriesTable)
        .where(eq(messageCategoriesTable.messageId, messageId))

      expect(messageCategories.length).toBe(2)
    })

    it('does not update priority when message does not exist', async () => {
      await job({ messageId: 99999 })

      // Original message should be unchanged
      const message = await db.query.messages.findFirst({
        where: eq(messagesTable.id, messageId)
      })

      expect(message?.priorityScore).toBe(50) // original default
      expect(message?.priorityCalculatedAt).toBeNull()
    })
  })
})
