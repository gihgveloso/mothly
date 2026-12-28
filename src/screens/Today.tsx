import { useState } from 'react'
import { art } from '../art'
import { MoodWeather } from '../components/MoodWeather'
import { DayRings } from '../components/DayRings'
import { ScoreRing } from '../components/ScoreRing'
import { SleepDial } from '../components/SleepDial'
import { TaskSheet, newTask } from '../components/TaskSheet'
import { TellMeYourDay } from '../components/TellMeYourDay'
import { Timeline } from '../components/Timeline'
import { WaterGlass } from '../components/WaterGlass'
import { applyActions, undoChanges } from '../core/apply'
import { localDate } from '../core/date'
import { dayScore } from '../core/rules'
import { nextTask } from '../core/timeline'
import type { Action, Change, DayState, Task } from '../core/types'
import { count, dayAndMonth, weekday } from '../core/words'
import type { Profile } from '../data/day'
import { saveProblem } from '../data/errors'
import { useDay } from '../data/useDay'
import { useNow } from '../data/useNow'

const DELAYS = [
  [15, '15 min'],
  [30, '30 min'],
  [60, '1 hour'],
] as const

function greeting(hour: number) {
  if (hour < 12) return 'Good morning'
  return hour < 18 ? 'Good afternoon' : 'Good evening'
}

function describeMove(changes: Change[], date: string): string {
  const tasks = changes.filter((c) => c.table === 'tasks')
  const left = tasks.filter((c) => c.after?.date !== date).length
  const moved = tasks.length - left
  const parts = [moved && `${count(moved, 'thing')} moved`, left && `${count(left, 'thing')} left for another day`]
  const minimum = changes.some((c) => c.table === 'day_logs' && c.after.minimum && !c.before.minimum)
  return parts.filter(Boolean).join(', ') || (minimum ? 'Your day is already small enough' : 'Your day already fits')
}

export function Today({ profile }: { profile: Profile }) {
  const now = useNow()
  const { state, commit, offline, failed, reload } = useDay(localDate(now))
  const [sheet, setSheet] = useState<{ task: Task; isNew: boolean } | null>(null)
  const [shifting, setShifting] = useState(false)
  const [notice, setNotice] = useState<{ text: string; changes: Change[] } | null>(null)
  const [problem, setProblem] = useState('')

  if (!state) {
    if (!failed) return <div aria-busy="true" />
    return (
      <div className="stack soon">
        <h1>Today didn’t load</h1>
        <p>Check your connection, then try again.</p>
        <button type="button" className="primary" onClick={reload}>
          Try again
        </button>
      </div>
    )
  }

  /** Saves changes; with a message, offers to undo them. */
  async function save(input: Change[] | ((s: DayState) => Change[]), message?: (changes: Change[]) => string, undo = false) {
    setProblem('')
    setNotice(null)
    try {
      const changes = await commit(input, { undo })
      if (message) setNotice({ text: message(changes), changes })
    } catch (error) {
      setProblem(saveProblem(error))
    }
  }
  const act = (action: Action, message?: (changes: Change[]) => string) =>
    save((s) => applyActions(s, [action], now, () => crypto.randomUUID()).changes, message)
  const saveTask = (id: string, after: Task | null, message?: () => string) =>
    save((s) => {
      const before = s.tasks.find((t) => t.id === id) ?? null
      return before || after ? [{ table: 'tasks', before, after }] : []
    }, message)

  const { tasks, log } = state
  const minimumDay = () => act({ type: 'minimum_day' }, (c) => describeMove(c, state.date))
  const next = nextTask(tasks, now)

  return (
    <div className="stack loose today" data-mood={log.mood ?? undefined}>
      <header className="today-head">
        <div>
          <p className="soft">{dayAndMonth(state.date)}</p>
          <h1>
            {greeting(now.getHours())}, <em>it’s {weekday(state.date)}</em>
          </h1>
        </div>
        <ScoreRing score={dayScore(state, profile.waterGoal)} />
      </header>

      {offline && (
        <div className="notice pictured">
          <img src={art('sem-conexao')} alt="" />
          <p>{`You’re offline. This is ${weekday(state.date)} as last loaded, and changes won’t be saved.`}</p>
        </div>
      )}
      {log.minimum && (
        <div className="notice pictured">
          <img src={art('minimum')} alt="" />
          <p>Minimum day. The small things are enough today.</p>
        </div>
      )}

      <div className="columns">
        <div className="side">
      <TellMeYourDay state={state} commit={commit} />

          <DayRings state={state} waterGoal={profile.waterGoal} />
          <div className="stack weather">
      <MoodWeather mood={log.mood} onPick={(mood) => act({ type: 'set_mood', mood })} />
      {!log.minimum &&
        (log.mood === 'stormy' ? (
          <section className="card stack" aria-label="Rough weather">
            <h2>Rough weather today</h2>
            <p>Keep three small things and what can’t move. The rest can wait.</p>
            <button type="button" className="primary" onClick={minimumDay}>
              Make it a minimum day
            </button>
          </section>
        ) : (
          <button type="button" className="quiet" onClick={minimumDay}>
            Make it a minimum day
          </button>
        ))}
          </div>
        </div>
        <div className="main">
      <section className="card stack your-day" aria-label="Your day">
        <div className="row between">
          <h2>Your day</h2>
          <div className="row">
            <button type="button" className="secondary small" aria-expanded={shifting} onClick={() => setShifting(!shifting)}>
              Shift
            </button>
            <button
              type="button"
              className="secondary small"
              onClick={() => setSheet({ task: newTask(state.date), isNew: true })}
            >
              Add a task
            </button>
          </div>
        </div>
        {shifting && (
          <div className="stack late" role="group" aria-label="How late are you running?">
            <p>How late are you running?</p>
            <div className="row">
              {DELAYS.map(([delayMin, label]) => (
                <button
                  key={delayMin}
                  type="button"
                  className="chip"
                  onClick={() => {
                    setShifting(false)
                    void act({ type: 'shift_day', delayMin }, (c) => describeMove(c, state.date))
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        <Timeline
          tasks={tasks}
          nextId={next?.id ?? null}
          onToggle={(t) => act({ type: t.done ? 'uncomplete_task' : 'complete_task', taskId: t.id })}
          onOpen={(task) => setSheet({ task, isNew: false })}
        />
      </section>
      <div className="gauges">
        <WaterGlass glasses={log.waterGlasses} goal={profile.waterGoal} onAdd={(glasses) => act({ type: 'add_water', glasses })} />
        <SleepDial
          minutes={log.sleepMin}
          onChange={(minutes) => act({ type: 'log_sleep', minutes })}
          onClear={() => save((s) => [{ table: 'day_logs', before: s.log, after: { ...s.log, sleepMin: null } }])}
        />
      </div>
        </div>
      </div>

      <div className="toast-area">
        {problem && <p role="alert" className="toast">{problem}</p>}
        <div role="status">
          {notice && (
            <div className="toast">
              <span>{notice.text}</span>
              {notice.changes.length > 0 && (
                <button
                  type="button"
                  className="quiet"
                  onClick={() => save((s) => undoChanges(s, notice.changes), undefined, true)}
                >
                  Undo
                </button>
              )}
              <button type="button" className="quiet" aria-label="Dismiss" onClick={() => setNotice(null)}>
                ×
              </button>
            </div>
          )}
        </div>
      </div>

      {sheet && (
        <TaskSheet
          key={sheet.task.id}
          {...sheet}
          onClose={() => setSheet(null)}
          onSave={(task) => {
            setSheet(null)
            void saveTask(task.id, task, task.date === state.date ? undefined : () => `Moved to ${weekday(task.date)}, ${dayAndMonth(task.date)}`)
          }}
          onDelete={() => {
            setSheet(null)
            void saveTask(sheet.task.id, null, () => `${sheet.task.title} deleted`)
          }}
        />
      )}
    </div>
  )
}
