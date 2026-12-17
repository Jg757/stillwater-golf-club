import { view as viewport, watchView } from './viewport.js'
import { portraitReady } from './portrait.js'
import { study } from './study.js'
import { broadcast } from './director.js'
import { camera, renderer, resize, setLakeWind, setTimeOfDay, U } from './render.js'
import { buildHole } from './world.js'
import { showBook, totals, result, number } from './score.js'
import { holes, tees, compass, rounds } from './routing.js'
import {
  backswing,
  downswing,
  returnPosition,
  returnRamp,
  center,
  powerWidth,
  strikeWidth,
  errorAt,
  powerAt,
  meterX,
  fullMark,
  limitFor,
  posePower,
  poseTime,
  release,
  releaseTime,
} from './meter.js'
import { flyTime } from './flyover.js'
import {
  hole,
  pin,
  loc,
  teeSet,
  selectTees,
  start,
  lie,
  lieName,
  distance,
  YARD,
  clamp,
  smooth,
  sin,
  cos,
  hypot,
  abs,
  min,
  max,
} from './course.js'
import {
  stock,
  clubs,
  simulate,
  at,
  DEG,
  MPH,
  localWind,
  putterScale,
  lieCarry,
} from './physics.js'
import { prepareGrass } from './groundcover.js'
import { advice, adviceSteps, finishPlan, demoRound, optionsFor } from './caddie.js'
import { frame, project, trajectory, placeCourse } from './camera.js'
import { bindPlayerCamera } from './player-camera.js'
import { map, loadChart, bindChart, closeChart, forgetChart } from './map.js'
import { readGreen } from './break.js'
import { aimPost, onLine, stockYards } from './range.js'
import { Sound } from './sound.js'

const $ = (s) => document.querySelector('#' + s),
  params = new URLSearchParams(location.search)
const check = params.has('test'),
  capture = params.has('film')
const roundKey = ['front', 'back'].includes(params.get('round')) ? params.get('round') : 'full'
let round = rounds[roundKey]
const scores = Array(holes.length).fill(null),
  bag = [10, 11, 12, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
const levels = ['Relaxed', 'Club', 'Pro']
let saved = null,
  confirmed = false,
  gridEnabled = true
let aimGesture = null,
  rangeHold = null
let choices = [],
  strategy = 0
let o = { ...stock },
  record = [],
  strokes = 0,
  last = null,
  sim = null,
  prevPhase = '',
  phase = 'loading',
  open = false
let cam = 0,
  plan = null,
  post = null,
  tip = null,
  gfx = devicePixelRatio > 1.6 ? 1 : 2,
  tracer = true,
  muted = false,
  audio = null,
  preparedSound = null
const telemetryFields = document.querySelectorAll('#telemetry div span:last-child')
const rpmFormat = new Intl.NumberFormat('en-US')
let t = 0,
  clock = 0,
  active = 0,
  sweepStart = null,
  inputType = '',
  sweepSpan = 0,
  powerSpan = 0,
  lockedX = 0,
  glance = 0,
  angleHeld = 0,
  keys = new Set(),
  fine = false,
  lastInput = 0,
  needsPaint = true,
  screenAt = 0
let messageTimer,
  tracker = 0,
  elapsed = 0,
  fps = 0,
  storedClock = 0,
  fpsEpoch = 0
const doc = document.body,
  lines = $('lines'),
  ink = lines.getContext('2d')
const playerCamera = bindPlayerCamera($('world'), {
  available: () =>
    phase === 'idle' && !open && !$('lesson').open && !$('book').open && !$('confirmGame').open,
  putting: () => putt(),
  stopAiming,
  enter: () => {
    stopAiming()
    cam = 0
    $('angle').title = 'Reset camera (C)'
    $('angle').setAttribute('aria-label', 'Reset camera')
    notice(putt() ? 'Drag to aim the putt' : 'Free camera · Drag to look around', 1500)
    needsPaint = true
  },
})
function textIfChanged(el, value) {
  if (el.textContent !== String(value)) el.textContent = value
}
const txt = (name, value) => textIfChanged($(name), value)
const show = (name, on) => ($(name).hidden = !on)
const putt = () => o.club === 9
const unit = (v, near = false) =>
  near ? (v * 3.28084).toFixed(1) + ' ft' : Math.round(v / YARD) + ' yd'
const short = [
  '5 Iron',
  '6 Iron',
  '7 Iron',
  '8 Iron',
  '9 Iron',
  'PW',
  'SW',
  'LW',
  'Chip',
  'Putter',
  'Driver',
  '3 Wood',
  'Hybrid',
]
const shotNames = ['Draw', 'Straight', 'Fade']
function setPhase(p) {
  stopAiming()
  playerCamera.cancelDrag()
  stopSweepAnimation()
  phase = p
  doc.dataset.phase = p
  // On replay the hidden Watch button can keep focus until the next paint.
  // Re-establish the primary action when the completed hole returns.
  if (p === 'finish' && followingHole()) $('proceed').focus({ preventScroll: true })
  // Keep the last frame of the meter intact while it fades on contact.
  if (p !== 'shot') {
    $('address').dataset.step = p
    txt('swingText', p === 'power' ? 'Set power' : p === 'timing' ? 'Strike' : 'Swing')
  }
  $('address').inert = p === 'shot'
  $('marker').inert = p !== 'idle'
  $('teeQuick').disabled = p !== 'idle'
  $('roundCard').disabled = !['idle', 'finish'].includes(p)
  show('routes', p === 'idle' && choices.length > 1)
  show('leaveRange', !!saved && p === 'idle')
  doc.classList.toggle('practicing', !!saved)
  show('history', !!last && p === 'idle')
  if (p === 'idle' && last)
    txt('lastInfo', feedback(last) + ' · ' + unit(last.total, last.o.club === 9))
  $('map').inert = p !== 'idle'
  doc.classList.toggle('split', choices.length > 1)
  needsPaint = true
  txt(
    'skipText',
    p === 'replay'
      ? 'End replay'
      : p === 'tour'
        ? saved
          ? 'Back to practice'
          : 'Back to round'
        : 'Skip flyover',
  )
  const num = strokes + (p === 'shot' || p === 'finish' ? 0 : 1)
  document.querySelector('#stroke b').textContent = p === 'replay' ? last.number : num
  show('replay', !!last)
  if (p !== 'shot' && p !== 'replay') txt('recap', '')
}
function notice(msg, ms = 1900) {
  clearTimeout(messageTimer)
  txt('message', msg)
  if (msg) messageTimer = setTimeout(() => txt('message', ''), ms)
}
function prepareSound() {
  if (!window.AudioContext) return null
  let ctx
  try {
    ctx = new AudioContext()
    // Some browsers allow playback on load. Keep the course silent until
    // the player interacts even when autoplay would otherwise be allowed.
    ctx.suspend().catch(() => {})
    const sound = new Sound(ctx)
    sound.out.gain.value = 0
    return sound
  } catch {
    ctx?.close().catch(() => {})
    return null
  }
}
function activate() {
  if (muted || capture) return
  if (!audio) {
    audio = preparedSound || prepareSound()
    preparedSound = null
    if (audio) audio.mute = false
  }
  if (audio && audio.ctx.state !== 'running') audio.ctx.resume().catch(() => {})
}
function toggleSound() {
  muted = !muted
  if (!muted) activate()
  if (audio) audio.mute = muted
  document.querySelector('#volume use').setAttribute('href', muted ? '#mute' : '#sound')
  $('audio').checked = !muted
}
function weather() {
  U.breeze.value = clamp(0.16 + o.wind * 0.062, 0.16, 1.23)
  setLakeWind(o.wind)
  const wind = localWind(o.dir)
  U.windDir.value.set(sin(wind * DEG), -cos(wind * DEG))
  const rel = (wind - o.aim / DEG + 720) % 360
  $('needle').style.transform = 'rotate(' + rel + 'deg)'
  const across = sin(rel * DEG) * o.wind,
    along = cos(rel * DEG) * o.wind
  const windNote =
    [
      abs(along) >= 0.5
        ? Math.round(abs(along)) + ' mph ' + (along > 0 ? 'helping' : 'into you')
        : '',
      abs(across) >= 0.5
        ? Math.round(abs(across)) + ' mph ' + (across > 0 ? 'to the right' : 'to the left')
        : '',
    ]
      .filter(Boolean)
      .join(' · ') || 'Calm'
  $('wind').title = windNote + ' · Adjust wind'
  $('wind').setAttribute('aria-label', $('wind').title)
  txt('windNote', 'Hole ' + hole.no + ' heads ' + compass(hole.heading) + '. ' + windNote)
  document.querySelector('#wind b').textContent = o.wind
  $('speed').value = o.wind
  $('direction').value = o.dir
  txt('mph', o.wind + ' mph')
  txt('deg', compass(o.dir) + ' ' + o.dir + '°')
  txt(
    'rule',
    [
      'Up to 103% power. Two presses with automatic contact and suggested aim.',
      'Up to 107% power. Three presses with a center strike and guided putting.',
      'Up to 110% power. Faster return, tighter timing and a moving slope grid on greens.',
    ][o.level],
  )
}
function model(suggestion) {
  // Only putting uses a suggested power. Relaxed still assists with aim.
  const assist = o.level === 0 && !o.manual
  const guide = putt() || assist ? (suggestion ?? advice(o, false, o.goal)) : null
  if (assist) o.aim = guide.aim
  tip = { aim: o.aim, power: putt() ? guide.power : 1 }
  preview()
}
function preview() {
  weather()
  const manual = o.custom && !putt()
  plan = putt() ? simulate({ ...o, power: tip.power, timing: 0, ghost: true }) : null
  post = aimPost(o)
  if (post) post.y = max(post.y, 0.04)
  if (post && phase === 'idle') o.viewTarget = post
  map(o, post)
  let l = lie(o.from.x, o.from.z),
    d = distance(o.from)
  $('routeA').setAttribute('aria-pressed', String(!manual && strategy === 0))
  $('routeB').setAttribute('aria-pressed', String(!manual && strategy === 1))
  const atTee = l === 'Tee' && o.from.x === start.x && o.from.z === start.z,
    unlocked = strokes === 0 && (!!saved || !scores.some(Boolean))
  $('teeQuick').hidden = !atTee || !unlocked
  $('teeQuick').value = teeSet
  $('teeSelect').value = teeSet
  $('teeSelect').disabled = !unlocked
  $('roundSelect').disabled = !unlocked || !!saved
  txt(
    'teeNote',
    saved
      ? 'Practice uses separate tees. Your round is saved until you return.'
      : unlocked
        ? 'Choose your round and tees before your first stroke.'
        : 'Start a new game to change rounds or tees. You can try either tee in practice.',
  )
  const ground = document.querySelector('#lie span')
  ground.hidden = atTee && unlocked
  ground.textContent = atTee ? tees[teeSet].name + ' tees' : lieName(o.from.x, o.from.z, l)
  txt('clubName', short[o.club])
  $('clubName').title = clubs[o.club].name
  const rated = stockYards(o.club)
  if (putt()) txt('carry', unit(putterScale(o.from), true) + ' max')
  else if (l === 'Rough') {
    const yards = Math.round(lieCarry(o.from, o.club))
    txt('carry', rated + ' yd  (−' + (rated - yards) + ')')
  } else txt('carry', rated + ' yd carry')
  txt('shape', shotNames[o.shape + 1])
  $('shape').title = putt() ? 'Toggle slope grid' : 'Change shot shape (Q / E)'
  $('shape').hidden = putt() && o.level !== 2
  if (putt()) txt('shape', gridEnabled ? 'Grid on' : 'Grid off')
  $('prev').disabled = o.club === 10
  document.querySelector('.clubArt use').setAttribute('href', o.club >= 10 ? '#wood' : '#iron')
  $('next').disabled = putt()
  const mark = post || o.goal
  const target = hypot(mark.x - o.from.x, mark.z - o.from.z)
  $('stickReadout').title = post ? 'Drag up for more yards, down for fewer' : ''
  txt('distance', unit(target, !post && target < 20))
  txt('stickRemaining', post ? unit(distance(post)) + ' to pin' : '')
  $('marker').classList.toggle('post', !!post)
  document.querySelector('#marker use').setAttribute('href', post ? '#moveRange' : '#flag')
  $('titleDistance').textContent = unit(d, d < 20)
  $('pinLabel').hidden = !post
  const delta = mark.y - o.from.y
  show('grade', abs(delta) > 0.013)
  document.querySelector('#grade span').textContent =
    abs(delta) < 1 ? Math.round(abs(delta) * 39.37) + ' in' : unit(abs(delta))
  document.querySelector('#grade svg').style.transform = delta > 0 ? 'rotate(180deg)' : ''
  meter()
  needsPaint = true
}
const maxPower = () => limitFor(o.level, o.club)
const turnRatio = () => downswing(o.level, inputType) / backswing(o.level, inputType)
function setNeedle(id, x) {
  $(id).style.transform = 'translateX(' + 100 * x + '%)'
}
function lockPower() {
  const x = meterX(o.power, maxPower())
  setNeedle('tick', x)
  $('fill').style.transform = 'scaleX(' + x + ')'
}
function meter(moving = false) {
  const accuracy = phase === 'timing',
    power = phase === 'power',
    maxP = maxPower()
  const x = accuracy ? 1 - returnPosition(active) : power ? min(active, 2 - active) : 0
  const goal = accuracy ? center : putt() ? tip.power : fullMark(maxP)
  const width = accuracy ? strikeWidth(o.level, o.power) : powerWidth()
  if (!moving) {
    $('stage').style.setProperty('--stock', fullMark(maxP) * 100 + '%')
    $('stockLine').hidden = $('zone').hidden = $('max').hidden = maxP === 1
    txt('max', Math.round(maxP * 100) + '%')
    const zone = $(accuracy ? 'strikeZone' : 'sweet')
    zone.style.width = 100 * width + '%'
    zone.style.left = 100 * (putt() ? clamp(goal, width / 2, 1 - width / 2) : goal) + '%'
    if (!accuracy) $('fill').style.transform = 'scaleX(' + x + ')'
    $('target').classList.toggle('over', accuracy && o.power > 1)
    if (post) txt('advice', ratedLabel())
  }
  if (!sweepAnimations.length) {
    if (moving && power) $('fill').style.transform = 'scaleX(' + x + ')'
    setNeedle(accuracy ? 'returnTick' : 'tick', x)
  }
  if (moving && accuracy) return
  const load = powerAt(active, maxP)
  if (power) $('target').classList.toggle('over', load > 1)
  txt(
    'phaseHint',
    accuracy ? 'Strike at center' : !power ? 'Power' : load > 1 ? 'Overpower' : 'Set power',
  )
  txt(
    'target',
    accuracy
      ? 'Power ' + Math.round(o.power * 100) + '%'
      : power
        ? Math.round(load * 100) + '%'
        : putt()
          ? 'Target ' + Math.round(tip.power * 100) + '%'
          : ratedLabel(),
  )
}
const ratedLabel = () => '100% · ' + stockYards(o.club) + ' yd'
function setMark(x, z) {
  if (phase !== 'idle' || open || !post) return
  const p = o.from
  x = clamp(x, -87, 87)
  z = clamp(z, pin.z - 45, 32)
  const d = hypot(x - p.x, p.z - z)
  if (d < 0.06) return
  o.manual = true
  o.aim = Math.atan2(x - p.x, p.z - z)
  o.custom = true
  o.goal = loc(x, z)
  preview()
}
function rangeOnLine(d, aim) {
  const mark = onLine(o.from, aim, d)
  setMark(mark.x, mark.z)
}
function changeRange(dir) {
  if (!post || phase !== 'idle' || open) return
  rangeOnLine(hypot(post.x - o.from.x, post.z - o.from.z) + dir * YARD, o.aim)
}
function stopAiming() {
  if (!aimGesture && !rangeHold) return
  aimGesture = rangeHold = null
  $('marker').classList.remove('adjusting', 'lift')
  needsPaint = true
}
function bindAiming() {
  const stick = $('marker')
  const ready = () => phase === 'idle' && !open && !aimGesture && !rangeHold
  for (const [id, dir] of [
    ['stickNear', -1],
    ['stickFar', 1],
  ]) {
    const button = $(id)
    button.onpointerdown = (e) => {
      e.stopPropagation()
      if (!e.isPrimary || e.button !== 0 || !ready() || !post) return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      rangeHold = { id: e.pointerId, dir, next: performance.now() + 365 }
      stick.classList.add('adjusting')
      changeRange(dir)
    }
    button.onclick = (e) => {
      if (e.detail === 0 && !e.pointerType && ready()) changeRange(dir)
    }
  }
  function drag(e) {
    const g = aimGesture
    if (!g || e.pointerId !== g.id || phase !== 'idle' || open) return
    const dx = (e.clientX - g.x) * viewport.scale
    const dy = (g.y - e.clientY) * viewport.scale
    // Ignore small cross-axis slips of a thumb when setting distance or line.
    const pad = g.touch ? 5 : 2
    if (max(abs(dx), abs(dy)) <= pad && !g.moved) return
    const steer = Math.sign(dx) * max(0, abs(dx) - pad)
    const stretch = Math.sign(dy) * max(0, abs(dy) - pad)
    const precision = e.shiftKey ? 0.2 : 1
    const angle = g.aim + steer * 0.00088 * precision
    if (!post || (!stretch && !g.ranged)) {
      if (angle !== o.aim) point(angle - o.aim)
    } else {
      g.ranged = true
      const rate = clamp(g.d / 600, 0.046, 0.55)
      rangeOnLine(g.d + stretch * rate * precision, angle)
    }
    g.moved = true
  }
  for (const area of [stick, $('world')]) {
    area.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || !ready() || (area === stick && !post)) return
      e.preventDefault()
      area.setPointerCapture(e.pointerId)
      const touch = e.pointerType !== 'mouse'
      aimGesture = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        aim: o.aim,
        touch,
        d: post ? hypot(post.x - o.from.x, post.z - o.from.z) : 0,
      }
      if (post) {
        stick.classList.add('adjusting')
        stick.classList.toggle('lift', touch && area === stick)
        needsPaint = true
      }
    }
    area.onpointermove = drag
    area.onpointerup =
      area.onpointercancel =
      area.onlostpointercapture =
        (e) => {
          if (e.pointerId !== (aimGesture || rangeHold)?.id) return
          if (e.type === 'pointerup' && aimGesture) drag(e)
          stopAiming()
        }
  }
}
function targetSettings(settings, from, { club, goal }) {
  const aim = Math.atan2(goal.x - from.x, from.z - goal.z)
  return {
    ...settings,
    from,
    goal,
    aim,
    viewAim: aim,
    viewTarget: goal,
    manual: false,
    custom: false,
    club,
    timing: 0,
    power: 1,
    shape: 0,
  }
}
function setTarget(index, suggestion) {
  strategy = index
  o = targetSettings(o, o.from, choices[index])
  for (const [i, choice] of choices.entries()) {
    const button = $(i ? 'routeB' : 'routeA')
    button.textContent = choice.label
    button.setAttribute('aria-pressed', String(i === index))
  }
  model(suggestion)
}
// A stroke already has an immutable endpoint when its animation begins.
// Work towards the next club suggestion one simulation at a time. Nothing
// in the running stroke, replay, HUD or scoring reads this pending plan.
let nextLie = null
function* planLie(from, settings) {
  const routes = optionsFor(from)
  let index = 0
  // Prefer the green on Eagle Bay only if a clean three-wood can reach it.
  if (hole.no === 9 && routes.length === 2 && lie(from.x, from.z) === 'Fairway') {
    const reach = (yield* adviceSteps(
      { ...settings, from, club: 11, shape: 0, timing: 0 },
      false,
      pin,
    )).shot
    if (
      reach.end === 'rest' &&
      reach.remain < 10 &&
      ['Green', 'Fringe'].includes(lie(reach.pos.x, reach.pos.z))
    )
      index = 1
  }
  const target = targetSettings(settings, from, routes[index])
  const suggestion =
    target.club === 9 || target.level === 0 ? yield* adviceSteps(target, false, target.goal) : null
  return { routes, index, suggestion }
}
function prepareLie() {
  if (phase === 'intro') {
    prepareGrass(o.from, performance.now() + 1.3)
    return
  }
  if (!live() || (sim.end !== 'rest' && sim.end !== 'cup')) return
  // The putting camera moves away from the player early. Start its turf
  // during the takeaway and keep the impact frames free of extra work.
  if (sim.o.club === 9 ? Math.abs(t) < 0.1 : t < Math.min(1.06, sim.duration * 0.12)) return
  const deadline = performance.now() + 1.65
  if (phase === 'shot' || sim.remain < 25) prepareGrass(sim.pos, deadline)
  if (phase === 'replay' || sim.end === 'cup' || performance.now() >= deadline) return
  if (!nextLie) nextLie = { shot: sim, steps: planLie(sim.pos, { ...o }), result: null }
  while (!nextLie.result && performance.now() < deadline) {
    const step = nextLie.steps.next()
    if (step.done) nextLie.result = step.value
  }
}
function address(from) {
  const job = nextLie && nextLie.shot === sim && from === sim.pos ? nextLie : null
  const setup = job?.result ?? finishPlan(job?.steps ?? planLie(from, o))
  nextLie = null
  t = 0
  cam = 0
  sim = null
  active = 0
  glance = 0
  sweepStart = null
  o = { ...o, from }
  choices = setup.routes
  setPhase('idle')
  setTarget(setup.index, setup.suggestion)
}
function titles() {
  const n = number(hole.no)
  $('plan').setAttribute(
    'aria-label',
    'Hole ' +
      hole.no +
      ', ' +
      hole.name +
      '. Tap or drag the target to aim. Pinch or scroll to zoom.',
  )
  document.title = hole.name + ' · Stillwater Golf Club'
  txt('holeName', hole.name)
  $('details').innerHTML =
    'Hole ' +
    n +
    ' <i></i> Par ' +
    hole.par +
    ' <i></i> <span id="titleDistance"></span><span id="pinLabel"> to pin</span>'
  txt('introTitle', hole.name)
  txt(
    'introFacts',
    'Hole ' +
      n +
      '   /   Par ' +
      hole.par +
      '   /   ' +
      (teeSet === 'regular' ? hole.yards : hole.championship) +
      ' yards',
  )
  txt('introClub', tees[teeSet].name + ' tees   ·   ' + compass(hole.heading))
  $('intro').style.opacity = 1
  txt('introNote', hole.note)
  txt('vsPar', saved ? 'Practice' : totals(scores).over)
}
function reset(opening = false) {
  audio?.cancel()
  resetPlayerCamera(true)
  forgetChart()
  closeChart()
  nextLie = null
  if (!saved) scores[hole.no - 1] = null
  titles()
  record = []
  strokes = 0
  last = null
  notice('')
  clock = 0
  address(start)
  if (opening) setPhase('intro')
}
const distanceToMark = () => hypot(o.from.x - o.goal.x, o.from.z - o.goal.z)
function point(delta) {
  if (phase !== 'idle') return
  o.manual = true
  o.aim += delta
  if (o.custom && !putt()) {
    const d = distanceToMark()
    return rangeOnLine(d, o.aim)
  }
  preview()
}
function club(by) {
  if (phase !== 'idle') return
  o.club = bag[clamp(bag.indexOf(o.club) + by, 0, bag.length - 1)]
  if (putt()) {
    o.shape = 0
    o.goal = pin
    o.custom = false
  }
  model()
}
function shape(by = 1) {
  if (phase !== 'idle' || putt()) return
  o.shape = ((o.shape + 4 + by) % 3) - 1
  model()
}
function view(n) {
  if (phase !== 'idle') return
  if (playerCamera.active) {
    resetPlayerCamera()
    cam = n ?? 0
  } else cam = n ?? (cam + 1) % 3
  notice([putt() ? 'Putting view' : 'Player view', 'Tee camera', 'Target preview'][cam], 900)
  needsPaint = true
}
function resetPlayerCamera(immediate) {
  playerCamera.reset(immediate)
  $('angle').title = 'Change camera (C)'
  $('angle').setAttribute('aria-label', 'Change camera')
}
function live() {
  return ['shot', 'replay'].includes(phase)
}
// Both the displayed marker and the press use the same clock. A slow
// paint must not decide which frame a tap belongs to.
function pressTime(event) {
  const stamp = event.timeStamp
  const relative = stamp > 1e12 ? stamp - performance.timeOrigin : stamp
  return Number.isFinite(relative) && relative > 0 ? relative : performance.now()
}
// Let the compositor slide the touch meter even when the course needs a
// longer frame. Its timeline and the shot calculation share the press time.
const sweepAnimations = []
function stopSweepAnimation() {
  for (const motion of sweepAnimations) motion.cancel()
  sweepAnimations.length = 0
}
function beginSweep(name, when) {
  active = 0
  sweepStart = when
  setPhase(name)
  const out = name === 'power'
  const mark = fullMark(maxPower())
  sweepSpan = out ? backswing(o.level, inputType) / mark : downswing(o.level, inputType)
  if (out) powerSpan = sweepSpan
  if (!$('tick').animate) return
  const end = out ? 2 - mark : 1
  // Equal spacing of the two Bezier time handles gives the exact quadratic
  // used by returnPosition. Every other segment is linear.
  const frames = out
    ? mark === 1
      ? [
          [0, 0],
          [1, 1],
        ]
      : [
          [0, 0],
          [1 / end, 1],
          [1, mark],
        ]
    : [
        [0, 1, 'cubic-bezier(.333333,0,.666667,.333333)'],
        [returnRamp, 1 - returnPosition(returnRamp)],
        [1 - returnRamp, returnPosition(returnRamp), 'cubic-bezier(.333333,.666667,.666667,1)'],
        [1, 0],
      ]
  function slide(id, transform) {
    const motion = $(id).animate(
      frames.map(([offset, x, easing = 'linear']) => ({ transform: transform(x), offset, easing })),
      { duration: sweepSpan * 1000 * end, fill: 'both' },
    )
    motion.startTime = when
    sweepAnimations.push(motion)
  }
  slide(out ? 'tick' : 'returnTick', (x) => 'translateX(' + x * 100 + '%)')
  if (out) slide('fill', (x) => 'scaleX(' + x + ')')
}
function sampleSweep(when, dt = 0) {
  // Offline playback can advance the game by a precise interval.
  if (when == null) {
    sweepStart = null
    stopSweepAnimation()
  }
  active = clamp(
    sweepStart == null ? active + dt / sweepSpan : (when - sweepStart) / (sweepSpan * 1000),
    0,
    phase === 'power' && maxPower() > 1 ? 2 : 1,
  )
}
function cancelMeter() {
  if (phase !== 'power' && phase !== 'timing') return
  active = 0
  sweepStart = null
  setPhase('idle')
  preview()
}
function expired() {
  return phase === 'power' && maxPower() > 1 && active >= 2 - fullMark(maxPower())
}
function abandon() {
  cancelMeter()
  notice('Power window passed · Try again', 1600)
  lastInput = performance.now() + 230
}
function hit(when = performance.now(), type = '') {
  if (open || $('lesson').open || $('book').open || $('confirmGame').open) return
  if (['intro', 'tour', 'replay'].includes(phase)) {
    skip()
    return
  }
  if (phase === 'idle') {
    if (when < lastInput) return
    closeChart()
    activate()
    notice('')
    if (cam === 2) cam = 0
    inputType = type
    keys.clear()
    angleHeld = 0
    beginSweep('power', when)
    meter()
    return
  }
  if (phase !== 'power' && phase !== 'timing') return
  sampleSweep(when)
  if (expired()) return abandon()
  if (phase === 'timing') return complete()
  lockedX = active
  o.power = clamp(powerAt(active, maxPower()), 0.007, maxPower())
  lockPower()
  if (o.level === 0) strike(0)
  else {
    beginSweep('timing', when)
    meter()
  }
}
function complete() {
  const position = returnPosition(active)
  setNeedle('returnTick', 1 - position)
  strike(
    errorAt(position, o.level, o.power, putt()),
    Math.round((active - center) * sweepSpan * 1000) || 0,
  )
}
function feedback(s) {
  const hit =
    s.o.level === 0
      ? 'Auto'
      : s.o.timing === 0
        ? 'Pure'
        : abs(s.ms || 0) + ' ms ' + (s.o.timing < 0 ? 'early' : 'late')
  return Math.round(100 * s.o.power) + '% · ' + hit
}
function strike(timing, ms = 0) {
  o.timing = timing
  let result = simulate(o)
  result.ms = ms
  result.strategy = strategy
  if (phase === 'timing' || phase === 'power') {
    const travel = phase === 'timing' ? active : 0
    const span = downswing(o.level, inputType)
    result.release = release(o.club, o.power, travel, span, turnRatio())
    result.release.lockedFor = travel * span
  }
  result.contactTime = result.release?.start ?? -1.16
  strokes++
  result.number = strokes
  record.push(result)
  last = result
  play(result, false)
}
function play(shot, replay) {
  nextLie = null
  sim = shot
  t = replay ? -1.16 : shot.contactTime
  screenAt = performance.now()
  notice('')
  txt('recap', '')
  if (replay) prevPhase = phase
  setPhase(replay ? 'replay' : 'shot')
  audio?.cancel()
  if (audio) audio.shot(sim, audio.ctx.currentTime - t * (replay ? 2 : 1), replay ? 2 : 1)
  const putting = shot.o.club === 9
  txt('apexLabel', putting ? 'To pin' : 'Apex')
  show('spinField', !putting)
  telemetryFields[1].textContent = Math.round(shot.info.speed / MPH) + ' mph'
  if (!putting) {
    telemetryFields[2].textContent = unit(shot.apex, true)
    telemetryFields[3].textContent = rpmFormat.format(Math.round(shot.info.rpm)) + ' rpm'
  }
}
function replay() {
  if (last && ['idle', 'finish'].includes(phase) && !open) {
    activate()
    play(last, true)
  }
}
function resume() {
  sim = prevPhase === 'finish' ? last : null
  cam = 0
  t = sim ? sim.duration + 1.9 : 0
  setPhase(prevPhase || 'idle')
  meter()
}
function skip() {
  if (phase === 'intro') {
    setPhase('idle')
    clock = 0
  } else if (phase === 'tour') {
    clock = storedClock
    setPhase(prevPhase || 'idle')
  } else if (phase === 'replay') {
    audio?.cancel()
    resume()
  }
}
function next(returning = false) {
  if (phase === 'replay') {
    resume()
    return
  }
  const { pos, end } = sim
  if (end === 'cup') {
    if (!saved) scores[hole.no - 1] = strokes
    setPhase('finish')
    const total = totals(scores)
    const delta = strokes - hole.par
    txt('resultName', (saved ? 'Practice' : 'Hole ' + number(hole.no)) + '  /  ' + hole.name)
    document.querySelector('#scorecard h1').textContent = result(strokes, hole.par)
    txt(
      'scoreline',
      strokes +
        (strokes === 1 ? ' stroke' : ' strokes') +
        '   ·   ' +
        (delta === 0 ? 'Even par' : abs(delta) + (delta > 0 ? ' over par' : ' under par')),
    )
    txt('vsPar', saved ? 'Practice' : total.over)
    txt(
      'summary',
      saved
        ? 'View scorecard  ›'
        : (total.count === round.count || hole.no === 9
            ? (hole.no === 9 ? 'Front nine' : round.name) + '  ·  ' + total.strokes + ' strokes'
            : 'Through ' + total.count) +
            '  ·  ' +
            total.over +
            '   /   Scorecard  ›',
    )
    const nextHole = followingHole()
    const button = $('proceed')
    button.removeAttribute('aria-keyshortcuts')
    txt('proceed', saved ? 'Return to round' : 'New game')
    if (nextHole) {
      txt('proceed', 'Next  ·  ' + number(nextHole.no) + '  ' + nextHole.name)
      const hint = document.createElement('kbd')
      hint.textContent = 'Return'
      hint.setAttribute('aria-hidden', 'true')
      button.append(hint)
      button.setAttribute('aria-keyshortcuts', 'Enter')
    }
    $('results').innerHTML = record
      .map(
        (s) =>
          '<div><span>' +
          s.number +
          ' &nbsp; ' +
          short[s.o.club] +
          '</span><span>' +
          unit(s.total, s.total < 20) +
          '</span><span>' +
          (s.end === 'cup'
            ? 'Holed'
            : s.end === 'water'
              ? 'Water +1'
              : s.end === 'out'
                ? 'OB +1'
                : lieName(s.pos.x, s.pos.z)) +
          '</span></div>',
      )
      .join('')
    txt('watch', last.o.club === 9 ? 'Replay putt' : 'Replay shot')
    if (!saved && total.count === round.count && !returning) book()
    return
  }
  const relief = end === 'water' || end === 'out'
  if (relief) strokes++
  address(relief ? sim.o.from : pos)
  if (relief)
    notice((end === 'water' ? 'Water' : 'Out of bounds') + '  ·  +1 penalty  ·  Play again', 3050)
  else {
    audio?.steps(lie(pos.x, pos.z))
    if (putt() && o.level !== 0 && (o.level === 1 || gridEnabled))
      notice(
        o.level === 2
          ? 'Arrows flow downhill · Faster means steeper'
          : 'Read the break along the gold line',
        2400,
      )
  }
}
function telemetry(pos) {
  let s = sim,
    p = s.o.from,
    isPutt = s.o.club === 9
  textIfChanged(telemetryFields[0], unit(hypot(pos.x - p.x, pos.z - p.z), isPutt))
  if (isPutt)
    textIfChanged(telemetryFields[2], unit(t >= s.duration ? s.remain : distance(pos), true))
  if (t > sim.duration - 0.005)
    txt(
      'recap',
      s.end === 'water'
        ? 'Water  ·  +1 penalty'
        : s.end === 'out'
          ? 'Out of bounds  ·  +1 penalty'
          : s.end === 'cup'
            ? 'Holed'
            : lieName(s.pos.x, s.pos.z) + '  ·  ' + unit(s.remain, s.remain < 20) + ' to pin',
    )
  else txt('recap', phase === 'replay' ? 'Replay  ·  ½ speed' : feedback(s))
}
function retry() {
  if (!last || !['idle', 'finish'].includes(phase) || open) return
  const previous = record.pop(),
    prior = previous.o
  audio?.cancel()
  last = record.at(-1) || null
  if (!saved && phase === 'finish') {
    scores[hole.no - 1] = null
    txt('vsPar', totals(scores).over)
  }
  strokes = previous.number - 1
  nextLie = null
  forgetChart()
  closeChart()
  address(prior.from)
  strategy = previous.strategy
  setTarget(strategy)
  Object.assign(o, {
    goal: prior.goal,
    custom: prior.custom,
    manual: prior.manual,
    club: prior.club,
    shape: prior.shape,
    aim: prior.aim,
    viewAim: prior.viewAim,
    viewTarget: prior.viewTarget,
  })
  model()
  notice('Retry · ' + short[o.club], 1050)
}
function travel(no, restore = null) {
  if (phase === 'loading') return
  keys.clear()
  angleHeld = 0
  audio?.cancel()
  notice('')
  forgetChart()
  closeChart()
  nextLie = null
  txt('preparing', 'Hole ' + number(no) + '  /  ' + holes[no - 1].name)
  setPhase('loading')
  requestAnimationFrame(() =>
    requestAnimationFrame(async () => {
      const ready = loadChart(no)
      const set = restore?.teeSet || teeSet
      if (hole.no !== no) buildHole(no, set)
      else if (teeSet !== set) {
        selectTees(set)
        placeCourse()
      }
      await ready
      if (restore) {
        const { round: previous, shot, log, count, finish, routeIndex } = restore
        saved = null
        titles()
        last = shot
        record = log
        strokes = count
        address(previous.from)
        if (strategy !== routeIndex) setTarget(routeIndex)
        Object.assign(o, {
          club: previous.club,
          aim: previous.aim,
          shape: previous.shape,
          manual: previous.manual,
          custom: previous.custom,
          goal: previous.goal,
          viewAim: previous.viewAim,
          viewTarget: previous.viewTarget,
        })
        model()
        if (finish) {
          sim = last
          t = sim.duration + 1.9
          next(true)
        }
      } else reset(!check)
      paint()
      screenAt = performance.now()
    }),
  )
}
function practice(no) {
  if (!saved)
    saved = {
      no: hole.no,
      teeSet,
      round: { ...o },
      shot: last,
      log: record,
      count: strokes,
      finish: phase === 'finish',
      routeIndex: strategy,
    }
  travel(no)
}
function resumeRound() {
  if (saved) travel(saved.no, saved)
}
function book() {
  if (!['idle', 'finish'].includes(phase) || $('book').open) return
  if (open) settings(false)
  keys.clear()
  angleHeld = 0
  stopAiming()
  closeChart()
  showBook(hole.no, scores, !!saved, { play: practice, resume: resumeRound }, round)
}
// No course shortcut advances a live shot, exits practice or starts a new game.
function followingHole() {
  return phase === 'finish' && !saved && hole.no < round.last ? holes[hole.no] : null
}
function proceed() {
  if (phase !== 'finish' || open || $('book').open) return
  if (saved) return resumeRound()
  const nextHole = followingHole()
  if (nextHole) travel(nextHole.no)
  else newGame()
}
function requestNewGame() {
  if (saved || strokes || scores.some(Boolean)) {
    txt(
      'gameWarning',
      saved
        ? 'This ends practice and clears your round. You’ll start on Hole ' +
            round.first +
            ' with your current settings.'
        : 'This clears your scorecard and starts you on Hole ' +
            round.first +
            '. Your tees and settings stay the same.',
    )
    $('confirmGame').showModal()
  } else newGame()
}
function newGame() {
  if (phase === 'loading') return
  $('confirmGame').close()
  $('book').close()
  if (open) settings(false)
  saved = null
  nextLie = null
  prevPhase = ''
  scores.fill(null)
  $('info').open = false
  travel(round.first)
}
function settings(value) {
  if (phase === 'loading' || value === open) return
  if (value) {
    stopAiming()
    playerCamera.cancelDrag()
    cancelMeter()
    closeChart()
    notice('')
  }
  // Pause a live stroke, including scheduled impact sounds. Only offer
  // resume and new game here so changes can't affect a stroke in flight.
  if (live() && audio) {
    if (value) audio.ctx.suspend()
    else audio.ctx.resume()
  }
  if (value && ['intro', 'tour'].includes(phase)) skip()
  if (value && phase === 'finish') $('roundSelect').disabled = $('teeSelect').disabled = true
  open = value
  doc.classList.toggle('open', value)
  for (const id of [
    'bug',
    'tools',
    'routes',
    'leaveRange',
    'skip',
    'address',
    'history',
    'fast',
    'scorecard',
  ])
    $(id).inert = value
  if (open) {
    $('settings').scrollTop = 0
    $('exit').focus({ preventScroll: true })
    weather()
    keys.clear()
    angleHeld = 0
  } else {
    screenAt = performance.now()
    if (phase === 'idle') model()
    confirmed = false
    txt('restart', 'Restart hole')
    document.activeElement?.blur()
  }
}
function fit() {
  resize(gfx)
  const dpr = min(2, devicePixelRatio)
  lines.width = viewport.width * dpr
  lines.height = viewport.height * dpr
  needsPaint = true
}
// The guide runs on its own CSS clock. Opening it never starts a shot.
function lesson() {
  if (phase !== 'idle' || open) return
  const panel = $('lesson'),
    relaxed = o.level === 0
  const target = Math.round((tip?.power || 1) * 100)
  txt('currentClub', short[o.club])
  txt('lessonMode', levels[o.level] + (saved ? ' practice' : ' mode'))
  const limit = maxPower()
  txt(
    'lessonPower',
    (putt()
      ? 'Press at gold for ' + target + '%. The meter stops at 100%.'
      : 'Gold marks 100% · ' +
        stockYards(o.club) +
        ' yd carry in calm, level conditions. ' +
        (limit === 1
          ? 'Press earlier for a shorter chip.'
          : 'Press earlier to take some off or enter orange for up to ' +
            Math.round(limit * 100) +
            '%. The stick only measures yardage.')) + (relaxed ? ' Contact is automatic.' : ''),
  )
  txt(
    'shortcut',
    putt()
      ? 'Drag sideways on the green or use the aim buttons. Press T to retry a shot.'
      : 'Open the yardage book with B. Drag to aim, pinch or scroll to zoom. Press T to retry a shot.',
  )
  show('lessonContact', !relaxed)
  txt(
    'lessonAim',
    putt()
      ? o.level === 2
        ? 'Arrows run downhill. Faster arrows show a steeper break.'
        : 'White dots show aim. Gold shows the roll.'
      : 'Drag the stick or fairway up for more yards, down for fewer, or sideways to aim. Tap − or + to adjust one yard.',
  )
  $('powerExample').style.setProperty(
    '--stop',
    100 * (putt() ? clamp(tip.power, 0.02, 0.98) : fullMark(limit)) + '%',
  )
  $('powerExample').style.setProperty('--stock', fullMark(limit) * 100 + '%')
  $('strikeExample').style.setProperty('--zone', 100 * strikeWidth(o.level, tip?.power) + '%')
  keys.clear()
  angleHeld = 0
  panel.showModal()
}
function roundLabels() {
  for (const opt of $('teeSelect').options) {
    opt.textContent =
      tees[opt.value].name + ' · ' + round[opt.value].toLocaleString('en-US') + ' yd'
  }
}
function bind() {
  $('roundSelect').value = roundKey
  roundLabels()
  $('roundSelect').onchange = () => {
    if (phase !== 'idle' || saved || strokes || scores.some(Boolean)) return
    round = rounds[$('roundSelect').value]
    roundLabels()
    if (round.first !== hole.no) newGame()
  }
  bindChart({
    place: setMark,
    adjust: changeRange,
    idle: () => phase === 'idle' && !open,
    reset: () => setTarget(strategy),
    reflow: () => {
      needsPaint = true
    },
  })
  const panel = $('lesson')
  for (const select of [$('teeQuick'), $('teeSelect')]) {
    select.onchange = () => {
      if (phase !== 'idle' || strokes || (!saved && scores.some(Boolean))) return
      selectTees(select.value)
      placeCourse()
      reset()
      if (!open) select.blur()
    }
  }
  $('how').onclick = lesson
  $('routeA').onclick = () => setTarget(0)
  $('routeB').onclick = () => setTarget(1)
  $('leaveRange').onclick = resumeRound
  $('proceed').onclick = proceed
  $('roundCard').onclick = $('summary').onclick = $('openCard').onclick = book
  $('retry').onclick = retry
  $('fast').onclick = () => {
    if (phase === 'shot' && !open) {
      audio?.cancel()
      next()
    }
  }
  $('dismissLesson').onclick = $('doneLesson').onclick = () => panel.close()
  panel.onclick = (e) => {
    if (e.target !== panel) return
    const r = panel.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      panel.close()
  }
  $('newGame').onclick = requestNewGame
  $('cancelGame').onclick = () => $('confirmGame').close()
  $('startGame').onclick = $('cardNew').onclick = newGame
  const bar = $('swingBar')
  for (const control of [$('swing'), bar]) {
    control.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return
      e.preventDefault()
      hit(pressTime(e), e.pointerType)
    }
    // Preserve the native non-pointer activation used by assistive tech.
    // Compatibility clicks after a finger, mouse or pen lifts do nothing.
    control.onclick = (e) => {
      if (e.detail === 0 && !e.pointerType) hit(pressTime(e))
    }
  }
  $('skip').onclick = skip
  $('watch').onclick = $('replay').onclick = replay
  $('exit').onclick = $('resume').onclick = $('curtain').onclick = () => settings(false)
  $('menu').onclick = $('wind').onclick = () => settings(true)
  $('volume').onclick = $('audio').onchange = toggleSound
  $('again').onclick = retry
  $('restart').onclick = () => {
    if (strokes && !confirmed) {
      confirmed = true
      txt('restart', 'Discard current score and restart')
      return
    }
    settings(false)
    reset()
  }
  $('walk').onclick = () => {
    settings(false)
    storedClock = clock
    clock = 0
    prevPhase = phase
    setPhase('tour')
  }
  $('fullscreen').onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen?.()
  }
  for (let [id, field] of [
    ['level', 'level'],
    ['speed', 'wind'],
    ['direction', 'dir'],
    ['stimp', 'stimp'],
  ]) {
    $(id).oninput = () => {
      o[field] = Number($(id).value)
      weather()
      if (field === 'wind' || field === 'dir') needsPaint = true
    }
  }
  $('daylight').onchange = () => {
    setTimeOfDay($('daylight').value)
    needsPaint = true
  }
  $('quality').value = gfx
  $('quality').onchange = () => {
    gfx = Number($('quality').value)
    fit()
  }
  $('tracer').onchange = () => {
    tracer = $('tracer').checked
  }

  $('angle').onclick = () => view()
  $('prev').onclick = () => club(-1)
  $('next').onclick = () => club(1)
  $('shape').onclick = () => {
    if (putt() && o.level === 2) {
      gridEnabled = !gridEnabled
      preview()
    } else shape()
  }
  for (let [id, dir] of [
    ['left', -1],
    ['right', 1],
  ]) {
    let b = $(id)
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId)
      point(dir * 0.0021)
      angleHeld = dir
      elapsed = 0
    }
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => (angleHeld = 0)
  }
  bindAiming()
  addEventListener(
    'pointerdown',
    (e) => {
      if (!open && e.target !== $('audio')) activate()
    },
    { passive: true },
  )
  // Touch browsers may grant audio playback only after the first lift.
  // Retrying audio here has no effect on the meter.
  addEventListener(
    'pointerup',
    () => {
      if (!open && audio?.ctx.state === 'suspended') activate()
    },
    { passive: true },
  )
  addEventListener('keydown', (e) => {
    if ($('lesson').open || $('book').open || $('confirmGame').open || phase === 'loading') {
      if (e.code === 'Space' && e.repeat) e.preventDefault()
      return
    }
    if (e.code === 'Escape') {
      if (phase === 'power' || phase === 'timing') cancelMeter()
      else if (!open && ['intro', 'tour', 'replay'].includes(phase)) skip()
      else if (!closeChart()) settings(!open)
      return
    }
    if (open || e.target?.tagName === 'SELECT') return
    // Keep native keyboard activation on focused controls such as Replay.
    if (
      e.key === 'Enter' &&
      followingHole() &&
      !e.isComposing &&
      !e.altKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      (e.target === doc || e.target === $('proceed') || e.target === $('swing'))
    ) {
      e.preventDefault()
      if (!e.repeat) proceed()
      return
    }
    if (e.code === 'Space' || (e.key === 'Enter' && e.target === $('swing'))) {
      e.preventDefault()
      if (!e.repeat) hit(pressTime(e))
      return
    }
    if (e.code.startsWith('Arrow')) e.preventDefault()
    if (e.repeat) return
    if (e.code !== 'KeyM') activate()
    if (['ArrowLeft', 'ArrowRight'].includes(e.code)) {
      keys.add(e.code)
      elapsed = 0
      point((e.code === 'ArrowLeft' ? -1 : 1) * 0.0021 * (e.shiftKey ? 0.2 : 1))
    }
    fine = e.shiftKey
    switch (e.code) {
      case 'ArrowDown':
        club(1)
        break
      case 'ArrowUp':
        club(-1)
        break
      case 'KeyQ':
        shape(-1)
        break
      case 'KeyE':
        shape(1)
        break
      case 'KeyC':
        view()
        break
      case 'KeyM':
        toggleSound()
        break
      case 'KeyB':
        if (phase === 'idle' && post) $('expand').click()
        break
      case 'KeyS':
        book()
        break
      case 'KeyT':
        retry()
        break
      case 'BracketLeft':
      case 'BracketRight':
        changeRange(e.code === 'BracketLeft' ? -1 : 1)
        break
      case 'KeyR':
        replay()
        break
      case 'KeyH':
        settings(true)
        $('info').open = true
        break
    }
  })
  addEventListener('keyup', (e) => {
    keys.delete(e.code)
    fine = e.shiftKey
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopAiming()
      playerCamera.cancelDrag()
      cancelMeter()
    }
  })
  addEventListener('blur', () => {
    stopAiming()
    playerCamera.cancelDrag()
    cancelMeter()
    keys.clear()
    angleHeld = 0
  })
  watchView(fit)
}
function advance(dt, stamp) {
  clock += dt
  if (playerCamera.step(dt)) needsPaint = true
  if (phase !== 'power') glance = max(0, glance - dt * 4)
  if (phase === 'intro') {
    $('intro').style.opacity = clamp((5.6 - clock) / 1.1)
    if (clock > flyTime() + 0.8) skip()
  } else if (phase === 'tour' && clock > flyTime() * 1.8 + 1.2) skip()
  if (phase === 'idle') {
    if (rangeHold && stamp >= rangeHold.next) {
      changeRange(rangeHold.dir)
      rangeHold.next = stamp + 78
    }
    let a = angleHeld + Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))
    if (a) {
      elapsed += dt
      if (elapsed > 0.165) point(dt * a * (fine ? 0.041 : 0.248) * clamp(elapsed * 2, 0.39, 1))
    }
  } else if (phase === 'power' || phase === 'timing') {
    sampleSweep(stamp, dt)
    if (expired()) return abandon()
    if (phase === 'timing' && active >= 1) complete()
    else meter(true)
  } else if (live()) {
    t += dt * (phase === 'replay' ? 0.5 : 1)
    if (t >= sim.duration + (phase === 'replay' ? 0.7 : 1.62)) next()
  }
  prepareLie()
  if (audio && audio.ctx.state === 'running')
    audio.environment(
      o.wind,
      audio.ctx.currentTime + 0.65,
      clamp(1 - camera.position.y / 21, 0.16, 0.94),
    )
}
// The foot of the stick stays at the projected carry point. Only its
// caption and stem adapt to nearby buttons, including the lay-up selector.
function placeMarker(a) {
  if (phase !== 'idle') return
  const { width, height } = viewport
  const el = $('marker')
  const visible = a.vis && a.x > 8 && a.x < width - 8 && cam !== 1 && a.y > 36 && a.y < height - 16
  el.hidden = !visible
  if (el.hidden) return
  const label = el.firstElementChild
  const half = label.offsetWidth / 2
  const bottom = a.y + (post ? 1 : -18)
  const book = $('map')
  const right =
    book.classList.contains('expanded') && bottom > book.offsetTop ? book.offsetLeft - 8 : width
  if (right < label.offsetWidth + 16 || a.x >= right) {
    el.hidden = true
    return
  }
  const x = clamp(a.x, half + 7, right - half - 7)
  let clear = 6
  for (const id of ['bug', 'tools', 'routes', 'leaveRange']) {
    const other = $(id)
    if (other.hidden) continue
    if (x + half + 7 > other.offsetLeft && x - half - 7 < other.offsetLeft + other.offsetWidth)
      clear = max(clear, other.offsetTop + other.offsetHeight + 9)
  }
  const gap = bottom - clear - label.offsetHeight - (post ? 3 : 5)
  el.style.left = x + 'px'
  el.style.top = bottom + 'px'
  el.style.setProperty('--pointer', a.x - x + 'px')
  el.style.setProperty('--stem-limit', max(12, gap) + 'px')
  // On very shallow screens place the caption below the target.
  el.style.setProperty(
    '--label-drop',
    gap < 12 ? max(12, -gap) + label.offsetHeight + 22 + 'px' : '0px',
  )
}
function paint() {
  let mode = phase === 'intro' || phase === 'tour' ? phase : 'play'
  const now = live() || phase === 'finish' ? sim : null
  const power = phase === 'power' ? powerAt(active, maxPower()) : o.power
  let pose = null
  if (phase === 'power' || phase === 'timing') {
    const selecting = phase === 'power'
    pose = {
      time: poseTime(o.club, power, selecting ? null : active, turnRatio()),
      selected: power,
      power: posePower(
        selecting ? active : lockedX,
        maxPower(),
        powerSpan,
        selecting ? 0 : active * sweepSpan,
      ),
    }
  } else if (phase === 'shot' && t < 0 && now.release) {
    const held = now.release.lockedFor + t - now.release.start
    pose = {
      time: releaseTime(t, now.release),
      selected: now.o.power,
      power: held < 0.1 ? posePower(lockedX, maxPower(), powerSpan, held) : now.o.power,
    }
  }
  const grid = mode === 'play' && !now && putt() && cam === 0 && o.level === 2 && gridEnabled
  readGreen(grid ? o.from : null)
  const p = frame({
    o, sim: now, t, cam, mode, clock, glance, pose,
    replay: phase === 'replay',
    orbit: playerCamera.orbit,
  })
  if (live()) telemetry(p)
  if (needsPaint || now || mode !== 'play') {
    const guide = mode === 'play' && !now ? plan : null
    trajectory(ink, now, t, cam === 0 && putt() ? guide : null, { tracer })

    if (mode === 'play' && !now && needsPaint) placeMarker(project(post || o.goal))
    needsPaint = false
  }
}
function animate(ms) {
  const dt = min(live() ? 0.15 : 0.0833, max(0, (ms - screenAt) / 1000))
  screenAt = ms
  if (phase === 'loading') {
    requestAnimationFrame(animate)
    return
  }
  if (!open && !$('lesson').open && !$('book').open && !document.hidden) {
    advance(dt, ms)
    paint()
    tracker++
    if (tracker % 30 === 0) {
      fps = 30000 / max(1, ms - fpsEpoch)
      fpsEpoch = ms
    }
  } else if (needsPaint) paint()
  requestAnimationFrame(animate)
}
async function init() {
  const requested = Number(params.get('hole'))
  const no = capture ? 3 : check && holes[requested - 1] ? requested : round.first
  if (!capture) preparedSound = prepareSound()
  const chart = loadChart(no)
  buildHole(no, !capture && params.get('tees') === 'championship' ? 'championship' : 'regular')
  fit()
  await Promise.all([portraitReady, chart])
  bind()
  reset(!check && !capture && !params.has('play'))
  paint()
  window.ready = true
  if (!capture) requestAnimationFrame(animate)
  if (check || capture)
    window.lab = {
      get state() {
        return {
          phase,
          hole: hole.no,
          scores: [...scores],
          practice: !!saved,
          sweepSpan,
          last: last && {
            ms: last.ms,
            timing: last.o.timing,
            power: last.o.power,
            carry: last.carry,
            end: last.end,
          },
          post,
          teeSet,
          active,
          heading: hole.heading,
          wind: localWind(o.dir),
          route: choices[strategy].label,
          strokes,
          o,
          cam,
          t,
          clock,
          fps,
          tip: tip && { aim: tip.aim, power: tip.power },
          sim: sim && { end: sim.end, duration: sim.duration, remain: sim.remain },
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
        }
      },
      set(args) {
        Object.assign(o, args)
        model()
      },
      playPower(p, aim, err = 0) {
        o.power = p
        o.aim = aim
        strike(err)
      },
      address,
      reset,
      hit,
      skip,
      advance,
      paint,
      frame,
      project,
      resize,
      stock,
      demoRound,
      trajectory,
      ink,
      simulate,
      Sound,
      at,
      renderer,
      advice,
      broadcast,
      study,
    }
}
requestAnimationFrame(() => requestAnimationFrame(init))
