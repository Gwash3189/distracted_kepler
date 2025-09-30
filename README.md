# Priority Message Calculation API

# Requirements
This project was developed with
- `node` version `22.20.0`
- `npm` version `10.9.3`.
- `sqlite3`


These can be installed via https://nodejs.org/en or your favourite node version manager.

## Setup
I've chosen **Option A** from the backend engineering challenge. What follows is a overview of the project itself, as well as the design document.

Once `node` is installed, then run the following command.

```sh
npm run bootstrap && npm run dev
```

If the bootstrap command finishes successfully, then you should be able to open the health endpoint with the following command

```sh
open http://localhost:3000/health
```
### Bootstrap
The idea of a bootstrap script comes from https://github.com/github/scripts-to-rule-them-all. It can and should be used each time a change is merged.

The idea is that frequent resets encourage good project and good hygiene.

# Project Structure
All source files are in `/src` and all tests are in `/tests`. All tests can be run via `npm run test`

## src

The project is written in TypeScript, using [Hono](https://hono.dev/) as the web framework of choice. It has a familiar API (express like) and provides great test helpers.

### Controllers

All controllers live in `src/controllers`. These represent handlers for incoming requests. While the project does not implement a true MVC pattern, I've stollen the idea of a `controller` for ease of development and understanding.

### Background Jobs

While option A of the take home test doesn't mention the processing of incoming messages, I believe that a performant and scalable way to implement this type of system is via background jobs. More on that in the design document.

I **have not** used a real background job system. I've simulated this via `nextTick` for asynchronous execution and `setInterval` for jobs that execute on an interval.

# Design Document

In approaching this challenge, I've made several assumptions about the surrounding systems.

1. There is another system that polls, pulls or is pushed to when there is a new message. It then normalises the message into a standard format, and sends that off this service via the `/webhook/receive-message` URL.

2. Messages from a specific contact are interleaved regardless of platform. For instance, if I had messages from Frank across email, Instagram and Slack they would be interleaved in the UI. However, if this assumption doesn't hold true, I'd create a new endpoint (`/:userId/:contact/:source`) so messages can be retrieved for a single platform.

3. I know the test said to mock the database, however, I found that mocking the database was more work than installing an ORM and using SQLite. I've chosen to sacrifice a little bit of extra time to provide a more real world example of what I'm getting at.

## Overall Design

Messages come in via `/webhook/receive-message` and are placed into the database via `createWebhookJob` in the background. Every 500ms, we scoop up a batch of webhooks in `processIncomingWehbooksJob` and begin our processing pipeline.

Given the short distance between the receiving of a message, writing to the database and then pushing the new message down via a websocket, I believe it'd be reasonable that our users would receive their messages within 1 - 2 seconds of us receiving the webhook.

I believe this is an adequate balancing the "real time" requirements, while also having a resilient service that can recover from failure.

### Delivering Messages
In `createUserMessageJob`, once a message is created, we send that down to the client via a (simulated) websocket. This allows us to deliver messages as soon as possible. Then, after sending the message down, we begin enriching the message.

### Message Enrichment
Message enrichment happens after we deliver the message to the user. This design allows us to maintain a tight turnaround for message delivery in case a user is viewing a contacts messages, or even drafting a response.

Because message enrichment is done in a job (or jobs, in the future), it allows us to enrich the message in stages. We can perform keyword analysis, category inference, or even sentiment analysis decoupled from the delivery of messages.

In the future we could also send down these enrichments via a websocket as they occur. Allowing the user to get insights as they are viewing a contact's message. Or, if we had a mobile app, we could send push notifications for important enrichment events.

## Controllers

Controllers are exactly what they sound like. They handle incoming requests, either from users, or from webhooks. We have the following routes.

```ts
app.post('/webhook/receive-message', WebhooksController.post)
app.get('/:userId/:contactId/messages', MessagesController.get)
app.get('/:userId/contacts', ContactsController.get)
app.post('/:userId/contact', ContactsController.post)
```

These routes allow us to receive new messages, get the messages for a specific contact, list the contacts for a user and also view the details of a specific contact.

What is missing due to time limitations is a `post` route for `/:userId/:contactId/message`, so we can send messages to a contact. If I had more time, I'd include this.

## Websockets
I have chosen to not actually implement this for simplicity and time constraints. However, I've mocked a websocket in one part of the application to simulate the pushing of a new message.

## Background Jobs
I **have not** used a real background job system. I've simulated this via in built functions such as nextTick and setInterval.

If I were to implement this for real, I'd reach for something like [BullMQ](https://bullmq.io/) in node, or [Sidekiq](https://github.com/sidekiq/sidekiq) if I were doing this in ruby. These systems come with robust and scalable job systems. They'd enable retries, backoff and all the other features you'd expect from a job system.

The reason I've used this pattern is because it enables us to more efficiently horizontally scale our service as demand increases or decreases. Below you can see a flow diagram of how the jobs relate to one another.

![](./background-jobs.png)

## Models

The following diagram shows the database schema and relationships:

![](./schema_diagram.png)

### Key Relationships

- **Users** own contacts, webhooks, messages, categories, and priority rules
- **Contacts** can have an optional **priority modifier** to signify a specific status
- **Messages** are created from webhooks and can have:
  - An optional message-level priority modifier (overrides contact modifier)
  - Multiple categories via `message_categories` junction table
- **Categories** can have priority modifiers and are assigned to messages
- **Priority Modifiers** are reusable across contacts, messages, and categories
- **Priority Rules** are user-defined keyword/regex patterns that adjust message priority
- **Message Categories** Represent what we think the category of a message should be. A join table between message and categories.

### Tests

Tests are written as general happy path tests. After establishing the pattern of tests for the `webhookController` and the `processWebhookJob`, I used copilot to scaffold out the other tests. I then reviewed the code and adjusted where required.

I used these tests to ensure the implementation was working as advertised, and that the various parts of the system could hang together.

### Improvements

Here are a list of improvements I'd make if given more time and scope.

1. I ran out of time to really make use of `message_categories`. This represent what we _think_ the category of a message should be.
2. I'd rename `message_categories` to `category_inference` to better highlight what it's for.
3. I'd implement a push to enrich messages with categories, priorities and add additional jobs to further enrich messages (such as sentiment analysis, summary generation)
4. Implement CRUD for categories, priority rules
5. Implement a `post` route for `message` that allowed us to send messages
6. Create an endpoint to list messages from a contact in priority order
7. Consider implementing a URL that allowed us to view all messages, in priority order with respect to their contacts and sources.
