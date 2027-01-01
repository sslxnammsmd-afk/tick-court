import test from 'node:test'
import assert from 'node:assert/strict'
import { cases } from './cases.mjs'
import { scenario, replay } from './replay.mjs'
for (const { id } of cases)
  test(id + ' detects its own regression', () => {
    const t = scenario(id)
    assert.deepEqual(t.corrected, t.expected)
    assert.notDeepEqual(t.observed, t.expected)
  })
test('windows translate without changing admission', () => {
  const t = scenario('finish')
  for (const d of [3, 77, 100000]) {
    assert.deepEqual(
      replay(
        t.id,
        t.trace.map((e) => ({ ...e, open: e.open + d, at: e.at + d })),
      ),
      t.expected,
    )
  }
})
test('ties are symmetric, a one-tick lead wins, no shot cannot score', () => {
  const { trace } = scenario('photo')
  assert.deepEqual(replay('photo', [...trace].reverse()), { A: 1, B: 1 })
  assert.deepEqual(
    replay(
      'photo',
      trace.map((e) => (e.player === 'B' ? { ...e, tick: 21 } : e)),
    ),
    { A: 2, B: 0 },
  )
  assert.deepEqual(replay('photo', []), { A: 0, B: 0 })
})
test('auto-repeat and unfocused input cannot create movement', () => {
  assert.deepEqual(
    replay('blur', ['down', 'down', 'tick', 'blur', 'down', 'focus', 'tick']),
    [1, 1],
  )
  assert.deepEqual(replay('blur', ['down', 'up', 'tick']), [0])
})
test('background duration does not leak into play', () => {
  const t = scenario('resume')
  assert.deepEqual(
    replay(
      t.id,
      t.trace.map((e) => (e.ms > 16 ? { ...e, ms: e.ms + 10000 } : e)),
    ),
    t.expected,
  )
})
test('hit test under translated, scaled and fractional sizes', () => {
  for (const w of [240, 480, 819.5, 1920]) {
    const t = { left: 91, top: 8, width: w, height: (w * 9) / 16 }
    const a = (u, v) => ({ ...t, x: t.left + u * w, y: t.top + v * t.height })
    assert.deepEqual(
      replay('scale', [a(0, 0), a(0.5, 0.5), a(0.9999, 0.9999), a(1, 0.5), a(0.5, 1)]),
      [[0, 0], [480, 270], [959, 539], null, null],
    )
  }
})
test('stable under 256 deterministic random frame schedules', () => {
  let seed = 1
  for (let i = 0; i < 256; i++) {
    const total = 50000 + i * 307
    let n = total
    const frames = []
    while (n) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const dt = Math.min(n, 1 + (seed % 32000))
      frames.push(dt)
      n -= dt
    }
    assert.deepEqual(replay('drift', frames), {
      ticks: Math.floor((total * 60) / 1e6),
      credit: (total * 60) % 1e6,
    })
  }
})
