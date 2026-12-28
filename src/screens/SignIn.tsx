import { useState, type CSSProperties, type FormEvent } from 'react'
import { art } from '../art'
import { APP_NAME } from '../config'
import { configured, supabase } from '../data/supabase'

const googleOn = import.meta.env.VITE_GOOGLE_SIGNIN === 'true'

function sendProblem(error: { status?: number }) {
  if (error.status === 429) return 'Too many codes for now. Wait a few minutes and try again.'
  if ((error.status ?? 0) >= 500) return 'The email server didn’t answer. Check the SMTP settings in Supabase, then try again.'
  return 'The code wasn’t sent. Check the address and your connection, then try again.'
}

export function SignIn({ google = googleOn }: { google?: boolean }) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  async function run(work: () => Promise<string>) {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      setProblem(await work())
    } catch {
      setProblem('No connection. Check your internet and try again.')
    } finally {
      setBusy(false)
    }
  }

  const sendCode = () =>
    run(async () => {
      const { error } = await supabase.auth.signInWithOtp({ email: email.trim() })
      if (error) return sendProblem(error)
      setSent(true)
      return ''
    })

  const verify = () =>
    run(async () => {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: code.replace(/\D/g, ''),
        type: 'email',
      })
      return error ? 'That code didn’t work. Check the latest email or send a new code.' : ''
    })

  function submit(event: FormEvent) {
    event.preventDefault()
    void (sent ? verify() : sendCode())
  }

  return (
    <div className="shell welcome" data-theme="plum" style={{ '--scene': `url(${art('entrada')})`, '--scene-wide': `url(${art('entrada-web')})` } as CSSProperties}>
      <main className="signin">
        <h1>
          <em>Say your day,</em>
          <br />
          and it falls into place
        </h1>
        {!configured && (
          <p role="alert" className="notice">
            {APP_NAME} isn’t connected to a database yet. Fill in .env.local and restart.
          </p>
        )}
        <form className="card stack" onSubmit={submit}>
          {sent ? (
            <>
              <p>We sent a code to {email.trim()}.</p>
              <label>
                Code
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  minLength={6}
                  maxLength={12}
                  required
                  autoFocus
                />
              </label>
            </>
          ) : (
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </label>
          )}
          {problem && <p role="alert" className="notice">{problem}</p>}
          <button className="primary glassy" disabled={busy}>
            {sent ? (busy ? 'One moment…' : 'Sign in') : busy ? 'Sending…' : 'Email me a code'}
          </button>
          {sent && (
            <div className="row">
              <button type="button" className="quiet" disabled={busy} onClick={sendCode}>
                Send a new code
              </button>
              <button
                type="button"
                className="quiet"
                onClick={() => {
                  setSent(false)
                  setCode('')
                  setProblem('')
                }}
              >
                Use another email
              </button>
            </div>
          )}
        </form>
        {google && !sent && (
          <button
            type="button"
            className="secondary"
            onClick={() =>
              supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } })
            }
          >
            Continue with Google
          </button>
        )}
      </main>
    </div>
  )
}
