import { expect, describe, it, beforeAll, vi, afterEach, beforeEach } from 'vitest'
import { app } from '../../src/index'
import { db } from '../../src/db/client'
import { usersTable } from '../../src/db/schema/users'
import * as CreateWebhookJob from '../../src/jobs/createWebhookJob'

describe('/webhook/receive-message', () => {
  let userId: number

  beforeAll(async () => {
    const [user] = await db.insert(usersTable).values({
      email: 'testy@mctestface.com'
    }).returning()

    userId = user.id
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('when the payload is valid', () => {
    beforeEach(() => {
      vi.spyOn(CreateWebhookJob, 'performLater').mockImplementation(() => false)
    })

    it('sends a 202', async () => {
      const res = await app.request('/webhook/receive-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            source: 'sms',
            message: 'Hello, World!',
            userId
          }
        })
      })
      expect(res.status).toBe(202)
      expect(await res.json()).toEqual({ status: 'received' })
    })

    it('calls the create webhook job', async () => {
      await app.request('/webhook/receive-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            source: 'sms',
            message: 'Hello, World!',
            userId
          }
        })
      })

      expect(CreateWebhookJob.performLater).toHaveBeenCalledTimes(1)
    })
  })
})
