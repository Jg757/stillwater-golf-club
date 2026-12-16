// The metered swing and replay use the same pose at a given point in the turn.
// Keep the distance selection separate from the golfer's reach. The grip,
// wrists and shaft must move as one unit even on a half swing.
import { Quaternion, Vector3 } from 'three'
import { clamp, smooth, mix, height, R, start as tee } from './course.js'
import { DEG } from './physics.js'
import { poseTime } from './meter.js'
import { skeleton, clubSpec, bones, profile } from './swing.js'
import { fitArms, sleeveSeat, forearmLength, wristSeat } from './hand-frame.js'

const v = (...p) => new Vector3(...p)
const sub = (a, b) => a.clone().sub(b)
const start = -1.1,
  top = -0.292
const driver = clubSpec(10)
const flat = new Quaternion()
const zAxis = v(0, 0, 1)
const path = [
  // Phase / hands / direction along shaft / torso clock / trail elbow flex
  [0, -0.595, 0.914, -0.031, 0.5, -0.862, 0.079, -1.1, 15],
  [0.1, -0.593, 0.91, 0.017, 0.496, -0.848, 0.176, -1.03, 15.1],
  [0.2, -0.591, 0.9, 0.13, 0.493, -0.806, 0.326, -0.948, 15.4],
  [0.3, -0.591, 0.905, 0.273, 0.46, -0.71, 0.535, -0.858, 15.5],
  [0.4, -0.61, 0.94, 0.407, 0.345, -0.48, 0.808, -0.781, 15.6],
  [0.5, -0.65, 1.015, 0.537, 0.111, -0.098, 0.989, -0.714, 17],
  [0.595, -0.714, 1.133, 0.627, -0.124, 0.352, 0.929, -0.632, 29],
  [0.685, -0.792, 1.275, 0.672, -0.336, 0.734, 0.594, -0.541, 48],
  [0.77, -0.862, 1.436, 0.65, -0.448, 0.887, 0.085, -0.464, 64],
  [0.86, -0.902, 1.594, 0.574, -0.407, 0.735, -0.544, -0.391, 75],
  [0.94, -0.924, 1.696, 0.498, -0.272, 0.417, -0.867, -0.326, 81],
  [1, -0.933, 1.722, 0.477, -0.218, 0.266, -0.939, -0.292, 84],
]
// Only the torso clock is moving as the player leaves address.
const initialSlope = [0, 0, 0, 0, 0, 0, 0.7, 0]

// After an early power press, let the hands travel a little farther before
// reversing. Match the incoming meter velocity and ease to rest at the top.
// On replay the whole turn occupies the interval from address to transition.
function phase(time, selected, power) {
  const p = clamp(selected ?? power)
  const end = p + 0.15 * (1 - p ** 6)
  if (time >= top) return end
  if (selected == null) {
    const x = clamp((time - start) / (top - start))
    return end * (x + (1 - smooth(0.72, 1, p)) * x * x * (1 - x))
  }
  if (p >= 1) return 1
  const at = poseTime(driver.id, p)
  if (time <= at) return p
  const span = top - at
  const u = clamp((time - at) / span)
  const step = Math.min(0.0001, 1 - p)
  const slope = (poseTime(driver.id, p + step) - at) / step
  const drift = Math.min(2 * (end - p), span / Math.max(1e-5, slope))
  return mix(p, end, smooth(0, 1, u)) + drift * u * (1 - u) ** 2
}

// The authored driver path is local to flat turf. Translate its grip for
// club length and tee height, then rotate about the ball for uneven lies.
function setClub(body, from, position, u, cut) {
  const { swing: sw } = body,
    spec = sw.spec
  const [x, y, z, dx, dy, dz, clock] = position
  const weight = smooth(0.008, 0.196, u) * smooth(0.997, 0.85, u)
  if (!weight) return
  const ball = from.y - height(from.x, from.z)
  const grip = v(x, y, z)
    .add(driver.reach)
    .sub(spec.reach)
    .addScaledVector(driver.face, R)
    .addScaledVector(spec.face, -R)
  grip.y += (ball - R - 0.021) * (1 - 0.81 * smooth(-0.69, -1.09, clock))
  grip.y -= ball
  grip.applyQuaternion(cut)
  grip.y += ball
  const shaft = v(dx, dy, dz)
    .normalize()
    .applyAxisAngle(zAxis, driver.lie - spec.lie)
    .applyQuaternion(cut)
  const change = new Quaternion()
    .setFromUnitVectors(sw.shaft, shaft)
    .slerp(new Quaternion(), 1 - weight)
  sw.grip.lerp(grip, weight)
  sw.q.premultiply(change)
  sw.palm.q.premultiply(change)
  sw.shaft.applyQuaternion(change)
  sw.normal.applyQuaternion(change)
  sw.head.copy(spec.reach).applyQuaternion(sw.q).add(sw.grip)
}

// Solve the triangle from the grip. The two segments have fixed lengths.
// The bend plane is specified relative to the rotating chest, so the elbow
// can move under the hands without twisting the grip.
function hingeArm(body, arm, toward, pole, bend, weight) {
  pole.projectOnPlane(toward).normalize()
  const alpha = Math.atan2(
    bones.upper * Math.sin(bend),
    forearmLength + bones.upper * Math.cos(bend),
  )
  const low = toward.clone().multiplyScalar(Math.cos(alpha)).addScaledVector(pole, Math.sin(alpha))
  const high = toward
    .clone()
    .multiplyScalar(Math.cos(bend - alpha))
    .addScaledVector(pole, -Math.sin(bend - alpha))
  const hinge = toward.clone().cross(pole).normalize()
  arm.hinge.lerp(hinge, weight).normalize()
  if (weight < 1) {
    low.lerp(sub(arm.elbow, arm.wrist).normalize(), 1 - weight).normalize()
    high.lerp(sub(arm.shoulder, arm.elbow).normalize(), 1 - weight).normalize()
  }
  seat(body, arm, low, high)
}

// Keep the left arm long until the hands have passed the ball. The top
// of the sleeve sits below the shoulder joint, especially at address.
// Put both on the same line so the sleeve cannot suggest a second bend.
function extendLead({ body, hold }) {
  const weight = smooth(0.22, 0.082, body.t)
  if (weight <= 0) return
  const arm = hold.arms[0]
  const anchor = v(0.051, -0.004, -0.172).applyQuaternion(body.spineQ).add(body.spine)
  const toward = sub(anchor, arm.wrist).normalize()
  const pole = v(-0.62, -0.35, -0.68)
    .lerp(v(-0.24, -1, -0.28), smooth(24, 75, -body.turn))
    .applyQuaternion(body.cut)
  hingeArm(body, arm, toward, pole, 2 * DEG, weight)
  alignSeam(arm, weight)
}

function alignSeam(arm, weight) {
  const upper = sub(arm.shoulder, arm.elbow).normalize()
  const length = clamp(sub(arm.seam, arm.elbow).dot(upper), 0.162, bones.upper)
  arm.seam.lerp(arm.elbow.clone().addScaledVector(upper, length), weight)
}

function trailTurn(body, arm, u, reference) {
  // Let the stock pose take over near the top, including overpower.
  const weight = smooth(1, 0.8, u)
  if (!weight) return
  const anchor = v(0.045, -0.012, 0.18).applyQuaternion(body.spineQ).add(body.spine)
  const toward = sub(anchor, arm.wrist).normalize()
  const pole = v(-0.36, -0.57, 0.76)
    .lerp(v(-0.26, -1, -0.83), smooth(0.22, 0.66, u))
    .lerp(v(0, -1, 0.04), smooth(0.75, 1, u))
    .applyQuaternion(body.spineQ)
  hingeArm(body, arm, toward, pole, reference * DEG, weight)
}

// The hand fit can pull a nearly straight elbow through its own plane
// when the wrists roll after contact. Keep the joint on the flexion side.
function trailRelease({ body, hold }, time, power) {
  const weight = smooth(-0.155, -0.025, time) * smooth(0.29, 0.135, body.t)
  if (!weight) return
  const arm = hold.arms[1]
  const anchor = v(0.055, -0.01, 0.177).applyQuaternion(body.spineQ).add(body.spine)
  const toward = sub(anchor, arm.wrist).normalize()
  const pole = v(-0.49, -0.92, 0.25)
    .lerp(v(-0.8, -0.46, 0.52), smooth(-0.115, -0.012, time))
    .lerp(v(-0.18, -1, -0.45), smooth(-0.005, 0.16, body.t))
    .applyQuaternion(body.cut)
  const load = smooth(0.04, 0.86, power)
  const flex =
    6 +
    (10 + 6 * load) * smooth(0.046, -0.007, time) +
    (12 + 54 * load) * smooth(0.014, -0.103, time)

  hingeArm(body, arm, toward, pole, flex * DEG, weight)
  alignSeam(arm, weight)
}

function seat(body, arm, low, high) {
  arm.elbow.copy(arm.wrist).addScaledVector(low, forearmLength)
  arm.shoulder.copy(arm.elbow).addScaledVector(high, bones.upper)
  Object.assign(arm, sleeveSeat(body, arm.shoulder, arm.elbow, arm.s))
}

function standard(from, aim, time, id, power, idle) {
  const body = skeleton(from, aim, time, id, power, idle)
  return { body, hold: fitArms(body) }
}

// For a shortened backswing the delivery starts partway around the arc.
// Interpolate directions, then rebuild both arms from the shared grip.
// The existing solver still owns the club path at contact and the finish.
function intoDelivery(a, b, w) {
  const { body, hold } = a,
    goal = b.body
  for (const key of ['skull', 'neck', 'hips', 'spine']) body[key].lerp(goal[key], w)
  for (const key of ['spineQ', 'pelvicQ', 'gaze']) body[key].slerp(goal[key], w)
  for (const key of ['turn', 'pelvis']) body[key] = mix(body[key], goal[key], w)
  body.legs.forEach((leg, i) => {
    leg.hip.lerp(goal.legs[i].hip, w)
    leg.knee.lerp(goal.legs[i].knee, w)
  })
  const sw = body.swing
  sw.grip.lerp(goal.swing.grip, w)
  sw.q.slerp(goal.swing.q, w)
  sw.shaft.copy(sw.spec.shaft).applyQuaternion(sw.q)
  sw.normal.copy(sw.spec.face).applyQuaternion(sw.q)
  sw.head.copy(sw.spec.reach).applyQuaternion(sw.q).add(sw.grip)
  hold.q.slerp(b.hold.q, w)
  hold.arms.forEach((arm, i) => {
    const dest = b.hold.arms[i]
    const low = sub(arm.elbow, arm.wrist).lerp(sub(dest.elbow, dest.wrist), w).normalize()
    const high = sub(arm.shoulder, arm.elbow).lerp(sub(dest.shoulder, dest.elbow), w).normalize()
    arm.wrist.copy(wristSeat(arm.s)).applyQuaternion(hold.q).add(sw.grip)
    arm.hinge.lerp(dest.hinge, w).normalize()
    seat(body, arm, low, high)
  })
  return a
}

function stroke(from, aim, time, id, power, idle, selected) {
  const { chip, putt } = clubSpec(id)
  const finish = selected ?? power
  const blendEnd = finish >= 1 ? top : mix(-0.064, top, smooth(0.65, 1, finish))
  if (chip || putt) return standard(from, aim, time, id, power, idle)
  // The smoothed power reading can lag the 100% mark for a few frames.
  // Hold the full turn through that handoff, including the extra power band.
  const effort = finish >= 1 ? Math.max(power, 1) : power
  if (time >= blendEnd) return standard(from, aim, time, id, effort, idle)
  const u = phase(time, selected, power)
  const position = profile(path, u, initialSlope)
  const body = skeleton(from, aim, position[6], id, Math.max(1, power), idle)
  // The tee pose was authored in the local coordinates of the tee box.
  const onTee = from.x === tee.x && from.z === tee.z
  const cut = onTee ? flat : body.cut
  setClub(body, from, position, u, cut)
  const hold = fitArms(body)
  trailTurn(body, hold.arms[1], u, position[7])
  const pose = { body, hold }
  if (time <= top) return pose
  return intoDelivery(pose, standard(from, aim, time, id, power, idle), smooth(top, blendEnd, time))
}

export function playerPose(from, aim, time, id, power, idle, selected) {
  const pose = stroke(from, aim, time, id, power, idle, selected)
  if (!pose.body.swing.spec.chip && !pose.body.swing.spec.putt) {
    extendLead(pose)
    trailRelease(pose, time, power)
  }
  return pose
}
