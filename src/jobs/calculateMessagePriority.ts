import { eq } from 'drizzle-orm'
import { db } from '../db/client'
import { messagesTable } from '../db/schema/messages'
import { priorityRulesTable } from '../db/schema/priorityRules'
import { categoriesTable } from '../db/schema/categories'
import { messageCategoriesTable } from '../db/schema/messageCategories'
import { priorityModifiersTable } from '../db/schema/priorityModifiers'
import { nextTick } from 'process'
import { nillable } from '../utils'

type MessageRow = typeof messagesTable.$inferSelect
type PriorityRuleRow = typeof priorityRulesTable.$inferSelect
type PriorityModifierRow = typeof priorityModifiersTable.$inferSelect
type CategoryRow = typeof categoriesTable.$inferSelect

interface CalculateMessagePriorityArgs {
  messageId: MessageRow['id']
}

export function performLater (args: CalculateMessagePriorityArgs): void {
  nextTick(async () => await job(args))
}

export async function job ({ messageId }: CalculateMessagePriorityArgs): Promise<void> {
  const message = await db.query.messages.findFirst({
    where: eq(messagesTable.id, messageId),
    with: {
      contact: {
        with: {
          priorityModifier: true
        }
      },
      priorityModifier: true // message-level override
    }
  })

  if (message === undefined) {
    console.error(`Message ${messageId} not found`) // this is where we'd throw an error to retry the job
    // also report to datadog and sentry etc.
    return
  }

  // Fetch user's priority rules
  const priorityRules = await db.query.priorityRules.findMany({
    where: eq(priorityRulesTable.userId, message.userId)
  })

  // Calculate base priority
  let priorityScore = calculateBasePriority(message)

  // Apply message-level priority modifier override (highest priority)
  if (!nillable(message.priorityModifier)) {
    priorityScore += message.priorityModifier.value
  } else if (!nillable(message.contact) && !nillable(message.contact.priorityModifier)) {
    // Apply contact priority modifier
    priorityScore += message.contact.priorityModifier.value
  }

  // Apply keyword/pattern rules
  priorityScore += applyPriorityRules(message, priorityRules)

  // Detect and assign categories (simple keyword matching for now)
  const detectedCategories = await detectCategories(message)

  // Apply category modifiers
  for (const category of detectedCategories) {
    // Fetch the priority modifier for this category if it exists
    if (category.priorityModifier !== null) {
      priorityScore += category.priorityModifier.value
    }

    // Insert into message_categories junction table
    await db.insert(messageCategoriesTable).values({
      messageId: message.id,
      categoryId: category.id,
      confidence: 100
    }).onConflictDoNothing()
  }

  // Clamp priority score between 0-100
  priorityScore = Math.max(0, Math.min(100, priorityScore))

  // Update message with calculated priority
  await db.update(messagesTable).set({
    priorityScore,
    priorityCalculatedAt: Date.now()
  }).where(eq(messagesTable.id, messageId))
}

function calculateBasePriority (message: MessageRow): number {
  const sourcePriority: Record<string, number> = {
    sms: 70,
    whatsapp: 65,
    slack: 55,
    email: 40
  }

  return sourcePriority[message.source] ?? 50
}

function applyPriorityRules (message: MessageRow, rules: PriorityRuleRow[]): number {
  let totalAdjustment = 0
  const content = message.content.toLowerCase()

  for (const rule of rules) {
    if (rule.enabled === 0) continue

    if (rule.ruleType === 'keyword') {
      const keywords = rule.pattern.toLowerCase().split(',').map(k => k.trim())
      if (keywords.some(keyword => content.includes(keyword))) {
        totalAdjustment += rule.priorityAdjustment
      }
    } else if (rule.ruleType === 'regex') {
      try {
        const regex = new RegExp(rule.pattern, 'i')
        if (regex.test(content)) {
          totalAdjustment += rule.priorityAdjustment
        }
      } catch (err) {
        console.error(`Invalid regex in rule ${rule.id}:`, err)
      }
    }
  }

  return totalAdjustment
}

async function detectCategories (message: MessageRow): Promise<Array<CategoryRow & { priorityModifier: PriorityModifierRow | null }>> {
  // I would have liked to provide a seed file for categories and priority modifiers
  // but ran out of time.
  const allCategories = await db.query.categories.findMany({
    where: eq(categoriesTable.userId, message.userId),
    with: {
      priorityModifier: true
    }
  })

  const content = message.content.toLowerCase()
  const detectedCategories = []

  // ideally these keywords would come from the database or be user-configurable
  // but for this exercise we'll hardcode some examples
  // if they're in the database, we could update them dynamically without a code change
  const categoryKeywords: Record<string, string[]> = {
    urgent: ['urgent', 'asap', 'emergency', 'immediately', 'critical'],
    complaint: ['complaint', 'disappointed', 'frustrated', 'unhappy', 'terrible'],
    billing: ['bill', 'invoice', 'payment', 'charge', 'refund', 'price'],
    'technical-support': ['broken', 'not working', 'error', 'bug', 'issue', 'help'],
    recruitment: ['job', 'hiring', 'position', 'career', 'resume', 'cv']
  }

  for (const category of allCategories) {
    const keywords = categoryKeywords[category.name] ?? []
    if (keywords.some(keyword => content.includes(keyword))) {
      detectedCategories.push(category)
    }
  }

  return detectedCategories
}
