import { view as viewport } from './viewport.js'
import { V, camera, draw, U, ripple } from './render.js'
import { aerial, flyTime } from './flyover.js'
import { at } from './physics.js'
import {
  pin,
  start,
  TAU,
  hypot,
  mix,
  cos,
  sin,
  min,
  max,
  smooth,
  clamp,
  height,
  distance,
  lie,
} from './course.js'
import { playerModel } from './golfer.js'
import { courseProps, golfBall, placeBall, particles } from './props.js'
import { closeGrass } from './groundcover.js'
export const actor = playerModel(),
  { pole, hole, peg, placeCourse } = courseProps(),
  spray = particles()
const along = (base, a, x, y, z) =>
  V(base.x + x * cos(a) - z * sin(a), base.y + y, base.z + x * sin(a) + z * cos(a))
const vec = (p) => V(p.x, p.y, p.z)
const axes = (a, b, t) => a.clone().lerp(b, t)
let view
function lens(eye, subject, fov, aperture = 0.22, focus = subject, blur = 0) {
  const minHeight = height(eye.x, eye.z) + 0.145
  eye.y = max(0.15, minHeight, eye.y)
  camera.position.copy(eye)
  camera.up.set(0, 1, 0)
  camera.lookAt(subject)
  camera.fov = fov
  camera.updateProjectionMatrix()
  view = { aperture, focus: eye.distanceTo(focus), blur }
}
function playerLens(eye, target, ball, fov, aperture, orbit, weight, putt) {
  if (orbit && weight > 0) {
    const offset = eye.clone().sub(target)
    const radius = offset.length()
    const bearing = Math.atan2(offset.x, offset.z) + orbit.yaw * weight
    const pitch = Math.atan2(offset.y, hypot(offset.x, offset.z))
    const tilt = clamp(pitch + orbit.pitch, 0.04, 1.04)
    const lift = putt ? orbit.blend * weight : 0
    const elevation = mix(pitch, tilt, weight)
    const reach = mix(radius, max(radius, 3.35), lift) * Math.exp(orbit.zoom * weight)
    target.y += (ball.y + 0.7 - target.y) * lift
    if (putt) target.lerp(V(ball.x, target.y, ball.z), lift * 0.66)
    eye.set(
      target.x + sin(bearing) * cos(elevation) * reach,
      target.y + sin(elevation) * reach,
      target.z + cos(bearing) * cos(elevation) * reach,
    )
  }
  lens(eye, target, fov, aperture, ball)
}
function setup(o, cam, t, action = false, replay = false, orbit = null, weight = 1) {
  const p = o.from,
    putt = o.club === 9,
    // Keep the original view through small aim changes. Larger turns pull
    // the camera along so the post stays on screen and the player stays in frame.
    limit = min(0.17, camera.aspect * 0.19),
    a = replay
      ? o.aim
      : putt
        ? o.viewAim ?? o.aim
        : cam === 1
          ? o.aim
          : o.aim - clamp(o.aim - (o.viewAim ?? o.aim), -limit, limit),
    d = distance(p),
    wide = clamp(0.582 / camera.aspect, 1, 1.43)
  const compact = smooth(690, 490, viewport.height)
  const fov = 36 + min(9, (wide - 1) * 12)
  let side = (replay && action && !putt) || cam === 1
  if (cam === 2 && !action) {
    const end = distance(p) > 30 ? o.viewTarget || o.goal || pin : axes(vec(p), vec(pin), 0.5)
    lens(along(end, a, 0, min(48, d * 0.48 + 5), min(16, 0.19 * d + 2)), vec(end), 46, 0.18)
  } else if (putt && !side) {
    const dist = clamp(d * 0.38 + 0.76, 0.94, 3.17) * wide
    const eye = along(p, a, 0.03, 0.18 + dist * 0.266, dist)
    const target = along(p, a, 0, 0.02, -min(1.5, d * 0.35))
    playerLens(eye, target, vec(p), 39, 0.135, orbit, weight, true)
  } else if (side) {
    let eye = along(p, a, replay ? 4.15 : 2.9, 1.27, replay ? 2.46 : 3.53)
    lens(eye, along(p, a, -0.51, 0.994, 0.01), replay ? 33 : 36, 1.48, vec(p))
  } else {
    let d = 4.61 * wide
    const eye = along(p, a, 0.365, 1.55, d)
    const target = along(
      p,
      a,
      camera.aspect < 0.89 ? -0.254 : 0.031,
      0.828 - 0.224 * compact,
      -0.19,
    )
    playerLens(eye, target, vec(p), fov + 1 + compact * 6, 0.42, orbit, weight, false)
  }
}
function follow(s, t, replay, cam, orbit) {
  const { o, events, duration } = s,
    a = o.aim,
    p = o.from
  const f = at(s, t),
    ball = vec(f),
    land = events.find((e) => e.kind === 'bounce' || e.kind === 'water') || s.pos
  const hit = land.t ?? duration,
    left = hit - t,
    d = s.total
  const putt = o.club === 9,
    chip = d < 40
  let visible = false
  const departure = putt ? min(0.7, duration * 0.38) : chip ? 0.49 : 1.06
  if (t < departure) {
    const weight = 1 - smooth(departure * 0.1, departure, t)
    setup(o, cam, t, true, replay, orbit, weight)
    visible = true
    if (!putt && !replay && cam !== 1 && t > 0) {
      // Ease onto the ball by the end of the follow-through. Match its
      // screen position and lens across the cut to the tracking camera.
      const ease = smooth(0.08, chip ? 0.49 : 1.06, t)
      const eye = camera.position
      const forward = camera.getWorldDirection(V())
      const direction = ball.clone().sub(eye).normalize()
      // A wedge climbs out of the frame sooner than a drive. Start
      // following as it climbs, leaving room below the top of the screen.
      const rise = max(0, direction.y - forward.y)
      const limit = camera.fov * (Math.PI / 180) * (viewport.height < 490 ? 0.28 : 0.32)
      const lift = rise > 0 ? 1 - (Math.tanh(rise / limit) * limit) / rise : 0
      camera.lookAt(forward.lerp(direction, mix(lift, 1, ease)).add(eye))
      camera.fov = mix(camera.fov, 34, ease)
      camera.updateProjectionMatrix()
    }
  } else if (putt) {
    const mid = axes(vec(p), vec(pin), 0.57)
    if (t < duration * 0.53 && d > 5.2 && !replay) {
      const eye = along(mid, a, 3.75, 1.14, 1.05)
      lens(eye, ball, 25, 0.65, ball)
    } else {
      const dist = ball.distanceTo(vec(pin)),
        scale = clamp(0.88 + dist * 0.54, 0.83, 3.2)
      let eye = along(pin, a, (replay ? -0.94 : 1.12) * scale, 0.174 + 0.191 * scale, -0.69 * scale)
      let target = ball.clone().lerp(vec(pin), smooth(2, 0, dist) * 0.29)
      target.y += 0.041
      lens(eye, target, clamp(23 + dist * 4, 23, 38), 0.93, ball)
    }
  } else if (!chip && left > (replay ? 0.99 : 0.79)) {
    const u = smooth(0.95, hit - 1, t)
    if (replay) {
      const eye = along(ball, a, 7 + u * 2, 3.46, -1.52 + u * 6)
      lens(eye, ball, 25, 0.82, ball, 0.32)
    } else {
      // Pursuit rig with a damped vertical offset and a look down to the target.
      let next = vec(at(s, t + 0.42))
      let eye = along(ball, a, 2.5 + 2.2 * sin(u * 3.14159), 2.34 + 6 * u, 12.8 + 5 * u)
      let look = ball.clone().lerp(next, 0.16)
      look.y -= 0.86 * (1 - u)
      const settle = cam === 1 ? 1 : smooth(1.06, 1.56, t)
      look.lerp(ball, 1 - settle)
      lens(eye, look, 34 - 3 * u * settle, 0.39, ball, 0.53 * settle)
    }
  } else {
    const close = clamp((t - hit + 1.1) / 2.7)
    let offset = (replay ? -1 : 1) * mix(13.2, 7.1, close)
    const eye = along(land, a, offset, 4.55 - 2.91 * close, -9.3 + close * 1.84)
    let target = ball.clone().lerp(vec(land), 0.095 * (1 - close))
    target.y += 0.15
    if (land.y < 0.1) {
      eye.y = max(eye.y, 3.5)
    }
    lens(eye, target, clamp(25 + max(0, left) * 8, 25, 44), 0.59, ball, 0.26 * clamp(left))
  }
  return visible
}
function fly(t, opening) {
  const span = flyTime() * (opening ? 1 : 1.8)
  const { eye, look, fov } = aerial(t, span, camera.aspect)
  lens(V(...eye), V(...look), fov, 0.14)
}
export function frame({
  o,
  t = 0,
  sim = null,
  cam = 0,
  clock = 0,
  replay = false,
  mode = 'play',
  custom = null,
  glance = 0,
  pose = null,
  streak = true,
  orbit = null,
}) {
  const from = sim ? sim.o.from : o.from
  let p = sim ? at(sim, t) : from
  let show = mode === 'play'
  if (mode === 'intro' || mode === 'tour') fly(clock, mode === 'intro')
  else if (sim) show = follow(sim, t, replay, cam, replay ? null : orbit)
  else setup(o, cam, t, false, false, orbit)
  if (custom) {
    show = !!custom.golfer
    lens(
      vec(custom.eye),
      vec(custom.target),
      custom.fov,
      custom.dof ?? 0.25,
      custom.focus ? vec(custom.focus) : vec(custom.target),
      custom.blur || 0,
    )
  }
  actor.root.visible = show
  const shot = sim ? sim.o : o
  if (show)
    actor.pose(
      from,
      shot.aim,
      pose?.time ?? (sim ? t : -1.16),
      shot.club,
      pose?.power ?? shot.power,
      clock,
      glance,
      pose?.selected,
    )
  peg.visible = from.z === start.z && from.x === start.x && (!sim || t < 0.028)
  if (show || (distance(p) < 25 && p.y - height(p.x, p.z) < 2.2))
    closeGrass(show ? from : sim?.pos || from)
  golfBall.visible =
    mode === 'play' &&
    !(sim && (sim.end === 'water' || sim.end === 'cup') && t > sim.duration - 0.002)
  placeBall(p, sim)
  const wet = sim?.events.find((e) => e.kind === 'water')
  const dirt =
    sim && shot.club !== 9
      ? { ...from, kind: 'divot', mat: lie(from.x, from.z), t: 0, aim: shot.aim }
      : null
  if (dirt && dirt.mat !== 'Bunker' && t > 0.016)
    U.scar.value.set(from.x, -0.026 + from.y, from.z, -1)
  else U.scar.value.y = -100
  const bounce = sim?.events.find((e) => e.mat === 'Bunker')
  const ev = [wet, bounce, dirt].find((e) => e && t >= e.t)
  spray(ev, t - (ev?.t || 0))
  ripple(wet || pin, wet && t >= wet.t ? t - wet.t : 100)
  draw({ ...view, time: clock, player: actor.root, flag: pole })
  return p
}
export function project(p, w = viewport.width, h = viewport.height) {
  const a = vec(p).project(camera)
  return { x: (a.x + 1) * 0.5 * w, y: (1 - a.y) * 0.5 * h, vis: a.z < 1 && a.z > -0.01 }
}
export function trajectory(ctx, sim, t, plan, settings = {}) {
  const w = ctx.canvas.width,
    h = ctx.canvas.height
  ctx.clearRect(0, 0, w, h)
  if (sim && t > 0 && t < sim.duration && sim.o.club !== 9 && settings.tracer) {
    const stop = sim.events.find((e) => e.kind === 'bounce')?.t || sim.duration
    const span = t < 1.06 ? t : min(t, 0.38)
    ctx.lineCap = 'round'
    for (let i = 0; i < 32; i++) {
      const f = i / 32,
        ta = t - span + span * f,
        tb = ta + span / 32
      if (tb >= stop) continue
      let a = project(at(sim, ta), w, h),
        b = project(at(sim, tb), w, h)
      if (i === 31) {
        let d = hypot(b.x - a.x, b.y - a.y) || 1
        b.x -= min(1, (3.4 * h) / 810 / d) * (b.x - a.x)
        b.y -= min(1, (3.4 * h) / 810 / d) * (b.y - a.y)
      }
      if (!a.vis || !b.vis) continue
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.lineWidth = ((1.2 + 2.95 * f) * h) / 860
      ctx.strokeStyle = 'rgba(255,204,101,' + (0.14 + 0.65 * f) + ')'
      ctx.stroke()
    }
  } else if (plan) {
    const o = plan.o,
      p = o.from,
      a = o.aim
    let dist = distance(p),
      n = o.club === 9 ? 18 : 0
    for (let i = 1; i <= n; i++) {
      let d = (i / n) * min(dist, o.club === 9 ? 12 : 4.5)
      let pos = along(p, a, 0, 0, -d)
      pos.y = height(pos.x, pos.z) + 0.016
      let q = project(pos, w, h)
      if (!q.vis) continue
      ctx.fillStyle = 'rgba(253,250,219,' + (0.83 - (0.55 * i) / n) + ')'
      ctx.beginPath()
      ctx.arc(q.x, q.y, ((2.1 - i / n) * h) / 815, 0, TAU)
      ctx.fill()
    }
    if (o.club === 9 && o.level !== 2) {
      let x = 0
      ctx.save()
      ctx.lineWidth = (1.2 * h) / 750
      ctx.strokeStyle = 'rgba(254,213,129,.69)'
      ctx.setLineDash([5, 5])
      ctx.beginPath()
      for (let f of plan.frames) {
        let q = project(f, w, h)
        if (q.vis) ctx.lineTo(q.x, q.y)
      }
      ctx.stroke()
      ctx.restore()
    }
  }
}
