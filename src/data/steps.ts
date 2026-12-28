import { ask } from './day'
import { supabase } from './supabase'

/** Where the shortcut of the iPhone sends the steps, and the public key that goes along. */
export const address = () => `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/log_steps`
export const publicKey = () => String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '')

/** Whether there is a code, and when it last brought steps. */
export async function loadConnection(): Promise<{ usedAt: string | null } | null> {
  const row = await ask<{ used_at: string | null } | null>(supabase.from('step_tokens').select('used_at').maybeSingle())
  return row && { usedAt: row.used_at }
}
/** The new code takes the place of the one there was. */
export async function saveCode(hash: string): Promise<void> {
  await ask(supabase.from('step_tokens').upsert({ token_hash: hash, used_at: null }, { onConflict: 'user_id' }))
}
export async function disconnect(): Promise<void> {
  // Only her own row is within reach.
  await ask(supabase.from('step_tokens').delete().gte('token_hash', ''))
}
