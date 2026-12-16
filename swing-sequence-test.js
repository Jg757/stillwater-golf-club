import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { start, chooseHole, loc, height, YARD } from './src/course.js'
import { clubs, stock, simulate } from './src/physics.js'
import { optionsFor } from './src/caddie.js'
import { aimPost, stockYards } from './src/range.js'
import {
  backswing,
  downswing,
  fullMark,
  limitFor,
  meterX,
  powerAt,
  posePower,
  poseTime,
  release,
  releaseTime,
  errorAt,
  strikeWidth,
  returnPosition,
  returnRamp,
} from './src/meter.js'
import { skeleton } from './src/swing.js'
import { playerPose } from './src/backswing.js'
import { fitArms, forearmLength, wristSeat } from './src/hand-frame.js'
const close = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) < by, a + ' vs ' + b)
chooseHole(9)
for (let i = 0; i <= 1000; i++) {
  const t = i / 1000
  close(returnPosition(t), 1 - returnPosition(1 - t))
  if (i) assert.ok(returnPosition(t) > returnPosition(t - 0.001))
}
close(returnPosition(0), 0)
close(returnPosition(0.5), 0.5)
close(returnPosition(1), 1)
assert.ok(returnPosition(0.01) < 0.001)
for (const level of [0, 1, 2]) {
  const max = limitFor(level, 10)
  assert.equal(max, [1.03, 1.07, 1.1][level])
  assert.equal(limitFor(level, 9), 1)
  assert.equal(limitFor(level, 8), 1)
  close(backswing(level, 'touch'), backswing(level) * 1.45)
  close(downswing(level, 'pen'), downswing(level) * 1.45)
  close(backswing(level), [1.89, 1.48, 1.13][level] * 1.12)
  close(downswing(level), [1.25, 1.12, 0.823][level] * 1.15)
  for (const input of ['mouse', 'touch']) {
    const span = downswing(level, input)
    const window = (span * (1 - returnRamp) * strikeWidth(level)) / 2
    close(
      window,
      (([0.075, 0.0504, 0.0201635][level] * 1.15 * 0.94) / 1.05) * (input === 'touch' ? 1.45 : 1),
    )
    assert.equal(errorAt(returnPosition(0.5 + (window - 0.001) / span), level), 0)
    assert.ok(errorAt(returnPosition(0.5 + (window + 0.001) / span), level) > 0)
    for (const power of [0.25, 0.5, 0.94, 1, max]) {
      const ratio = span / backswing(level, input)
      const out = backswing(level, input) / fullMark(max)
      const x = meterX(power, max)
      close(posePower(x, max, out, 0.1), power)
      close(posePower(x, max, out), posePower(x, max, out, 0.000001), 0.00001)
      for (const club of [8, 9, 10]) {
        for (const travel of [0, 0.22, 0.45, 0.5, 0.55, 0.89, 1]) {
          const r = release(club, power, travel, span, ratio)
          const start = poseTime(club, power, travel, ratio)
          close(releaseTime(r.start, r), start)
          close(releaseTime(0, r), 0)
          close(releaseTime(-0.000001, r) / -0.000001, 1, 0.0001)
          close((releaseTime(r.start + 0.000001, r) - start) / 0.000001, r.rate, 0.0001)
          assert.ok(r.rate >= 0 && r.start < 0)
        }
      }
    }
  }
  assert.ok(strikeWidth(level, max) < strikeWidth(level))
  for (let p = 0.01; p <= max; p += 0.001) close(powerAt(meterX(p, max), max), p)
  close(powerAt(1, max), max)
  close(powerAt(2 - fullMark(max), max), 1)
  for (const p of [0.2, 0.5, 0.83, 1, max]) {
    for (const club of [10, 11, 3, 7, 8, 9]) {
      const time = poseTime(club, p)
      close(time, poseTime(club, p, 0))
      for (let i = 0; i <= 100; i += 4) {
        const t = poseTime(club, p, i / 100)
        assert.ok(t < 0)
        const { swing } = skeleton(start, 0, t, club, p)
        assert.ok(Number.isFinite(swing.head.y))
      }
    }
  }
  const goal = optionsFor(start)[0].goal
  const aim = Math.atan2(goal.x, -goal.z)
  const o = { ...stock, from: start, level, club: 10, aim }
  function testShot(p, ms, flat = true) {
    const timing = errorAt(returnPosition(0.5 + ms / 1000 / downswing(level)), level, p)
    const r = simulate({ ...o, wind: flat ? 0 : 4, power: p, timing }, true, flat)
    return {
      carry: r.carry / YARD,
      side: (Math.cos(aim) * r.pos.x + Math.sin(aim) * r.pos.z) / YARD,
    }
  }
  const normal = testShot(1, 0),
    best = testShot(max, 0)
  assert.ok(normal.carry < best.carry)
  if (level > 0) {
    const early = testShot(max, -100),
      late = testShot(max, 100)
    assert.ok(early.side < 0 && late.side > 0)
    assert.ok(late.carry < best.carry)
    assert.ok(late.side > testShot(1, 100).side)
    if (level === 1) {
      // A 100 ms miss at 107% used to finish 11.59 yards off line.
      assert.ok(late.side > 12 && late.side < 13.5)
      close(best.carry, 280.87, 0.02)
    }
    close(early.side, -late.side, 0.05)
    console.log({
      level,
      normal,
      best,
      early,
      late,
      regularTee: [testShot(1, 0, false), testShot(max, 0, false)],
    })
  }
  for (const { id: club } of clubs) {
    const opts = { ...o, club, goal }
    if (club === 9) {
      assert.equal(aimPost(opts), null)
      continue
    }
    const cap = limitFor(level, club)
    const power = powerAt(fullMark(cap), cap)
    close(power, 1)
    const carry = simulate({ ...opts, power, wind: 0 }, false, true).carry / YARD
    assert.equal(Math.round(carry), stockYards(club))
    const mark = aimPost({ ...opts, wind: 16, shape: -1 })
    close(Math.hypot(mark.x - start.x, mark.z - start.z) / YARD, stockYards(club))
    const regular = simulate(opts, true)
    for (const d of [90, 145, 250, 280, 360]) {
      const target = loc(Math.sin(aim) * d * YARD, -Math.cos(aim) * d * YARD)
      const manual = { ...opts, custom: true, goal: target, power }
      assert.deepEqual(aimPost(manual), target)
      const shot = simulate(manual, true)
      close(shot.carry, regular.carry)
      assert.deepEqual(shot.pos, regular.pos)
    }
    const carryAt = (power) => simulate({ ...opts, power, wind: 0 }, false, true).carry / YARD
    assert.ok(carryAt(0.95) < carry)
    if (cap > 1) assert.ok(carryAt(cap) > carry)
  }
}
console.log('Meter, carry, timing, handedness and poses OK')

// The metered turn and replay must pass through the same driver
// poses. At shaft horizontal the trail elbow is still only slightly bent.
const bend = ({ shoulder, elbow, wrist }) =>
  (180 / Math.PI) * elbow.clone().sub(wrist).angleTo(shoulder.clone().sub(elbow))
for (const tee of ['regular', 'championship']) {
  chooseHole(9, tee)
  for (const input of ['mouse', 'touch']) {
    for (const [p, degrees] of [
      [0, 15],
      [0.4, 15.6],
      [0.52, 18.67],
      [0.6, 29.86],
      [0.72, 55.02],
      [1, 84.22],
    ]) {
      const clock = p * backswing(1, input)
      const filtered = posePower(0.84 * p, 1.07, backswing(1, input) / 0.84)
      const { body, hold } = playerPose(start, 0, poseTime(10, p), 10, filtered, clock, p)
      const replay = playerPose(start, 0, -1.1 + 0.808 * p, 10, 1, clock)
      close(bend(hold.arms[1]), degrees, 0.1)
      close(bend(hold.arms[0]), 2)
      close(body.swing.head.distanceTo(replay.body.swing.head), 0)
      for (const i of [0, 1]) {
        const arm = hold.arms[i],
          ref = replay.hold.arms[i]
        close(arm.elbow.distanceTo(ref.elbow), 0)
        close(arm.wrist.distanceTo(ref.wrist), 0)
      }
      if (p === 0.52) {
        const lead = hold.arms[0]
        const wristSet =
          (lead.wrist.clone().sub(lead.elbow).angleTo(body.swing.shaft) * 180) / Math.PI
        assert.ok(wristSet > 27 && bend(hold.arms[1]) < 20 && body.turn < -44)
        close(body.swing.shaft.y, 0, 0.01)
        close(body.swing.grip.y, 1.036, 0.002)
      }
    }
  }
}
chooseHole(9)
// A straight lead arm must read as straight at the sleeve, too.
function checkLead({ hold }) {
  const lead = hold.arms[0]
  close(bend(lead), 2)
  close(bend({ ...lead, shoulder: lead.seam }), 2)
}
// The old forearm completely overlapped the upper arm from the player
// camera. Check the projected direction, not just the amount of flex.
const eye = new PerspectiveCamera(37, 1440 / 870, 0.01, 100)
const by = start.y - height(start.x, start.z)
eye.position.set(0.365, by + 1.55, 4.61)
eye.lookAt(0.031, by + 0.828, -0.19)
eye.updateMatrixWorld()
function screen(pos) {
  const v = pos.clone().project(eye)
  return v.set(v.x * 720, -v.y * 435, 0)
}
const addressHead = playerPose(start, 0, -1.1, 10, 1, 0, 0).body.swing.head
for (let i = 0; i <= 100; i++) {
  const p = i / 100
  const frame = playerPose(start, 0, poseTime(10, p), 10, 1, 0, p)
  const { seam, elbow, wrist } = frame.hold.arms[1]
  checkLead(frame)
  if (i <= 25) assert.ok(Math.abs(frame.body.swing.head.x - addressHead.x) < 0.016)
  const upper = screen(elbow).sub(screen(seam))
  const lower = screen(wrist).sub(screen(elbow))
  assert.ok(upper.angleTo(lower) < (150 * Math.PI) / 180, 'Stacked elbow at ' + i)
}
for (const { id } of clubs) {
  const max = limitFor(2, id)
  const from = id === 10 ? start : loc(-19, -237)
  for (const power of [0.22, 0.55, 0.85, 0.99, 1, max]) {
    const pose = (t) => playerPose(from, 0, t, id, power, 0, power)
    const at = poseTime(id, power)
    const before = pose(at)
    const after = pose(poseTime(id, power, 0, 0.76))
    close(before.hold.arms[1].elbow.distanceTo(after.hold.arms[1].elbow), 0)
    if (id !== 8 && id !== 9) {
      for (const time of [-0.292, -0.21, -0.14, -0.085, -0.05, -0.025, 0, 0.01, 0.025, 0.05]) {
        const frame = pose(time)
        checkLead(frame)
        if (time >= -0.025) {
          const { elbow, shoulder, wrist, hinge } = frame.hold.arms[1]
          const normal = elbow.clone().sub(shoulder).cross(wrist.clone().sub(elbow)).normalize()
          assert.ok(normal.dot(hinge) > 0.97, 'Reversed trail arm at ' + time)
        }
      }
    }
    // Sample around the change of direction and the handoff to contact.
    for (let i = 0; i <= 40; i++) {
      const { body, hold } = pose(poseTime(id, power, i / 80, 0.76))
      if (id !== 8 && id !== 9) checkLead({ hold })
      for (const arm of hold.arms) {
        close(arm.wrist.distanceTo(arm.elbow), forearmLength)
        close(arm.shoulder.distanceTo(arm.elbow), 0.308)
        const seat = wristSeat(arm.s).applyQuaternion(hold.q).add(body.swing.grip)
        close(arm.wrist.distanceTo(seat), 0)
      }
    }
    for (const t of id === 8 || id === 9 ? [at, -0.38, -0.17, 0, 0.12] : [0, 0.12]) {
      const ref = skeleton(from, 0, t, id, power, 0)
      const frame = pose(t)
      const hands = fitArms(ref)
      // Only the two elbows and shoulder seats change on a full swing.
      assert.deepEqual(frame.body, ref)
      if (id === 8 || id === 9) assert.deepEqual(frame.hold, hands)
      else {
        assert.deepEqual(frame.hold.q, hands.q)
        assert.deepEqual(frame.hold.wrists, hands.wrists)
      }
    }
  }
  if (id === 8 || id === 9) continue
  for (const power of [0.55, 1, max]) {
    let prior
    for (let i = 0; i <= 200; i++) {
      const { hold } = playerPose(from, 0, -1.1 + (0.808 * i) / 200, id, power, 0)
      const flex = bend(hold.arms[1])
      if (prior != null)
        assert.ok(Math.abs(flex - prior) < 2, 'Abrupt elbow change during replay for club ' + id)
      prior = flex
    }
  }
}
console.log('Driver checkpoints, replay, partial swings, grip and contact OK')

// Release into extension before the lead arm folds. The trail arm should
// still be reaching as the lead elbow turns back toward the body.
const driverBend = (time) => playerPose(start, 0, time, 10, 0.96, 0).hold.arms.map(bend)
const extended = driverBend(0.06)
const [left, right] = driverBend(0.16)
const [foldingLeft, foldingRight] = driverBend(0.24)
assert.ok(extended.every((angle) => angle < 12))
assert.ok(left > 25 && left < 85 && right < 14)
assert.ok(foldingLeft > left && foldingRight > 20 && foldingRight < foldingLeft)

// Check the full finish in both the playable swing and replay. A straight
// arm with the club folded back against the forearm must fail this check.
for (const { id } of clubs) {
  if (id === 8 || id === 9) continue
  const from = id === 10 ? start : loc(-19, -237)
  for (const power of [0.55, 0.75, 0.96, 1, limitFor(2, id)]) {
    let prev
    for (let i = 12; i <= 105; i++) {
      const t = i / 100
      const { body, hold } = playerPose(from, 0, t, id, power, 0)
      const { grip, shaft } = body.swing
      for (const [j, arm] of hold.arms.entries()) {
        close(arm.elbow.distanceTo(arm.shoulder), 0.308)
        close(arm.elbow.distanceTo(arm.wrist), forearmLength)
        close(arm.wrist.distanceTo(wristSeat(arm.s).applyQuaternion(hold.q).add(grip)), 0)
        const forearm = arm.wrist.clone().sub(arm.elbow)
        assert.ok(forearm.angleTo(shaft) < (110 * Math.PI) / 180, 'Wrist collapse at ' + t)
        if (prev) assert.ok(arm.elbow.distanceTo(prev.arms[j].elbow) < 0.08)
      }
      if (prev) assert.ok(prev.q.angleTo(hold.q) < 0.4)
      if (i >= 50 && power >= 0.95) {
        const [lead, trail] = hold.arms.map(bend)
        assert.ok(lead > 100 && lead < 145 && trail > 60 && trail < 110)
      }
      if (i === 50 || i === 75) {
        assert.deepEqual(playerPose(from, 0, t, id, power, 0, power).hold, hold)
      }
      prev = hold
    }
  }
}
assert.ok(driverBend(0.75)[0] > bend(playerPose(start, 0, 0.75, 10, 0.55, 0).hold.arms[0]) + 20)
console.log('Extension, elbow sequence, wrist angles and finish in play and replay OK')
