// Run without a rendering context. These test kinematics and synchronization,
// while test.js independently checks the trajectory, surfaces and scoring.
import assert from 'node:assert/strict'
import { Vector3, Line3 } from 'three'
import { start, loc, height, PIN, R } from './src/course.js'
import { MPH } from './src/physics.js'
import { skeleton, bones, speedFor } from './src/swing.js'
import { fitArms, forearmLength, headLift, wristRadius } from './src/hand-frame.js'
const distance = (p, q) => p.distanceTo(q)
const sites = [start, loc(0, PIN + 3), loc(-18, -150), loc(12, -137), loc(6, -139)]
const ids = Array.from({ length: 13 }, (_, i) => i)
const powers = [0.007, 0.08, 0.25, 0.46, 0.62, 0.77, 0.91, 1]
let samples = 0,
  contacts = 0,
  peakJointError = 0,
  peakContactError = 0,
  peakSpeedError = 0
let minClearance = Infinity,
  elbowSpeed = 0,
  maxGripSpeed = 0,
  maxToeDrift = 0
let maxSwing = 0,
  apexTime = 0,
  hipTime = 0,
  hipAngle = 0,
  maxSway = 0
let release = 0
let maxRotation = 0,
  maxElbowSpeed = 0,
  maxSeamSpeed = 0,
  maxWristSpeed = 0,
  peakRenderError = 0,
  minWristDistance = Infinity,
  minHeadSpace = Infinity
const address = skeleton(start, 0, -1.16, 3, 1)
// Check the silhouette in the tee camera's plane and the shared lower-arm
// profile, independently of the lighting and shadow maps.
const [lead, setup] = fitArms(address).arms
// Test the sleeve against the chest, independently of the grip solver.
// Both sleeve caps should sit below the collar, with the trail side lower.
const inverseChest = address.spineQ.clone().invert()
for (const arm of [lead, setup]) {
  const seat = arm.seam.clone().sub(address.spine).applyQuaternion(inverseChest)
  assert.ok(seat.y > -0.03 && seat.y < 0.012, 'no raised sleeve at address')
  assert.ok(arm.s * seat.z > 0.137 && arm.s * seat.z < 0.204, 'sleeve on the chest edge')
}
const shoulderDrop = lead.seam.y - setup.seam.y
assert.ok(shoulderDrop > 0.02 && shoulderDrop < 0.065, 'relaxed trail shoulder')
const forearm = setup.elbow.clone().sub(setup.wrist)
const addressTilt = (Math.atan2(-forearm.x, forearm.y) * 180) / Math.PI
assert.ok(addressTilt > 6 && addressTilt < 22, 'relaxed trail forearm at address')
assert.ok(
  wristRadius(0) > 0.026 && wristRadius(0.05) > 0.03 && wristRadius(0.05) < 0.034,
  'wrist tapers gradually into the hand',
)
// The visible blade runs along local +X. Measure it in the plane normal
// to the shaft so the different lie angles do not skew the comparison.
const blade = (swing) => new Vector3(1, 0, 0).applyQuaternion(swing.q)
const relativeFace = (swing, hold) => swing.normal.clone().applyQuaternion(hold.q.clone().invert())
let worstTopAngle = 0
for (const id of ids) {
  for (const power of [0.91, 1]) {
    const top = skeleton(start, 0, -0.27, id, power)
    const { shaft, spec } = top.swing
    if (spec.chip || spec.putt) continue
    const takeaway = blade(skeleton(start, 0, -0.7, id, power).swing)
    const tilt = (Math.atan2(takeaway.y, takeaway.x) * 180) / Math.PI
    assert.ok(tilt > 40 && tilt < 70, 'tilted leading edge on the takeaway')
    const { elbow, wrist } = fitArms(top).arms[0]
    const axis = elbow.clone().sub(wrist).projectOnPlane(shaft)
    const angle = (blade(top.swing).projectOnPlane(shaft).angleTo(axis) * 180) / Math.PI
    worstTopAngle = Math.max(angle, worstTopAngle)
    assert.ok(angle < 10, 'clubface follows the lead forearm at the top, club ' + id)
  }
}
for (const id of ids)
  for (const power of powers)
    for (const from of sites) {
      for (const aim of [0, 1.4, 3, 4.7]) {
        const pose = (t) => skeleton(from, aim, t, id, power, t + 1.16)
        const { swing } = pose(0)
        const point = swing.head.clone().addScaledVector(swing.normal, R)
        const error = distance(point, new Vector3(0, from.y - height(from.x, from.z), 0))
        peakContactError = Math.max(peakContactError, error)
        const speed = distance(pose(0.00001).swing.head, pose(-0.00001).swing.head) / 0.00002
        peakSpeedError = Math.max(peakSpeedError, Math.abs(speed - speedFor(id, power, from)))
        contacts++
      }
      const pose = (t) => skeleton(from, 0, t, id, power, t + 1.16)
      const rest = pose(-1.16)
      const faceInHands = relativeFace(rest.swing, fitArms(rest))
      let last, lastHold
      for (let k = -279; k <= 264; k++) {
        const t = k / 240,
          body = pose(t),
          { arms, legs, skull, turn, pelvis, swing } = body
        const d = new Line3(swing.grip, swing.head).closestPointToPoint(skull, true, new Vector3())
        minClearance = Math.min(minClearance, d.distanceTo(skull))
        const visibleHead = skull.clone().add(new Vector3(0, headLift, 0))
        const axis = new Line3(swing.grip, swing.head)
        minHeadSpace = Math.min(
          minHeadSpace,
          axis.closestPointToPoint(visibleHead, true, new Vector3()).distanceTo(visibleHead),
        )
        const hold = fitArms(body)
        if (!swing.spec.chip && !swing.spec.putt) {
          assert.ok(
            distance(relativeFace(swing, hold), faceInHands) < 1e-8,
            'club stays fixed in the grip',
          )
          const actualShaft = swing.spec.shaft.clone().applyQuaternion(swing.q)
          assert.ok(distance(actualShaft, swing.shaft) < 1e-8, 'clubhead rotates about the shaft')
        }
        // Keep the trail forearm clear of the centre of the glove through release.
        const trail = hold.arms[1]
        const near = new Line3(trail.wrist, trail.elbow).closestPointToPoint(
          hold.wrists[0],
          true,
          new Vector3(),
        )
        minWristDistance = Math.min(minWristDistance, near.distanceTo(hold.wrists[0]))
        const localY = new Vector3(0, -1, 0).applyQuaternion(hold.q)
        assert.ok(distance(localY, swing.shaft) < 1e-8, 'hands follow the shaft')
        assert.ok(
          hold.wrists[1].clone().sub(hold.wrists[0]).dot(swing.shaft) > 0.054,
          'trail hand below glove',
        )
        const side = new Vector3(0, 0, 1).applyQuaternion(hold.q)
        assert.ok(side.dot(arms[1].elbow.clone().sub(arms[0].elbow)) > 0, 'no flipped hand frame')
        if (lastHold)
          maxRotation = Math.max(maxRotation, (hold.q.angleTo(lastHold.q) * 180) / Math.PI)
        const error = (a, b, l) => Math.abs(distance(a, b) - l)
        assert.ok(Math.abs(distance(swing.head, swing.grip) - swing.spec.length) < 1e-9)
        for (let j = 0; j < 2; j++) {
          const { shoulder, elbow, hand, s } = arms[j],
            { hip, knee, foot } = legs[j]
          const rendered = hold.arms[j]
          peakRenderError = Math.max(
            peakRenderError,
            error(rendered.elbow, rendered.wrist, forearmLength),
            error(rendered.shoulder, rendered.elbow, bones.upper),
          )
          const offset = rendered.wrist.clone().sub(swing.grip)
          assert.ok(
            offset.dot(side) * s > 0.014,
            'each wrist attaches to its own side of the handle',
          )
          if (lastHold) {
            maxSeamSpeed = Math.max(
              maxSeamSpeed,
              240 * distance(rendered.seam, lastHold.arms[j].seam),
            )
            maxElbowSpeed = Math.max(
              maxElbowSpeed,
              240 * distance(rendered.elbow, lastHold.arms[j].elbow),
            )
            maxWristSpeed = Math.max(
              maxWristSpeed,
              240 * distance(rendered.wrist, lastHold.wrists[j]),
            )
          }
          peakJointError = Math.max(
            peakJointError,
            error(shoulder, elbow, bones.upper),
            error(elbow, hand, bones.fore),
            error(hip, knee, bones.thigh),
            error(knee, foot.ankle, bones.shin),
          )
          assert.ok(
            distance(swing.grip.clone().addScaledVector(swing.shaft, s * 0.039), hand) < 1e-9,
          )
          const startToe = rest.legs[j].foot.anchor
          const toeChange = foot.anchor.clone().sub(startToe)
          maxToeDrift = Math.max(maxToeDrift, Math.hypot(toeChange.x, toeChange.z))
          if (j === 0 || id === 9) assert.ok(distance(foot.ankle, rest.legs[j].foot.ankle) < 1e-10)
          if (last) elbowSpeed = Math.max(elbowSpeed, 240 * distance(elbow, last.arms[j].elbow))
        }
        if (last) maxGripSpeed = Math.max(maxGripSpeed, 240 * distance(swing.grip, last.swing.grip))
        if (id === 3 && power === 1 && from === start) {
          if (t <= 0) maxSway = Math.max(maxSway, skull.distanceTo(address.skull))
          if (pelvis < hipAngle) {
            hipAngle = pelvis
            hipTime = t
          }
          if (turn < maxSwing) {
            maxSwing = turn
            apexTime = t
          }
          if (t === 0) {
            assert.ok(pelvis > turn + 10 && turn > 8)
            release = (swing.shaft.angleTo(arms[0].hand.clone().sub(arms[0].elbow)) * 180) / Math.PI
            assert.ok(release < 14)
          }
          if (t > 0.5) assert.ok(legs[1].foot.ankle.y - legs[0].foot.ankle.y > 0.09)
        }
        lastHold = hold
        last = body
        samples++
      }
    }
assert.ok(maxSeamSpeed < 5, 'continuous shoulder motion')
assert.ok(minWristDistance > 0.06, 'trail arm clears glove joint, minimum ' + minWristDistance)
assert.ok(peakRenderError < 1e-7, 'constant upper arm and elbow-to-wrist distance')
assert.ok(minHeadSpace > 0.12, 'shaft clearance from head')
assert.ok(
  maxRotation < 20 && maxElbowSpeed < 9 && maxWristSpeed < 15,
  'smooth rotation and wrist path',
)
assert.ok(peakContactError < 1e-7, 'contact with ball')
assert.ok(peakJointError < 1e-7, 'preserve bone lengths')
assert.ok(peakSpeedError < 0.005, 'strike speed')
assert.ok(maxToeDrift < 0.004, 'stable foot plant in the horizontal plane')
assert.ok(minClearance > 0.112, 'shaft clearance from skull centre')
assert.ok(elbowSpeed < 8.8 && maxGripSpeed < 10.1, 'continuous grip and elbow trajectories')
assert.ok(maxSway < 0.085 && hipTime < apexTime - 0.025, 'stable head and pelvis-led transition')
const velocity = skeleton(start, 0, 0.00001, 3)
  .swing.head.sub(skeleton(start, 0, -0.00001, 3).swing.head)
  .multiplyScalar(50000)
const attack = (Math.asin(velocity.y / velocity.length()) * 180) / Math.PI
assert.ok(attack < -2 && attack > -6 && Math.abs(velocity.length() / MPH - 89) < 0.1)
console.log({
  samples,
  contacts,
  worstTopAngle,
  addressTilt,
  shoulderDrop,
  maxSeamSpeed,
  minWristDistance,
  peakRenderError,
  minHeadSpace,
  maxRotation,
  maxElbowSpeed,
  maxWristSpeed,
  peakJointError,
  peakContactError,
  peakSpeedError,
  maxToeDrift,
  minClearance,
  elbowSpeed,
  maxGripSpeed,
  maxSway,
  hipTime,
  apexTime,
  release,
  impactMph: velocity.length() / MPH,
  attack,
})
console.log('PASS. Body, grip, club and strike tests')

// Check angular velocity peaks in a separate 480 Hz sample of each full
// iron and wedge. Direction vectors are measured in the stance frame.
function velocityPeaks(id) {
  const peaks = Array.from({ length: 4 }, () => ({ speed: 0, ms: 0 }))
  const pose = (t) => skeleton(start, 0, t, id, 1)
  const arm = (s) => s.arms[0].hand.clone().sub(s.arms[0].shoulder)
  let a = pose(-0.375)
  for (let i = -179; i <= 17; i++) {
    let b = pose(i / 480)
    const speeds = [
      b.pelvis - a.pelvis,
      b.turn - a.turn,
      (arm(a).angleTo(arm(b)) * 180) / Math.PI,
      (a.swing.shaft.angleTo(b.swing.shaft) * 180) / Math.PI,
    ]
    speeds.forEach((v, j) => {
      if (v * 480 > peaks[j].speed) peaks[j] = { speed: v * 480, ms: ((i - 0.5) * 1000) / 480 }
    })
    a = b
  }
  return peaks
}
for (const id of [0, 1, 2, 3, 4, 5, 6, 7, 10, 11, 12]) {
  const peaks = velocityPeaks(id)
  for (let j = 1; j < 4; j++)
    assert.ok(peaks[j].ms > peaks[j - 1].ms, 'pelvis, torso, lead arm, club sequence')
  if (id === 3)
    console.log(
      '8 iron peak times in ms relative to strike',
      peaks.map((m) => Math.round(m.ms)),
    )
}
console.log('PASS. Ordered velocity peaks for all full woods, hybrid, irons and wedges')
