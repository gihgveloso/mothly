import { useCallback, useEffect, useState } from 'react'
import type { Book } from '../core/types'
import * as api from './books'
import { put, useSaving } from './useSaving'

/** The bookshelf. Pages read go through the day, which moves the book too, and then it is read again from here. */
export function useBooks() {
  const [books, setBooks] = useState<Book[]>([])
  const { attempt, after, problem } = useSaving()

  const reload = useCallback(() => after(() => api.loadBooks().then(setBooks)), [after])
  useEffect(() => reload(), [reload])

  const save = (book: Book) => {
    const old = books.find((b) => b.id === book.id)
    setBooks((all) => put(all, book))
    return attempt(() => api.saveBook(book), () => setBooks((all) => (old ? put(all, old) : all.filter((b) => b.id !== book.id))))
  }
  const remove = (book: Book) => {
    setBooks((all) => all.filter((b) => b.id !== book.id))
    return attempt(() => api.removeBook(book.id), () => setBooks((all) => [...all, book]))
  }
  return { books, save, remove, reload, problem }
}
