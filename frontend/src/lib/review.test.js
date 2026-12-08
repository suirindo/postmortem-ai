import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clearReview, getReview, saveReview } from './review.js'

function stubGlobal(t, name, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, name)
  Object.defineProperty(globalThis, name, { configurable: true, value })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, name, original)
    else delete globalThis[name]
  })
}

function storage(t) {
  const data = new Map()
  const events = []
  const target = new EventTarget()
  target.addEventListener('pm-review-change', event => events.push(event.detail))
  stubGlobal(t, 'window', target)
  stubGlobal(t, 'CustomEvent', class extends Event {
    constructor(type, { detail }) {
      super(type)
      this.detail = detail
    }
  })
  stubGlobal(t, 'localStorage', {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  })
  return { data, events }
}

test('review state defaults and ignores malformed saved fields', t => {
  const { data } = storage(t)
  assert.deepEqual(getReview('absent'), { checked: {}, reviewedAt: null })
  data.set('pm-review:malformed', JSON.stringify({ checked: true, reviewedAt: 12 }))
  assert.deepEqual(getReview('malformed'), { checked: {}, reviewedAt: null })
  data.set('pm-review:malformed', '{')
  assert.deepEqual(getReview('malformed'), { checked: {}, reviewedAt: null })
})

test('saving merges review flags for one incident and clearing leaves the next incident intact', t => {
  const { data, events } = storage(t)
  const time = '2026-01-01T00:00:00.000Z'
  saveReview('a', { checked: { task1: true } })
  saveReview('b', { checked: { task2: true } })
  saveReview('a', { reviewedAt: time })
  assert.deepEqual(JSON.parse(data.get('pm-review:a')), {
    checked: { task1: true }, reviewedAt: time,
  })
  clearReview('a')
  assert.equal(data.has('pm-review:a'), false)
  assert.deepEqual(getReview('a'), { checked: {}, reviewedAt: null })
  assert.deepEqual(getReview('b'), { checked: { task2: true }, reviewedAt: null })
  assert.deepEqual(events, [{ id: 'a' }, { id: 'b' }, { id: 'a' }, { id: 'a' }])
})

test('blocked storage keeps review state in memory until cleared', t => {
  const { events } = storage(t)
  const blocked = () => { throw new Error('Storage blocked') }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: blocked, setItem: blocked, removeItem: blocked },
  })
  saveReview('offline', { checked: { followup: true } })
  assert.deepEqual(getReview('offline'), { checked: { followup: true }, reviewedAt: null })
  clearReview('offline')
  assert.deepEqual(getReview('offline'), { checked: {}, reviewedAt: null })
  assert.deepEqual(events, [{ id: 'offline' }, { id: 'offline' }])
})
