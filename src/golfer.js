// The pose solver owns every joint. All soft surfaces are lofted along the
// resulting limbs, with continuous geometry through the elbows and knees.
import { T, V, dynamic } from './render.js'
import { TAU, height, clamp, smooth, mix } from './course.js'
import { rot } from './swing.js'
import { playerPose } from './backswing.js'
import {
  shadePlayer,
  at,
  bake,
  ball,
  bell,
  block,
  cream,
  crest,
  gold,
  ink,
  leather,
  loft,
  metal,
  node,
  pants,
  patch,
  place,
  polo,
  rim,
  skin,
  thread,
  widths,
} from './tailor.js'
import { headLift, forearmLength, wristRadius } from './hand-frame.js'
import { hands } from './hands.js'
import { portrait } from './portrait.js'
import { shoe, equipment } from './equipment.js'
const { sin, cos, abs, PI } = Math
const X = V(1, 0, 0),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1)
const lerp = (a, b, t) => a.clone().lerp(b, t)
const dir = (a, b) => a.clone().sub(b).normalize()
const blend = (a, b, t) => a.clone().slerp(b, t)
function around(c, x, y, rx, ry, a) {
  return c
    .clone()
    .addScaledVector(x, rx * cos(a))
    .addScaledVector(y, ry * sin(a))
}
function belt(parent) {
  const g = node(parent)
  loft(g, pants, [
    [0.061, 0.134, 0.164],
    [0.098, 0.131, 0.162],
    [0.104, 0.128, 0.162],
  ])
  loft(g, leather, [
    [0.06, 0.141, 0.17],
    [0.062, 0.144, 0.173],
    [0.095, 0.141, 0.172],
    [0.098, 0.139, 0.171],
  ])
  block(g, metal, 0.144, 0.079, 0, 0.008, 0.032, 0.052)
  block(g, leather, 0.149, 0.079, 0, 0.004, 0.024, 0.044)
  block(g, metal, 0.151, 0.079, 0.008, 0.003, 0.004, 0.033)
  for (const a of [0.46, 1.49, 2.65, 3.1, 3.72, 4.81, 5.83]) {
    let m = block(g, pants, 0.145 * cos(a), 0.08, 0.174 * sin(a), 0.009, 0.047, 0.013)
    m.rotation.y = -a
    m.rotation.z = 0.09 * cos(a)
  }
  return bake(g)
}
const taper = [
  [0, 0.069, 0.061],
  [0.017, 0.069, 0.061],
  [0.049, 0.07, 0.06],
  [0.107, 0.065, 0.059],
  [0.24, 0.068, 0.062],
  [0.38, 0.072, 0.063],
  [0.48, 0.075, 0.068],
  [0.55, 0.08, 0.07],
  [0.63, 0.091, 0.077],
  [0.76, 0.106, 0.085],
  [0.83, 0.115, 0.091],
  [1, 0.122, 0.092],
]
function leg(parent, s) {
  const boot = shoe(parent, s)
  const sock = patch(parent, cream, 24, 6)
  const n = 44,
    m = 66
  const panel = patch(
    parent,
    pants,
    n,
    m,
    false,
    (u, v) => {
      const f = 0.17 * bell(v, 0.01, 0.017) + 0.28 * bell(v, 0.955, 0.021)
      return 1 - f - 0.27 * bell(v, 0.837, 0.12) * smooth(0.23, 0, Math.min(u, 1 - u))
    },
    (u, v) => [u * 0.66, v],
  )
  panel.fit(s < 0 ? 'leftTrouser' : 'rightTrouser')
  const crease = patch(parent, [0x2e3641, 3], 1, 34, false)
  const pocket = patch(parent, [0x222c35, 3], 16, 2, false)
  const welt = patch(parent, thread, 19, 2, false)
  const hem = patch(parent, thread, 40, 1, false)
  // The cut of each panel is fixed. Only the amplitude of the knee folds
  // changes from pose to pose, so sample the fabric pattern once.
  function pattern(u, v) {
    const a = (u * 2 - 0.5) * PI
    const seam = bell(u, 0.5, 0.017) * 0.0016
    const waves =
      0.68 * sin(v * 112 + 3 * cos(2 * a - 0.2) + s) +
      0.58 * cos(v * 82 + 3 * sin(3 * a)) +
      0.32 * sin(v * 164 - 2 * a)
    const ridge =
      0.0022 * sin(5 * a + v * 6 + s) +
      0.0013 * cos(9 * a - v * 13) +
      0.002 * bell(abs(cos(a)), 1, 0.03)
    const lap = 0.0037 * bell(v, 0.137, 0.09) * sin(68 * v + 4.4 * sin(a))
    const tuck = 0.003 * bell(v, 0.73, 0.069) * sin(54 * v + 3.3 * sin(a))
    return {
      seam,
      ridge,
      waves,
      lap,
      tuck,
      ankle: 0.0044 * bell(v, 0.094, 0.073),
      knee: bell(v, 0.463, 0.075),
    }
  }
  const clothRows = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => pattern(j / n, i / m)),
  )
  return ({ legs, hips, pelvicQ, pelvis }) => {
    const { foot, hip, knee } = legs[s < 0 ? 0 : 1],
      { pos, q, ankle } = foot
    place(boot, pos, q)
    const sockFrame = new T.Quaternion().setFromUnitVectors(Y, dir(knee, ankle))
    sock((u, v) =>
      at(
        lerp(ankle, knee, -0.056 + 0.241 * v),
        sockFrame,
        0.043 * cos(u * TAU),
        0,
        0.043 * sin(u * TAU),
      ),
    )
    const d1 = dir(knee, ankle),
      d2 = dir(hip, knee)
    const k = clamp((1 - d1.dot(d2)) * 7)
    const lower = rot(0, (s < 0 ? 14 : -6) + pelvis * (s < 0 ? 0.31 : 0.65), 0)
    const rings = []
    // A split pattern is open along the inseam above the crotch. At the
    // waist the two panels share exactly the same centre front and back.
    for (let i = 0; i <= m; i++) {
      const v = i / m,
        f = v * 0.984
      const top = smooth(0.792, 0.961, v)
      const t = Math.min(1, f / 0.894),
        h = smooth(0.39, 0.51, v)
      let center = lerp(lerp(ankle, knee, t * 2), lerp(knee, hip, 2 * t - 1), h)
      center.addScaledVector(d1, 0.013 * (1 - smooth(0.01, 0.2, v)))
      const up = lerp(d1, d2, h).normalize()
      const z = Z.clone().applyQuaternion(blend(lower, pelvicQ, smooth(0.48, 0.93, v)))
      const x = up.clone().cross(z).normalize()
      z.crossVectors(x, up).multiplyScalar(s)
      const [rx, rz] = widths(taper, v)
      rings.push({ center, x, z, rx, rz, top, k })
    }
    function cut(u, v, extra = 0, item = pattern(u, v)) {
      const index = Math.round(clamp(v) * m)
      const { center, x, z, rx, rz, top, k } = rings[index]
      const a = (u * 2 - 0.5) * PI,
        d = u * PI
      const { seam, ridge, waves, lap, tuck, ankle: heel, knee: bend } = item
      const folds = (heel + (0.002 + 0.004 * k) * bend) * waves
      const add = extra + seam + ridge + folds + lap + tuck
      const p = around(center, x, z, rx + add, rz + add, a)
      if (v > 0.792) {
        const y = mix(-0.137, 0.098, (v - 0.792) / 0.208)
        const w = 0.161 + 0.026 * bell(v, 0.892, 0.056)
        const r = 0.129 + 0.012 * bell(v, 0.89, 0.061)
        let seat = at(
          hips,
          pelvicQ,
          -0.007 * smooth(1, 0.913, v) + (r + extra) * cos(d),
          y,
          (w + extra) * s * sin(d),
        )
        p.lerp(seat, top)
        // Close the crotch at its two shared centre seams.
        if (u === 0 || u === 1) {
          const seam = at(hips, pelvicQ, (r + extra) * cos(d) * smooth(0.79, 0.913, v), y, 0)
          p.lerp(seam, smooth(0.786, 0.825, v))
        }
      }
      return p
    }
    panel((u, v, i, j) => cut(u, v, 0, clothRows[i][j]))
    // Average the normals on the lower, closed part of the inseam.
    const norm = panel.obj.geometry.attributes.normal
    for (let i = 0; i < m * 0.79; i++) {
      const a = i * (n + 1),
        b = a + n
      const N = V().fromBufferAttribute(norm, a).add(V().fromBufferAttribute(norm, b)).normalize()
      norm.setXYZ(a, N.x, N.y, N.z)
      norm.setXYZ(b, N.x, N.y, N.z)
    }
    crease((u, v) => cut(0.498 + 0.004 * u, 0.019 + v * 0.746, 0.001))
    pocket((u, v) => cut(0.47 - u * 0.077, 0.794 + 0.145 * u + 0.009 * v, 0.002))
    welt((u, v) => cut(0.652 + 0.266 * u, 0.906 + 0.009 * v, 0.0019))
    hem((u, v) => cut(u, 0.013 + 0.007 * v, 0.0006))
  }
}
function collar(parent) {
  const g = node(parent)
  loft(
    g,
    [0x112938, 3],
    [
      [0.034, 0.111, 0.123, 0.008],
      [0.053, 0.101, 0.109, 0.01],
      [0.086, 0.081, 0.087, 0.009],
      [0.093, 0.078, 0.086, 0.009],
    ],
  )
  loft(g, rim, [
    [0.079, 0.086, 0.091, 0.009],
    [0.083, 0.085, 0.09, 0.009],
  ])
  loft(
    g,
    [0x0f2936, 3],
    [
      [0.09, 0.078, 0.086, 0.009],
      [0.093, 0.078, 0.086, 0.009],
      [0.094, 0.07, 0.076, 0.009],
      [0.084, 0.052, 0.052, 0.008],
    ],
    null,
    36,
    (u, v) => 1 - 0.36 * v,
  )
  // Keep the embroidered mark on the raised band, clear of the moving yoke.
  const mark = node(g)
  crest(mark, V(), 0.014, gold)
  place(mark, V(-0.087, 0.066, 0), rot(0, 0, -30))
  return bake(g)
}
const bodyCut = [
  [0.058, 0.125, 0.16],
  [0.097, 0.129, 0.161],
  [0.111, 0.138, 0.17],
  [0.129, 0.14, 0.17],
  [0.151, 0.132, 0.166],
  [0.178, 0.134, 0.17],
  [0.24, 0.136, 0.17],
  [0.31, 0.137, 0.181],
  [0.363, 0.142, 0.194],
  [0.427, 0.15, 0.21],
  [0.469, 0.147, 0.218],
  [0.504, 0.137, 0.221],
  [0.532, 0.119, 0.219],
  [0.551, 0.11, 0.205],
  [0.568, 0.097, 0.175],
  [0.581, 0.086, 0.146],
  [0.594, 0.078, 0.104],
  [0.602, 0.072, 0.069],
]
function shirt(parent, head) {
  const col = collar(parent)
  const logo = node(parent)
  crest(logo, V(), 0.024, cream)
  bake(logo)
  const buttons = [0, 1, 2].map(() => ball(parent, cream, 0, 0, 0, 0.004, 0.004, 0.004))
  const chest = patch(
    parent,
    polo,
    64,
    60,
    true,
    (u, v) => {
      const t = (v - 0.058) / 0.544
      return (
        1 -
        0.17 * bell(t, 0.033, 0.063) -
        0.2 * bell(t, 0.993, 0.066) -
        0.16 * bell(t, 0.659, 0.118) * bell(abs(sin((u * TAU) / 1.05)), 1, 0.1)
      )
    },
    (u, v) => [u * 1.05, 0.058 + 0.544 * v],
  )
  chest.fit('polo')
  const throat = patch(parent, [skin[0], 0.84], 34, 16, true, (u, v) => 0.79 + 0.19 * sin(v * PI))
  throat.fit('neck')
  const placket = patch(parent, [0x0f2d3b, 3], 4, 10, false)
  const yoke = patch(parent, rim, 34, 1, false)
  const flaps = [-1, 1].map(() => patch(parent, [0x205169, 3], 14, 12, false))
  const lapels = [-1, 1].map(() => patch(parent, [0xadcacc, 3], 14, 1, false))
  return ({ spine, spineQ, skull, gaze, hips, pelvicQ, arms, turn }) => {
    place(col, spine, spineQ)
    const t0 = at(spine, spineQ, 0, 0.038, 0)
    const t1 = at(skull, gaze, -0.034, -0.021, 0)
    head.fitNeck(t0, t1)
    // Seat the base inside the collar. Let the neck bend above its rim
    // when the head turns to follow the ball through the finish.
    const vertical = Y.clone().applyQuaternion(spineQ)
    const neckVector = t1.clone().sub(t0)
    const rise = neckVector.dot(vertical)
    const bend = neckVector.addScaledVector(vertical, -rise)
    const rows = []
    for (let j = 0; j <= 16; j++) {
      const v = j / 16
      const travel = v * (0.26 + 0.74 * v)
      const center = t0
        .clone()
        .addScaledVector(vertical, v * rise)
        .addScaledVector(bend, travel)
      const tilt = smooth(0.46, 0.92, v) * 0.68
      const axis = vertical.clone().multiplyScalar(rise).addScaledVector(bend, tilt).normalize()
      const frame = new T.Quaternion().setFromUnitVectors(vertical, axis).multiply(spineQ)
      rows.push({ center, frame })
    }
    throat((u, v, i) => {
      const { center, frame } = rows[i]
      const width =
        0.054 +
        0.018 * bell(v, 0.01, 0.27) +
        0.007 * bell(v, 0.49, 0.23) -
        0.011 * smooth(0.65, 0.98, v) +
        0.0016 * sin(4 * u * TAU + v)
      return at(center, frame, width * cos(TAU * u), 0, width * 0.94 * sin(TAU * u))
    })
    // Only the fabric near the armholes follows the sleeve. Keep the
    // neck opening and placket on the chest through the turn.
    const shoulderDeltas = arms.map(({ seam, s }) =>
      seam.clone().sub(at(spine, spineQ, 0.054, -0.004, s * 0.172)),
    )
    const sections = []
    for (let i = 0; i <= 60; i++) {
      const t = i / 60,
        y = 0.058 + 0.544 * t
      const q = blend(pelvicQ, spineQ, smooth(0.095, 0.495, y))
      const p = lerp(
        at(hips, pelvicQ, 0, y, 0),
        at(spine, spineQ, 0, y - 0.532, 0),
        smooth(0.083, 0.421, y),
      )
      const [r, w] = widths(bodyCut, y)
      sections.push({
        q,
        p,
        r,
        w,
        y,
        waist: bell(y, 0.177, 0.073),
        drag: 0.004 * bell(y, 0.265, 0.137),
        tuck: 0.0027 * bell(y, 0.143, 0.049),
        seam: 0.39 * bell(y, 0.5, 0.083),
        underarm: 0.006 * bell(y, 0.49, 0.072),
        front: 0.014 * bell(y, 0.51, 0.107),
        back:
          (-0.009 * bell(y, 0.426, 0.121) + 0.008 * bell(y, 0.202, 0.081)) *
            smooth(0.079, 0.16, y) +
          0.008 * smooth(0.27, 0.48, y),
        shoulder: 0.0034 * bell(y, 0.45, 0.078),
      })
    }
    const cut = (u, v, extra = 0) => {
      let a = u * TAU,
        dx = cos(a),
        dz = sin(a)
      const row = sections[Math.round(v * 60)]
      const { q, p, r, w, y, waist } = row
      const twist = turn * 0.012
      const folds =
        waist *
        (0.0035 * sin(9 * a + 12 * y) +
          0.0042 * sin(59 * y + 2.6 * dx + sin(3 * a) + twist) +
          0.0028 * cos(y * 127 + 3.6 * dz + twist))
      const ribs = 0.002 * sin(8 * a + 8 * y + twist) + 0.0016 * sin(13 * a - 7 * y)
      const shoulder = row.shoulder * sin(44 * y - 5 * dz + 2 * dx + twist)
      const diagonal = sin(45 * y + 6 * dz * twist + dx)
      const drag = row.drag * Math.pow(Math.max(0, diagonal), 4)
      const lap = row.tuck * sin(141 * y + 3.1 * sin(3 * a) + twist)
      const b = folds + ribs + shoulder + extra + drag + lap - row.underarm * dz ** 4
      const px = (r + b) * dx + row.front * dz * dz + row.back
      const form = at(p, q, px, 0.003 * waist * sin(a * 4 + twist), (w + b) * dz)
      return form.addScaledVector(
        shoulderDeltas[dz < 0 ? 0 : 1],
        smooth(0.44, 0.98, abs(dz)) * row.seam,
      )
    }
    chest((u, v) => cut(u, v))
    placket((u, v) => cut((u - 0.5) * 0.019, 0.635 + 0.304 * v, 0.003))
    buttons.forEach((b, i) => b.position.copy(cut(0, 0.669 + 0.065 * i, 0.006)))
    place(logo, cut(-0.054, 0.739, 0.004), spineQ.clone().multiply(rot(0, 20, 0)))
    yoke((u, v) => cut(0.321 + 0.358 * u, 0.816 + 0.004 * v, 0.001))
    for (let j = 0; j < 2; j++) {
      const s = 2 * j - 1
      function leaf(u, v) {
        const a = mix(0.14, 1.36, u)
        const start = at(spine, spineQ, 0.009 + 0.083 * cos(a), 0.09, s * 0.089 * sin(a))
        // Fold each side into a point, following the curvature of the chest.
        const end = lerp(cut(s * 0.035, 0.89, 0.012), cut(s * 0.12, 0.959, 0.007), u)
        end.addScaledVector(X.clone().applyQuaternion(spineQ), 0.015 * sin(PI * u))
        const p = lerp(start, end, v)
        const lift = 0.006 * Math.sin(Math.PI * v)
        return at(p, spineQ, lift * cos(a), lift, s * lift * sin(a))
      }
      flaps[j](leaf)
      lapels[j]((u, v) =>
        leaf(u, 0.983 + v * 0.017).addScaledVector(X.clone().applyQuaternion(spineQ), 0.0008),
      )
    }
  }
}
const armWidths = [
  [0, 0.056, 0.055],
  [0.22, 0.059, 0.062],
  [0.34, 0.055, 0.054],
  [0.42, 0.044, 0.044],
  [0.478, 0.038, 0.039],
  [0.502, 0.04, 0.038],
  [0.553, 0.045, 0.043],
  [0.61, 0.046, 0.042],
  [0.72, 0.037, 0.035],
  [0.81, 0.034, 0.032],
  [0.88, 0.029, 0.028],
  [0.942, 0.025, 0.0255],
  [1, 0.022, 0.023],
]
const sleeveCut = [
  [-0.076, 0.001],
  [-0.068, 0.026],
  [-0.051, 0.046],
  [-0.027, 0.064],
  [0.002, 0.071],
  [0.045, 0.072],
  [0.11, 0.068],
  [0.154, 0.065],
  [0.181, 0.066],
  [0.192, 0.067],
  [0.195, 0.043],
]
// Cut and crease the fabric once. At runtime only the ring frames and
// drape over the shoulder depend on the current pose.
function sleevePattern(t, extra) {
  const radius = widths(sleeveCut, t)[0] + extra
  const rim = Array.from({ length: 40 }, (_, j) => {
    const a = (j * TAU) / 40
    const r =
      radius +
      0.0026 * bell(t, 0.105, 0.066) * sin(9 * a + 5 * t + 1.3 * sin(2 * a + 6 * t)) +
      0.0019 * bell(t, 0.131, 0.045) * sin(3 * a - 39 * t + 1.4 * cos(a * 3)) +
      0.002 * bell(t, 0.068, 0.078) * sin(7 * a - 35 * t) +
      (0.0021 * cos(a * 7 + t * 22) + 0.002 * sin(t * 47 + a * 3) + 0.0013 * sin(t * 15 - 11 * a)) *
        smooth(-0.076, -0.01, t)
    return [r * cos(a), 0.978 * r * sin(a)]
  })
  return { t, rim, top: smooth(0.146, -0.047, t), fall: smooth(0.042, 0.168, t) }
}
const sleeveRows = Array.from({ length: 35 }, (_, j) => sleevePattern((j * 0.271) / 34 - 0.076, 0))
const edgeRows = Array.from({ length: 4 }, (_, j) => sleevePattern(0.174 + (0.018 * j) / 3, 0.0012))
const stripeRows = [sleevePattern(0.179, 0.0017), sleevePattern(0.1818, 0.0017)]

function arm(parent, s) {
  const sleeve = patch(
    parent,
    s > 0 ? [polo[0], 2.15] : polo,
    40,
    34,
    true,
    (u, v) => 0.86 + 0.14 * smooth(-0.07, 0.031, v) - 0.16 * smooth(0.178, 0.196, v),
    (u, v) => [u * 0.495, v * 0.271 - 0.076],
  )
  sleeve.fit(s < 0 ? 'leftSleeve' : 'rightSleeve')
  const edging = patch(parent, [0x0f2d3b, 3], 40, 3)
  const trim = patch(parent, [0xadcacc, 3], 40, 1)
  const skinPatch = patch(
    parent,
    [skin[0], s > 0 ? 0.94 : 1.04],
    44,
    53,
    true,
    (u, v) =>
      0.99 -
      0.24 * smooth(0.36, 0.284, v) -
      (s < 0 ? 0.045 : 0.075 * Math.max(0, -cos(u * TAU * 4)) ** 2) *
        bell(v, s < 0 ? 0.49 : 0.528, 0.031) +
      0.01 * smooth(0.75, 0.9, v),
    (u, v) => [u * 0.25, v * 0.72 + 0.28],
  )
  skinPatch.fit(s < 0 ? 'leadArm' : 'trailArm')
  const glove = s < 0 ? patch(parent, cream, 30, 10) : null
  const elastic = s < 0 ? patch(parent, ink, 30, 2) : null
  return ({ arms, spine, spineQ, swing, t: time }) => {
    const index = s < 0 ? 0 : 1
    const { shoulder, elbow, wrist: hand, seam: seat, raised } = arms[index]
    const down = dir(elbow, shoulder),
      low = dir(hand, elbow)
    const cross = arms[index].hinge.clone().projectOnPlane(down).normalize()
    const up = Y.clone().applyQuaternion(spineQ)
    const side = Z.clone().applyQuaternion(spineQ).multiplyScalar(s)
    const sleeveAxis = dir(elbow, seat)
    const sleeveCross = cross.clone().projectOnPlane(sleeveAxis).normalize()
    const sleeveFace = sleeveAxis.clone().cross(sleeveCross)
    const cuff = Y.clone().negate().lerp(sleeveAxis, 0.43).normalize()
    const hemQ = new T.Quaternion().setFromUnitVectors(sleeveAxis, cuff)
    const hemFace = sleeveFace.clone().applyQuaternion(hemQ)
    const hemSide = sleeveCross.clone().applyQuaternion(hemQ)
    const upper = seat.distanceTo(elbow)
    const sleeveLength = clamp(upper / 0.281, 0.89, 1.07)
    const hang = smooth(0.52, 0.93, -sleeveAxis.y)
    const centre = V(),
      axisA = V(),
      axisB = V(),
      point = V()
    const slopeAxis = up.clone().addScaledVector(side, 0.33)
    const baseline = spine.dot(slopeAxis) + 0.033 + 0.33 * 0.15
    function drape(surface, rows) {
      surface((u, v, i, j) => {
        const { t, rim, top, fall } = rows[i]
        if (j === 0) {
          centre
            .copy(seat)
            .addScaledVector(sleeveAxis, t * sleeveLength)
            .addScaledVector(side, -0.005 * top * top)
          axisA.lerpVectors(sleeveFace, hemFace, fall * hang)
          axisB.lerpVectors(sleeveCross, hemSide, fall * hang)
        }
        point.copy(centre).addScaledVector(axisA, rim[j][0]).addScaledVector(axisB, rim[j][1])
        // Round the transition from the collar into the outside of the arm.
        const excess = point.dot(slopeAxis) - baseline
        const slope = (excess + Math.sqrt(excess * excess + 0.00072)) * 0.5
        return point.addScaledVector(up, -0.57 * slope * top * (1 - raised * 0.6))
      })
    }
    drape(sleeve, sleeveRows)
    drape(edging, edgeRows)
    drape(trim, stripeRows)
    // Sweep the skin around the elbow on a tangent arc. The centreline
    // must curve more gently than the inner radius of the arm or the
    // inside rings double back in a tight fold.
    const bend = sleeveAxis.angleTo(low)
    const pivot = sleeveAxis.clone().cross(low).normalize()
    const radius = glove ? 0.053 : 0.063
    const reach = radius * Math.tan(bend / 2)
    const inward = pivot.clone().cross(sleeveAxis)
    const joint = elbow.clone().addScaledVector(sleeveAxis, -reach)
    const turn = new T.Quaternion()
    function elbowCentre(t) {
      const distance = (2 * t - 1) * (t < 0.5 ? upper : forearmLength)
      const angle = bend * clamp(0.5 + distance / Math.max(1e-6, 2 * reach))
      turn.setFromAxisAngle(pivot, angle)
      if (distance <= -reach) return elbow.clone().addScaledVector(sleeveAxis, distance)
      if (distance >= reach) return elbow.clone().addScaledVector(low, distance)
      return joint
        .clone()
        .addScaledVector(sleeveAxis, radius * sin(angle))
        .addScaledVector(inward, radius * (1 - cos(angle)))
    }
    const folded =
      glove && !swing.spec.chip && !swing.spec.putt
        ? smooth(0.55, 1.25, bend) * smooth(0.05, 0.1, time)
        : 0
    // All vertices in a ring share the same axis, centre and taper.
    // Evaluate the elbow and wrist frame once per row.
    let lastV = -1,
      x,
      y,
      k,
      attenuation
    const armPath = (u, v, add = 0) => {
      if (v !== lastV) {
        lastV = v
        const f = smooth(0.416, 0.57, v)
        const axis = lerp(sleeveAxis, low, f).normalize()
        axisB.copy(cross).projectOnPlane(axis).normalize()
        axisA.crossVectors(axis, axisB)
        centre
          .copy(seat)
          .lerp(elbow, v * 2)
          .lerp(lerp(elbow, hand, v * 2 - 1), f)
        centre.addScaledVector(axisA, -0.003 * bell(v, 0.54, 0.076))
        if (folded && v < 0.86) {
          const blend = folded * smooth(0.86, 0.76, v)
          centre.lerp(elbowCentre(v), blend)
          axisA.lerp(sleeveFace.clone().applyQuaternion(turn), blend).normalize()
          axisB.lerp(sleeveCross.clone().applyQuaternion(turn), blend).normalize()
        }
        centre.addScaledVector(low, smooth(0.81, 0.986, v) * 0.012)
        const radii = widths(armWidths, v)
        x = radii[0]
        y = radii[1]
        k = 1 - smooth(0.981, 1.025, v)
        attenuation = 1 - 0.82 * smooth(0.86, 0.98, v)
      }
      const a = TAU * u
      const r = add + 0.0021 * sin(3 * a + v * 5) + 0.0013 * bell(v, 0.83, 0.11) * cos(5 * a)
      const tendon =
        0.0018 * bell(v, 0.661, 0.174) * cos(4 * a + v * 3) +
        0.003 * bell(v, 0.361, 0.092) * sin(2 * a) +
        0.0013 * bell(v, 0.838, 0.081) * sin(6 * a + v * 2)
      const olecranon = folded * 0.019 * bell(v, 0.5, 0.078) * Math.max(0, cos(a)) ** 2
      const tissue = (r + tendon) * attenuation + olecranon
      return point
        .copy(centre)
        .addScaledVector(axisA, (x + tissue) * k * cos(a))
        .addScaledVector(axisB, (y + tissue) * k * sin(a))
    }
    if (glove) skinPatch((u, v) => armPath(u, 0.28 + 0.745 * v))
    else {
      // End slightly inside the wrist patch, where the two surfaces share
      // a centreline, taper and skin finish.
      const rings = []
      for (let j = 0; j <= 53; j++) {
        const t = 0.28 + ((0.72 - 0.047 / (2 * forearmLength)) * j) / 53
        const pt = elbowCentre(t)
        const N = sleeveCross.clone().applyQuaternion(turn)
        const A = sleeveFace.clone().applyQuaternion(turn)
        const d = 2 * forearmLength * (1 - t)
        const rx = wristRadius(d)
        const belly = bell(t, 0.61, 0.096)
        const fade = 1 - smooth(0.74, 0.884, t)
        const y = [0.042 + 0.013 * bell(t, 0.303, 0.089), 0.042 + 0.012 * bell(t, 0.314, 0.09)]
        const a = mix(y[0], rx + 0.0035 * belly, smooth(0.46, 0.61, t))
        const b = mix(y[1], rx + 0.0026 * belly, smooth(0.46, 0.61, t))
        const tip = (0.003 + 0.014 * smooth(0.25, 1.95, bend)) * bell(t, 0.498, 0.069)
        const crease = 0.0025 * bell(t, 0.496, 0.027)
        rings.push({ t, pt, A, N, a, b, belly, fade, tip, crease })
      }
      skinPatch((u, v, j) => {
        const { t, pt, A, N, a, b, belly, fade, tip, crease } = rings[j]
        const theta = u * TAU
        const back = cos(theta)
        const r =
          (back > 0 ? tip : -crease) * back * back +
          (0.0014 * cos(theta + 0.26) * belly +
            0.0012 * bell(t, 0.74, 0.145) * cos(2 * theta + t * 1.7) +
            0.0019 * bell(t, 0.366, 0.088) * sin(2 * theta) +
            0.00077 * bell(t, 0.5, 0.05) * cos(3 * theta - 0.2)) *
            fade
        return around(pt, A, N, a + r, b + r, theta)
      })
    }
    if (glove) {
      glove((u, v) => armPath(u, 0.926 + 0.098 * v, 0.003 + 0.002 * bell(v, 0.34, 0.17)))
      elastic((u, v) => armPath(u, 0.932 + 0.006 * v, 0.0048))
    }
  }
}
export function playerModel() {
  const root = node(dynamic)
  const head = portrait(root),
    waist = belt(root)
  const play = [leg(root, -1), leg(root, 1), shirt(root, head), arm(root, -1), arm(root, 1)]
  const club = equipment(root),
    grip = hands(root)
  function pose(from, aim, time, id, power, idle, glance = 0, selected) {
    root.position.set(from.x, height(from.x, from.z), from.z)
    root.rotation.y = -aim
    const { body, hold } = playerPose(from, aim, time, id, power, idle, selected)
    // Leave room for the jaw above the collar. Lift the brim enough to
    // see the player's downward gaze, then follow the shot at release.
    // Check the target once, keeping the hands and shoulders at address.
    body.skull.y += headLift + 0.006 * glance
    if (glance) body.gaze.premultiply(rot(0, 46 * glance, 19 * glance, 'YXZ'))
    body.gaze.multiply(rot(0, 0, (id === 9 ? 6 : 6.2) * smooth(0.34, 0.057, time)))
    body.arms = hold.arms
    place(grip.root, body.swing.grip, hold.q)
    grip.flex(hold.arms[1], hold.q)
    shadePlayer(root, body)
    place(head.root, body.skull, body.gaze)
    place(waist, body.hips, body.pelvicQ)
    for (const draw of play) draw(body)
    club(body.swing)
  }
  return { root, pose }
}
