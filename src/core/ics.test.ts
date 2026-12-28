import { expect, test } from 'vitest'
import { ids, task } from '../test/make'
import { CalendarError, planImport, readIcs } from './ics'

const file = (...events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events.map((e) => `BEGIN:VEVENT\n${e}\nEND:VEVENT`), 'END:VCALENDAR'].join('\n').replace(/\n/g, '\r\n')
const read = (...events: string[]) => readIcs(file(...events), '2026-12-28', '2027-12-28', ids())
const brief = (r: ReturnType<typeof read>) => r.tasks.map((t) => `${t.date} ${t.time} ${t.title} ${t.durationMin}`)

test('a UTC time lands at the right São Paulo time', () => {
  // Midnight and a half in UTC is still the day before here.
  const r = read('UID:a\nSUMMARY:Prova\nDTSTART:20270305T003000Z\nDTEND:20270305T020000Z')
  expect(brief(r)).toEqual(['2027-03-04 21:30 Prova 90'])
  expect(r.tasks[0]).toMatchObject({ kind: 'fixed', sourceUid: 'a', done: false })
})

test('a time zone written in the file is respected', () => {
  const zone = ['BEGIN:VTIMEZONE', 'TZID:Lisboa', 'BEGIN:STANDARD', 'DTSTART:19701025T020000', 'TZOFFSETFROM:+0000', 'TZOFFSETTO:+0000', 'END:STANDARD', 'END:VTIMEZONE'].join('\r\n')
  const text = file('UID:l\nSUMMARY:Call\nDTSTART;TZID=Lisboa:20270105T150000\nDTEND;TZID=Lisboa:20270105T160000').replace('VERSION:2.0', `VERSION:2.0\r\n${zone}`)
  expect(brief(readIcs(text, '2026-12-28', '2027-12-28', ids()))).toEqual(['2027-01-05 12:00 Call 60'])
})

test('weekly classes with a cancelled date and one that changed', () => {
  const r = read(
    'UID:c\nSUMMARY:Francês\nDTSTART:20270104T190000\nDTEND:20270104T200000\nRRULE:FREQ=WEEKLY;COUNT=4\nEXDATE:20270111T190000',
    'UID:c\nSUMMARY:Francês, prova\nRECURRENCE-ID:20270118T190000\nDTSTART:20270119T180000\nDTEND:20270119T190000',
  )
  expect(brief(r)).toEqual(['2027-01-04 19:00 Francês 60', '2027-01-19 18:00 Francês, prova 60', '2027-01-25 19:00 Francês 60'])
  expect(r.left).toBe(0)
})

test('an all-day event has no time, and one of three days shows on each', () => {
  expect(brief(read('UID:d\nSUMMARY:Congresso\nDTSTART;VALUE=DATE:20270510\nDTEND;VALUE=DATE:20270513'))).toEqual([
    '2027-05-10 null Congresso 30', '2027-05-11 null Congresso 30', '2027-05-12 null Congresso 30',
  ])
})

test('what was cancelled, is over or never ends', () => {
  const r = read(
    'UID:x\nSUMMARY:No\nSTATUS:CANCELLED\nDTSTART:20270305T100000Z',
    'UID:old\nSUMMARY:Old\nDTSTART:20200305T100000Z\nDTEND:20200305T110000Z',
    'UID:forever\nSUMMARY:Daily\nDTSTART:20200101T070000\nDTEND:20200101T071000\nRRULE:FREQ=DAILY',
  )
  expect(r.left).toBe(1)
  expect(r.tasks).toHaveLength(366)
  expect(new Set(r.tasks.map((t) => t.title))).toEqual(new Set(['Daily']))
})

test('a broken file explains itself', () => {
  expect(() => readIcs('hello', '2026-12-28', '2027-12-28', ids())).toThrow(CalendarError)
  expect(() => readIcs('BEGIN:VCARD\r\nEND:VCARD', '2026-12-28', '2027-12-28', ids())).toThrow(CalendarError)
})

test('the same file twice changes nothing, and a newer one brings the changes', () => {
  const at = (time: string, date = '2027-01-04', title = 'Aula') => task({ id: `${date}${time}`, sourceUid: 'u', date, time, title, kind: 'fixed' })
  const first = planImport([], [at('10:00')], 'study')
  expect(first).toMatchObject([{ before: null, after: { life: 'study', sourceUid: 'u' } }])
  const saved = { ...at('10:00'), id: 'saved', life: 'study' as const, done: true }
  expect(planImport([saved], [at('10:00')], 'work')).toEqual([])
  expect(planImport([saved], [at('11:00', '2027-01-05')], null)).toEqual([
    { table: 'tasks', before: saved, after: { ...saved, date: '2027-01-05', time: '11:00' } },
  ])
})
