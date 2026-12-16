// Play all 18 through public solver inputs. Exclude the UI and rendering.
import assert from 'node:assert/strict'
import { holes, yardage, parTotal, nines, cardTotals } from './src/routing.js'
import {
  chooseHole,
  hole,
  start,
  pin,
  flora,
  lie,
  sand,
  green,
  slope,
  length,
  sampleHole,
  YARD,
} from './src/course.js'
import { advice, optionsFor } from './src/caddie.js'
import { stock, simulate, clubs } from './src/physics.js'
import { result, totals } from './src/score.js'
assert.deepEqual(
  holes.map((h) => h.par),
  [4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 4, 5, 3, 4, 4, 5, 3, 4],
)
assert.equal(yardage, 6800)
assert.deepEqual(nines.map(cardTotals), [
  { regular: 3401, championship: 3600, par: 36 },
  { regular: 3399, championship: 3600, par: 36 },
])
assert.equal(new Set(holes.map((h) => h.name)).size, 18)
for (const group of nines) {
  for (const p of [3, 5]) assert.equal(group.filter((h) => h.par === p).length, 2)
}
assert.equal(parTotal, 72)
assert.deepEqual(
  holes.filter((h) => h.original).map((h) => h.no),
  [3],
)
assert.deepEqual(
  holes.filter((h) => h.island).map((h) => h.no),
  [7],
)
assert.deepEqual(
  clubs.slice(10).map((c) => Math.round(c.carry)),
  [267, 237, 217],
)
assert.equal(result(3, 5), 'Eagle')
assert.equal(result(3, 4), 'Birdie')
assert.equal(result(3, 3), 'Par')
assert.equal(result(5, 4), 'Bogey')
assert.equal(result(1, 3), 'Hole in one')
assert.deepEqual(totals([4, 4, 3, 5, 4, 4, 3, 4, 5]), {
  count: 9,
  strokes: 36,
  delta: 0,
  over: 'E',
})
assert.equal(totals([5, 4, 3]).over, '+1')
assert.equal(totals([4, 3, 2]).over, '−2')
const dry = (x, s) => lie(x, -s) !== 'Water'
const segment = (a, b) =>
  Array.from({ length: 151 }, (_, i) => {
    const t = i / 150
    return dry(a.x * (1 - t) + b.x * t, -(a.z * (1 - t) + b.z * t))
  })
const score = []
for (const h of holes) {
  chooseHole(h.no)
  assert.equal(hole, h)
  assert.equal(lie(0, 0), 'Tee')
  assert.equal(lie(0, pin.z), 'Green')
  assert.equal(length, h.yards * YARD)
  // The running surface must stay playable out to the collar, including
  // the narrow ends and the back tiers. Measure in metres around the cup.
  let area = 0
  for (let x = -24; x <= 24; x++)
    for (let dz = -24; dz <= 24; dz++) {
      const z = pin.z + dz
      if (green(x, z) >= 0) continue
      area++
      assert.ok(sand(x, z) > 1.4, 'Sand on green ' + h.no)
      assert.ok(Math.hypot(...slope(x, z)) < 0.065, 'Excessive slope on green ' + h.no)
    }
  assert.ok(area > 350, 'Undersized green ' + h.no)
  const original = start
  flora.push({ x: 100, z: 200, r: 1 })
  sampleHole((h.no % 9) + 1, (f) => assert.equal(f(0, 0), 'Tee'))
  assert.equal(start, original)
  assert.equal(hole, h)
  assert.equal(flora.length, 1)
  flora.length = 0
  const opening = optionsFor(start)[0]
  assert.equal(opening.club, h.club)
  if (h.par !== 3) assert.equal(lie(opening.goal.x, opening.goal.z), 'Fairway')
  if (h.no === 1 || h.no === 2 || h.no === 5 || h.no === 9) {
    const side = h.no === 2 || h.no === 9 ? -1 : 1
    assert.ok(!dry(45 * side, length * (h.no === 1 ? 0.78 : 0.57)))
    for (let s = 0; s < length; s += 6) assert.ok(dry(-side * 45, s))
  }
  if (h.no === 4) {
    for (const [fraction] of h.cuts) assert.ok(!dry(0, length * fraction))
  }
  if (h.no === 10) {
    for (let x = -85; x <= 85; x += 2) assert.ok(!dry(x, 65))
    assert.ok(opening.goal.x > 45)
    assert.ok(segment(start, opening.goal).filter((p) => !p).length > 40)
    assert.equal(simulate({ club: 7, power: 0.75, aim: 0.21 }).end, 'water')
  }
  if (h.no === 12) {
    assert.ok(!dry(0, length * 0.656))
    assert.ok(!dry(24, length + 12))
  }
  if (h.no === 13) assert.ok(!dry(-9, length + 36))
  if (h.no === 16) assert.ok(!dry(38, length * 0.78))
  if ([6, 8, 11, 14, 17, 18].includes(h.no)) {
    for (let s = -10; s <= length + 35; s += 4)
      for (let x = -85; x <= 85; x += 4) assert.ok(dry(x, s))
  }
  if (h.no === 7) {
    for (let i = 0; i < 360; i++) {
      const a = (i * Math.PI) / 180
      assert.ok(!dry(39 * Math.cos(a), length + 32 * Math.sin(a)))
    }
    assert.equal(simulate({ club: 0, power: 0.6 }).end, 'water')
  }
  if (h.no === 3) assert.ok(dry(32, length - 1))
  if (h.no === 5 || h.no === 15) {
    assert.ok(segment(start, opening.goal).every(Boolean))
    const cut = optionsFor(start)[1]
    assert.ok(segment(start, cut.goal).includes(false))
    const o = { ...stock, club: cut.club },
      a = advice(o, false, cut.goal)
    const s = simulate({ ...o, aim: a.aim, power: a.power })
    assert.equal(lie(s.pos.x, s.pos.z), 'Fairway')
    assert.ok(s.remain < 75 * YARD)
  }
  let from = start,
    count = 0
  for (; count < 9; ) {
    const opts = optionsFor(from),
      { goal, club } = opts[0]
    const o = { ...stock, from, club, aim: Math.atan2(goal.x - from.x, from.z - goal.z) }
    if (h.no === 9 && count === 1) {
      assert.equal(opts[0].label, 'Lay up')
      assert.ok(segment(from, goal).every(Boolean))
      assert.ok(segment(from, pin).filter((v) => !v).length > 60)
      const o2 = { ...o, club: opts[1].club },
        go = advice(o2)
      const s = simulate({ ...o2, aim: go.aim, power: go.power })
      assert.ok(s.end === 'cup' || lie(s.pos.x, s.pos.z) === 'Green')
      assert.equal(simulate({ ...o2, aim: go.aim, power: 0.72 }).end, 'water')
    }
    if (h.no === 9 && count === 2) assert.ok(segment(from, pin).every(Boolean))
    const a = advice(o, false, goal)
    const s = simulate({ ...o, power: Math.round(a.power * 100) / 100 })
    count++
    if (s.end === 'cup') break
    assert.equal(s.end, 'rest')
    from = s.pos
  }
  assert.ok(count <= h.par + 1, h.name)
  score.push(count)
}
console.log(
  'PASS. Both nines, strategy, hazards, practice sampling and scoring',
  score.join(' '),
  totals(score),
)
