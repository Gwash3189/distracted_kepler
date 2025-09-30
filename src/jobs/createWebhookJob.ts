import { nextTick } from 'process'
import { webhooksTable } from '../db/schema/webhooks'
import { db } from '../db/client'
import { ValidWebhookPayload } from '../controllers/webhooksController'
import { and, eq } from 'drizzle-orm'
import { contactsTable } from '../db/schema/contacts'
import { nillable } from '../utils'

type ContactInsert = typeof contactsTable.$inferInsert
type ContactUpsertInput = Partial<Pick<ContactInsert, 'email' | 'phoneNumber' | 'name'>>

export function performLater (webhookJson: unknown): void {
  nextTick(job.bind(null, webhookJson))
}

export async function job (webhookJson: unknown): Promise<void> {
  const parsed = ValidWebhookPayload.safeParse(webhookJson)

  // if the webhook payload is invalid, we can't do anything with it
  // in a real system, we might log this, or send it to a dead letter queue for later analysis
  // we'd ideally also have some monitoring/alerting around this
  if (!parsed.success) {
    console.error('Invalid webhook payload:', parsed.error)
    return
  }

  const { message: data, source, userId, contactInformation = {} } = parsed.data.data

  const contactId = await upsertContact(contactInformation as ContactUpsertInput, userId)

  await db.insert(webhooksTable).values({
    data,
    userId,
    source,
    contactId,
    originalData: JSON.stringify(webhookJson)
  })
}

// contacts may be identified by any number of elements (name, phone number, email)
// in a real system, this could be an instragram handle, slack user id, slack username, whatsapp number etc

async function upsertContact (contactInformation: ContactUpsertInput, userId: number): Promise<number> {
  const equalityChecks = []
  if (!nillable(contactInformation.email)) {
    equalityChecks.push(eq(contactsTable.email, contactInformation.email))
  }
  if (!nillable(contactInformation.phoneNumber)) {
    equalityChecks.push(eq(contactsTable.phoneNumber, contactInformation.phoneNumber))
  }
  if (!nillable(contactInformation.name)) {
    equalityChecks.push(eq(contactsTable.name, contactInformation.name))
  }

  const contact = await db.query.contacts.findFirst({
    where: and(...equalityChecks)
  })

  if (contact === undefined) {
    const [contact] = await db.insert(contactsTable).values({
      email: contactInformation.email ?? null,
      phoneNumber: contactInformation.phoneNumber ?? null,
      name: contactInformation.name ?? null,
      userId
    }).returning({ insertedId: contactsTable.id })

    return contact.insertedId
  }

  return contact.id
}
