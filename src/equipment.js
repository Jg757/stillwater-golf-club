import { T, V } from './render.js'
import { TAU, smooth, clamp, mix } from './course.js'
import { DEG } from './physics.js'
import {
  cream,
  white,
  ink,
  sole,
  dark,
  metal,
  node,
  bake,
  block,
  pipe,
  line,
  patch,
  bell,
  widths,
  loft,
  place,
} from './tailor.js'
const { cos, sin, abs } = Math
const pewter = [0x96a2a1, 0],
  alloy = [0x677078, 4],
  rubber = [0x3a464b, 0]
export function shoe(parent, s) {
  const g = node(parent)
  const pattern = [
    [-0.091, 0.002, 0.065],
    [-0.085, 0.027, 0.107],
    [-0.067, 0.044, 0.122],
    [-0.042, 0.05, 0.123],
    [0, 0.051, 0.121],
    [0.044, 0.05, 0.128],
    [0.064, 0.052, 0.118],
    [0.115, 0.06, 0.085],
    [0.148, 0.059, 0.08],
    [0.175, 0.051, 0.074],
    [0.196, 0.033, 0.066],
    [0.207, 0.001, 0.045],
  ]
  // Cross sections along the last, including the waist, toe box and heel.
  function outline(x) {
    const [w, h] = widths(pattern, x)
    const z = -s * 0.011 * smooth(0.09, 0.195, x)
    const y = 0.006 + 0.011 * bell(x, 0.056, 0.04) + 0.021 * smooth(0.157, 0.211, x)
    return { w, h, z, y }
  }
  const skinOf = (u, v, scale = 1) => {
    const x = mix(-0.091, 0.207, v),
      { w, h, z, y } = outline(x)
    const a = u * TAU
    const k = cos(a),
      b = sin(a)
    return V(
      x,
      y + 0.024 + (h - y - 0.024) * Math.sign(k) * abs(k) ** 0.65,
      z + w * scale * Math.sign(b) * abs(b) ** 0.87 * (1 - 0.19 * k),
    )
  }
  patch(
    g,
    white,
    28,
    40,
  )((u, v) => {
    const p = skinOf(u, v)
    p.y = Math.max(p.y, outline(p.x).y + 0.018)
    return p
  })
  for (const [color, h0, h1, w] of [
    [rubber, 0, 0.009, 1.01],
    [cream, 0.008, 0.026, 1.022],
    [pewter, 0.024, 0.027, 1.019],
  ]) {
    patch(
      g,
      color,
      66,
      4,
    )((u, v) => {
      const a = u * TAU,
        x = 0.058 + 0.149 * cos(a),
        { y, z, w: span } = outline(x)
      const k = v === 0 ? 0.968 : v === 1 ? 0.998 : 1
      return V(
        x,
        y + mix(h0, h1, v),
        z + Math.sign(sin(a)) * span * w * k * clamp(abs(sin(a)) * 24),
      )
    })
  }
  patch(
    g,
    sole,
    24,
    1,
    false,
  )((u, v) => {
    const x = mix(-0.091, 0.207, u),
      { y, z, w } = outline(x)
    return V(x, y, z + w * (2 * v - 1))
  })
  for (let sign of [-1, 1]) {
    for (let x of [-0.056, -0.012, 0.094, 0.135, 0.173]) {
      const { y, z, w } = outline(x)
      const start = V(x, y, z + sign * w * 0.6)
      line(g, pewter, start, start.clone().add(V(0, -0.006, 0)), 0.012, 0.009)
    }
    const seam = (x, h, d = 0.001) => {
      let { y, z, w, h: t } = outline(x)
      return V(x, mix(y + 0.026, t, h), z + sign * (w * (1 - 0.2 * h - 0.3 * h * h) + d))
    }
    pipe(
      g,
      ink,
      [
        seam(-0.079, 0.3),
        seam(-0.05, 0.23),
        seam(0.004, 0.31),
        seam(0.038, 0.5),
        seam(0.058, 0.64),
      ],
      0.004,
    )
    pipe(
      g,
      pewter,
      [seam(-0.063, 0.4), seam(-0.03, 0.32), seam(0.017, 0.43), seam(0.054, 0.67)],
      0.0013,
    )
    pipe(
      g,
      pewter,
      [seam(0.025, 0.04), seam(0.064, 0.62), seam(0.111, 0.76), seam(0.094, 0.04)],
      0.0011,
    )
    pipe(g, cream, [seam(0.104, 0.06), seam(0.134, 0.17), seam(0.182, 0.25)], 0.0015)
  }
  for (let i = 0; i < 6; i++) {
    let x = 0.038 + i * 0.013,
      y = outline(x).h
    pipe(
      g,
      cream,
      [
        [x, y - 0.01, -0.027],
        [x + 0.002, y + 0.002, 0],
        [x + 0.007, y - 0.012, 0.025],
      ],
      0.0024,
    )
    pipe(
      g,
      white,
      [
        [x + 0.007, y - 0.011, -0.027],
        [x + 0.002, y + 0.003, 0],
        [x, y - 0.009, 0.025],
      ],
      0.002,
    )
  }
  loft(g, cream, [
    [0.075, 0.052, 0.042],
    [0.105, 0.049, 0.045],
    [0.117, 0.043, 0.04],
  ])
  return bake(g)
}
function buildClub(parent, spec) {
  const g = node(parent)
  const { shaft, grip, hosel, putt, loft } = spec
  const ray = (d) => shaft.clone().multiplyScalar(d)
  const end = hosel.clone().sub(grip)
  line(g, dark, ray(-0.125), ray(0.137), 0.014, 0.011)
  for (let d of [-0.118, -0.112, 0.128]) line(g, cream, ray(d), ray(d + 0.0024), 0.0142, 0.0142)
  line(g, spec.id >= 10 ? alloy : metal, ray(0.137), end, 0.008, 0.0046)
  line(g, alloy, end.clone().sub(ray(0.085)), end, 0.0068, 0.008)
  line(g, dark, end.clone().sub(ray(0.098)), end.clone().sub(ray(0.081)), 0.007)
  const blade = node(g, ...grip.clone().negate().toArray())
  if (putt) {
    block(blade, alloy, 0.001, -0.003, 0.023, 0.108, 0.023, 0.044)
    block(blade, metal, 0, -0.002, 0.002, 0.11, 0.027, 0.006)
    block(blade, dark, 0, -0.003, 0.024, 0.085, 0.025, 0.034)
    block(blade, white, 0, 0.01, 0.026, 0.003, 0.001, 0.033)
  } else if (spec.id >= 10) {
    const crown = node(blade)
    crown.rotation.x = loft * DEG
    const size = [1, 0.901, 0.82][spec.id - 10]
    crown.scale.set(size, size, size)
    // A shallow rolled face, pear-shaped crown and recessed metal sole.
    const profiles = [
      [0, 0, 0],
      [0.0004, 0.048, 0.024],
      [0.006, 0.055, 0.028],
      [0.023, 0.059, 0.03],
      [0.054, 0.054, 0.026],
      [0.082, 0.04, 0.016],
      [0.099, 0.02, 0.008],
      [0.104, 0, 0],
    ]
    function shell(u, v) {
      const t = TAU * u,
        k = v * 7,
        i = Math.min(6, k | 0),
        frac = k - i
      const [z, w, h] = profiles[i].map((q, j) => mix(q, profiles[i + 1][j], frac))
      const coord = (a) => Math.sign(a) * Math.pow(abs(a), 0.81)
      return V(coord(cos(t)) * w + 0.007 * v, coord(sin(t)) * h + 0.0035 - 0.006 * v, z)
    }
    patch(crown, [0x1b2c37, 4], 52, 35)(shell)
    patch(crown, alloy, 52, 5)((u, v) => shell(u, 0.149 * v).add(V(0, 0, -0.0008)))
    for (let j = -3; j <= 3; j++)
      block(crown, pewter, 0, 0.004 + j * 0.005, -0.0009, 0.079 - 0.006 * abs(j), 0.00055, 0.0003)
    pipe(
      crown,
      pewter,
      [0.25, 0.35, 0.45, 0.55, 0.65, 0.75].map((t) => shell(t * 0.19 + 0.155, 0.325)),
      0.0011,
    )
    block(crown, cream, 0.002, 0.032, 0.021, 0.002, 0.002, 0.012)
  } else {
    const plate = node(blade)
    plate.rotation.x = loft * DEG
    // Trapezoid clubface with rounded toe, scored grooves and a weighted sole.
    const corners = [
      [-0.041, -0.016],
      [-0.012, -0.018],
      [0.043, -0.017],
      [0.052, -0.011],
      [0.052, 0.026],
      [0.044, 0.032],
      [0.031, 0.033],
      [-0.036, 0.012],
    ]
    const outline = new T.SplineCurve(corners.concat([corners[0]]).map((a) => new T.Vector2(...a)))
    patch(
      plate,
      metal,
      52,
      5,
    )((u, v) => {
      const p = outline.getPointAt(u),
        k = [0, 1, 1, 0.98, 0.91, 0][Math.round(v * 5)]
      return V(p.x * k, p.y * k, v < 0.21 ? 0 : 0.007 + 0.009 * smooth(0.012, -0.015, p.y))
    })
    for (let j = -4; j <= 5; j++) {
      const y = 0.0035 * j
      block(plate, alloy, 0.006, y, -0.0002, 0.071, 0.00075, 0.0005)
    }
    block(plate, alloy, 0.009, 0.0004, 0.013, 0.066, 0.015, 0.004)
    block(plate, metal, 0.01, -0.011, 0.016, 0.074, 0.007, 0.004)
  }
  return bake(g)
}
export function equipment(parent) {
  const clubs = new Map()
  let active = null
  return (swing) => {
    const id = swing.spec.id
    if (!clubs.has(id)) clubs.set(id, buildClub(parent, swing.spec))
    if (active) active.visible = false
    active = clubs.get(id)
    active.visible = true
    place(active, swing.grip, swing.q)
  }
}
