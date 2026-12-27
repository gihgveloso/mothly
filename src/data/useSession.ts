import { useEffect, useState } from 'react'
import { readLocal, removeLocal, writeLocal } from './storage'
import { supabase } from './supabase'

const LAST_USER = 'last-user'

/** The signed-in user's id, null when signed out, undefined while checking. */
export function useSession(): string | null | undefined {
  const [user, setUser] = useState<string | null | undefined>(() =>
    navigator.onLine ? undefined : (readLocal<string>(LAST_USER) ?? undefined),
  )

  useEffect(() => {
    let alive = true
    const enter = (id: string) => {
      writeLocal(LAST_USER, id)
      setUser(id)
    }

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return
      if (data.session) enter(data.session.user.id)
      // An error here means the session could not be renewed right now, not that it ended.
      else setUser(error ? readLocal<string>(LAST_USER) : null)
    })

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) enter(session.user.id)
      else if (event === 'SIGNED_OUT') {
        removeLocal(LAST_USER)
        setUser(null)
      }
    })
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [])

  return user
}
