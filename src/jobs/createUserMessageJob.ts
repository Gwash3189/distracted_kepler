import { eq } from 'drizzle-orm'
import { db } from '../db/client'
import { webhooksTable } from '../db/schema/webhooks'
import { nextTick } from 'process'
import { messagesTable } from '../db/schema/messages'
import * as CalculateMessagePriority from './calculateMessagePriority'

// Added typed aliases derived from drizzle schemas
type WebhookRow = typeof webhooksTable.$inferSelect
type MessageRow = typeof messagesTable.$inferSelect

interface CreateUserMessageJobArgs {
  webhookId: WebhookRow['id']
}

export function performLater (args: CreateUserMessageJobArgs): void {
  nextTick(async () => await job(args))
}

export async function job ({ webhookId }: CreateUserMessageJobArgs): Promise<void> {
  const webhook = await db.query.webhooks.findFirst({
    where: eq(webhooksTable.id, webhookId)
  })

  if (webhook === undefined) {
    // this is where we'd throw an error to retry the job
    // with backoff etc.
    return
  }

  // write message to db
  const [message] = await db.insert(messagesTable).values({
    contactId: webhook.contactId,
    userId: webhook.userId,
    webhookId: webhook.id,
    content: webhook.data,
    source: webhook.source
  }).returning()
  // this is where we would trigger a soft-realtime (soft-realtime as in, not the real time you see in actually real time system) update to clients
  // it appears we can use https://github.com/honojs/middleware/tree/main/packages/node-ws
  // with hono for this
  // an alternative to this would to have clients poll for new messages every X seconds
  // which is simpler, but less real-time
  // and more load on the server
  // but also less complexity in the codebase
  // so there's a tradeoff to consider

  // mark webhook as processed
  await db.update(webhooksTable).set({
    processedAt: Date.now() // unix epoch timestamp
  }).where(
    eq(webhooksTable.id, webhook.id)
  )

  // sending the message down before we enrich it allows the user to view the new message
  // if they're mid-read or mid-write.
  // Then, we can push enrichments down as they come in
  // attach categories, sentiment, merge contacts
  // by using a websocket (or polling) we get the best of both worlds.
  // Users get their message as quickly as possible, so they can change course
  // We also get the ability to stream enrichments as they come in

  const clientPushResult = pushToClient(webhook.userId, message)

  // queue priority calculation
  CalculateMessagePriority.performLater({ messageId: message.id })
  await clientPushResult
}

async function pushToClient (userId: number, message: MessageRow): Promise<boolean> {
  // placeholder for pushing message to client via websocket or similar
  // return true if successful, false if not
  return await new Promise((resolve) => {
    // simulate async operation
    setTimeout(() => {
      resolve(true)
    }, 200)
  })
}
