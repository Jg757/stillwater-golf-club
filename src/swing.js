// Right-handed golfer, metres and seconds, ball at the origin of the stance.
// +X points out toward the ball, -Z down the target line. No render dependencies.
import { Vector3, Quaternion, Euler } from 'three'
import { mix, clamp, smooth, height, R, start } from './course.js'
import { bindClub } from './hand-frame.js'
import { DEG, MPH, puttSpeed } from './physics.js'
const V = (...v) => new Vector3(...v),
  Q = (axis, d) => new Quaternion().setFromAxisAngle(axis, d * DEG)
const X = V(1, 0, 0),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1)
const { sin, cos, sqrt, abs, min, max, PI } = Math
export const rot = (x, y, z, order = 'XZY') =>
  new Quaternion().setFromEuler(new Euler(x * DEG, y * DEG, z * DEG, order))
const offset = (p, q, x, y, z) => V(x, y, z).applyQuaternion(q).add(p)
export const profile = (rows, t, initialSlope) => {
  let i = 0
  while (i < rows.length - 2 && t > rows[i + 1][0]) i++
  const a = rows[max(0, i - 1)],
    b = rows[i],
    c = rows[i + 1],
    d = rows[min(rows.length - 1, i + 2)]
  const h = c[0] - b[0],
    f = clamp((t - b[0]) / h)
  // Nonuniform Hermite splines. Match derivatives where the hands change
  // direction and keep the ends stationary when the golfer settles.
  return b.slice(1).map((v, k) => {
    const j = k + 1
    const m = a === b ? h * (initialSlope?.[k] ?? 0) : (h * (c[j] - a[j])) / (c[0] - a[0])
    const n = d === c ? 0 : (h * (d[j] - b[j])) / (d[0] - b[0])
    return mix(v, c[j], f * f * (3 - 2 * f)) + f * (1 - f) * ((1 - f) * m - f * n)
  })
}

// Independent pelvic turn, thoracic turn, lateral shift, hip depth, compression,
// spine inclination, side bend and heel rise. The downswing starts from below.
const coil = [
  [-1.1, 0, 0, 0, 0, 0, 30, 4, 0],
  [-0.96, -3, -10, 0.006, -0.002, 0, 30, 4, 0],
  [-0.78, -14, -35, 0.021, -0.005, 0, 31, 4, 0],
  [-0.58, -30, -66, 0.037, -0.009, 0.001, 32, 3, 0],
  [-0.414, -41, -87, 0.033, -0.008, 0.004, 33, 2, 0],
  [-0.344, -42, -92, 0.022, -0.009, 0, 33, 3, 0],
  [-0.284, -36, -93, 0.004, -0.013, -0.009, 34, 4, 0],
  [-0.214, -20, -79, -0.029, -0.018, -0.024, 35, 6, 0],
  [-0.15, 0, -56, -0.069, -0.02, -0.031, 36, 9, 1],
  [-0.121, 10.2, -39.2, -0.085, -0.019, -0.028, 35.7, 10.4, 2.6],
  [-0.09, 19, -20.5, -0.1, -0.016, -0.022, 35, 12, 5],
  [-0.04, 31, 5, -0.117, -0.012, -0.009, 33, 14, 10],
  [0, 40, 22, -0.13, -0.006, 0.005, 31, 15, 17],
  [0.05, 50, 43, -0.15, 0.001, 0.018, 28, 17, 27],
  [0.108, 63, 70, -0.173, 0.006, 0.025, 23, 18, 39],
  [0.19, 77, 89, -0.193, 0.011, 0.031, 16, 17, 51],
  [0.325, 85, 103, -0.222, 0.042, 0.033, 12, 17, 62],
  [0.51, 93, 113, -0.223, 0.063, 0.031, 7, 17, 73],
  [0.76, 89, 108, -0.219, 0.057, 0.029, 9, 14, 72],
  [1.24, 87, 105, -0.218, 0.056, 0.029, 10, 13, 71],
]
// Hands follow a shallower delivery path than the club on the way up.
// Grip path, unwrapped swing angle, plane adjustment, azimuth, forearm roll.
// At the two horizontal positions the club can pass through +/-Z without
// the face flipping. Impact is the origin of the club's rotation frame.
const path = [
  [-1.1, -0.437, 0.839, -0.04, 4, 0, 0, 0],
  [-0.965, -0.442, 0.85, 0.054, 17, 0, 0, -2],
  [-0.82, -0.471, 0.913, 0.234, 48, -1, -1, -5],
  [-0.7, -0.529, 1.021, 0.38, 89, -2, 0, -12],
  [-0.56, -0.63, 1.235, 0.506, 145, -4, 1, -20],
  [-0.43, -0.744, 1.478, 0.526, 198, -6, 1, -28],
  [-0.34, -0.8, 1.618, 0.501, 237, -4, 2, -31],
  [-0.287, -0.816, 1.657, 0.482, 251, -3, 3, -32],
  [-0.247, -0.813, 1.64, 0.472, 252, -1, 4, -33],
  [-0.206, -0.783, 1.559, 0.465, 235, 2, 4, -31],
  [-0.161, -0.71, 1.376, 0.451, 201, 6, 4, -27],
  [-0.116, -0.612, 1.16, 0.412, 160, 9, 1, -20],
  [-0.081, -0.508, 0.973, 0.301, 126, 8, -2, -13],
  [-0.054, -0.448, 0.89, 0.177, 95, 5, -3, -9],
  [-0.026, -0.407, 0.835, 0.027, 55, 1, -1.2, -5],
  [-0.012, -0.409, 0.832, -0.052, 30.8, 0, -0.35, -2.4],
  [0, -0.426, 0.845, -0.131, 8.8, 0, 0, 0],
  [0.012, -0.448, 0.867, -0.205, -14, 0, 0.28, 2.5],
  [0.026, -0.483, 0.906, -0.282, -39, -1, 1.1, 6],
  [0.052, -0.553, 1.004, -0.417, -80, -2, 3, 13],
  [0.088, -0.658, 1.185, -0.548, -122, -2, 4, 20],
  [0.138, -0.808, 1.409, -0.614, -163, 1, 4, 29],
  [0.194, -0.976, 1.589, -0.604, -201, 5, 7, 41],
  [0.269, -1.128, 1.728, -0.564, -239, 7, 15, 52],
  [0.364, -1.153, 1.799, -0.506, -267, 6, 25, 61],
  [0.493, -1.176, 1.778, -0.425, -286, 1, 30, 66],
  [0.69, -1.155, 1.733, -0.466, -282, 1, 28, 64],
  [1.21, -1.144, 1.705, -0.48, -280, 2, 27, 62],
]
export const bones = { thigh: 0.455, shin: 0.435, upper: 0.308, fore: 0.322 }
const { upper, fore, thigh, shin } = bones
function joint(a, b, l1, l2, pole) {
  const u = b.clone().sub(a),
    len = u.length()
  u.multiplyScalar(1 / len)
  const k = (l1 * l1 - l2 * l2 + len * len) / (2 * len)
  const radial = sqrt(max(0, l1 * l1 - k * k))
  pole.addScaledVector(u, -pole.dot(u)).normalize()
  return a.clone().addScaledVector(u, k).addScaledVector(pole, radial)
}

// Continue the progression of stance width, tilt and ball position into the woods.
const fit = (id) => (id >= 10 ? [-5, -3, -1.5][id - 10] : id)
const specs = Array.from({ length: 13 }, (_, id) => {
  const putt = id === 9,
    chip = id === 8
  const length = putt
    ? 0.814
    : chip
      ? 0.846
      : id >= 10
        ? [1.037, 1.004, 0.974][id - 10]
        : 0.913 + (3 - id) * 0.0125
  const lie =
    (putt ? 69 : chip ? 65 : id >= 10 ? [58.2, 59, 60.5][id - 10] : 62.7 + (fit(id) - 3) * 0.48) *
    DEG
  const ray = V(cos(lie), -sin(lie), 0),
    pivot = ray.clone().cross(Z)
  const angle = putt ? 0 : chip ? 10 : 8.8
  const baseQ = Q(pivot, angle)
  const axis = ray.clone().applyQuaternion(baseQ)
  const reach = axis.clone().multiplyScalar(length)
  const loft = [23, 26, 30, 34, 39, 44, 54, 59, 48, 3, 11, 15, 19][id] - angle
  const face = V(0, sin(loft * DEG), -cos(loft * DEG))
  const hosel = V(-0.039, 0.003, 0.006)
  const grip = reach.clone().negate()
  const shaft = hosel.clone().sub(grip).normalize()
  return {
    id,
    putt,
    chip,
    length,
    lie,
    ray,
    pivot,
    angle,
    axis,
    reach,
    loft,
    face,
    hosel,
    grip,
    shaft,
  }
})
export const clubSpec = (id) => specs[id]
export function speedFor(id, p, from = start) {
  return id === 9
    ? puttSpeed(p, from) / 1.58
    : [96, 94, 92, 89, 87, 84, 77, 67, 38, 0, 115, 106, 101][id] *
        MPH *
        p ** (p > 1 ? 0.68 : id === 8 ? 0.66 : 0.79)
}
// Rotating the whole club about a single grip also rotates both contact patches.
function swingPlane(spec, a, incline, azimuth, roll) {
  return Q(Y, azimuth)
    .multiply(Q(Z, incline))
    .multiply(Q(spec.pivot, a - spec.angle))
    .multiply(Q(spec.axis, roll))
}
const faceTarget = (spec, ballY) => V(0, ballY, 0).addScaledVector(spec.face, -R)
const chipArc = [
  [-0.8, 0],
  [-0.63, 0.214],
  [-0.48, 0.701],
  [-0.369, 1],
  [-0.272, 0.942],
  [-0.135, 0.754],
  [-0.054, 0.39],
  [-0.018, 0.141],
  [0, 0],
  [0.018, -0.141],
  [0.055, -0.387],
  [0.142, -0.809],
  [0.309, -1],
  [0.52, -0.953],
]
function swingClub(spec, t, p, ballY, wag) {
  const { angle, reach, chip, putt } = spec
  const target = faceTarget(spec, ballY)
  const contact = target.clone().sub(reach)
  if (putt) {
    // Shoulder-driven, with one fixed angle between shaft and forearms.
    const r = 1.36 + (ballY - R),
      a = t < 0 ? sin(PI * clamp(-t / 0.675)) ** 1.15 : -sin(PI * 0.5 * clamp(t / 0.36))
    const v = p * mix(a, -sin(t * 4.55), smooth(0.165, 0.045, abs(t)))
    const q = Q(X, -v / DEG)
    const behind = 0.026 * smooth(-0.38, -0.675, t)
    const center = V(contact.x, r, 0)
    const grip = contact.sub(center).applyQuaternion(q).add(center)
    grip.z += behind
    return { q, grip, rock: -v / DEG }
  }
  if (chip) {
    const arc = profile(chipArc, t)[0]
    const f = 0.94 * arc * p,
      hand = f * 0.91
    const q = swingPlane(spec, angle + (f / DEG) * 1.16, 0, 0, -f * 5)
    const grip = contact.add(
      V(
        -0.16 * (1 - cos(hand)),
        0.535 * (1 - cos(hand)),
        0.58 * sin(hand) + 0.042 * smooth(-0.41, -0.85, t),
      ),
    )
    return { q, grip, rock: arc * p }
  }
  const [x, y, z, a, incline, azimuth, roll] = profile(path, t)
  const set = smooth(-0.69, -1.09, t)
  const q = swingPlane(spec, a + wag * set, incline, azimuth, roll)
  const grip = V(x, y, z).add(contact.clone().sub(V(-0.426, 0.845, -0.131)))
  // Let the leading edge hover just above the turf behind the teed ball.
  grip.z +=
    set * 0.015 +
    0.115 * smooth(-1.025, -0.61, t) * smooth(-0.31, -0.48, t) +
    0.083 * smooth(-0.26, -0.166, t) * smooth(-0.05, -0.139, t)
  grip.y += set * (0.022 - max(0, ballY - R) * 0.81)
  return { q, grip, rock: 0 }
}
// Set the local clock derivative to the requested speed at contact, while
// preserving the setup, transition, release and settled finish times.
const virtualSpeed = (spec) => {
  const face = (t) => {
    const { grip, q } = swingClub(spec, t, 1, R, 0)
    return spec.reach.clone().applyQuaternion(q).add(grip)
  }
  return face(0.00001).distanceTo(face(-0.00001)) / 0.00002
}
for (const spec of specs) spec.raw = virtualSpeed(spec)
function sampleClock(time, rate, p) {
  const n = smooth(0.9, 0.14, p)
  // Scale phase only close to impact. A slow swing needs more time to
  // complete the same delivery, but can start from a much shorter arc.
  return time * (1 + (rate - 1) * smooth(0.3 + 0.12 * n, 0, abs(time)))
}
function playClub(spec, t, p, ballY, wag, rate) {
  if (spec.chip || spec.putt) return swingClub(spec, t, rate, ballY, wag)
  const r = swingClub(spec, t, p, ballY, wag)
  const shorten = smooth(0.945, 0.04, p)
  if (shorten > 0) {
    // The shorter stroke shares position and velocity at the strike.
    // Compress the path along its arc rather than pulling the grip inwards.
    const extent = 0.017 + 0.117 * p
    const f = t / extent
    const release = t / Math.sqrt(1 + f * f)
    const takeaway = mix(-1.1, -0.91 + 0.37 * p ** 0.76, smooth(-1.06, -0.296, t))
    const w = smooth(-0.354, -0.147, t)
    const prior = swingClub(spec, takeaway, p, ballY, wag)
    const after = swingClub(spec, release, p, ballY, wag)
    r.grip.lerp(prior.grip.lerp(after.grip, w), shorten)
    // Preserve width through the follow-through on three-quarter swings.
    const width = 4 * shorten * (1 - shorten) * smooth(0.08, 0.34, t)
    r.grip.z -= 0.146 * width
    r.grip.x += 0.048 * width
    const a = profile(path, t),
      b = profile(path, takeaway),
      d = profile(path, release)
    const [alpha, bend, yaw, twist] = a
      .slice(3)
      .map((v, j) => mix(v, mix(b[j + 3], d[j + 3], w), shorten))
    r.q = swingPlane(spec, alpha + wag * smooth(-0.69, -1.09, t), bend, yaw, twist)
  }
  return r
}
function sole(x, z, s, roll, ground) {
  const spread = s === 1 ? -5 : 19
  const rest = Q(Y, spread)
  // Toe stays fixed even as the heel comes up and turns toward the pin.
  const anchor = offset(V(x, 0, z), rest, 0.194, 0, 0)
  const q = rot(0, spread + roll * 0.72, -roll, 'YXZ')
  const pitch = Math.atan2(ground(x + 0.101, z) - ground(x - 0.081, z), 0.182)
  const bank = Math.atan2(ground(x, z - 0.062) - ground(x, z + 0.062), 0.124)
  q.premultiply(rot(clamp(bank / DEG, -18, 18), 0, clamp(pitch / DEG, -18, 18)))
  // The curved front of the outsole rolls onto its toe. Keep the lowest
  // point grounded while the ball of the foot rises.
  let low = Infinity
  for (const x of [0.132, 0.151, 0.158, 0.165, 0.172, 0.18, 0.196, 0.207]) {
    const h = 0.006 + 0.021 * smooth(0.157, 0.211, x)
    low = min(low, V(x - 0.194, h, 0).applyQuaternion(q).y)
  }
  anchor.y = ground(anchor.x, anchor.z) - low + 0.003
  const pos = offset(anchor, q, -0.194, 0, 0)
  return { q, pos, anchor, ankle: offset(pos, q, 0, 0.089, 0) }
}

// Follow-through measured from the upper spine in the local stance plane.
// Time after impact, grip offset and shaft direction. As the arms
// fold, carry the entire handle around the lead shoulder.
const wrapPath = [
  [0.05, 0.14, -0.33, -0.53, -0.1, 0, -1],
  [0.09, -0.014, -0.09, -0.607, -0.43, 0.52, -0.74],
  [0.14, -0.118, 0.091, -0.57, -0.61, 0.78, -0.17],
  [0.19, -0.189, 0.187, -0.472, -0.555, 0.78, 0.29],
  [0.25, -0.231, 0.255, -0.305, -0.31, 0.55, 0.77],
  [0.32, -0.249, 0.27, -0.141, 0.101, 0.19, 0.98],
  [0.41, -0.248, 0.247, 0.005, 0.53, -0.14, 0.83],
  [0.54, -0.239, 0.197, 0.087, 0.78, -0.409, 0.478],
  [0.72, -0.238, 0.177, 0.093, 0.823, -0.366, 0.432],
  [1.21, -0.237, 0.172, 0.083, 0.804, -0.347, 0.483],
]

export function skeleton(from, aim, time, id, power = 1, idle = 0) {
  const spec = specs[id],
    { chip, putt } = spec,
    small = chip || putt
  const turf = height(from.x, from.z),
    by = from.y - turf
  const p = clamp(power, 0.007, 1.1),
    rate = speedFor(id, p, from) / spec.raw
  const t = small ? time : sampleClock(time, rate, p)
  const ready = smooth(-0.84, -1.1, t)
  const breath = sin(idle * 1.87) * 0.0048 * ready
  const wag = sin(idle * 2.59) * 0.32 + sin(idle * 4.18) * 0.17
  const { q, grip, rock } = playClub(spec, t, p, by, wag, rate)
  if (!small) {
    grip.x -= ready * (0.035 + 0.007 * cos(idle * 2.023))
    grip.y += 0.0035 * ready * (1 + sin(3.75 * idle))
    grip.z += 0.005 * ready * sin(idle * 3.09)
  }
  const effort = smooth(1, 1.1, p)
  if (!small && effort > 0) {
    const extra = effort * smooth(-0.54, -0.295, t) * smooth(-0.13, -0.24, t)
    grip.y += 0.022 * extra
    grip.x -= 0.012 * extra
    q.multiply(Q(spec.pivot, 5 * extra))
  }
  const head = spec.reach.clone().applyQuaternion(q).add(grip)
  const shaft = spec.shaft.clone().applyQuaternion(q)
  const swing = { spec, grip, q, head, shaft, normal: spec.face.clone().applyQuaternion(q) }
  const base = putt ? -0.665 : chip ? -0.81 : -0.917 + 0.0105 * (fit(id) - 3)
  const size = putt ? 0.157 : chip ? 0.164 : 0.21 - 0.003 * (fit(id) - 3)
  const center = putt ? 0.02 : chip ? -0.042 : -0.006 - 0.007 * (fit(id) - 3)
  const drive = 0.15 + 0.85 * smooth(0, 1, p) ** 0.53
  let [pelvis, turn, dz, dx, dy, tilt, side, heel] = profile(coil, t)
  let finish = smooth(0.033, 0.436, t) * drive
  if (small) {
    const forward = chip ? smooth(-0.16, 0.31, t) * min(1, rate) : 0
    pelvis = chip ? 8 - 11 * rock + forward * 27 : 0
    turn = chip ? 3 - 32 * rock + forward * 25 : 0
    dx = 0
    dy = chip ? -0.012 : -0.018
    dz = chip ? -0.042 + 0.031 * rock : 0
    tilt = putt ? 39 : 35 - forward * 5
    side = putt ? 3 + rock : 4 - 5 * rock
    heel = 6 * forward
    finish = 0
  } else {
    pelvis *= drive
    turn *=
      drive + effort * (0.035 * smooth(-0.6, -0.32, t) * smooth(-0.1, -0.28, t) + 0.03 * finish)
    dx *= drive
    dy *= drive
    dz *= drive
    heel *= drive
    tilt = mix(30, tilt, drive) + 0.62 * (fit(id) - 3) * (1 - finish)
    side = mix(4, side, drive)
  }
  const balance = ready * (0.004 * sin(idle * 1.39) + 0.0027 * cos(idle * 2.84))
  if (!small) {
    turn += balance * 160
    dz += balance
    side += balance * 72
    tilt += balance * 41
  }
  // Work on the local plane through the ball and the centre of the stance.
  // Rotate back around the ball, so high or low feet cannot move impact.
  const terrain = (x, z) =>
    height(from.x + x * cos(aim) - z * sin(aim), from.z + x * sin(aim) + z * cos(aim)) - turf
  const span = base + 0.091
  const pitch = Math.atan(
    clamp((terrain(span, center - size) + terrain(span, center + size)) / (2 * span), -0.33, 0.33),
  )
  const cut = Q(Z, pitch / DEG)
  const ground = (x, z) => {
    const X = x * cos(pitch) + by * sin(pitch)
    const y = (terrain(X, z) - by - x * sin(pitch)) / cos(pitch) + by
    return clamp(y, -0.165, 0.165)
  }
  const pelvicQ = rot(1 + 3 * finish, pelvis, -12 + 11 * finish)
  const legs = [-1, 1].map((s) => {
    const foot = sole(base + 0.091, center + s * size, s, s > 0 ? heel : 0, ground)
    return { s, foot, hip: offset(V(base + dx, 0, center + dz), pelvicQ, 0, 0, s * 0.093) }
  })
  let maxHip = Infinity
  for (const { foot, hip } of legs) {
    const d = foot.ankle.clone().sub(hip)
    maxHip = min(maxHip, d.y + sqrt(max(0, (shin + thigh - 0.0017) ** 2 - d.x * d.x - d.z * d.z)))
  }
  let y = 0.941 + dy + (legs[0].foot.anchor.y + legs[1].foot.anchor.y) * 0.5
  y = (y + maxHip - sqrt((y - maxHip) ** 2 + 0.000025)) * 0.5
  const hips = V(base + dx, y, center + dz)
  for (const leg of legs) {
    const { hip, foot, s } = leg
    hip.y += y
    const pole = Q(Y, (s < 0 ? 12 : -2) + pelvis * (s < 0 ? 0.37 : 1.23))
    leg.knee = joint(hip, foot.ankle, thigh, shin, X.clone().applyQuaternion(pole))
  }
  const spineQ = rot(side, turn, -tilt)
  const spine = offset(hips, putt ? rot(3, 0, -tilt) : spineQ, 0.003, 0.532, 0)
  spine.y += breath
  // Head remains focused on the ball while the shoulders turn underneath it.
  // Release the neck independently, then follow the ball with the eyes.
  const rise = finish
  const look = small
    ? (putt ? 0.29 : 0.52) * smooth(0.09, 0.55, t)
    : smooth(0.042, 0.341, t) * (0.65 + 0.35 * drive)
  const neck = offset(spine, spineQ, 0, 0.067, 0)
  const gaze = rot(
    3 * look + -turn * 0.061 * (1 - look),
    look * 87 + turn * 0.088,
    -(putt ? 51 : 38) + 42 * look,
    'YXZ',
  )
  const skull = V(
    base + (putt ? 0.442 : chip ? 0.417 : 0.401),
    hips.y + (putt ? 0.559 : 0.607),
    center + 0.006,
  )
  skull.z += small ? 0 : drive * (0.037 * smooth(-1, -0.45, t) - 0.07 * smooth(-0.39, 0.04, t))
  skull.x +=
    0.014 * smooth(-0.75, -0.28, t) * smooth(-0.04, -0.18, t) + breath + (fit(id) - 3) * 0.004
  skull.lerp(neck.clone().add(V(0.035, 0.135, -0.068)), rise)
  skull.y += breath
  if (chip) skull.z -= 0.03
  // Keep the original strike and extension, then shorten the distance
  // between the grip and the chest. Turn the shaft and hands together
  // before fitting the elbows and applying the slope under the feet.
  const wrap = small ? 0 : smooth(0.05, 0.166, t) * smooth(0.23, 0.49, p)
  if (wrap > 0) {
    // Partial shots stop earlier along this arc. Match the incoming
    // velocity, then ease toward the shorter finish without reversing.
    const limit = 0.64 * p ** 2.7
    const dt = Math.max(0, t - 0.08)
    const shortened = 0.08 + dt / Math.hypot(1, dt / limit)
    const clock = mix(Math.min(t, shortened), t, smooth(0.69, 0.945, p))
    const [x, y, z, a, b, c] = profile(wrapPath, clock)
    grip.lerp(spine.clone().add(V(x, y, z)), wrap)
    const dir = shaft
      .clone()
      .lerp(V(a, b, c).normalize(), wrap)
      .normalize()
    q.premultiply(new Quaternion().setFromUnitVectors(shaft, dir))
    shaft.copy(dir)
    head.copy(spec.reach).applyQuaternion(q).add(grip)
    swing.normal.copy(spec.face).applyQuaternion(q)
  }
  // Keep the arm chain closed. Scapulae glide over the ribs to accommodate
  // a two-handed grip. The pivot and handedness of the club never change.
  const arms = [-1, 1].map((s) => {
    const hand = grip.clone().addScaledVector(shaft, 0.039 * s)
    const hang = smooth(65, 5, abs(turn))
    let shoulder = offset(
      spine,
      spineQ,
      0.021 + 0.025 * hang,
      -0.014 - s * 0.006 * hang,
      s * (0.184 - 0.012 * hang),
    )
    if (s > 0 && wrap)
      shoulder.addScaledVector(V(-0.045, 0.003, -0.046), wrap * smooth(0.166, 0.51, t))
    const d = hand.clone().sub(shoulder),
      gap = d.length()
    const reach = upper + fore
    const long =
      s < 0 ? 1 - smooth(0.029, 0.169, t) : smooth(-0.015, 0.056, t) * smooth(0.28, 0.128, t)
    const relaxed = putt ? 1 : chip ? 0.65 : smooth(-0.59, -1, t)
    const need = mix(0.59, reach - 0.002 - relaxed * 0.026, long)
    const len = mix(gap, need, putt ? 0.27 : long * 0.95)
    const cap = reach - 0.0016
    const soft = (len + cap - sqrt((len - cap) ** 2 + 0.000046)) * 0.5
    const shift = gap - soft
    const limit = shift < 0 ? 0.061 : 0.094
    shoulder.addScaledVector(d, shift / (gap * Math.pow(1 + (shift / limit) ** 6, 1 / 6)))
    if (s < 0) {
      const straighten = smooth(0.2, 0.335, t) * (1 - wrap)
      shoulder.addScaledVector(d, (-straighten * 0.039 * smooth(0.46, 0.28, gap)) / gap)
    }
    return { s, hand, shoulder }
  })
  // Project unreachable targets back onto the intersection of both reach
  // spheres. Move the entire club as a unit, never stretch either bone.
  for (let i = 0; i < 2; i++)
    for (const arm of arms) {
      const d = arm.shoulder.clone().sub(arm.hand),
        l = d.length()
      if (l > upper + fore - 0.001) {
        d.multiplyScalar((l - upper - fore + 0.001) / l)
        // Give the shoulder priority on irregular footing close to impact.
        const k = smooth(0.022, 0.125, abs(t))
        arm.shoulder.addScaledVector(d, k - 1)
        d.multiplyScalar(k)
        for (const a of arms) a.hand.add(d)
        head.add(d)
        grip.add(d)
      }
    }
  for (const arm of arms) {
    const { s, hand, shoulder } = arm
    const back = smooth(4, 78, -turn),
      through = smooth(3, 95, turn)
    const pole = V(-0.89, -0.27, s * 0.54)
    if (s === 1) pole.lerp(V(-0.38, -1, 0.065), back).lerp(V(-0.31, -1, -0.62), through)
    else pole.lerp(V(-0.06, -0.94, -0.23), back).lerp(V(-0.27, -1, -0.23), through)
    if (wrap) {
      const settle = smooth(0.205, 0.59, t)
      const exit =
        s < 0
          ? V(-0.59, -0.58, -0.99).lerp(V(-0.66, -1.15, -0.54), settle)
          : V(0.41, -0.46, -1.25).lerp(V(0.39, -0.24, -1.13), settle)
      pole.lerp(exit, wrap)
    }
    arm.elbow = joint(shoulder, hand, upper, fore, pole)
  }
  if (abs(pitch) > 1e-9) {
    const aboutBall = (v) => {
      v.y -= by
      v.applyQuaternion(cut)
      v.y += by
    }
    for (let v of [skull, neck, spine, hips, head, grip]) aboutBall(v)
    for (let a of arms) for (let v of [a.shoulder, a.elbow, a.hand]) aboutBall(v)
    for (let l of legs) {
      for (let v of [l.hip, l.knee, l.foot.pos, l.foot.anchor, l.foot.ankle]) aboutBall(v)
      l.foot.q.premultiply(cut)
    }
    for (let r of [gaze, spineQ, pelvicQ, q]) r.premultiply(cut)
    shaft.applyQuaternion(cut)
    swing.normal.applyQuaternion(cut)
  }
  bindClub(arms, swing, t, p)
  return {
    cut,
    legs,
    arms,
    skull,
    gaze,
    neck,
    spine,
    spineQ,
    hips,
    pelvicQ,
    swing,
    pelvis,
    turn,
    heel,
    t,
  }
}
