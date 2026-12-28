import { useEffect, useState } from 'react'
import { RoutineEditor } from '../components/RoutineEditor'
import { Stepper } from '../components/Stepper'
import { addDays } from '../core/date'
import { weekdayOf } from '../core/series'
import { joinDay } from '../core/starter'
import { weekday } from '../core/words'
import { loadRoutines, saveChanges, saveProfile, saveRoutines, type Profile, type Routine } from '../data/day'
import { saveProblem } from '../data/errors'
import { removeLocal } from '../data/storage'
import { supabase } from '../data/supabase'
import { PROFILE } from '../data/useProfile'
import { SETTINGS } from '../data/useBlocks'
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
      <button type="button" className="quiet" onClick={signOut}>
        Sign out
      </button>
    </div>
  )
}

async function signOut() {
  removeLocal(LAST_DAY)
  removeLocal(PROFILE)
  removeLocal(SETTINGS)
  removeLocal('focus')
  await supabase.auth.signOut({ scope: 'local' })
}

function Routines({ today }: { today: string }) {
  const [routines, setRoutines] = useState<Routine[] | null>(null)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')

  useEffect(() => {
    let alive = true
    loadRoutines().then(
      (loaded) => alive && setRoutines(loaded),
      () => alive && setProblem('Your routines didn’t load. Check your connection and open this tab again.'),
    )
    return () => {
      alive = false
    }
  }, [])

  async function save(routine: Routine, isNew: boolean) {
    await saveRoutines([routine], [])
    setRoutines((all) => (isNew ? [...(all ?? []), routine] : (all ?? []).map((r) => (r.id === routine.id ? routine : r))))
    const begins = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(today, n)).find((d) => routine.weekdays.includes(weekdayOf(d))) ?? today
    setMessage(!isNew ? 'Saved. It changes from tomorrow' : begins === today ? 'Added, and already in today' : `Added. It starts on ${weekday(begins)}`)
    if (!isNew || begins !== today) return
    setProblem('')
    try {
      await saveChanges([joinDay(routine, today)])
    } catch {
      setMessage('')
      setProblem('The routine is saved, but it couldn’t join today. It starts tomorrow.')
    }
  }

  async function remove(id: string) {
    await saveRoutines([], [id])
    setRoutines((all) => (all ?? []).filter((r) => r.id !== id))
    setMessage('Removed')
  }

  return (
    <section className="card stack">
      <h2>Routines</h2>
      {routines && <RoutineEditor routines={routines} onSave={save} onRemove={remove} />}
      <p role="status" className="soft">{message}</p>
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
      <div className="setting">
      <h2>Water goal</h2>
      <Stepper value={profile.waterGoal} min={1} max={30} noun="glass" onChange={change} />
      </div>
      {problem && <p role="alert" className="notice">{problem}</p>}
    </section>
  )
}

function ThemePicker() {
  const [theme, setCurrent] = useState(currentTheme)
  return (
    <fieldset className="card themes">
      <legend>Theme</legend>
      {THEMES.map((t) => (
        <label key={t} className="chip" data-theme={t}>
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
