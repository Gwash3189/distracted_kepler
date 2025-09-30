import { defineConfig } from 'drizzle-kit'

let url: string | undefined
if (process.env?.VITEST === true.toString()) {
  url = process.env?.DB_TEST_FILE_NAME
} else {
  url = process.env?.DB_FILE_NAME
}

if (url === undefined) {
  throw new Error('Database file name environment variable not set')
}

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema',
  out: './drizzle/migrations',
  dbCredentials: {
    url
  }
})
