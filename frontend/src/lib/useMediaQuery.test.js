import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { useMediaQuery } from './useMediaQuery.js'

function renderQuery(query) {
  function Probe() {
    return createElement('output', null, String(useMediaQuery(query)))
  }
  return renderToStaticMarkup(createElement(Probe))
}

test('initial media state is false when rendering without a window', () => {
  assert.equal(renderQuery('(min-width: 900px)'),
    '<output>false</output>')
})

test('initial media state reflects matchMedia for the passed query', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const queries = []
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      matchMedia(query) {
        queries.push(query)
        return { matches: query === '(min-width: 900px)' }
      },
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'window', original)
    else delete globalThis.window
  })
  assert.equal(renderQuery('(min-width: 900px)'),
    '<output>true</output>')
  assert.equal(renderQuery('(prefers-reduced-motion: reduce)'),
    '<output>false</output>')
  assert.deepEqual(queries, ['(min-width: 900px)', '(prefers-reduced-motion: reduce)'])
})
