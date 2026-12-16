// Grip space is measured from the middle of the wrap. +Y runs up the handle,
// +Z faces the trail wrist, +X is the thumb side. The other two axes swing
// with the forearms as the shaft passes through horizontal and vertical.
import { Matrix4, Quaternion, Vector3 } from 'three'
import { clamp, smooth } from './course.js'
const holdAngle = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.081)
export const headLift = 0.013
export const wristSeat = (s) =>
  new Vector3(s < 0 ? 0.027 : 0.019, s < 0 ? 0.078 : 0.02, s < 0 ? -0.018 : 0.044)
const handleAxis = new Vector3(0, 1, 0)
const edge = new Vector3(1, 0, 0)
const grips = new WeakMap()
// The heel and toe are offset from the shaft. Store the rest basis
// per club so rotating the grip also rotates the hosel, grooves and crown.
function gripBasis(spec) {
  let b = grips.get(spec)
  if (!b) {
    const y = spec.shaft.clone().negate()
    const x = edge.clone().projectOnPlane(y).normalize()
    const z = x.clone().cross(y)
    b = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
    grips.set(spec, b)
  }
  return b
}
function palmFrame({ arms, swing, t }) {
  const y = swing.shaft.clone().negate()
  const z = arms[1].elbow.clone().sub(arms[0].elbow).projectOnPlane(y)
  if (z.lengthSq() < 1e-8) z.set(0, 0, 1).applyQuaternion(swing.q).projectOnPlane(y)
  z.normalize()
  const x = y.clone().cross(z).normalize()
  const q = new Quaternion()
    .setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
    .multiply(holdAngle)
  // Leave space for the lead glove as the trail hand rolls through.
  const elbow = arms[1].elbow.clone().sub(swing.grip).applyQuaternion(q.clone().invert())
  const releaseWeight = swing.spec.putt
    ? 0
    : smooth(0.245, -0.114, elbow.z) * smooth(-0.08, 0.183, elbow.y) * smooth(-0.025, 0.012, t)
  q.multiply(new Quaternion().setFromAxisAngle(handleAxis, 0.79 * releaseWeight))
  return { q, releaseWeight }
}

// Resolve the remaining degree of freedom once, about the actual shaft.
// Keep the authored hover and strike. Between them the elbow plane and
// wrist set carry the blade through transition. The grip cannot spin
// independently of the club, even as the arms cross after impact.
export function bindClub(arms, swing, t, power) {
  const { spec } = swing
  if (spec.chip || spec.putt) return
  const { q, releaseWeight } = palmFrame({ arms, swing, t })
  const basis = gripBasis(spec)
  const address = smooth(-0.81, -1.065, t)
  const contact = t < 0 ? smooth(0.08, 0.001, -t) ** 2.75 : smooth(0.041, 0.001, t) ** 2.9
  const lock = Math.max(address, contact)
  // Slightly stronger wrist set with long, flatter clubs. Fade the
  // offset out as the hands deliver the authored loft to the ball.
  const set = smooth(-0.99, -0.7, t) * smooth(0.025, -0.064, t) * smooth(0.05, 0.58, power)
  const bank = (((12 + (spec.id >= 10 ? 5 : (3 - spec.id) * 1.2)) * Math.PI) / 180) * set
  q.multiply(new Quaternion().setFromAxisAngle(handleAxis, bank))
  if (lock > 0) q.slerp(swing.q.clone().multiply(basis), lock)
  swing.palm = { q, releaseWeight }
  swing.q.copy(q).multiply(basis.clone().invert())
  swing.head.copy(spec.reach).applyQuaternion(swing.q).add(swing.grip)
  swing.normal.copy(spec.face).applyQuaternion(swing.q)
}

export function handFrame(body) {
  const { arms, swing } = body
  const { q, releaseWeight } = swing.palm || palmFrame(body)
  const wrists = arms.map(({ s }) => wristSeat(s).applyQuaternion(q).add(swing.grip))
  return { q, wrists, releaseWeight }
}

// The motion solver measures reach to the handle axis. Resolve the visible
// elbow and shoulder from the wrist joint so wrist flexion never stretches
// the forearm. Keep the elbow plane of the original motion, including the
// nearly straight lead arm at contact.
export const forearmLength = 0.285
// Both wrist surfaces sample this same taper, measured from the joint in metres.
export const wristSlope = 0.081
export const wristRadius = (d) => 0.02737 + d * wristSlope

// Chips start with a shorter takeaway. Blend out the relaxed setup by the
// position of the hands there, and by swing time for a full shot.
function addressWeight({ swing, t }) {
  if (swing.spec.putt) return 0.52
  if (!swing.spec.chip) return smooth(-0.54, -1, t)
  const z = swing.grip.z
  return 0.77 * smooth(0.52, 0.11, Math.abs(z + 0.088)) + 0.26 * smooth(0.16, 0.49, -z)
}

// A seam can sit several centimetres below the joint centre. Let the
// collar support the fabric when the arms hang. As an arm rises, the seam
// travels along with the shoulder. Compute the same seat for the yoke,
// sleeve, upper-arm contour and local shading.
export function sleeveSeat(body, socket, elbow, side) {
  const orientation = body.spineQ
  const up = new Vector3(0, 1, 0).applyQuaternion(orientation)
  const reach = socket.clone().sub(body.spine).applyQuaternion(orientation.clone().invert())
  const raised = smooth(-0.32, 0.46, elbow.clone().sub(socket).normalize().dot(up))
  const relaxed = 1 - raised
  const height = reach.y + 0.006 + side * 0.008
  const limit = (height + Math.sqrt(height * height + 0.00016)) * 0.5
  reach.y -= relaxed * limit
  reach.x += relaxed * clamp(0.056 + side * 0.005 - reach.x, -0.009, 0.082)
  reach.z -= side * 0.012 * relaxed
  return { seam: reach.applyQuaternion(orientation).add(body.spine), raised }
}

export function fitArms(body) {
  const { q, wrists, releaseWeight } = handFrame(body)
  const rest = addressWeight(body)
  const inverse = q.clone().invert()
  const arms = body.arms.map(({ elbow, shoulder, hand, s }, i) => {
    const wrist = wrists[i]
    const upper = elbow.distanceTo(shoulder)
    const lowerAxis = elbow.clone().sub(wrist).normalize()
    if (rest) {
      const hang = s > 0 ? new Vector3(0.117, 0.89, 0.492) : new Vector3(0.152, 0.975, -0.2)
      lowerAxis.lerp(hang.normalize().applyQuaternion(q), rest * (s > 0 ? 1 : 0.94)).normalize()
    }
    if (s > 0) {
      // The elbow trails the rotation of the hands on the way down.
      const u = lowerAxis.clone().applyQuaternion(inverse)
      u.x += releaseWeight * 0.05
      u.z += releaseWeight * 0.407
      const contactWeight =
        body.swing.spec.putt || body.swing.spec.chip
          ? 0
          : smooth(0.143, 0, Math.abs(body.t)) * (1 - 0.68 * releaseWeight)
      u.x += 0.303 * contactWeight
      u.z -= 0.029 * contactWeight
      u.y += 0.06 * contactWeight
      lowerAxis.copy(u).normalize().applyQuaternion(q)
    }
    const next = wrist.clone().addScaledVector(lowerAxis, forearmLength)
    const socket = shoulder.clone()
    if (rest) {
      // Let the shoulder settle over the hanging elbow at address.
      socket.addScaledVector(
        new Vector3(1, 0, 0).applyQuaternion(body.spineQ),
        (s > 0 ? 0.044 : 0.034) * rest,
      )
      socket.addScaledVector(new Vector3(0, 0, 1).applyQuaternion(body.spineQ), -s * 0.014 * rest)
    }
    socket.sub(next).setLength(upper).add(next)
    const hinge = elbow.clone().sub(shoulder).cross(hand.clone().sub(elbow)).normalize()
    return {
      s,
      hand,
      elbow: next,
      shoulder: socket,
      wrist,
      hinge,
      ...sleeveSeat(body, socket, next, s),
    }
  })
  return { q, wrists, arms }
}
