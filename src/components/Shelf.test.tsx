import { expect, test } from 'vitest'
import { book } from '../test/make'
import { tintsOf } from './Shelf'

test('books side by side never have the same colour, and keep theirs when another one is added', () => {
  const books = Array.from({ length: 60 }, (_, i) => book({ id: String(i), title: `Livro ${i % 7}`, shelf: i % 3 ? 'finished' : 'want' }))
  const tints = tintsOf(books)
  for (const shelf of ['finished', 'want']) {
    const row = books.filter((b) => b.shelf === shelf).map((b) => tints.get(b.id))
    row.forEach((tint, i) => i > 0 && expect(tint).not.toBe(row[i - 1]))
  }
  const more = tintsOf([...books, book({ id: 'new', shelf: 'finished' })])
  for (const b of books) expect(more.get(b.id)).toBe(tints.get(b.id))
})
