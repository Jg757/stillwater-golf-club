// Fixed-step point mass flight, SI units. Dynamics and replay share a single timeline.
import {
  height,
  hole,
  lie,
  roughDepth,
  pin,
  PIN,
  R,
  TAU,
  YARD,
  distance,
  flora,
  start,
  inPlay,
  slope,
  clamp,
  smooth,
  mix,
  abs,
  hypot,
  sqrt,
  sin,
  cos,
  atan2,
  min,
  max,
  exp,
} from './course.js'
export const DEG = Math.PI / 180,
  MPH = 0.44704,
  DT = 1 / 240,
  G = 9.80665
const k = (0.5 * 1.21 * Math.PI * R * R) / 0.04593
// mph, degrees, rpm. Full irons use 2023 Trackman tour mean launch conditions.
export const clubs = [
  ['5 Iron', 135, 11.9, 5280],
  ['6 Iron', 130, 14, 6204],
  ['7 Iron', 123, 16.1, 7124],
  ['8 Iron', 118, 17.8, 8078],
  ['9 Iron', 112, 20, 8793],
  ['Pitching wedge', 104, 23.7, 9316],
  ['Sand wedge', 84, 30, 9750],
  ['Lob wedge', 68, 35, 9100],
  ['Chip', 33, 24, 3900],
  ['Putter', 0, 0, 0],
  ['Driver', 173, 11.2, 2460],
  ['3 Wood', 156, 12.1, 3340],
  ['Hybrid', 146, 13.1, 4220],
].map(([name, mph, loft, spin], id) => ({ name, mph, loft, spin, id, carry: 0 }))
export const stock = {
  get from() {
    return start
  },
  club: 3,
  aim: 0,
  wind: 4,
  dir: 68,
  shape: 0,
  power: 1,
  timing: 0,
  level: 1,
  stimp: 10,
}
// Heading is the world bearing the air travels toward, clockwise from north.
// Flight, flags, foliage and HUD all use this one rotation into the hole frame.
export const localWind = (dir) => (dir - hole.heading + 360) % 360
// Interference at impact grows with grass height. More loft helps a
// wedge escape thick grass. Apply this to launch once, with no random yaw.
function roughSpeed(from, club) {
  const depth = roughDepth(from.x, from.z)
  const drag = club >= 10 ? 0.166 : club >= 5 && club <= 8 ? 0.119 : 0.144
  return 0.982 - depth * drag
}
export function launch(opts) {
  const { club, from, power: p, timing, level, aim, shape, stimp } = opts
  const surface = lie(from.x, from.z),
    c = clubs[club]
  const sand = surface === 'Bunker',
    putt = club === 9
  const loss = sand
    ? club === 6 || club === 7 || club === 8
      ? 0.75
      : 0.51
    : surface === 'Rough'
      ? roughSpeed(from, club)
      : 1
  const e = clamp(timing * [0.42, 1, 1.62][level], -1.55, 1.55),
    // A glancing blow should cost mostly direction. Soften the speed
    // loss on extreme misses so a push does not also become a half-shot.
    flank = abs(e),
    lossAtImpact = putt ? flank : flank / (1 + 0.52 * flank),
    q = 1 - min(0.31, (0.19 + 0.36 * max(0, p - 1)) * lossAtImpact ** 1.3)
  const angle = aim + (putt ? e * 2.3 : e * 4.5 + shape * 0.8) * DEG
  const speed = putt
    ? puttSpeed(p, from) * q * (surface === 'Green' ? 1 : 0.89 * (surface === 'Rough' ? loss : 1))
    : c.mph * MPH * powPower(p, club) * q * loss
  const loft = putt ? 0 : DEG * (c.loft + (1 - p) * 3 + (sand ? 7 : 0) - abs(e) * 2)
  const rpm = c.spin * p ** 0.84 * loss * q,
    tilt = (shape * 9 + e * 13) * DEG
  const vx = sin(angle) * cos(loft) * speed,
    vz = -cos(angle) * cos(loft) * speed,
    vy = sin(loft) * speed
  // Axis is orthogonal to initial flight. Positive tilt moves the ball to the right.
  const wx = cos(angle) * cos(tilt),
    wy = -sin(tilt),
    wz = sin(angle) * cos(tilt)
  return {
    vx,
    vy,
    vz,
    wx,
    wy,
    wz,
    speed,
    loft,
    rpm,
    spin: (rpm * TAU) / 60,
    quality: q,
    surface,
    putt,
    angle,
  }
}
function powPower(p, c) {
  return p ** (p > 1 ? 0.68 : c === 8 ? 0.66 : 0.79)
}
// Original putting scale. A nearby cup gives the player room on the
// power bar. Club speed and ball launch use the same distance scale.
export function putterScale(from) {
  return min(34, max(1.05, 1.52 * distance(from) + 0.5))
}
export const puttSpeed = (p, from) => sqrt(2 * rollDecel('Green', 10) * putterScale(from) * p)
export function rollDecel(l, stimp) {
  return l === 'Green'
    ? 1.83 ** 2 / (2 * stimp * 0.3048)
    : l === 'Fringe'
      ? 0.97
      : l === 'Rough'
        ? 3.2
        : l === 'Bunker'
          ? 5.8
          : 1.45
}
export function simulate(input, quick = false, range = false) {
  const o = { ...stock, ...input },
    { from, wind, dir, club, stimp } = o
  const info = launch(o)
  let { vx, vy, vz, wx, wy, wz, spin, putt } = info
  let { x, y, z } = from,
    t = 0,
    roll = putt,
    bounces = 0,
    end = '',
    apex = 0,
    carry = 0,
    land = 0,
    flying = !putt
  const frames = [],
    events = [],
    dt = quick ? 1 / 160 : DT
  const angle = localWind(dir) * DEG
  const windX = sin(angle) * wind * MPH,
    windZ = -cos(angle) * wind * MPH
  const event = (kind, amp, mat = '') => events.push({ t, x, y, z, kind, amp, mat })
  let rot = 0,
    stickTime = -1,
    lastHit = -1
  const candidates =
    !range && !putt
      ? flora.filter((a) => abs((a.x - x) * cos(info.angle) + (a.z - z) * sin(info.angle)) < 24)
      : []
  function sample() {
    if (!quick) frames.push({ t, x, y, z, vx, vy, vz, rot, roll })
  }
  sample()
  for (let step = 1; step < 24 / dt; step++) {
    t = step * dt
    const x0 = x,
      z0 = z,
      y0 = y
    if (!roll) {
      const w = wind
        ? clamp((y + 1) * 0.12, 0.22, 1.48) ** 0.29 *
          (1 + 0.069 * sin(t * 1.8 + x * 0.06) + 0.047 * sin(z * 0.22 + t))
        : 0
      const u = vx - windX * w,
        v = vy,
        f = vz - windZ * w,
        V = sqrt(u * u + v * v + f * f) + 1e-8
      const S = (spin * R) / V
      // Smooth empirical spin-ratio polar. Extra pressure drag at low Reynolds numbers.
      const cd = 0.255 + 0.077 * min(S, 0.65) + 0.166 * smooth(38, 20, V)
      const cl = 0.322 * (1 - exp(-6.62 * S)) + 0.00282 * (V - 40) * smooth(0, 0.15, S)
      // A lower drag coefficient on high-speed, lower-spin wood shots.
      const drag =
          k * V * cd * (1 - (club === 10 ? 0.113 : club === 11 ? 0.048 : 0) * smooth(28, 60, V)),
        lift = k * V * cl
      const ax = -drag * u + lift * (wy * f - wz * v),
        ay = -G - drag * v + lift * (wz * u - wx * f),
        az = -drag * f + lift * (wx * v - wy * u)
      x += (vx + 0.5 * dt * ax) * dt
      y += (vy + 0.5 * dt * ay) * dt
      z += (vz + 0.5 * dt * az) * dt
      vx += ax * dt
      vy += ay * dt
      vz += az * dt
      rot += spin * dt
      spin *= exp(-0.00078 * V * dt)
      apex = max(apex, y - from.y)
      if (!range && t - lastHit > 0.25 && y < 31)
        for (const a of candidates) {
          let dx = x - a.x,
            dz = z - a.z,
            h = y - a.y
          if (abs(dx) > a.r || abs(dz) > a.r || h < 0 || h > a.h) continue
          let d = hypot(dx, dz)
          if (d < a.h * 0.012 + R) {
            d = max(0.01, d)
            dx /= d
            dz /= d
            const dot = min(0, vx * dx + vz * dz)
            vx = 0.61 * (vx - 1.6 * dot * dx)
            vz = 0.61 * (vz - 1.6 * dot * dz)
            vy *= 0.7
            lastHit = t
            event('wood', V)
            break
          } else if (h > a.h * 0.36 && d < a.r * min(1, (1 - h / a.h) * 2.5)) {
            vx *= 0.69
            vz *= 0.69
            vy *= 0.68
            spin *= 0.77
            lastHit = t
            event('leaves', V)
            break
          }
        }
    } else {
      // No-slip sphere on the local tangent plane. Resistive work limited by remaining energy.
      const mat = lie(x, z),
        [sx, sz] = slope(x, z),
        rr = rollDecel(mat, stimp),
        d2 = sx * sx + sz * sz
      const acc = ((5 / 7) * G) / (1 + d2),
        horiz = hypot(vx, vz)
      vx -= acc * sx * dt
      vz -= acc * sz * dt
      const v = hypot(vx, vz),
        brake = (rr * dt) / sqrt(1 + d2)
      if ((v <= brake || horiz < 0.018) && acc * sqrt(d2) < rr * 1.12) {
        vx = vy = vz = 0
        end = 'rest'
      } else {
        const scale = max(0.001, 1 - brake / max(v, 1e-9))
        vx *= scale
        vz *= scale
        vy = vx * sx + vz * sz
        x += vx * dt
        z += vz * dt
        y = height(x, z) + R
        rot -= (dt * hypot(vx, vy, vz)) / R
      }
    }
    if (!range && !o.ghost && abs(x) < 0.35 && abs(z - PIN) < 0.35 && y < pin.y + 2.35) {
      // Swept intersection avoids tunnelling through the thin pole.
      const dx = x - x0,
        dz = z - z0,
        frac = clamp(-(x0 * dx + (z0 - PIN) * dz) / (dx * dx + dz * dz + 1e-12))
      const nx = x0 + frac * dx,
        nz = z0 - PIN + frac * dz,
        d = hypot(nx, nz),
        v = hypot(vx, vz)
      if (
        y < pin.y + 0.028 &&
        d < 0.054 &&
        (v < 1.64 * sqrt(max(0, 1 - (d / 0.054) ** 2)) || v < 0.35)
      ) {
        end = 'cup'
        x = nx
        z = PIN + nz
        y = pin.y
        sample()
        event('cup', v)
        if (!quick)
          for (let j = 1; j <= 42; j++) {
            t += dt
            x *= 0.86
            z = PIN + (z - PIN) * 0.86
            y = pin.y - min(0.13, 4.9 * (j * dt) ** 2)
            sample()
          }
        break
      }
      if (d < 0.029 && t - stickTime > 0.11) {
        let a = x0,
          b = z0 - PIN,
          len = hypot(a, b) || 1
        a /= len
        b /= len
        const dot = min(0, a * vx + b * vz)
        vx = 0.64 * (vx - 1.54 * dot * a)
        vz = 0.64 * (vz - 1.54 * dot * b)
        x = 0.03 * a
        z = PIN + 0.03 * b
        event('stick', v)
        stickTime = t
      }
    }
    if (!range && y <= R && height(x, z) <= 0) {
      end = 'water'
      event('water', hypot(vx, vy, vz))
      sample()
      break
    }
    // The authored terrain envelope peaks well below 50 m. Keep full
    // collision resolution as soon as a shot returns to that envelope.
    if (!roll && (range || y < 50)) {
      const floor = range ? from.y : height(x, z) + R
      if (y <= floor && t > 0.006) {
        if (flying) {
          const r = clamp((y0 - floor) / (y0 - y + 1e-10))
          carry = hypot(mix(x0, x, r) - from.x, mix(z0, z, r) - from.z)
          land = atan2(-vy, hypot(vx, vz)) / DEG
          if (range) {
            end = 'range'
            break
          }
          flying = false
        }
        const mat = lie(x, z),
          [sx, sz] = slope(x, z),
          norm = 1 / sqrt(1 + sx * sx + sz * sz)
        const nx = -sx * norm,
          ny = norm,
          nz = -sz * norm
        const vn = vx * nx + vy * ny + vz * nz
        y = floor + 0.0002
        if (vn < 0) {
          const sand = mat === 'Bunker',
            rough = mat === 'Rough',
            green = mat === 'Green'
          const e = sand
            ? 0.09
            : rough
              ? 0.19
              : green
                ? 0.31 - 0.15 * smooth(3, 24, -vn)
                : 0.36 - 0.15 * smooth(3, 25, -vn)
          let tx = vx - vn * nx,
            ty = vy - vn * ny,
            tz = vz - vn * nz
          // Transfer tangential momentum at the contact patch, capped by Coulomb friction.
          const ux = tx + spin * R * wz,
            uz = tz - spin * R * wx
          const slip = hypot(ux, uz) + 1e-8
          const friction = min(0.305, (-vn * (1 + e) * 0.49) / slip)
          const soft = sand ? 0.19 : rough ? 0.43 : mix(0.92, 0.38, smooth(2, 22, -vn))
          tx = (tx - friction * ux) * soft
          tz = (tz - friction * uz) * soft
          ty = sx * tx + sz * tz
          vx = tx - vn * nx * e
          vy = ty - vn * ny * e
          vz = tz - vn * nz * e
          spin *= sand ? 0.08 : 0.39
          if (-vn > 0.46) event('bounce', -vn, mat)
          if (-vn * e < 0.66 || sand || ++bounces > 6) {
            roll = true
            vx = tx
            vz = tz
            vy = ty
            y = floor
          }
        }
      }
    }
    if (!range && !inPlay(x, z) && y <= height(x, z) + R + 0.1) {
      end = 'out'
      sample()
      break
    }
    if (abs(x) > 250 || abs(z) > max(420, -PIN + 80)) {
      end = 'out'
      sample()
      break
    }
    if (!quick && (step % 3 === 0 || end)) sample()
    if (end) break
  }
  if (!end) end = 'rest'
  if (!range && end === 'rest' && !inPlay(x, z)) end = 'out'
  const pos = { x, y, z },
    total = hypot(x - from.x, z - from.z)
  return {
    info,
    frames,
    events,
    duration: t,
    end,
    pos,
    apex,
    land,
    carry: carry || total,
    total,
    remain: end === 'cup' ? 0 : distance(pos),
    o,
  }
}
for (const c of clubs)
  if (c.id !== 9) c.carry = simulate({ club: c.id, wind: 0 }, true, true).carry / YARD
// Calm, level reference for the club panel. Like stock carry, this
// excludes the flag, elevation, wind, bounce and roll.
export function lieCarry(from, club) {
  if (club === 9) return 0
  if (lie(from.x, from.z) !== 'Rough') return clubs[club].carry
  return simulate({ from, club, wind: 0 }, true, true).carry / YARD
}
function fromUphill(p) {
  return p.y + 0.5 < pin.y || Math.min(-0.15, ...slope(p.x, p.z)) < -0.21
}
export function suggestClub(p) {
  const l = lie(p.x, p.z),
    d = distance(p)
  if (l === 'Green' || (l === 'Fringe' && d < 3)) return 9
  if (l === 'Bunker') return d < 34 ? 7 : d > 115 ? 0 : 6
  if (l === 'Tee' && p.z > 6 && hole.par === 3) return hole.backClub ?? (hole.original ? 2 : 12)
  if (l === 'Tee' && !hole.original) return hole.club
  const depth = l === 'Rough' ? roughDepth(p.x, p.z) : 0
  if (l === 'Rough' && d < 30 && fromUphill(p)) return 7
  if (d < 28 - 7 * depth) return 8
  const n = (d + pin.y - p.y) / YARD
  // Club selection accounts for the actual cut. Advice never changes
  // the selected club, the player's chosen power or the ball in flight.
  if (l === 'Rough') {
    for (let i = 7; i >= 0; i--) if (n <= lieCarry(p, i) * (i === 0 ? 0.98 : 0.97)) return i
    return hole.original ? 0 : 12
  }
  for (let i = 7; i >= 1; i--) if (n <= clubs[i].carry * 0.97) return i
  if (n <= clubs[0].carry * 0.98 || hole.original) return 0
  if (n <= clubs[12].carry * 0.98) return 12
  return 11
}
export function at(shot, time) {
  let a = shot.frames,
    i = clamp(Math.floor(time / (DT * 3)), 0, a.length - 1)
  while (i < a.length - 1 && a[i + 1].t < time) i++
  while (i > 0 && a[i].t > time) i--
  let p = a[i],
    q = a[min(i + 1, a.length - 1)],
    f = clamp((time - p.t) / (q.t - p.t || 1))
  return {
    ...p,
    x: mix(p.x, q.x, f),
    y: mix(p.y, q.y, f),
    z: mix(p.z, q.z, f),
    rot: mix(p.rot, q.rot, f),
  }
}
