import assert from 'node:assert/strict'
import { holes, backYardage, yardage, clubhouseYards } from './src/routing.js'
import {
  chooseHole,
  start,
  pin,
  YARD,
  lie,
  loc,
  lieName,
  roughDepth,
  height,
  sampleHole,
  teeSet,
  distance,
} from './src/course.js'
import { advice, optionsFor } from './src/caddie.js'
import {
  stock,
  simulate,
  localWind,
  DEG,
  rollDecel,
  puttSpeed,
  putterScale,
  lieCarry,
  launch,
} from './src/physics.js'
import { backswing, downswing, center, powerWidth, strikeWidth, errorAt } from './src/meter.js'
import { aerial, flyTime } from './src/flyover.js'

const near = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) < tolerance, [a, b])
const direction = (from, to) => Math.atan2(to.x - from.x, from.z - to.z)
for (const level of [0, 1, 2]) {
  for (const span of [backswing, downswing]) {
    near(span(level, 'mouse'), span(level))
    near(span(level, 'keyboard'), span(level))
    for (const type of ['touch', 'pen']) near(span(level, type), span(level) * 1.45)
  }
}
near(downswing(1, 'touch') * center, 0.9338)
near(downswing(1, 'mouse') * center, 0.644)
assert.equal(backYardage, 7200)
assert.equal(yardage, 6800)
let routeX = 0,
  routeY = 0
for (const h of holes) {
  routeX += (h.yards + (h.no === 18 ? clubhouseYards : 57)) * Math.sin(h.heading * DEG)
  routeY += (h.yards + (h.no === 18 ? clubhouseYards : 57)) * Math.cos(h.heading * DEG)
  if (h.no === 9) {
    assert.ok(Math.hypot(routeX, routeY) < 10)
    routeX = routeY = 0
  }
  let reference
  for (const set of ['regular', 'championship']) {
    chooseHole(h.no, set)
    if (set === 'regular') reference = { ...pin }
    assert.deepEqual(pin, reference)
    near(distance(start) / YARD, set === 'regular' ? h.yards : h.championship)
    assert.equal(lie(0, start.z), 'Tee')
    assert.equal(lie(0, 0), 'Tee')
    assert.equal(teeSet, set)
    const a = start
    sampleHole(3, () => {})
    assert.equal(start, a)
    assert.equal(teeSet, set)
    near(localWind(stock.dir), (stock.dir - h.heading + 360) % 360)
    near(localWind(h.heading), 0)
    near(localWind((h.heading + 180) % 360), 180)
    let prev
    assert.ok(aerial(0).eye[2] > start.z)
    for (let k = 0; k <= 500; k++) {
      const { eye, look } = aerial((k * flyTime()) / 500)
      assert.ok(eye[1] > height(eye[0], eye[2]) + 3)
      assert.ok(look[2] < eye[2])
      if (prev) {
        assert.ok(eye[2] < prev[2])
        assert.ok(Math.hypot(...eye.map((n, i) => n - prev[i])) < 2)
      }
      prev = eye
    }
    near(aerial(flyTime()).look[2], pin.z)
    const { club, goal } = optionsFor(start)[0]
    const o = { ...stock, from: start, club, aim: direction(start, goal) }
    if (h.no === 10) {
      assert.equal(simulate({ ...o, club: 7, power: 0.74 }).end, 'water')
      const bank = set === 'regular' ? 164 : 183
      const surface = (y) => lie(Math.sin(o.aim) * y * YARD, start.z - Math.cos(o.aim) * y * YARD)
      assert.equal(surface(bank - 1), 'Water')
      assert.equal(surface(bank), 'Fairway')
    }
    if (h.no === 14) {
      const [left, right] = optionsFor(start).map(({ goal, club }) =>
        simulate({ ...o, club, aim: direction(start, goal), power: 1 }),
      )
      for (const { pos } of [left, right]) assert.equal(lie(pos.x, pos.z), 'Fairway')
      assert.ok(right.pos.x - left.pos.x > 34)
      assert.ok(left.remain - right.remain > 4)
      assert.equal(lie(-16, -252), 'Bunker')
    }
    if (h.no === 15) {
      assert.equal(club, 12)
      const cut = optionsFor(start)[1]
      const drive = simulate({ ...o, club: cut.club, aim: direction(start, cut.goal), power: 1 })
      assert.equal(lie(drive.pos.x, drive.pos.z), 'Fairway')
      assert.ok(drive.remain < 60 * YARD)
    }
    const tip = advice(o, false, goal)
    if (club === 10) assert.equal(tip.power, 1)
    const centered = { ...o, power: tip.power }
    const s = simulate(centered),
      preview = simulate({ ...centered, ghost: true })
    assert.deepEqual(
      s.events.find((e) => e.kind === 'bounce'),
      preview.events.find((e) => e.kind === 'bounce'),
    )
    assert.equal(s.end, 'rest')
    assert.equal(lie(s.pos.x, s.pos.z), h.par === 3 ? 'Green' : 'Fairway')
    // The club launches where the player aimed. Wind has no instantaneous yaw.
    for (const n of [-0.04, 0, 0.04]) {
      const target = o.aim + n
      const shot = simulate({ ...centered, aim: target })
      near(Math.atan2(shot.frames[0].vx, -shot.frames[0].vz), target)
    }
    const calm = simulate({ ...centered, wind: 0 }, false, true)
    const gust = (delta) =>
      simulate({ ...centered, dir: h.heading + o.aim / DEG + delta, wind: 4 }, false, true)
    const side = ({ pos }) =>
      (pos.x - start.x) * Math.cos(o.aim) + (pos.z - start.z) * Math.sin(o.aim)
    near(side(calm), 0)
    assert.ok(gust(0).carry > calm.carry && gust(180).carry < calm.carry)
    assert.ok(side(gust(90)) > 0 && side(gust(-90)) < 0)
    if (h.no === 9) {
      assert.ok(side(s) < 0)
      const opts = optionsFor(s.pos)
      assert.equal(opts.length, 2)
      for (const option of opts) {
        const q = { ...stock, from: s.pos, club: option.club, aim: direction(s.pos, option.goal) }
        const guide = advice(q, false, option.goal)
        const second = simulate({ ...q, power: guide.power })
        assert.equal(lie(second.pos.x, second.pos.z), option.club === 11 ? 'Green' : 'Fairway')
        if (option.club === 11) assert.equal(simulate({ ...q, power: 0.7 }).end, 'water')
      }
    }
  }
}
assert.ok(Math.hypot(routeX, routeY) < 1)
console.log(
  'PASS. Both tees, 36 flyovers, launch headings, crosswind reversal, shot previews and two routes on No. 9.',
)
near(center, 0.5)
for (const level of [0, 1, 2]) {
  near(backswing(level), [1.89, 1.48, 1.13][level] * 1.12)
  near(downswing(level), [1.25, 1.12, 0.823][level] * 1.15)
  near(powerWidth(level), 0.033)
  near(strikeWidth(level), [0.12, 0.09, 0.049][level] / 1.05)
  assert.ok(strikeWidth(level, 1.03) < strikeWidth(level))
}
for (const level of [1, 2]) {
  near(errorAt(0, level), -1.3)
  near(errorAt(1, level), 1.3)
  near(errorAt(center, level), 0)
  for (const sign of [-1, 1]) {
    const edge = center + (sign * strikeWidth(level)) / 2
    near(errorAt(edge, level), 0)
    assert.ok(sign * errorAt(edge + sign * 0.001, level) > 0)
  }
  for (let i = 0; i <= 100; i++) {
    const t = i / 100
    near(errorAt(t, level), -errorAt(1 - t, level))
  }
}
console.log('PASS. Centered meter speeds, strike zones and symmetric contact errors.')
// The scale, animation and power bar match the original distance-sensitive putter.
for (const d of [0.1, 0.25, 0.5, 0.91, 1.5, 3.5, 10, 35]) {
  const from = loc(0, pin.z + d)
  const scale = Math.min(34, Math.max(1.05, 1.52 * d + 0.5))
  near(putterScale(from), scale)
  for (const power of [0.1, 0.25, 0.5, 0.75, 1]) {
    near(puttSpeed(power, from) ** 2 / (2 * rollDecel('Green', 10)), scale * power)
  }
  if (d < 4) {
    const current = { ...stock, from, club: 9 }
    const { aim, power } = advice(current, false)
    if (d >= 0.25) assert.ok(power > 0.35)
    assert.equal(simulate({ ...current, aim, power }).end, 'cup')
  }
}
console.log('PASS. Original putter scale and short putts.')

// Sample real lies across the right edge of the first fairway. The range
// holds landing height and wind fixed to isolate the grass penalty.
chooseHole(1)
const lies = [10.27, 10.74, 11.39, 12.25, 13.1, 13.95, 14.79, 15.63, 16.48, 17.33, 18.18].map((x) =>
  loc(x, -160),
)
const labels = lies.map((p) => lieName(p.x, p.z))
assert.deepEqual([...new Set(labels)], ['Fairway', 'Light rough', 'Rough', 'Heavy rough'])
assert.equal(roughDepth(lies[1].x, lies[1].z), 0)
near(roughDepth(lies.at(-1).x, lies.at(-1).z), 1, 1e-4)
for (const club of [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12]) {
  for (const power of [0.62, 1]) {
    const carries = lies.map((from) => {
      const options = { ...stock, from, club, power, wind: 0, level: 1 }
      const shot = simulate(options, false, true)
      if (power === 1) near(shot.carry / YARD, lieCarry(from, club), 0.25)
      for (const level of [0, 2]) near(launch({ ...options, level }).speed, shot.info.speed)
      near(shot.info.angle, options.aim)
      return shot.carry / YARD
    })
    for (let i = 1; i < carries.length; i++)
      assert.ok(carries[i] < carries[i - 1], [club, power, i, carries])
    if (club === 3 && power === 1) {
      const sample = [0, 1, 5, 10].map((i) => Math.round(carries[i]))
      assert.deepEqual(sample, [166, 162, 149, 130])
      console.log('8-iron carry in yards, fairway to heavy rough', sample)
    }
  }
}
console.log(
  'PASS. Increasing rough penalties across 11 lies and 12 clubs at two powers, all three levels.',
)
