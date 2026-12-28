import { useEffect, useState } from 'react'
import { MealsSheet } from '../components/MealsSheet'
import { Reminders } from '../components/Reminders'
import { RoutineEditor } from '../components/RoutineEditor'
import { Stepper } from '../components/Stepper'
import { readSettings } from '../core/blocks'
import { addDays } from '../core/date'
import { atMeals } from '../core/meals'
import { weekdayOf } from '../core/series'
import { joinDay } from '../core/starter'
import { MEALS, type Meal, type MealTimes } from '../core/types'
import { count, weekday } from '../core/words'
import { loadSettings, saveSettings } from '../data/blocks'
import { loadRoutines, saveChanges, saveProfile, saveRoutines, type Profile, type Routine } from '../data/day'
import { saveProblem } from '../data/errors'
import { turnOff } from '../data/push'
import { readLocal, removeLocal, writeLocal } from '../data/storage'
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
      <Reminders />
      <WaterGoal profile={profile} onProfile={onProfile} />
      <ThemePicker />
      <button type="button" className="quiet" onClick={signOut}>
        Sign out
      </button>
    </div>
  )
}

async function signOut() {
  // Otherwise the reminders of whoever left would keep coming to this device.
  // Without a connection it could wait for long, and leaving can't.
  await Promise.race([turnOff().catch(() => {}), new Promise((done) => setTimeout(done, 3000))])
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
  const [meals, setMeals] = useState(() => readSettings(readLocal(SETTINGS)).meals)
  const [choosing, setChoosing] = useState(false)

  useEffect(() => {
    let alive = true
    loadSettings().then((s) => alive && setMeals(s.meals), () => {})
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

  /** The routines go first: if the times are not saved after that, saving again finishes the job. */
  async function changeMeals(times: MealTimes) {
    const [now, settings] = await Promise.all([loadRoutines(), loadSettings()])
    const moved = atMeals(now, times)
    if (moved.length) await saveRoutines(moved, [])
    const next = { ...settings, meals: times }
    await saveSettings(next)
    writeLocal(SETTINGS, next)
    setMeals(times)
    setRoutines(now.map((r) => moved.find((m) => m.id === r.id) ?? r))
    setMessage(moved.length ? `Saved. ${count(moved.length, 'routine')} ${moved.length === 1 ? 'follows' : 'follow'} from tomorrow` : 'Saved')
  }

  async function remove(id: string) {
    await saveRoutines([], [id])
    setRoutines((all) => (all ?? []).filter((r) => r.id !== id))
    setMessage('Removed')
  }

  return (
    <section className="card stack">
      <h2>Routines</h2>
      {routines && <RoutineEditor routines={routines} meals={meals} onSave={save} onRemove={remove} />}
      <div className="meal-times">
        <div className="row between nowrap">
          <h3>Meals and bedtime</h3>
          <button type="button" className="link" aria-label="Change meal times" onClick={() => setChoosing(true)}>Change</button>
        </div>
        <dl>
          {(Object.keys(MEALS) as Meal[]).map((meal) => (
            <div key={meal}>
              <dt>{MEALS[meal]}</dt>
              <dd className="dots">{meals[meal]}</dd>
            </div>
          ))}
        </dl>
      </div>
      {choosing && <MealsSheet meals={meals} onSave={changeMeals} onClose={() => setChoosing(false)} />}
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
