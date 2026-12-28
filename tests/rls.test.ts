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
  const blocks: [string, object][] = [
    ['settings', {}],
    ['day_extras', { date: '2026-12-28' }],
    ['goals', { title: 'Test' }],
    ['list_items', { list: 'Home', title: 'Test' }],
    ['books', { title: 'Test' }],
    ['push_devices', { endpoint: `https://web.push.apple.com/${crypto.randomUUID()}`, p256dh: 'test', auth: 'test', tz: 'America/Sao_Paulo' }],
    ['step_tokens', { token_hash: 'a'.repeat(64) }],
    ['series', { title: 'Test', every: 'week', starts_on: '2026-12-28' }],
  ]
  test.each([...samples, ...blocks])('%s', async (table, row) => {
    if ((await a.from(table).select()).error?.code === 'PGRST205') {
      return console.warn(`${table} is not in the project yet: run the newest files of supabase/migrations.`)
    }
    const own = { ...row, user_id: ids[0] }
    expect((await a.from(table).insert(own)).error).toBeNull()
    expect((await a.from(table).select()).data).toHaveLength(1)
    expect((await b.from(table).select()).data).toEqual([])
    expect((await b.from(table).insert(own)).error?.code).toBe('42501')
    await b.from(table).delete().eq('user_id', ids[0])
    expect((await a.from(table).select()).data).toHaveLength(1)
  }, 20_000)

  test('opens a day and saves changes through the database functions', async () => {
    expect((await a.rpc('ensure_day', { d: '2026-12-29' })).error).toBeNull()
    const log = { date: '2026-12-29', water_glasses: 0, sleep_min: null, mood: null, minimum: false }
    const task = {
      id: crypto.randomUUID(), date: '2026-12-29', title: 'Gym', time: '18:00', duration_min: 60, kind: 'flexible',
      window_start: null, window_end: null, done: false, routine_id: null,
    }
    const changes = [
      { table: 'day_logs', before: log, after: { ...log, water_glasses: 2 } },
      { table: 'tasks', before: null, after: task },
    ]
    expect(await a.rpc('apply_changes', { changes, skip_conflicts: false })).toMatchObject({ data: 0, error: null })
    const stale = [{ table: 'tasks', before: { ...task, title: 'Other' }, after: null }]
    expect((await a.rpc('apply_changes', { changes: stale, skip_conflicts: false })).error?.code).toBe('PT409')
  }, 20_000)
})
