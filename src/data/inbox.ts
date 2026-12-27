import { toDataError } from './errors'
import { supabase } from './supabase'

/** Sentences the AI could not read yet. */
export interface InboxItem {
  id: string
  text: string
}

export async function loadInbox(): Promise<InboxItem[]> {
  const { data, error } = await supabase.from('inbox').select('id, text').order('created_at')
  if (error) throw toDataError(error)
  return data as InboxItem[]
}

export async function addToInbox(text: string): Promise<InboxItem> {
  const item = { id: crypto.randomUUID(), text }
  const { error } = await supabase.from('inbox').insert(item)
  if (error) throw toDataError(error)
  return item
}

export async function removeFromInbox(id: string): Promise<void> {
  const { error } = await supabase.from('inbox').delete().eq('id', id)
  if (error) throw toDataError(error)
}
