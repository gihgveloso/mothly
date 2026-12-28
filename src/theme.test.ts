import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const css = readFileSync('src/theme.css', 'utf8').replace(/\/\*[^]*?\*\//g, '')
const rule = (selector: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, names]) => names.split(',').some((n) => n.trim() === selector)).map(([, , body]) => body).join(' ')

// Without it Safari draws them 300 px wide, over whatever is beside them.
test.each(['.rings-body svg', '.walk-ring svg', '.dial svg'])('drawings have a width of their own: %s', (selector) => {
  expect(rule(selector)).toMatch(/(^|[ ;])width: 100%/)
  expect(rule(selector)).toMatch(/height: auto/)
})

test('what passes behind the clock of the phone is blurred, without a band of another colour', () => {
  expect(rule('.shell::after')).toMatch(/env\(safe-area-inset-top\)/)
  expect(rule('.shell::after')).toMatch(/-webkit-backdrop-filter: blur/)
  expect(rule('.shell::after')).not.toMatch(/background/)
})

test('the bars of the browser have the colour the page fades into, in every theme', () => {
  const bars = [...css.matchAll(/--browser: (#[0-9a-f]{6})/g)].map(([, colour]) => colour)
  const code = readFileSync('src/theme.ts', 'utf8')
  expect(bars).toHaveLength(3)
  for (const colour of bars) expect(code).toContain(colour)
})
