import { holes } from './routing.js'
import { survey } from './atlas.js'
export let hole, PIN, length, bunkers, profile, start, pin, teeSet, backZ
export const flora = []
export const hasWater = () => ![6, 8, 11, 14, 17, 18].includes(hole.no)
// Preserve the pin, hazards, landforms and the original tee at z = 0.
export function selectTees(set = 'regular') {
  if (!['regular', 'championship'].includes(set)) throw Error('Unknown tees')
  teeSet = set
  const z = set === 'championship' ? backZ : 0
  start = { x: 0, y: height(0, z) + R + (hole.par === 3 ? 0.012 : 0.021), z }
}
export function chooseHole(no, set = 'regular') {
  if (!Number.isInteger(no) || !holes[no - 1]) throw Error('Unknown hole')
  hole = holes[no - 1]
  length = hole.yards * YARD
  backZ = (hole.championship - hole.yards) * YARD
  PIN = -length
  profile = survey(hole)
  bunkers = hole.original
    ? narrowsSand
    : hole.traps.map(([x, t, w, h, r]) => [x, t * length, w, h, r])
  flora.length = 0
  selectTees(set)
  pin = loc(0, PIN)
}
// All dimensions are metres. North is -Z. Distances along the hole use s = -z.
export const YARD = 0.9144,
  R = 0.02135,
  TAU = 2 * Math.PI
export const { sin, cos, abs, hypot, sqrt, max, min, pow, exp, atan2, PI } = Math
export const clamp = (x, a = 0, b = 1) => max(a, min(b, x))
export const mix = (a, b, t) => a + (b - a) * t
export function smooth(a, b, v) {
  let t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export const range = (n, f) => Array.from({ length: n }, (_, i) => f(i))
export function hash(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y)
  let a = x - i,
    b = y - j
  a = a * a * (3 - 2 * a)
  b = b * b * (3 - 2 * b)
  return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b)
}
const narrowsSand = [
  [-18.35, 150.5, 3.88, 8.65, 0.46],
  [12.4, 137.5, 7.4, 3.95, 0.63],
  [8.9, 164.4, 7.4, 3.75, -0.42],
]
export function sand(x, z, edge) {
  let d = 25
  for (let i = 0; i < bunkers.length; i++) {
    const [cx, cs, w, h, r] = bunkers[i],
      a = x - cx,
      b = -z - cs
    if (abs(a) > 24 || abs(b) > 24) continue
    const u = (a * cos(r) + b * sin(r)) / w,
      v = (b * cos(r) - a * sin(r)) / h,
      t = atan2(v, u)
    d = min(
      d,
      (sqrt(u * u + v * v) -
        1 +
        0.125 * sin(3 * t + i) +
        0.076 * cos(5 * t + 1.4 * i) +
        0.044 * sin(7 * t + i)) *
        min(w, h),
    )
  }
  // Wrap the bunker edge around a continuous strip of short grass rather
  // than cutting a lip through the green. Use the same edge for every lie.
  if (d < 3 && abs(z - PIN) < 38) {
    const fringe = 1.48 - (edge ?? green(x, z))
    const blend = max(0, 0.85 - abs(d - fringe))
    return max(d, fringe) + (blend * blend) / 3.4
  }
  return d
}
export function green(x, z) {
  if (!hole.original) {
    const [w, h, x0, y0, angle] = hole.green,
      a = x - x0,
      b = -z - length - y0
    let u = (a * cos(angle) + b * sin(angle)) / w,
      v = (b * cos(angle) - a * sin(angle)) / h
    // Shape the local axes of each green before measuring its collar.
    // The same surface drives the turf, lies, card, putting guide and ball.
    // Clamp each warp outside the putting surface so it cannot fold over.
    if (abs(u) < 2.8 && abs(v) < 2.8) {
      const baseU = u,
        baseV = v,
        across = clamp(u, -1, 1),
        deep = clamp(v, -1, 1)
      switch (hole.no) {
        case 1:
          u /= 1 - 0.28 * deep
          break // generous front apron
        case 2:
          u += 0.56 * deep * deep
          break // bends away from the pots
        case 4:
          v -= 0.72 * across * across
          break // wings rise past the cross bunker
        case 5:
          v /= 1 - 0.31 * across
          break
        case 6:
          u /= 1 + 0.32 * deep
          break
        case 7:
          v += 0.39 * across * across - 0.26 * sin(across * 4.3)
          break
        case 8:
          u += 0.3 * sin(3 * deep)
          break
        case 9:
          u /= 1 + 0.21 * deep - 0.27 * cos(3 * deep)
          break
        case 10:
          v += 0.53 * across * across
          break
        case 11:
          u /= 1.04 - 0.29 * cos(3.4 * deep)
          break // pinched saddle
        case 12:
          u -= 0.62 * deep * deep
          break
        case 13:
          v /= 1 + 0.29 * across
          v -= 0.16 * sin(across * 4)
          break
        case 14:
          u /= 1.1 - 0.32 * deep * deep
          u -= 0.36 * deep * deep
          break
        case 15:
          u /= 1 + 0.32 * deep
          v += 0.28 * across * across
          break
        case 16:
          v /= 1 - 0.25 * across
          v += 0.28 * sin(across * 3)
          break
        case 17:
          u /= 0.96 + 0.24 * deep
          break
        case 18:
          v /= 1.04 - 0.28 * cos(across * 3.7)
          break // double bowl
      }
      // Ease back to the surrounding terrain outside the collar.
      const blend = smooth(1.75, 2.8, max(abs(baseU), abs(baseV)))
      u = mix(u, baseU, blend)
      v = mix(v, baseV, blend)
    }
    return (
      (sqrt(u * u + v * v) - 1) * min(w, h) +
      0.61 * sin(0.29 * a + 0.14 * b + hole.seed) +
      0.54 * cos(0.33 * b - 0.07 * a) +
      0.39 * sin(0.39 * b + 0.21 * a + hole.no)
    )
  }
  let a = (x + 1.05) * 0.91,
    b = (-z - 149.65) * 1.1
  return (
    sqrt(a * a + b * b) -
    12.85 +
    1.03 * sin(0.24 * b + 0.8) +
    0.8 * sin(0.23 * a + 0.11 * b) +
    0.42 * cos(0.38 * b - 0.2 * a)
  )
}
export function tee(x, z) {
  const a = max(abs(x) - 5.55, 0),
    b = max(min(abs(z - 1.7), abs(z - backZ - 1.7)) - 3.3, 0)
  return sqrt(a * a + b * b) - 1.1
}
export function fair(x, z) {
  if (!hole.original) {
    const s = -z,
      lane = hole.island
        ? 1e3
        : abs(x - profile(s)) -
          profile(s, 1) +
          1.23 * sin(0.083 * s + 0.05 * x + hole.no) +
          0.78 * sin(0.18 * s + 0.17 * x)
    const leading = hole.no === 1 ? 42 : 53 + 14 * sin(hole.no)
    // Long Hollow splits around a central ridge of rough and sand.
    const island = hole.lanes ? min(9 - abs(x + 17 + 2 * sin(s * 0.07)), s - 184, 292 - s) : -1e3
    return min(
      green(x, z) - (hole.no === 11 ? 7.2 : 4.2),
      tee(x, z) - 1.05,
      max(lane, island, leading - s + 2.6 * sin(0.18 * x), s - length + 5),
    )
  }
  let s = -z
  const path = abs(x - 37 - 6 * sin(s * 0.046)) - (7.3 + 3.1 * cos(s * 0.091))
  return min(
    green(x, z) - 5.2,
    tee(x, z) - 1.15,
    max(path, 28 - s, s - 130),
    hypot((x - 22) * 0.67, s - 139) - 12,
  )
}
// An inlet cuts into the right bank. Two uneven gneiss shelves support tee and target.
export function shore(x, z) {
  if (!hole.original) {
    const s = -z,
      a = hole.seed,
      d = s - length
    const wav =
      1.5 * sin(s * 0.128 + a) +
      0.76 * sin(x * 0.318 - s * 0.187) +
      0.45 * cos(x * 0.7 + s * 0.49) +
      0.48 * (noise(x * 0.5, s * 0.48) - 0.5)
    const left = profile(s, 2),
      right = profile(s, 3)
    // A single shoreline field drives the water, lies, rocks, map and card.
    // A positive bank distance is land. Deliberately keep the opposite side
    // of the doglegs dry and let the high ground run up into the forest.
    let bank = 100
    switch (hole.no) {
      case 1:
        bank = max(
          right - x,
          x - 83,
          0.545 * length - s + sin(0.1 * x) * 9,
          d - 20 + sin(0.11 * x) * 5,
          hypot((x - 52) * 1.27, (s - length * 0.814) * 0.49) - 62,
        )
        break
      case 2:
        bank = max(
          x - left,
          -93 - x,
          0.156 * length - s - 7 * cos(x * 0.08),
          s - 0.877 * length + 13 * sin(0.07 * x),
          hypot((x + 37) * 1.04, (s - length * 0.519) * 0.397) - 61,
        )
        break
      case 4:
        for (const [u, w, drift] of hole.cuts) {
          const stream = s - u * length - x * drift - 3.2 * sin(x * 0.107 + u)
          const side = u < 0.4 ? 1 : -1
          bank = min(bank, max(abs(stream) - w - 0.13 * max(0, x * side - 15), abs(x) - 89))
        }
        break
      case 5:
        bank = max(
          right - x,
          x - 105,
          0.206 * length - s + 10 * sin(0.12 * x),
          d - 29 + 10 * sin(0.09 * x),
          hypot(x - 52, (s - length * 0.614) * 0.43) - 65,
        )
        break
      case 7:
        bank = max(
          32 - s + 4 * sin(0.16 * x),
          22 - hypot(0.81 * x, d),
          abs(x + 2) - 64 + 7 * sin(0.07 * s),
          d - 49 + 3 * cos(x * 0.15),
        )
        break
      case 9:
        bank = max(
          x - left,
          -100 - x + 7 * cos(s * 0.061),
          0.37 * length - s + 24 * sin(x * 0.035),
          d - 34 + 8 * sin(0.087 * x),
          hypot((x + 31) * 0.95, (s - length * 0.743) * 0.377) - 86,
        )
        break
      case 10: {
        // A continuous crossing in the playable corridor, with a longer
        // diagonal over the cove on the inside of the dogleg.
        const far = 145 - 0.38 * x + 28 * cos(0.02 * (x + 27)) + 4 * sin(x * 0.091)
        const open = max(23 + 0.102 * x + 3.3 * sin(0.1 * x) - s, s - far, abs(x) - 115)
        const inlet = max(x - left, -117 - x, 126 - s, s - length * 0.722 + 10 * cos(0.046 * x))
        bank = min(open, inlet)
        break
      }
      case 12: {
        const cross = max(
          abs(s - length * 0.656 + 0.325 * x + 3.2 * sin(0.075 * x)) - 6.3,
          abs(x + 28) - 64,
        )
        const stream = max(
          abs(x - (26 + 5 * sin(0.046 * d) + 3 * cos(0.104 * d))) -
            6.6 -
            5 * exp(-((d - 10) ** 2) / 585),
          -d - 0.37 * length,
          d - 46,
        )
        bank = min(cross, stream, hypot((x - 23) * 0.96, (d - 14) * 0.78) - 12.7)
        break
      }
      case 13:
        // The pool sits behind the flag. A narrow outflow curls around
        // the left fringe without making another island green.
        bank = min(
          hypot((x + 13) * 0.58, d - 36) - 15.5,
          max(abs(x + 24 - 6 * sin(0.071 * d)) - 7.7, -d - 96, d - 36),
          hypot((x + 33) * 0.91, (d + 55) * 0.55) - 21,
        )
        break
      case 15:
        bank = max(
          x - left,
          -89 - x,
          length * 0.285 - s + 6 * sin(0.04 * x),
          s - 0.895 * length + 8 * sin(0.082 * x),
          hypot(0.94 * (x + 35), 0.53 * (s - length * 0.599)) - 56,
        )
        break
      case 16:
        bank = max(
          right - x,
          x - 92,
          length * 0.578 - s + 11 * sin(x * 0.059),
          d + 18 - 5 * sin(0.087 * x),
          hypot(x - 38, 0.62 * (s - length * 0.78)) - 51,
        )
        break
    }
    bank = max(bank, 21 - hypot(0.92 * x, d))
    return max(bank, 17 - hypot(x, s)) + wav
  }
  let s = -z,
    dx = x - 1,
    d = s - 149
  const point =
    hypot(dx * 0.9, d) - 24.5 + 1.15 * sin(0.21 * x + 0.18 * s) + 0.64 * cos(0.43 * x - 0.12 * s)
  const bend = 24 + 6.1 * sin((s - 6) * 0.047) + 1.6 * cos(s * 0.17) - x
  const near = 21.8 + 0.48 * x + 3.8 * cos(0.17 * x) + 1.5 * sin(s * 0.12) - s
  const far = s - 177 + 5 * sin(x * 0.08) + 6 * sin(x * 0.13 - 0.6)
  return (
    max(-point, near, far, -bend, -100 - x + 7 * sin(0.062 * s)) +
    0.8 * (noise(x * 0.38, s * 0.38) - 0.5)
  )
}
// Shallow transitions between distinct shelves. Leave the central hole
// location consistent with the surveyed slope and keep breaks continuous.
function contour(x, d) {
  if (abs(x) > 36 || abs(d) > 36) return 0
  switch (hole.no) {
    case 1:
      return -0.086 * smooth(2, 12, d + x * 0.23)
    case 2:
      return 0.11 * smooth(2, 12, -d + x * 0.3)
    case 4:
      return 0.1 * smooth(4, 14, abs(x))
    case 5:
      return -0.074 * smooth(3, 11, abs(x - d * 0.44))
    case 6:
      return 0.14 * smooth(4, 14, -d - x * 0.54)
    case 7:
      return -0.07 * smooth(3, 11, x + d * 0.35)
    case 8:
      return 0.105 * smooth(2, 12, d - x * 0.6)
    case 9:
      return 0.095 * smooth(2, 11, d + x * 0.34)
    case 10:
      return 0.115 * smooth(3, 13, x - d * 0.5)
    case 11:
      return -0.205 * smooth(1.6, 11.4, d + 0.26 * x)
    case 12:
      return -0.092 * smooth(3, 12, x - 0.4 * d)
    case 13:
      return -0.085 * smooth(3, 13, abs(x))
    case 14:
      return 0.105 * smooth(4, 15, abs(d))
    case 15:
      return 0.085 * smooth(3, 11, x + 0.4 * d)
    case 16:
      return -0.105 * smooth(2, 12, x + 0.16 * d)
    case 17:
      return 0.15 * smooth(5, 15, -d + 0.23 * x)
    case 18:
      return -0.125 * smooth(2, 13, abs(x + 0.24 * d))
    default:
      return 0
  }
}
export function puttingHeight(x, z) {
  if (!hole.original) {
    const d = z - PIN,
      k = hole.no * 0.95,
      g = hole.slope
    return (
      profile(length, 4) +
      g[0] * x +
      g[1] * d +
      contour(x, d) +
      0.064 * sin(0.163 * x + 0.18 * d + k) +
      0.037 * cos(0.217 * d - 0.19 * x + k * 0.68) +
      0.029 * sin(0.33 * d + 0.1 * x + k)
    )
  }
  const d = z - PIN
  return (
    2.36 +
    0.0075 * x -
    0.009 * d +
    0.042 * sin(0.27 * x - 0.14 * d) +
    0.061 * cos(0.22 * d + 0.112 * x) +
    0.027 * sin(0.31 * d + 0.34 * x)
  )
}
export function height(x, z) {
  const s = -z,
    // The championship pad is slightly raised with a mown bank between boxes.
    riseAtTee = z > 6.2 ? backZ * 0.061 * smooth(6.2, backZ - 2.7, z) : 0,
    g = green(x, z),
    t = tee(x, z)
  if (!hole.original) {
    const teeY = profile(0, 4) + riseAtTee - 0.004 * s + 0.002 * x
    if (t < 0.09) return teeY
    if (g < 0.12) return puttingHeight(x, z)
    const k = sand(x, z, g)
    const bank = shore(x, z)
    if (bank < -6 && t > 16) return -2.15
    // Raise the valley walls from the actual playing corridor. The long
    // strip of rough before the short grass starts is still valley floor.
    const f = fair(x, z),
      seed = hole.seed
    const corridor = abs(x - profile(s)) - profile(s, 1)
    const hill = smooth(9, 70, max(min(f, corridor), s - length - 6, -s - 12))
    const landY =
      profile(s, 4) +
      (hole.lanes
        ? smooth(159, 219, s) *
          smooth(322, 266, s) *
          (0.98 * cos((x + 18) * 0.116) - 0.035 * (x + 18)) *
          smooth(55, 30, abs(x + 18))
        : 0) +
      (0.36 * sin(0.074 * s + 0.083 * x + seed) +
        0.17 * sin(0.157 * s - 0.093 * x + seed) +
        0.097 * sin(0.233 * x + 0.038 * s)) +
      smooth(0, 18, f) *
        (0.57 * cos(0.131 * s - 0.18 * x) +
          0.85 * noise(0.112 * x, 0.112 * s) +
          0.12 * noise(0.51 * x, 0.49 * s))
    const ridge =
      hill * (4 + 15 * noise(0.018 * x + seed, 0.021 * s) + 2.8 * sin(0.042 * s + 0.027 * x))
    const surround =
      profile(length, 4) +
      0.21 +
      0.28 * sin(0.245 * x + 0.19 * s) +
      0.18 * cos(0.37 * s - 0.14 * x + seed)
    let y = mix(
      puttingHeight(x, z),
      mix(surround, landY + ridge, smooth(4, 17, g)),
      smooth(0.48, 6, g),
    )
    // The green at Homeward opens on to a long ascending lawn.
    // Hold down the near ridge and bench the building into the rise.
    if (hole.landmark === 'lodge' && s > length + 16) {
      const d = s - length
      const lane = smooth(27 + 0.42 * d, 8 + 0.223 * d, abs(x))
      const floor =
        9.6 + 26.5 * smooth(26, 316, d) + 1.1 * sin(0.042 * x + 0.016 * d) * smooth(305, 116, d)
      y = mix(y, floor, smooth(16, 49, d) * lane)
    }
    if (hole.landmark === 'mill' && s > length - 7) {
      const bench = smooth(19, 7, hypot((x - 33) * 0.8, s - length - 28))
      y = mix(y, 4.35, bench)
    }
    if (hole.landmark === 'falls' && s > length + 14) {
      const d = s - length
      const ridge = 19.8 + 3.5 * sin(0.142 * x) + 3 * noise(0.15 * x, 0.12 * s)
      y = mix(y, ridge, smooth(46, 59, d) * smooth(92, 68, d) * smooth(64, 24, abs(x + 10)))
    }
    y += 0.17 * smooth(0.26, 1.6, g) * smooth(4.4, 1, g)
    y +=
      0.19 * exp(-1.02 * (k - 0.55) ** 2) -
      0.92 * smooth(1.6, -1.9, k) -
      0.12 * smooth(0.32, -0.12, k)
    const bench = min(3.4, y)
    y = mix(-2.15, bench, smooth(-5.7, 5.7, bank)) + (y - bench) * smooth(0.35, 16, bank)
    if (bank < 5) y += 0.093 * (noise(x * 1.3, s * 1.3) - 0.5)
    if (g < 1.42) y = mix(puttingHeight(x, z), y, smooth(0.12, 1.42, g))
    return mix(teeY, y, smooth(0.09, 14.5, t))
  }
  if (t < 0.1) return 16.3 + riseAtTee - 0.004 * s + 0.002 * x
  if (g < 0.12) return puttingHeight(x, z)
  const k = sand(x, z, g)
  const bank = shore(x, z)
  const low =
    2.8 + 1.15 * sin(x * 0.081 + s * 0.04) * cos(s * 0.17) + 1.56 * noise(0.09 * x + 4, 0.093 * s)
  const rise = smooth(8, 72, max(abs(x) - 29, s - 168, -s - 4))
  let und = low + rise * (3 + 14 * noise(x * 0.018, s * 0.019) + 2.2 * sin(s * 0.063 + x * 0.02))
  und +=
    smooth(2.5, 20, fair(x, z)) *
    (noise(0.165 * x, 0.16 * s) * 0.86 + noise(0.62 * s, 0.59 * x) * 0.18)
  // Swales and knolls beneath the collar of the green.
  const surround =
    2.35 +
    0.38 * sin(x * 0.23 + s * 0.2) +
    0.28 * sin(s * 0.36 - x * 0.09) +
    0.22 * cos(x * 0.54 - s * 0.14)
  und = mix(und, surround, 1 - smooth(5, 16, g))
  let y = mix(puttingHeight(x, z), und, smooth(0.45, 6.6, g))
  y += 0.14 * smooth(0.2, 1.2, g) * smooth(4, 1, g)
  y +=
    0.23 * exp(-0.94 * (k - 0.48) ** 2) -
    1.04 * smooth(1.6, -1.9, k) -
    0.18 * smooth(0.32, -0.12, k)
  // Keep the waterline independent of the height of the distant hill.
  const bench = min(3.38, y),
    slopeOut = smooth(0.8, 23.8, bank)
  y = mix(-2.15, bench, smooth(-5.7, 5.7, bank)) + (y - bench) * slopeOut
  if (bank < 4.95) y += 0.105 * (noise(x * 1.3, s * 1.3) - 0.5)
  const cliff = 1 - smooth(0.1, 19.3, t)
  y = mix(y, 16.3 + riseAtTee - 0.004 * s + 0.002 * x, cliff)
  return g < 1.42 ? mix(puttingHeight(x, z), y, smooth(0.12, 1.42, g)) : y
}
export function lie(x, z) {
  if (height(x, z) < 0) return 'Water'
  if (sand(x, z) < 0) return 'Bunker'
  if (tee(x, z) < 0) return 'Tee'
  const d = green(x, z)
  if (d < 0) return 'Green'
  if (d < 1.05) return 'Fringe'
  return fair(x, z) < 0 ? 'Fairway' : 'Rough'
}
// The fairway mask measures metres outside the nearest cut surface.
// Both the grass and the lie use this same continuous, repeatable gradient.
export function roughDepth(x, z) {
  const yards = fair(x, z) / YARD
  return 0.24 * smooth(0.45, 3.8, yards) + 0.76 * smooth(1.6, 9, yards)
}
export function lieName(x, z, surface = lie(x, z)) {
  if (surface !== 'Rough') return surface
  const depth = roughDepth(x, z)
  return depth < 0.18 ? 'Light rough' : depth < 0.66 ? 'Rough' : 'Heavy rough'
}
export function slope(x, z, h = 0.035) {
  return [
    (height(x + h, z) - height(x - h, z)) / (2 * h),
    (height(x, z + h) - height(x, z - h)) / (2 * h),
  ]
}
export function loc(x, z) {
  return { x, y: height(x, z) + R, z }
}
export const distance = (p) => hypot(p.x, p.z - PIN)
export const bearing = (p) => atan2(-p.x, p.z - PIN)
export function inPlay(x, z) {
  // Keep recovery shots off the mill apron and the rock ledges at Cascade.
  // The pools in front of both remain water hazards.
  const d = PIN - z
  if (hole.landmark === 'mill' && d > 16 && x > 10 && x < 43) return false
  if (hole.landmark === 'falls' && d > 30 && abs(x + 9) < 38) return false
  return abs(x) < (hole.original ? 57 : 87) && z < backZ + 15 && d < 45
}
chooseHole(3)

// Synchronous map sampling. Restore references too, so an open scorecard
// leaves the current ball, replay and collision list exactly as it found them.
export function sampleHole(no, draw) {
  const keep = { hole, PIN, length, bunkers, profile, start, pin, teeSet, backZ },
    trees = flora.slice()
  try {
    chooseHole(no)
    return draw(lie)
  } finally {
    ;({ hole, PIN, length, bunkers, profile, start, pin, teeSet, backZ } = keep)
    flora.length = 0
    flora.push(...trees)
  }
}
