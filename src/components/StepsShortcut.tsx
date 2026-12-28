import { useEffect, useState } from 'react'
import { localDate, localTime } from '../core/date'
import { dayAndMonth } from '../core/words'
import { saveProblem } from '../data/errors'
import { address, disconnect, loadConnection, publicKey, saveCode } from '../data/steps'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
async function newCode() {
  const code = hex(crypto.getRandomValues(new Uint8Array(32)))
  return { code, hash: hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)))) }
}

/** Something to paste in the shortcut. */
function Copy({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="copy">
      <label>
        {label}
        <input readOnly value={value} onFocus={(e) => e.target.select()} />
      </label>
      <button
        type="button"
        className="secondary small"
        aria-label={`Copy ${label}`}
        onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true), () => {})}
      >
        {copied ? <><Icon name="Check" />Copied</> : 'Copy'}
      </button>
    </div>
  )
}

/** Steps that come by themselves: a shortcut on the iPhone reads the Health app and sends the total. */
export function StepsShortcut({ onClose }: { onClose(): void }) {
  /** null: no code yet. undefined: still looking. */
  const [connection, setConnection] = useState<{ usedAt: string | null } | null | undefined>(undefined)
  /** Only while this stays open: it can't be read again later. */
  const [code, setCode] = useState('')
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    let alive = true
    loadConnection().then((c) => alive && setConnection(c), (error: unknown) => alive && setProblem(saveProblem(error)))
    return () => {
      alive = false
    }
  }, [])

  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await work()
    } catch (error) {
      setProblem(saveProblem(error))
    } finally {
      setBusy(false)
    }
  }
  const make = () => run(async () => {
    setAsking(false)
    const made = await newCode()
    await saveCode(made.hash)
    setCode(made.code)
    setConnection({ usedAt: null })
  })
  const arrived = connection?.usedAt ? new Date(connection.usedAt) : null

  return (
    <Sheet title="Steps from your iPhone" onClose={onClose}>
      <p className="soft">A shortcut can read today’s steps from the Health app and send them here. You build it once, in about ten minutes.</p>
      {connection === null && (
        <button type="button" className="primary" disabled={busy} onClick={make}>Make my code</button>
      )}
      {connection && (
        <>
          <p className="notice">{arrived ? `Steps last arrived on ${dayAndMonth(localDate(arrived))}, ${localTime(arrived)}.` : code ? 'Your code is ready. Copy it now, because it won’t be shown again.' : 'Nothing has arrived yet. Finish the shortcut and run it once.'}</p>
          <Guide code={code} />
          {asking ? (
            <div className="stack tight" role="group" aria-label="Make a new code?">
              <p>The old code stops working, and the shortcut needs the new one.</p>
              <div className="row">
                <button type="button" className="primary small" disabled={busy} onClick={make}>Make it</button>
                <button type="button" className="quiet" onClick={() => setAsking(false)}>Keep the old one</button>
              </div>
            </div>
          ) : (
            <div className="row between">
              {!code && <button type="button" className="secondary small" onClick={() => setAsking(true)}>Make a new code</button>}
              <button
                type="button"
                className="quiet"
                disabled={busy}
                onClick={() => run(async () => {
                  await disconnect()
                  setCode('')
                  setConnection(null)
                })}
              >
                Disconnect
              </button>
            </div>
          )}
        </>
      )}
      {problem && <p role="alert" className="notice">{problem}</p>}
    </Sheet>
  )
}

function Guide({ code }: { code: string }) {
  return (
    <ol className="guide">
      <li>In the <b>Shortcuts</b> app, tap + and name it <b>Send my steps</b>.</li>
      <li>Add <b>Find Health Samples</b>. Choose <b>Steps</b>, and <b>Start Date</b> is <b>today</b>. If you also wear a watch, add the filter <b>Source</b> is your iPhone, so nothing counts twice.</li>
      <li>Add <b>Calculate Statistics</b> and choose <b>Sum</b>.</li>
      <li>
        Add <b>Get Contents of URL</b>, paste the address, open its options and choose the method <b>POST</b>.
        <Copy label="Address" value={address()} />
      </li>
      <li>
        In <b>Headers</b>, add one called <b>apikey</b>.
        <Copy label="apikey" value={publicKey()} />
      </li>
      <li>
        In <b>Request Body</b>, choose <b>JSON</b> and add three fields:
        <ul>
          <li>
            <b>token</b>, a Text with your code.
            {code ? <Copy label="token" value={code} /> : <small className="soft">It was shown when you made it. If it’s lost, make a new one below.</small>}
          </li>
          <li><b>day</b>, a Text with the variable <b>Current Date</b>. Tap it and choose the format <b>ISO 8601</b>, without the time.</li>
          <li><b>steps</b>, a Number with the <b>Statistics</b> result.</li>
        </ul>
      </li>
      <li>Run it once, allow it to read your steps, and open Today again to see them.</li>
      <li>In <b>Automation</b>, tap +, choose <b>App</b>, pick one you open every evening, then <b>Is Opened</b> and <b>Run Immediately</b>. Choose <b>Send my steps</b>. A time of day works only while the phone is unlocked, because Health stays closed when it’s locked.</li>
    </ol>
  )
}
