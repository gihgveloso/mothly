import { useEffect, useState } from 'react'
import { RoutineEditor, cleanRoutines } from '../components/RoutineEditor'
import { Stepper } from '../components/Stepper'
import type { Change } from '../core/types'
import { loadRoutines, saveChanges, saveProfile, saveRoutines, type Profile, type Routine } from '../data/day'
import { saveProblem } from '../data/errors'
import { removeLocal } from '../data/storage'
import { supabase } from '../data/supabase'
import { PROFILE } from '../data/useProfile'
import { LAST_DAY } from '../data/useDay'
import { THEMES, currentTheme, setTheme, type Theme } from '../theme'

const THEME_NAMES: Record<Theme, string> = { plum: 'Plum', light: 'Light', blue: 'Blue' }

interface Props {
  profile: Profile
  onProfile(profile: Profile): void
  today: string
}

export function Me({ profile, onProfile, today }: Props) {
  return (
    <div className="stack loose">
      <h1>Me</h1>
      <Routines today={today} />
      <WaterGoal profile={profile} onProfile={onProfile} />
      <ThemePicker />
      <button type="button" className="secondary" onClick={signOut}>
        Sign out
      </button>
    </div>
  )
}

async function signOut() {
  removeLocal(LAST_DAY)
  removeLocal(PROFILE)
  await supabase.auth.signOut({ scope: 'local' })
}

/** A routine created today also joins today; the database only copies routines when a day opens. */
const joinToday = (r: Routine, date: string): Change => ({
  table: 'tasks',
  before: null,
  after: {
    id: crypto.randomUUID(), date, title: r.title, time: r.time, durationMin: r.durationMin, kind: r.kind,
    windowStart: null, windowEnd: null, done: false, routineId: r.id,
  },
})

function Routines({ today }: { today: string }) {
  const [saved, setSaved] = useState<Routine[] | null>(null)
  const [draft, setDraft] = useState<Routine[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')

  useEffect(() => {
    let alive = true
    loadRoutines().then(
      (routines) => {
        if (!alive) return
        setSaved(routines)
        setDraft(routines)
      },
      () => alive && setProblem('Your routines didn’t load. Check your connection and open this tab again.'),
    )
    return () => {
      alive = false
    }
  }, [])

  async function save() {
    if (!saved) return
    setBusy(true)
    setProblem('')
    try {
      const routines = cleanRoutines(draft)
      const gone = saved.filter((r) => !routines.some((x) => x.id === r.id)).map((r) => r.id)
      const added = routines.filter((r) => !saved.some((x) => x.id === r.id))
      await saveRoutines(routines, gone)
      setSaved(routines)
      setDraft(routines)
      if (added.length) await saveChanges(added.map((r) => joinToday(r, today)))
      setMessage('Routines saved')
    } catch (error) {
      setProblem(saveProblem(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card stack">
      <h2>Every day</h2>
      <p className="soft">New routines join today. Other changes start tomorrow.</p>
      {saved && (
        <>
          <RoutineEditor
            routines={draft}
            onChange={(next) => {
              setDraft(next)
              setMessage('')
            }}
          />
          <button type="button" className="primary" disabled={busy || draft === saved} onClick={save}>
            Save routines
          </button>
        </>
      )}
      <p role="status">{message}</p>
      {problem && <p role="alert" className="notice">{problem}</p>}
    </section>
  )
}

function WaterGoal({ profile, onProfile }: Omit<Props, 'today'>) {
  const [problem, setProblem] = useState('')
  async function change(waterGoal: number) {
    setProblem('')
    onProfile({ ...profile, waterGoal })
    try {
      await saveProfile({ ...profile, waterGoal })
    } catch (error) {
      onProfile(profile)
      setProblem(saveProblem(error))
    }
  }
  return (
    <section className="card stack">
      <h2>Water goal</h2>
      <Stepper value={profile.waterGoal} min={1} max={30} noun="glass" onChange={change} />
      {problem && <p role="alert" className="notice">{problem}</p>}
    </section>
  )
}

function ThemePicker() {
  const [theme, setCurrent] = useState(currentTheme)
  return (
    <fieldset className="card chips">
      <legend>Theme</legend>
      {THEMES.map((t) => (
        <label key={t} className="chip">
          <input
            type="radio"
            name="theme"
            checked={theme === t}
            onChange={() => {
              setTheme(t)
              setCurrent(t)
            }}
          />
          {THEME_NAMES[t]}
        </label>
      ))}
    </fieldset>
  )
}
