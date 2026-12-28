import { useEffect, useState } from 'react'
import { APP_NAME } from '../config'
import { currentDevice, readiness, setNames, turnOff, turnOn, type Readiness } from '../data/push'
import { Icon } from './Icon'

const PROBLEM = 'That didn’t work this time. Check your connection and try again.'

/** Reminders on this device. Each routine or task says when it wants one. */
export function Reminders() {
  const [ready, setReady] = useState<Readiness>(readiness)
  /** null: off. undefined: still looking. */
  const [device, setDevice] = useState<{ names: boolean } | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    let alive = true
    if (ready === 'ready') currentDevice().then((d) => alive && setDevice(d), () => alive && setDevice(null))
    return () => {
      alive = false
    }
  }, [ready])

  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await work()
    } catch {
      setProblem(PROBLEM)
    } finally {
      setBusy(false)
    }
  }
  const on = () => run(async () => {
    setDevice(await turnOn())
    setReady(readiness())
  })
  const names = (show: boolean) => run(async () => {
    setDevice({ names: show })
    try {
      await setNames(show)
    } catch (error) {
      setDevice({ names: !show })
      throw error
    }
  })

  return (
    <section className="card stack" aria-label="Reminders">
      <div className="row between nowrap">
        <h2>Reminders</h2>
        {device && <span className="badge"><Icon name="Bell" />On here</span>}
      </div>
      {ready === 'missing' && <p className="soft">Reminders aren’t ready on this server yet.</p>}
      {ready === 'install' && (
        <p className="soft">{`They work in the installed app. In Safari, tap Share, then Add to Home Screen, and open ${APP_NAME} from its icon.`}</p>
      )}
      {ready === 'blocked' && (
        <p className="soft">{`This device isn’t letting them through. On the iPhone, open Settings, Notifications, ${APP_NAME} and allow them. In a browser, use the icon beside the address. Then open this tab again.`}</p>
      )}
      {ready === 'ready' && device === null && (
        <>
          <p className="soft">Get a nudge at the time of a med, a routine or a task. You choose which ones, in each of them.</p>
          <button type="button" className="primary" disabled={busy} onClick={on}>
            <Icon name="Bell" />
            Turn on reminders
          </button>
        </>
      )}
      {ready === 'ready' && device && (
        <>
          <label className="switch-row">
            <span>
              Show names on the lock screen
              <small className="soft">{device.names ? 'Like “Read a little, 21:00”.' : 'Only that there’s something in your day.'}</small>
            </span>
            <input type="checkbox" role="switch" checked={device.names} onChange={(e) => names(e.target.checked)} />
          </label>
          <p className="soft">Each routine and task has its own “Remind me”.</p>
          <button type="button" className="quiet" disabled={busy} onClick={() => run(async () => {
            await turnOff()
            setDevice(null)
          })}>
            Turn off on this device
          </button>
        </>
      )}
      {problem && <p role="alert" className="notice">{problem}</p>}
    </section>
  )
}
