import type { Context } from 'hono'
import type { BlankEnv, BlankInput } from 'hono/types'
import * as z from 'zod'
import * as CreateWebhookJob from '../jobs/createWebhookJob'

export const ValidWebhookPayload = z.object({
  data: z.object({
    // I'm assuming that there is _something_ that gets/polls for updates from services.
    // I'm assuming that is knows what event is associated with what user
    // and normalises that data into this format
    userId: z.number(),
    contactInformation: z.object({
      email: z.email().optional(),
      phoneNumber: z.string().optional(),
      name: z.string().optional()
    }).optional(),
    source: z.enum(['sms', 'whatsapp', 'slack', 'email']), // these should be put somewhere more official
    message: z.string()
  })
})

export const post = async (c: Context<BlankEnv, '/webhook/receive-message', BlankInput>): Promise<any> => {
  const body = await c.req.json()
  // This is an example of queuing up a background job to process the webhook
  // We do this for the following reasons
  // 1. We want to respond to the webhook sender as quickly as possible
  // 2. We may want to retry processing if it fails
  // 3. we can scale the processing independently of the web server (scaling number of workers)
  // In reality, you'd likely use a more robust job queue like BullMQ
  CreateWebhookJob.performLater(body)
  return c.json({ status: 'received' }, 202) // 202 Accepted
}
