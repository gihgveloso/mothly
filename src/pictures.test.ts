import { expect, test, vi } from 'vitest'
import { art } from './art'
import { hideBroken, loadScenes } from './pictures'

test('the scenes that show up later are fetched when the app opens', () => {
  const asked: string[] = []
  vi.stubGlobal('Image', class { set src(url: string) { asked.push(url) } })
  loadScenes()
  vi.unstubAllGlobals()
  expect(asked).toEqual([art('dia-vazio'), art('minimum'), art('sem-conexao')])
})

test('a picture that fails is hidden, and comes back if it loads', () => {
  hideBroken()
  const img = document.body.appendChild(document.createElement('img'))
  img.dispatchEvent(new Event('error'))
  expect(img.style.visibility).toBe('hidden')
  img.dispatchEvent(new Event('load'))
  expect(img.style.visibility).toBe('')
})
