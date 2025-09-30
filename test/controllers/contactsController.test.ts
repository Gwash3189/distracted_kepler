import { expect, describe, it, beforeEach, afterEach } from 'vitest'
import { app } from '../../src/index'
import { db } from '../../src/db/client'
import { usersTable } from '../../src/db/schema/users'
import { contactsTable } from '../../src/db/schema/contacts'
import { messageCategoriesTable } from '../../src/db/schema/messageCategories'
import { messagesTable } from '../../src/db/schema/messages'
import { webhooksTable } from '../../src/db/schema/webhooks'
import { categoriesTable } from '../../src/db/schema/categories'
import { priorityModifiersTable } from '../../src/db/schema/priorityModifiers'

describe('/:userId/contacts', () => {
  let userId: number
  let contactId1: number
  let contactId2: number

  beforeEach(async () => {
    // Create test user
    const [user] = await db.insert(usersTable).values({
      email: 'contacts-test@example.com'
    }).returning()
    userId = user.id

    // Create test contacts
    const [contact1] = await db.insert(contactsTable).values({
      email: 'contact1@example.com',
      name: 'Contact One',
      phoneNumber: '+1234567890',
      userId
    }).returning()
    contactId1 = contact1.id

    const [contact2] = await db.insert(contactsTable).values({
      email: 'contact2@example.com',
      name: 'Contact Two',
      phoneNumber: '+0987654321',
      userId
    }).returning()
    contactId2 = contact2.id
  })

  afterEach(async () => {
    await db.delete(messageCategoriesTable).run()
    await db.delete(messagesTable).run()
    await db.delete(webhooksTable).run()
    await db.delete(categoriesTable).run()
    await db.delete(contactsTable).run()
    await db.delete(priorityModifiersTable).run()
    await db.delete(usersTable).run()
  })

  describe('GET /:userId/contacts', () => {
    it('returns all contacts for the given user', async () => {
      const res = await app.request(`/${userId}/contacts`, {
        method: 'GET'
      })

      expect(res.status).toBe(200)
      const json = await res.json()
      expect(json.contacts).toBeInstanceOf(Array)
      expect(json.contacts.length).toBe(2)

      const contactIds = json.contacts.map((c: any) => c.id)
      expect(contactIds).toContain(contactId1)
      expect(contactIds).toContain(contactId2)
    })

    it('returns contacts with correct properties', async () => {
      const res = await app.request(`/${userId}/contacts`, {
        method: 'GET'
      })

      expect(res.status).toBe(200)
      const json = await res.json()

      const contact1 = json.contacts.find((c: any) => c.id === contactId1)
      expect(contact1).toMatchObject({
        id: contactId1,
        email: 'contact1@example.com',
        name: 'Contact One',
        phoneNumber: '+1234567890',
        userId
      })
    })

    it('returns contacts in descending order by createdAt', async () => {
      const res = await app.request(`/${userId}/contacts`, {
        method: 'GET'
      })

      expect(res.status).toBe(200)
      const json = await res.json()

      if (json.contacts.length > 1) {
        // Verify descending order
        for (let i = 0; i < json.contacts.length - 1; i++) {
          expect(json.contacts[i].createdAt).toBeGreaterThanOrEqual(
            json.contacts[i + 1].createdAt
          )
        }
      }
    })

    it('returns empty array when user has no contacts', async () => {
      // Create a user with no contacts
      const [emptyUser] = await db.insert(usersTable).values({
        email: 'empty-user@example.com'
      }).returning()

      const res = await app.request(`/${emptyUser.id}/contacts`, {
        method: 'GET'
      })

      expect(res.status).toBe(200)
      const json = await res.json()
      expect(json.contacts).toBeInstanceOf(Array)
      expect(json.contacts.length).toBe(0)
    })

    it('returns contacts with priority modifier when set', async () => {
      // Create a priority modifier
      const [priorityModifier] = await db.insert(priorityModifiersTable).values({
        name: 'VIP',
        value: 20
      }).returning()

      // Create contact with priority modifier
      const [vipContact] = await db.insert(contactsTable).values({
        email: 'vip@example.com',
        name: 'VIP Contact',
        userId,
        priorityModifierId: priorityModifier.id
      }).returning()

      const res = await app.request(`/${userId}/contacts`, {
        method: 'GET'
      })

      expect(res.status).toBe(200)
      const json = await res.json()

      const contact = json.contacts.find((c: any) => c.id === vipContact.id)
      expect(contact.priorityModifierId).toBe(priorityModifier.id)
    })
  })

  describe('POST /:userId/contact', () => {
    it('creates a contact with valid data', async () => {
      const res = await app.request(`/${userId}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            email: 'newcontact@example.com',
            name: 'New Contact',
            phoneNumber: '+1111111111'
          }
        })
      })

      expect(res.status).toBe(200)
      const json = await res.json()
      expect(json.contact).toMatchObject({
        email: 'newcontact@example.com',
        name: 'New Contact',
        phoneNumber: '+1111111111',
        userId
      })
    })

    it('creates a contact with only name', async () => {
      const res = await app.request(`/${userId}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            name: 'Name Only Contact'
          }
        })
      })

      expect(res.status).toBe(200)
      const json = await res.json()
      expect(json.contact).toMatchObject({
        name: 'Name Only Contact',
        email: null,
        phoneNumber: null,
        userId
      })
    })

    it('creates a contact with priority modifier', async () => {
      const [priorityModifier] = await db.insert(priorityModifiersTable).values({
        name: 'Important',
        value: 15
      }).returning()

      const res = await app.request(`/${userId}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            name: 'Important Contact',
            email: 'important@example.com',
            priorityModifierId: priorityModifier.id
          }
        })
      })

      expect(res.status).toBe(200)
      const json = await res.json()
      expect(json.contact.priorityModifierId).toBe(priorityModifier.id)
      expect(json.contact.name).toBe('Important Contact')
    })

    it('returns 400 when payload is invalid', async () => {
      const res = await app.request(`/${userId}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            email: 'not-an-email' // invalid email
          }
        })
      })

      expect(res.status).toBe(400)
      const json = await res.json()
      expect(json.error).toBe('Invalid payload')
    })

    it('returns 400 when name is missing', async () => {
      const res = await app.request(`/${userId}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            email: 'test@example.com'
            // name is required
          }
        })
      })

      expect(res.status).toBe(400)
      const json = await res.json()
      expect(json.error).toBe('Invalid payload')
    })

    it('creates contact and can be retrieved via GET', async () => {
      const postRes = await app.request(`/${userId}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: {
            name: 'Integration Test Contact',
            email: 'integration@example.com'
          }
        })
      })

      const { contact } = await postRes.json()

      const getRes = await app.request(`/${userId}/contacts`, {
        method: 'GET'
      })

      const getJson = await getRes.json()
      const foundContact = getJson.contacts.find((c: any) => c.id === contact.id)
      expect(foundContact).toMatchObject({
        name: 'Integration Test Contact',
        email: 'integration@example.com'
      })
    })
  })
})
