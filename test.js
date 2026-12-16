import assert from 'node:assert/strict'
import { height, lie, loc, start, pin, distance, bunkers, YARD, rng, flora } from './src/course.js'
import { simulate, suggestClub, stock, clubs, at } from './src/physics.js'
import { advice, demoRound } from './src/caddie.js'
// Trackman 2023 PGA Tour averages. Input speed, launch and spin in physics.js.
// Reference carry in yards, peak in metres, descent in degrees.
const target = [
  [199, 30, 50],
  [188, 29, 50],
  [176, 31, 51],
  [164, 30, 51],
  [152, 29, 52],
  [142, 29, 52],
]
const results = [],
  mae = [0, 0, 0]
for (const [i, t] of target.entries()) {
  const s = simulate({ club: i, wind: 0 }, false, true)
  const model = [s.carry / YARD, s.apex, s.land]
  for (let j = 0; j < 3; j++) {
    const err = Math.abs(model[j] - t[j])
    assert(err < [3.5, 2.6, 2.8][j])
    mae[j] += err / target.length
  }
  results.push([clubs[i].name, ...model.map((n) => n.toFixed(2))])
}
console.table(results)
console.log(
  'Mean absolute error',
  mae.map((n) => n.toFixed(3)),
)
assert.equal(distance(start) / YARD, 165)
assert.equal(lie(0, 0), 'Tee')
assert.equal(lie(0, pin.z), 'Green')
assert.equal(lie(0, -80), 'Water')
const range = (o) => simulate({ wind: 0, ...o }, false, true)
assert(range({ dir: 0, wind: 12 }).carry > range({ dir: 180, wind: 12 }).carry)
assert(range({ dir: 90, wind: 12 }).pos.x > 0 && range({ dir: 270, wind: 12 }).pos.x < 0)
assert(range({ shape: -1 }).pos.x < 0 && range({ shape: 1 }).pos.x > 0)
assert(range({ timing: 0.8 }).pos.x > 0 && range({ timing: -0.8 }).pos.x < 0)
const wet = simulate({ power: 0.5 })
assert.equal(wet.end, 'water')
assert.equal(wet.events.at(-1).kind, 'water')
const sand = simulate({ power: 1 })
assert.equal(lie(sand.pos.x, sand.pos.z), 'Bunker')
assert(sand.events.some((e) => e.mat === 'Bunker'))
for (const [x, d] of bunkers) {
  const from = loc(x, -d),
    o = { ...stock, from, club: suggestClub(from) }
  assert.equal(lie(x, -d), 'Bunker')
  const { power, aim } = advice(o)
  const s = simulate({ ...o, aim, power })
  assert.notEqual(lie(s.pos.x, s.pos.z), 'Bunker')
  assert(s.remain < 1.5)
}
const roll = (stimp) => simulate({ from: loc(0, -147), club: 9, power: 0.52, stimp, ghost: true })
assert(roll(8).total < roll(10).total && roll(10).total < roll(12).total)
assert(Math.abs(roll(10).pos.x) > 0.01)
assert.equal(simulate({ club: 0, aim: 0.66, wind: 0 }).end, 'out')
assert(
  simulate({ from: loc(0, pin.z + 8), club: 9, aim: 0.035, power: 1 }).events.some(
    (e) => e.kind === 'stick',
  ),
)
let high = simulate({ club: 9, from: loc(0, pin.z + 0.7), power: 1 })
assert(['rest', 'cup'].includes(high.end))
let chip = simulate({ from: loc(4, -130), club: 8, power: 0.73 })
assert(chip.apex > 0 && chip.carry > 0 && chip.events.length > 0)
const plan = demoRound({ ...stock, power: 0.91, aim: -0.014 })
assert.equal(plan.length, 2)
assert.equal(plan[0].end, 'rest')
assert.equal(plan[1].end, 'cup')
assert.deepEqual(simulate(plan[0].o).frames, plan[0].frames)
assert.equal(at(plan[0], -3).x, 0)
assert(Math.abs(at(plan[1], plan[1].duration).y - plan[1].pos.y) < 1e-7)
for (let [x, z] of [
  [0, -151],
  [0, -148],
  [-5, -150],
  [0, -140],
  [8, -151],
  [0, -157],
]) {
  const from = loc(x, z),
    o = { ...stock, club: 9, from }
  const { power, aim } = advice(o)
  assert.equal(simulate({ ...o, power, aim }).end, 'cup')
}
flora.push({ x: 0, z: -8, y: height(0, -8), r: 3, h: 22 })
assert(simulate({ wind: 0 }).events.some((e) => e.kind === 'wood'))
flora.length = 0
let random = rng(7707),
  counts = {}
for (let i = 0; i < 144; i++) {
  const s = simulate({
    club: i % 9,
    power: 0.12 + 0.88 * random(),
    wind: 22 * random(),
    dir: 360 * random(),
    shape: (i % 3) - 1,
    aim: (random() - 0.5) * 0.98,
    timing: random() - 0.5,
  })
  assert(s.duration > 0 && s.duration < 24)
  assert(
    s.frames.every(
      (p, j) => Number.isFinite(p.x + p.y + p.z + p.rot) && (!j || p.t >= s.frames[j - 1].t),
    ),
  )
  assert(['out', 'water', 'rest', 'cup'].includes(s.end))
  counts[s.end] = (counts[s.end] || 0) + 1
}
console.log('Passed all physics checks and 144 seeded shots', counts)
