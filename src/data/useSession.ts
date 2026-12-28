import { useEffect, useState } from 'react'
import { readLocal, removeLocal, writeLocal } from './storage'
import { supabase } from './supabase'

const LAST_USER = 'last-user'

/** The signed-in user's id, null when signed out, undefined while checking. */
export function useSession(): string | null | undefined {
  // Opens as the last person right away: without a connection, renewing the session can take half a minute.
  const [user, setUser] = useState<string | null | undefined>(() => readLocal<string>(LAST_USER) ?? undefined)

  useEffect(() => {
    let alive = true
    const enter = (id: string) => {
      writeLocal(LAST_USER, id)
      setUser(id)
    }

    const leave = () => {
      removeLocal(LAST_USER)
      setUser(null)
    }

    void supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return
      if (data.session) enter(data.session.user.id)
      // An error here means the session could not be renewed right now, not that it ended.
      else if (error) setUser(readLocal<string>(LAST_USER))
      else leave()
    })

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) enter(session.user.id)
      else if (event === 'SIGNED_OUT') leave()
    })
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [])

  return user
}
