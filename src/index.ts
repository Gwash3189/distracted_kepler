import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import * as WebhooksController from './controllers/webhooksController'
import * as MessagesController from './controllers/messagesController'
import * as ContactsController from './controllers/contactsController'
import * as ProcessIncomingWebhooksJob from './jobs/processIncomingWebhooksJob'

// Start background jobs
ProcessIncomingWebhooksJob.register()

// Set up HTTP server with Hono
export const app = new Hono()

app.get('/health', (c) => c.json({ status: 'ok' }))
app.post('/webhook/receive-message', WebhooksController.post)
app.get('/:userId/:contactId/messages', MessagesController.get)
app.get('/:userId/contacts', ContactsController.get)
app.post('/:userId/contact', ContactsController.post)

const server = serve({
  fetch: app.fetch,
  port: 3000
}, (info) => {
  console.log(`Server is running on http://localhost:${info.port}`)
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
