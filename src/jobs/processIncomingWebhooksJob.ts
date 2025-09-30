// This is an example of a background job that runs on an interval
// By writing to the database, and scooping up messages from the database
// We have a tighter control on our throughput, and less change of losing valid messages (as they're saved in the database)
// Because this is a job, it can be scaled horizontally too.

import { isNull } from 'drizzle-orm'
import { db } from '../db/client'
import { webhooksTable } from '../db/schema/webhooks'
import * as CreateUserMessageJob from './createUserMessageJob'

export function register (): void {
  setInterval(() => {
    job().catch(err => {
      console.error('Error processing incoming webhooks:', err)
    })
  }, 1000)
}

export async function job (): Promise<void> {
  // ideally, this limit would be configurable via some state in the DB
  // Something that is configurable via a console or UI
  // so we don't have to re-deploy to change it
  // that way, we can tune this based on load
  const unprocessedWebhooks = await db
    .select()
    .from(webhooksTable)
    .where(isNull(webhooksTable.processedAt))
    .limit(50) // limit represents how many unprocessed webhooks we scoop up at a time

  // This gives us a hub-spoke design where each webhook can be
  // enriched and processed independently
  // this allows us to scale horizontally if needed
  // it also allows us to enrich each message on it's own
  // retry etc.
  unprocessedWebhooks.forEach(webhook => {
    CreateUserMessageJob.performLater({ webhookId: webhook.id })
  })
}
