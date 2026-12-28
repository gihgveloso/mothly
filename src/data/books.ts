import type { Book, ShelfName } from '../core/types'
import { ask, fromBook } from './day'
import { supabase } from './supabase'

interface BookRow { id: string; title: string; author: string; pages: number | null; page: number; shelf: ShelfName; finished_on: string | null }

export async function loadBooks(): Promise<Book[]> {
  const rows = await ask<BookRow[]>(supabase.from('books').select('id, title, author, pages, page, shelf, finished_on').order('created_at'))
  return rows.map(({ finished_on, ...b }) => ({ ...b, finishedOn: finished_on }))
}
export async function saveBook(book: Book): Promise<void> {
  await ask(supabase.from('books').upsert(fromBook(book)))
}
export async function removeBook(id: string): Promise<void> {
  await ask(supabase.from('books').delete().eq('id', id))
}
