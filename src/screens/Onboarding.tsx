import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { RoutineEditor, newRoutine } from '../components/RoutineEditor'
import { Stepper } from '../components/Stepper'
import { FOCUS_AREAS, starterRoutines } from '../core/starter'
import { saveProfile, saveRoutines, type Profile, type Routine } from '../data/day'
import { saveProblem } from '../data/errors'

const LAST = 3

export function Onboarding({ onDone }: { onDone(profile: Profile): void }) {
  const [step, setStep] = useState(0)
  const [focus, setFocus] = useState<string[]>([])
  const [dayStart, setDayStart] = useState('07:00')
  const [waterGoal, setWaterGoal] = useState(8)
  const [routines, setRoutines] = useState<Routine[]>([])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const suggestedFor = useRef('')

  function goNext() {
    const answers = `${focus.join()}|${dayStart}`
    if (step === LAST - 1 && suggestedFor.current !== answers) {
      suggestedFor.current = answers
      setRoutines(starterRoutines(focus, dayStart).map((r) => newRoutine(r)))
    }
    setStep(step + 1)
  }

  async function finish() {
    setBusy(true)
    setProblem('')
    try {
      const profile = { focus, dayStart, waterGoal }
      // Routines first: the profile is what marks the questions as answered.
      await saveRoutines(routines, [])
      await saveProfile(profile)
      onDone(profile)
    } catch (error) {
      setProblem(saveProblem(error))
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (step < LAST) goNext()
    else void finish()
  }

  const steps: { title: ReactNode; body: ReactNode }[] = [
    {
      title: <>What matters <em>right now?</em></>,
      body: (
        <fieldset className="chips">
          <legend>Pick as many as you like</legend>
          {FOCUS_AREAS.map((area) => (
            <label key={area.id} className="chip">
              <input
                type="checkbox"
                checked={focus.includes(area.id)}
                onChange={(e) =>
                  setFocus(e.target.checked ? [...focus, area.id] : focus.filter((id) => id !== area.id))
                }
              />
              {area.label}
            </label>
          ))}
        </fieldset>
      ),
    },
    {
      title: <>When does your day <em>begin?</em></>,
      body: (
        <label>
          My day starts at
          <input type="time" required value={dayStart} onChange={(e) => setDayStart(e.target.value)} />
        </label>
      ),
    },
    {
      title: <>How much water <em>feels right?</em></>,
      body: <Stepper value={waterGoal} min={1} max={30} noun="glass" onChange={setWaterGoal} />,
    },
    {
      title: <>What do you do <em>most days?</em></>,
      body: (
        <>
          <p className="soft">Tap one to change it, or add your own. You can edit them later in Me.</p>
          <RoutineEditor
            routines={routines}
            onSave={(r, isNew) => setRoutines(isNew ? [...routines, r] : routines.map((x) => (x.id === r.id ? r : x)))}
            onRemove={(id) => setRoutines(routines.filter((x) => x.id !== id))}
          />
        </>
      ),
    },
  ]

  return (
    <div className="shell">
      <main>
        <form className="stack onboarding" onSubmit={submit}>
          <progress value={step + 1} max={LAST + 1} aria-label={`Step ${step + 1} of ${LAST + 1}`} />
          <h1>{steps[step].title}</h1>
          {steps[step].body}
          {problem && <p role="alert" className="notice">{problem}</p>}
          <div className="row between">
            {step > 0 ? (
              <button type="button" className="quiet" onClick={() => setStep(step - 1)}>
                Back
              </button>
            ) : (
              <span />
            )}
            <button className="primary" disabled={busy}>
              {step < LAST ? 'Next' : 'Start my day'}
            </button>
          </div>
        </form>
      </main>
    </div>
  )
}
