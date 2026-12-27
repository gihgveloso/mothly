import { useCallback, useEffect, useState } from 'react'
import { loadProfile, type Profile } from './day'
import { readLocal, writeLocal } from './storage'

export const PROFILE = 'profile'

export function useProfile() {
  /** null: the questions were never answered. undefined: still loading. */
  const [profile, setProfile] = useState<Profile | null | undefined>(() => readLocal<Profile>(PROFILE) ?? undefined)
  const [failed, setFailed] = useState(false)

  const show = useCallback((next: Profile) => {
    setProfile(next)
    writeLocal(PROFILE, next)
  }, [])

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const loaded = await loadProfile()
      if (loaded) show(loaded)
      else setProfile(null)
    } catch {
      setFailed(true)
    }
  }, [show])

  useEffect(() => void load(), [load])

  return { profile, setProfile: show, failed, retry: load }
}
