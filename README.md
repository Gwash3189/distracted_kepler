# Priority Message Calculation API

# Requirements
This project was developed with
- `node` version `22.20.0`
- aa`npm` version `10.9.3`.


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
## Controllers

## Websockets
I have chosen to not actually implement this for simplicity and time constraints.

## Background Jobs
I **have not** used a real background job system. I've simulated this via in built functions such as nextTick and setInterval.

If I were to implement this for real, I'd reach for something like [BullMQ](https://bullmq.io/) in node, or [Sidekiq](https://github.com/sidekiq/sidekiq) if I were doing this in ruby. These systems come with robust and scalable job systems. They'd enable retries, backoff and all the other features you'd expect from a job system.
## Models
