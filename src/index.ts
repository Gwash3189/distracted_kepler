import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import * as WebhooksController from './controllers/webhooksController'
import * as MessagesController from './controllers/messagesController'
import * as ContactsController from './controllers/contactsController'
import * as ProcessIncomingWebhooksJob from './jobs/processIncomingWebhooksJob'
import { db } from './db/client'

// Start background job
ProcessIncomingWebhooksJob.register()

// Set up HTTP server with Hono
export const app = new Hono()

app.get('/health', async (c) => {
  try {
    await db.query.users.findFirst() // simple query to check DB connection
  } catch (error) {
    console.error('Health check failed:', error)
    return c.json({ status: 'error', error: 'Database connection failed' }, 500)
  }

  return c.json({ status: 'ok' })
})

app.post('/webhook/receive-message', WebhooksController.post)
app.get('/:userId/:contactId/messages', MessagesController.get)
app.get('/:userId/contacts', ContactsController.get)
app.post('/:userId/contact', ContactsController.post)

const server = serve({
  fetch: app.fetch,
  port: 3000
}, (info) => {
  console.log(`Server is running on http://localhost:${info.port}/health`)
})

// graceful shutdown
process.on('SIGINT', () => {
  server.close()
  process.exit(0)
})
process.on('SIGTERM', () => {
  server.close((err) => {
    if (err != null) {
      console.error(err)
      process.exit(1)
    }
    process.exit(0)
  })
})
