// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { A, B, actAs, openDb } from './helpers/db'

const DAY = '2026-12-28' // a Monday
const NEXT = '2026-12-29'
const R1 = '20000000-0000-4000-8000-000000000001'
const PHONE = 'https://web.push.apple.com/phone'

let db: PGlite
const rows = async (sql: string, args: unknown[] = []) => (await db.query<Record<string, unknown>>(sql, args)).rows
/** A moment in São Paulo, three hours behind UTC. */
const sp = (time: string, day = DAY) => `${day}T${time}:00-03:00`
const claim = (at: string) => rows('select endpoint, title, body from private.claim_reminders($1) order by body, endpoint', [at])
const titles = async (at: string) => (await claim(at)).map((r) => r.title)

async function asOwner<T>(work: () => Promise<T>) {
  await db.exec('reset role')
  return work()
}
const device = (user: string, endpoint = PHONE, tz = 'America/Sao_Paulo', names = true) =>
  db.query('insert into push_devices(user_id, endpoint, p256dh, auth, tz, show_names) values ($1, $2, $3, $4, $5, $6)', [user, endpoint, 'key', 'auth', tz, names])
const med = (over = '') => db.exec(`insert into routines(id, user_id, title, time, remind_min) values ('${R1}', '${A}', 'Remédio da manhã', '08:00', 0) ${over}`)
const add = (title: string, time: string | null, remind: number | null, over: { user?: string; date?: string; done?: boolean } = {}) =>
  db.query('insert into tasks(user_id, date, title, time, remind_min, done) values ($1, $2, $3, $4, $5, $6)', [over.user ?? A, over.date ?? DAY, title, time, remind, over.done ?? false])

beforeAll(async () => {
  db = await openDb()
  // The pieces of Supabase that send the reminders.
  await db.exec(`
    create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text);
    create schema net; create table net._http_response (id bigint, status_code int, content text, timed_out boolean, error_msg text);
    create table net.asked (id bigserial, url text, body jsonb, headers jsonb, timeout_milliseconds int);
    create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 2000)
      returns bigint language sql as $$ insert into net.asked(url, body, headers, timeout_milliseconds) values ($1, $2, $4, $5) returning id $$;
  `)
}, 30_000)
beforeEach(async () => {
  await db.exec('reset role; truncate routines, tasks, day_logs, series, push_devices, private.sent, vault.decrypted_secrets, net._http_response, net.asked cascade')
})

describe('what is due', () => {
  test('a dose at 08:00 is due even when the app was not opened', async () => {
    await device(A)
    await med()
    expect(await claim(sp('07:59'))).toEqual([])
    expect(await rows('select * from day_logs')).toEqual([])
    expect(await claim(sp('08:00'))).toEqual([{ endpoint: PHONE, title: 'Remédio da manhã', body: '08:00' }])
    expect(await rows('select title, date::text, remind_min from tasks')).toEqual([{ title: 'Remédio da manhã', date: DAY, remind_min: 0 }])
  })

  test('each reminder goes out once, and again if the time changes', async () => {
    await device(A)
    await med()
    expect(await titles(sp('08:00'))).toHaveLength(1)
    expect(await titles(sp('08:01'))).toEqual([])
    await db.exec("update tasks set time = '09:30'")
    expect(await titles(sp('09:30'))).toHaveLength(1)
  })

  test('done tasks stay quiet, and so does what was taken out of the day', async () => {
    await device(A)
    await med()
    await add('Gym', '08:00', 0, { done: true })
    await db.exec(`insert into routine_skips(user_id, routine_id, date) values ('${A}', '${R1}', '${DAY}')`)
    expect(await claim(sp('08:00'))).toEqual([])
  })

  test('more than ten minutes late stays quiet', async () => {
    await device(A)
    await add('Late', '08:00', 0)
    await add('A little late', '08:01', 0)
    expect(await titles(sp('08:10'))).toEqual(['A little late'])
  })

  test('without a reminder, or without a time, nothing goes out', async () => {
    await device(A)
    await add('No reminder', '08:00', null)
    await add('Any time', null, 0)
    expect(await claim(sp('08:00'))).toEqual([])
  })

  test('minutes before the time, also from the day before', async () => {
    await device(A)
    await add('Dentista', '15:00', 60)
    expect(await claim(sp('14:00'))).toEqual([{ endpoint: PHONE, title: 'Dentista', body: 'Coming up at 15:00' }])
    await db.exec(`insert into routines(user_id, title, time, remind_min) values ('${A}', 'Remédio', '00:05', 10)`)
    expect(await titles(sp('23:55'))).toEqual(['Remédio'])
    expect(await rows("select date::text from tasks where title = 'Remédio'")).toEqual([{ date: NEXT }])
  })

  test('a repetition reminds on its day', async () => {
    await device(A)
    await db.exec(`insert into series(user_id, title, time, every, weekdays, starts_on, remind_min) values ('${A}', 'Pilates', '09:00', 'week', '{1}', '${DAY}', 0)`)
    expect(await titles(sp('09:00'))).toEqual(['Pilates'])
    expect(await titles(sp('09:00', NEXT))).toEqual([])
  })

  test('each device uses its own time zone, and each one is reminded', async () => {
    await device(A)
    await device(A, 'https://web.push.apple.com/laptop', 'America/New_York')
    await device(B, 'https://web.push.apple.com/tokyo', 'Asia/Tokyo')
    await add('Remédio', '08:00', 0)
    await add('Chá', '08:00', 0, { user: B })
    expect((await claim('2026-12-27T23:00:00Z')).map((r) => r.endpoint)).toEqual(['https://web.push.apple.com/tokyo'])
    expect((await claim(sp('08:00'))).map((r) => r.endpoint)).toEqual([PHONE])
    expect((await claim('2026-12-28T13:00:00Z')).map((r) => r.endpoint)).toEqual(['https://web.push.apple.com/laptop'])
  })

  test('names show, and stay in the database when she turns them off', async () => {
    await device(A, PHONE, 'America/Sao_Paulo', false)
    await add('Remédio da manhã', '08:00', 0)
    const [message] = await rows('select * from private.claim_reminders($1)', [sp('08:00')])
    expect(message).toMatchObject({ title: 'Mothly', body: 'Something in your day, 08:00' })
    expect(JSON.stringify(message)).not.toContain('Remédio')
  })

  test('someone without a device is left alone', async () => {
    await med()
    expect(await claim(sp('08:00'))).toEqual([])
    expect(await rows('select * from tasks')).toEqual([])
  })
})

describe('sending', () => {
  const ready = () => db.exec("insert into vault.decrypted_secrets values ('mothly_push_url', 'https://mothly.test/api/push'), ('mothly_push_secret', 's3cret')")
  /** Something due right now, whatever the time of the test. */
  const dueNow = () => db.exec(`insert into tasks(user_id, date, title, time, remind_min)
    select '${A}', (now() at time zone 'America/Sao_Paulo')::date, 'Remédio', to_char(now() at time zone 'America/Sao_Paulo', 'HH24:MI'), 0`)
  const send = () => db.exec('select private.send_reminders()')
  const asked = () => rows('select url, body, headers, timeout_milliseconds from net.asked')
  const answer = (status: number | null, content: unknown) =>
    db.query('insert into net._http_response(id, status_code, content, timed_out) select max(id), $1, $2, false from net.asked', [status, typeof content === 'string' ? content : JSON.stringify(content)])

  test('asks the app to send what is due, with the secret, once', async () => {
    await ready()
    await device(A)
    await dueNow()
    await send()
    await send()
    expect(await asked()).toMatchObject([{ url: 'https://mothly.test/api/push', body: [{ endpoint: PHONE, p256dh: 'key', auth: 'auth', title: 'Remédio' }], headers: { 'x-push-secret': 's3cret' } }])
    expect((await asked())[0].timeout_milliseconds).toBeGreaterThan(20_000)
  })

  test('before the secret is written down it does nothing, and loses nothing', async () => {
    await device(A)
    await dueNow()
    await send()
    expect(await asked()).toEqual([])
    await ready()
    await send()
    expect(await asked()).toHaveLength(1)
  })

  test('an expired device is forgotten, and one that failed is tried again', async () => {
    await ready()
    await device(A)
    await device(A, 'https://web.push.apple.com/old')
    await dueNow()
    await send()
    await answer(200, { gone: ['https://web.push.apple.com/old'], failed: [PHONE] })
    await send()
    expect(await rows('select endpoint from push_devices')).toEqual([{ endpoint: PHONE }])
    expect((await asked()).map((a) => (a.body as unknown[]).length)).toEqual([2, 1])
    await answer(200, { gone: [], failed: [] })
    await send()
    expect(await asked()).toHaveLength(2)
  })

  test('no answer, or a page that is not the app’s answer, is tried again', async () => {
    await ready()
    await device(A)
    await dueNow()
    await send()
    await answer(null, '')
    await send()
    await answer(200, '<!doctype html>')
    await send()
    expect(await asked()).toHaveLength(3)
  })
})

describe('who can reach it', () => {
  test('no signed-in person can call the private functions', async () => {
    for (const who of [A, null]) {
      await actAs(db, who)
      for (const call of ["private.open_day('" + B + "', '2026-12-28')", 'private.claim_reminders(now())', 'private.send_reminders()', 'private.read_answers()']) {
        await expect(db.query(`select * from ${call}`)).rejects.toThrow(/permission denied/)
      }
      await expect(db.query('select * from private.sent')).rejects.toThrow(/permission denied/)
    }
  })

  test('a device needs a real time zone and an https address, so that one cannot stop the others', async () => {
    await expect(asOwner(() => device(A, PHONE, 'Nowhere/Land'))).rejects.toThrow(/time zone/)
    await expect(device(A, 'http://web.push.apple.com/x')).rejects.toThrow(/check constraint/)
  })
})
