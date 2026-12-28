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

test('nothing shows behind the clock of the phone', () => {
  expect(rule('.shell::after')).toMatch(/height: env\(safe-area-inset-top\)/)
})
