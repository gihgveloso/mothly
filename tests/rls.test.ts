// @vitest-environment node
// Runs against the real Supabase project. Needs .env.local; skipped without it.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { loadEnv } from 'vite'

const env = loadEnv('test', process.cwd(), '')
const url = env.VITE_SUPABASE_URL
const publishable = env.VITE_SUPABASE_PUBLISHABLE_KEY
const secret = env.SUPABASE_SECRET_KEY
const ready = Boolean(url && publishable && secret)
if (!ready) console.warn('Real Supabase isolation test skipped: fill in .env.local to run it.')

describe.skipIf(!ready)('real project: user B cannot read or write user A rows', () => {
  const quiet = { auth: { persistSession: false, autoRefreshToken: false } }
  const password = crypto.randomUUID()
  const ids: string[] = []
  let admin: SupabaseClient
  let a: SupabaseClient
  let b: SupabaseClient

  beforeAll(async () => {
    admin = createClient(url, secret, quiet)
    const enter = async (name: string) => {
      const email = `planner-test-${name}-${crypto.randomUUID()}@example.com`
      const made = await admin.auth.admin.createUser({ email, password, email_confirm: true })
      if (made.error) throw made.error
      ids.push(made.data.user.id)
      const client = createClient(url, publishable, quiet)
      const { error } = await client.auth.signInWithPassword({ email, password })
      if (error) throw error
      return client
    }
    a = await enter('a')
    b = await enter('b')
  }, 30_000)

  afterAll(async () => {
    for (const id of ids) await admin.auth.admin.deleteUser(id)
  }, 30_000)

  const samples: [string, object][] = [
    ['profiles', {}],
    ['routines', { title: 'Test' }],
    ['tasks', { date: '2026-12-28', title: 'Test' }],
    ['day_logs', { date: '2026-12-28' }],
    ['inbox', { text: 'Test' }],
  ]
  test.each(samples)('%s', async (table, row) => {
    const own = { ...row, user_id: ids[0] }
    expect((await a.from(table).insert(own)).error).toBeNull()
    expect((await a.from(table).select()).data).toHaveLength(1)
    expect((await b.from(table).select()).data).toEqual([])
    expect((await b.from(table).insert(own)).error?.code).toBe('42501')
    await b.from(table).delete().eq('user_id', ids[0])
    expect((await a.from(table).select()).data).toHaveLength(1)
  }, 20_000)
})
