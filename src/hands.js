import { T, V } from './render.js'
import { mix, smooth, clamp } from './course.js'
import { applyFit, skin, cream, white, ink, gold, node, bake, patch, pipe, ball } from './tailor.js'
import { wristSeat, wristRadius, wristSlope } from './hand-frame.js'
import { envelope } from './envelope.js'
const seam = [0xb2babc, 3],
  nail = [0xeaab89, 1]
const mm = (x, y, z) => V(x * 0.001, y * 0.001, z * 0.001)

function digit(g, hand, path, nailDir) {
  for (let j = 1; j < path.length; j++)
    hand.segment(path[j - 1], path[j], j === 1 ? 4.3 : j === 2 ? 2.6 : 1.45)
  if (!nailDir) return
  // Short nail following the curvature of the last joint and rounded tip.
  const last = path.at(-1),
    p = mm(...last),
    start = mm(...path.at(-2))
  const dir = p.clone().sub(start).normalize()
  const normal = V(...nailDir)
    .projectOnPlane(dir)
    .normalize()
  const side = dir.clone().cross(normal)
  const r = last[3] * 0.001
  patch(
    g,
    nail,
    12,
    8,
    false,
  )((u, v) => {
    const k = 2 * v - 1,
      t = mix(-0.85, 0.615, v)
    const a = (u - 0.5) * 1.48 * Math.sqrt(1 - 0.68 * k ** 4)
    const elev = Math.max(0, t)
    const depth = (r + 0.00032 - Math.min(0, t) * 0.0009) * Math.sqrt(1 - elev * elev)
    return p
      .clone()
      .addScaledVector(dir, t * r)
      .addScaledVector(normal, depth * Math.cos(a))
      .addScaledVector(side, depth * Math.sin(a))
  })
}
function gloveBack(g, h) {
  // Leather closure with raised binding and a round enamel fastener.
  const back = (x, y, pad) => mm(x, y, h.back(x, y) - pad)
  const tab = (u, v, pad) => {
    const w = u * 2 - 1
    return back(9 + w * (22 - 4 * (2 * v - 1) ** 6), 48 + v * 32 + 2 * w, pad)
  }
  for (const [color, pad] of [
    [seam, 0.7],
    [white, 2.6],
  ]) {
    patch(g, color, 20, 10, false)((u, v) => tab(u, v, pad))
  }
  for (let t of [0.045, 0.94])
    pipe(
      g,
      seam,
      Array.from({ length: 21 }, (_, i) => tab(i / 20, t, 2.7)),
      0.00048,
    )
  ball(g, ink, ...back(12, 64, 3.4).toArray(), 0.0094, 0.0094, 0.0026).rotation.x = -0.085
  ball(g, gold, ...back(12, 64, 5.8).toArray(), 0.005, 0.005, 0.0008)
  for (let y of [34, 39, 44]) {
    pipe(
      g,
      y === 39 ? ink : seam,
      Array.from({ length: 17 }, (_, i) => back(-14 + i * 2.62, y + 0.16 * i, 0.52)),
      y === 39 ? 0.0016 : 0.00074,
    )
  }
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const pt = back(-9 + i * 8, 16 + j * 5, 0.14)
      ball(g, [0x899899, 3], ...pt.toArray(), 0.00085, 0.00085, 0.0008)
    }
}
// Flex only the tissue between the heel of the palm and the forearm.
// Keep all finger contact points fixed in the moving frame of the grip.
const bindAxis = V(0.57, 0.41, 0.71).normalize()
function bendWrist(geo) {
  const { position, normal, fabric } = geo.attributes
  const center = wristSeat(1)
  const p = V(),
    n = V(),
    rows = []
  for (let i = 0; i < position.count; i++) {
    if (fabric.getX(i) !== 1) continue
    fabric.setX(i, 0.96)
    p.fromBufferAttribute(position, i).sub(center)
    const h = p.dot(bindAxis)
    if (h < -0.019) continue
    const r = p.clone().addScaledVector(bindAxis, -h)
    const w = smooth(-0.019, 0.041, h) * (1 - smooth(0.035, 0.056, r.length()))
    if (!w) continue
    const s = smooth(0.031, 0.043, h)
    const edge = clamp((0.069 - h) / 0.019, 0, 1.012)
    r.normalize()
    const taper = wristRadius(h)
    const tube = bindAxis
      .clone()
      .multiplyScalar(h)
      .addScaledVector(r, taper * edge)
    const N = r.clone().addScaledVector(bindAxis, -wristSlope).normalize()
    rows.push({
      i,
      p: p.clone().lerp(tube, s),
      n: n.fromBufferAttribute(normal, i).lerp(N, s).normalize().clone(),
      w,
    })
  }
  const start = 3 * rows[0].i,
    count = 3 * (rows.at(-1).i + 1) - start
  position.setUsage(T.DynamicDrawUsage)
  normal.setUsage(T.DynamicDrawUsage)
  const angle = new T.Quaternion(),
    blend = new T.Quaternion()
  return (arm, q) => {
    const dir = arm.elbow.clone().sub(arm.wrist).normalize().applyQuaternion(q.clone().invert())
    angle.setFromUnitVectors(bindAxis, dir)
    for (const row of rows) {
      const { i, w } = row
      blend.identity().slerp(angle, w)
      p.copy(row.p).applyQuaternion(blend).add(center)
      n.copy(row.n).applyQuaternion(blend)
      position.setXYZ(i, p.x, p.y, p.z)
      normal.setXYZ(i, n.x, n.y, n.z)
    }
    for (const attr of [position, normal]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(start, count)
      attr.needsUpdate = true
    }
  }
}
export function hands(parent) {
  const g = node(parent)
  for (const s of [-1, 1]) {
    const glove = s < 0,
      h = envelope(s)
    if (glove) h.pad(...wristSeat(s).multiplyScalar(1000).toArray(), 23, 26, 21)
    else {
      h.pad(...wristSeat(s).multiplyScalar(1000).toArray(), 29.7, 26.8, 25.7)
      h.pad(11, 0, 38, 31, 30, 16, 11)
      h.pad(8, -16, 32, 29.5, 32, 14, 9)
    }
    if (glove) {
      h.pad(12, 55, -23, 33, 45, 21)
      h.pad(3, 28, -23, 27, 33, 17)
      h.pad(25, 64, -8, 20, 34, 21)
      digit(g, h, [
        [31, 61, -12, 16],
        [33, 38, -3, 15],
        [28, 21, 4, 12.6],
        [23, 3, 8, 11.8],
        [21, -14, 10, 10],
      ])
    } else {
      h.pad(14, -8, 26, 31, 40, 16)
      h.pad(4, -30, 25, 20, 26, 14)
      h.pad(31, 1, 14, 18, 32, 23)
      h.pad(23, -22, 14, 17, 26, 14)
      // Thenar eminence, metacarpal heads and the web by the thumb.
      h.pad(18, -40, 23, 12, 17, 12, 6)
      h.pad(25, -34, 15, 10, 16, 8, 5)
      h.pad(20, -46, 17, 11, 13, 7, 4)
      h.pad(19, -22, 39.5, 11, 20, 6, 9)
      h.pad(5, -14, 42, 8, 22, 6, 9)
      h.pad(-13, -9, 35, 9, 9, 9, 5)
      h.pad(-8, -27, 35.7, 10, 10, 10, 5)
      h.pad(4, -46, 33, 11, 11, 10, 6)
      h.segment([17, 5, 52, 5], [4, -43, 38, 5], 7)
      h.segment([11, 9, 52, 5], [-8, -25, 40, 5], 6)
      h.segment([6, 11, 52, 5], [-13, -9, 38, 6], 5)
      // The trail thumb crosses on top of the lead thumb, pointing down
      // the handle on the target side of the grip.
      digit(
        g,
        h,
        [
          [34, 14, 12, 16],
          [39, -2, 4, 14.8],
          [35, -16, 0, 14.5],
          [30, -29, -2, 11.6],
          [26, -40, -3, 12.3],
          [22, -54, -5.5, 10.7],
        ],
        [1, 0, -0.28],
      )
      // The little finger overlaps the first two fingers on the glove.
      digit(
        g,
        h,
        [
          [-2, 7, 37, 11],
          [-13, 7, 33, 10],
          [-22, 8, 24.5, 9.1],
          [-29.5, 10, 12, 8.5],
          [-31.7, 12, -3, 8.18],
          [-28.4, 14, -16, 7.9],
        ],
        [-1, 0, -0.3],
      )
    }
    // Both sets of fingers flex under the handle. Leave a little extra
    // room between the trail index and the middle finger.
    for (let j = glove ? 0 : 1; j < 4; j++) {
      const y = (glove ? [71, 51, 31, 10] : [0, -8, -28, -47])[j]
      const r = (glove ? [9.6, 10.6, 10.8, 10.1] : [0, 9.6, 9.8, 9.6])[j]
      const hook = j === 3 ? 6 : 0
      const pts =
        !glove && j === 3
          ? [
              [22, y + 17, 24, 1.23],
              [11, y + 2, 26, 1.2],
              [7, y - 10, 24.5, 1.1],
              [-5, y - 11, 22.2, 1.08],
              [-15, y - 8, 16, 1.0],
              [-22, y - 6, 0, 1],
              [-17, y - 4, -15, 0.98],
              [-4, y - 6, -22, 0.934],
              [5, y - 10, -20, 0.9],
            ]
          : [
              [5, y + 8, 28, 1.12],
              [-10, y + 4, 27, 1.14],
              [-20, y, 18, 1.02],
              [-23, y - 2, 3, 0.95],
              [-19, y - 3, -12, 1],
              [-8, y - 4, -21, 0.936],
              [glove ? -4 : 6, y - 3 - hook, glove ? -21.2 : -20.4, 0.92],
            ]
      digit(
        g,
        h,
        pts.map(([x, d, z, k]) => [x, d, z * s, r * k]),
        glove ? null : [-0.96, 0, -0.91],
      )
    }
    if (!glove) {
      const joint = wristSeat(1).multiplyScalar(1000)
      const end = joint.clone().addScaledVector(bindAxis, 61)
      h.segment([...joint.toArray(), 27.5], [...end.toArray(), 31.2], 15)
    }
    h.build(g, glove ? cream : skin)
    if (glove) gloveBack(g, h)
  }
  bake(g)
  applyFit(g.children[0].geometry, 'glove')
  const flex = bendWrist(g.children[0].geometry)
  return { root: g, flex }
}
