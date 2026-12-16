import {
  hole,
  pin,
  backZ,
  flora,
  distance,
  clamp,
  sin,
  cos,
  hypot,
  lieName,
  YARD,
  rng,
  TAU,
  sand,
  height,
  inPlay,
} from './course.js'
// One embedded sheet per hole. Decode just the active hole and replace
// its canopy only after the new image is ready. The lower square is the
// 48 m detail centred on the same pin used for play.
let sheet, sheetNumber
export async function loadChart(no) {
  if (sheetNumber === no) return
  const image = new Image()
  const asset = await import(`./charts/${no}.webp`)
  image.src = asset.default
  await image.decode()
  sheet = image
  sheetNumber = no
  ground = null
}
const $ = (id) => document.getElementById(id)
const contacts = new Map()
let ground,
  view,
  state,
  chart,
  origin,
  scale = 1,
  zoom = 1,
  center,
  callbacks,
  saved,
  near,
  moving = false
const point = (p) => [view.w / 2 + (p.x - center.x) * scale, view.h / 2 + (p.z - center.z) * scale]
const world = ([x, y]) => ({
  x: center.x + (x - view.w / 2) / scale,
  z: center.z + (y - view.h / 2) / scale,
})
const yard = (n) => Math.round(n / YARD) + ' yd'
function canopy() {
  ground = document.createElement('canvas')
  ground.width = 1200
  ground.height = 2400
  const g = ground.getContext('2d'),
    r = rng(921)
  g.drawImage(sheet, 0, 0, 600, 1200, 0, 0, 1200, 2400)
  // Tree crowns share the positions and spread used by the collision model.
  for (const p of flora) {
    const x = 600 + p.x * 4,
      y = 2200 + p.z * 4,
      a = Math.max(6, p.r * 4.7)
    g.fillStyle = 'rgba(9,38,27,.35)'
    g.beginPath()
    g.ellipse(x + a * 0.5, y + a * 0.64, a, a * 1.37, -0.45, 0, TAU)
    g.fill()
  }
  for (const p of [...flora].sort((a, b) => a.h - b.h)) {
    const x = 600 + p.x * 4,
      y = 2200 + p.z * 4,
      a = Math.max(6, p.r * 4.7)
    g.beginPath()
    for (let k = 0; k < 20; k++) {
      const r1 = a * (0.71 + r() * 0.37)
      g.lineTo(x + cos((k * TAU) / 20) * r1, y + sin((k * TAU) / 20) * r1)
    }
    const shade = g.createRadialGradient(x - 0.27 * a, y - 0.32 * a, 0, x, y, a)
    const hue = 85 + r() * 67
    shade.addColorStop(0, 'hsl(' + hue + ' 38% ' + (34 + r() * 13) + '%)')
    shade.addColorStop(0.68, 'hsl(' + hue + ' 39% 23%)')
    shade.addColorStop(1, '#103b2d')
    g.fillStyle = shade
    g.fill()
  }
}
function fit() {
  const { o } = state,
    p = o.from
  if (near) {
    origin = { x: p.x * 0.32, z: pin.z + (p.z - pin.z) * 0.32 }
    view.fit = Math.min(
      view.w / Math.max(40, Math.abs(p.x) * 1.6),
      view.h / Math.max(42, distance(p) * 1.8),
    )
  } else {
    // Include the bend of the remaining fairway and both ends of the shot.
    // Keep this frame fixed while the player drags the target.
    const span = Math.max(75, Math.abs(p.z - pin.z))
    let left = Math.min(0, p.x),
      right = Math.max(0, p.x)
    for (const [fraction, x, radius] of hole.route ?? []) {
      if (fraction * pin.z > p.z) continue
      left = Math.min(left, x - radius)
      right = Math.max(right, x + radius)
    }
    origin = { x: (left + right) / 2, z: (pin.z + p.z) / 2 }
    view.fit = Math.min((view.h - 54) / span, (view.w - 34) / Math.max(67, right - left + 15))
  }
  center = { ...origin }
  zoom = 1
  scale = view.fit
}
function layout() {
  const w = chart.clientWidth,
    h = chart.clientHeight
  if (!w || !h) return
  if (view?.w === w && view?.h === h) return
  const density = Math.max(1.5, Math.min(3, devicePixelRatio))
  chart.width = Math.round(w * density)
  chart.height = Math.round(h * density)
  view = { w, h, density }
  fit()
}
function resize() {
  if (state && chart.clientWidth) {
    layout()
    render()
  }
}
function zoomTo(amount, anchor, screen) {
  zoom = clamp(amount, 1, near ? 4 : 9)
  scale = view.fit * zoom
  if (zoom === 1) center = { ...origin }
  else
    center = {
      x: anchor.x - (screen[0] - view.w * 0.5) / scale,
      z: anchor.z - (screen[1] - view.h * 0.5) / scale,
    }
  center.x = clamp(center.x, -87, 87)
  center.z = clamp(center.z, pin.z - 20, backZ)
  render()
}
function expand(on) {
  $('map').classList.toggle('expanded', on)
  $('expand').setAttribute('aria-expanded', String(on))
  $('expand').title = on ? 'Close yardage book' : 'Enlarge yardage book'
  $('expand').setAttribute('aria-label', $('expand').title)
  $('expand')
    .querySelector('use')
    .setAttribute('href', on ? '#close' : '#full')
  resize()
  if (state) describe()
  callbacks.reflow()
}
export function closeChart() {
  if (!$('map').classList.contains('expanded')) return false
  expand(false)
  return true
}
function render() {
  if (!view || !state) return
  const { o, mark } = state
  const { w, h, density } = view,
    g = chart.getContext('2d')
  const [bx, by] = point(o.from),
    [fx, fy] = point(pin),
    [tx, ty] = point(mark)
  g.setTransform(density, 0, 0, density, 0, 0)
  const [left, top] = point({ x: -150, z: -550 })
  g.fillStyle = '#284f37'
  g.fillRect(0, 0, w, h)
  // Fill only unsurveyed margins with a quiet survey grid. Never
  // repeat the hole, lest a second false hazard appear on a wide screen.
  const width = 300 * scale,
    depth = 600 * scale
  if (left > 0 || top > 0 || left + width < w || top + depth < h) {
    g.fillStyle = '#13392d'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#88cba51c'
    for (let i = 0; i < w; i += 16) g.fillRect(i, 0, 1, h)
    for (let j = 0; j < h; j += 16) g.fillRect(0, j, w, 1)
  }
  g.drawImage(ground, left, top, width, depth)
  if (scale > 2.2) {
    g.drawImage(sheet, 0, 1200, 600, 600, fx - 24 * scale, fy - 24 * scale, 48 * scale, 48 * scale)
  }
  for (const [x, b] of [
    [left, 1],
    [left + width, -1],
  ]) {
    if (x < 0 || x > w) continue
    const side = g.createLinearGradient(x, 0, x + b * 19, 0)
    side.addColorStop(0, '#13392d')
    side.addColorStop(1, '#13392d00')
    g.fillStyle = side
    g.fillRect(x, 0, b * 19, h)
  }
  const edge = g.createLinearGradient(0, 0, 0, h)
  edge.addColorStop(0, '#04231888')
  edge.addColorStop(0.18, '#09201200')
  edge.addColorStop(0.84, '#122b1a00')
  edge.addColorStop(1, '#031b14aa')
  g.fillStyle = edge
  g.fillRect(0, 0, w, h)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  function path(points, stroke, l = 1.55, dashes = []) {
    g.beginPath()
    for (const [x, y] of points) g.lineTo(x, y)
    g.setLineDash(dashes)
    g.lineWidth = l + 2
    g.strokeStyle = '#09241580'
    g.stroke()
    g.lineWidth = l
    g.strokeStyle = stroke
    g.stroke()
    g.setLineDash([])
  }
  function dot(x, y, r, fill, border, weight = 1.5) {
    g.beginPath()
    g.arc(x, y, r, 0, TAU)
    g.fillStyle = fill
    g.fill()
    g.lineWidth = weight
    g.strokeStyle = border
    g.stroke()
  }
  function label(x, y, text, primary) {
    g.font = 'bold ' + (w > 255 ? '15' : '13') + 'px Arial'
    const a = g.measureText(text).width * 0.5 + 7
    const u = clamp(x, a + 5, w - a - 5),
      v = clamp(y, 15, h - 15)
    g.fillStyle = primary ? '#ffe09d' : '#092620ea'
    g.beginPath()
    g.roundRect(u - a, v - 11, a * 2, 22, 6)
    g.fill()
    g.fillStyle = primary ? '#0b2921' : '#fffdf0'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, u, v + 0.7)
  }
  const off = (x, y) => x < 0 || x > w || y < 0 || y > h
  if (saved) {
    const [u, v] = point(saved)
    path(
      [
        [bx, by],
        [u, v],
      ],
      '#b2e8ff',
      1.4,
      [4, 5],
    )
    dot(u, v, 6, '#1f5660', '#bceaff')
  }
  path(
    [
      [tx, ty],
      [fx, fy],
    ],
    '#ffffef',
    1.4,
    [4, 5],
  )
  path(
    [
      [bx, by],
      [tx, ty],
    ],
    '#ffde92',
    1.9,
  )
  const remaining = distance(mark),
    dx = hypot(mark.x - o.from.x, mark.z - o.from.z)
  if (remaining * scale > 66 && Math.abs(ty - fy) > 43 && !off(tx, ty) && !off(fx, fy))
    label((tx + fx) * 0.5 - 32, (ty + fy) * 0.5, yard(remaining), false)
  if (dx * scale > 54 && !off(tx, ty) && !off(bx, by))
    label((tx + bx) * 0.5 - 31, (ty + by) * 0.5, yard(dx), true)
  dot(fx, fy, 4, '#143221', '#fff')
  path(
    [
      [fx, fy - 1],
      [fx, fy - 22],
    ],
    '#fff',
    1.6,
  )
  g.beginPath()
  g.moveTo(fx, fy - 23)
  g.lineTo(fx + 16, fy - 18)
  g.lineTo(fx, fy - 13)
  g.closePath()
  g.strokeStyle = '#ffebde'
  g.lineWidth = 1
  g.stroke()
  g.fillStyle = '#fa5e49'
  g.fill()
  dot(bx, by, 6.3, '#fff', '#10291f', 2)
  g.shadowColor = '#041d16'
  g.shadowBlur = 3
  dot(tx, ty, moving ? 13 : 10, '#0a241862', '#ffde8a', 2.5)
  dot(tx, ty, 2.8, '#ffda82', '#182e26', 1)
  for (let n = 0; n < 4; n++) {
    const a = (n * Math.PI) / 2
    path(
      [
        [tx + 7 * cos(a), ty + 7 * sin(a)],
        [tx + 15 * cos(a), ty + 15 * sin(a)],
      ],
      '#fffbea',
      1.6,
    )
  }
  g.shadowBlur = 0
  $('zoomIn').disabled = zoom >= (near ? 4 : 9) - 0.001
  $('zoomOut').disabled = zoom <= 1
  $('fitMap').textContent = zoom <= 1 ? 'Target' : 'Fit'
}
function clearance(o, d) {
  // Sample past the marker to catch the far lip if it is inside a hazard.
  let hazard = null,
    last = null
  const ux = sin(o.aim),
    uz = -cos(o.aim),
    p = o.from
  for (let s = 1; s < Math.min(580, d + 120); s += 0.7) {
    const x = p.x + ux * s,
      z = p.z + uz * s
    const kind = height(x, z) < 0 ? 'Water' : sand(x, z) < 0 ? 'Bunker' : null
    if (hazard && !kind) last = hazard + ' carry · ' + Math.ceil(s / YARD) + ' yd'
    if (!kind && s > d + 2) break
    hazard = kind
  }
  return hazard ? hazard + ' ahead' : last
}
function describe() {
  const { o, mark } = state
  const d = hypot(mark.x - o.from.x, mark.z - o.from.z)
  $('toMark').textContent = yard(d)
  $('fromMark').textContent = yard(distance(mark))
  const lie = inPlay(mark.x, mark.z) ? lieName(mark.x, mark.z) : 'Out of bounds'
  $('hazard').textContent =
    clearance(o, d) ||
    ($('map').classList.contains('expanded')
      ? 'Drag to aim · Pinch or scroll to zoom'
      : lie + ' · Drag to aim')
  $('compare').textContent = saved ? 'Clear A' : 'Save A'
  $('comparison').textContent = saved
    ? 'A  ·  ' +
      yard(hypot(saved.x - o.from.x, saved.z - o.from.z)) +
      '  /  ' +
      yard(distance(saved)) +
      ' left'
    : 'Save a target to compare'
  $('comparison').disabled = !saved
  $('measure').textContent = saved ? 'B · Target' : 'Target'
  $('position').textContent = lie
}
export function map(o, mark) {
  // The putter has no yardage stick. Aim directly on the green instead.
  const book = $('map')
  if (!mark) {
    if (!book.hidden) {
      forgetChart()
      closeChart()
      book.hidden = true
    }
    return
  }
  book.hidden = false
  const fresh = state?.origin !== o.from
  near = distance(o.from) < 32
  state = { o, origin: o.from, mark }
  if (fresh) {
    saved = null
    view = null
  }
  if (!ground) canopy()
  layout()
  if (!view) return
  render()
  describe()
}
export function forgetChart() {
  contacts.clear()
  moving = false
  state = null
  view = null
  saved = null
}
export function bindChart(actions) {
  callbacks = actions
  chart = $('plan')
  new ResizeObserver(resize).observe(chart)
  const screen = (e) => {
    const r = chart.getBoundingClientRect()
    return [((e.clientX - r.left) * view.w) / r.width, ((e.clientY - r.top) * view.h) / r.height]
  }
  const gap = () => {
    const [a, b] = [...contacts.values()]
    return hypot(a[0] - b[0], a[1] - b[1])
  }
  const midpoint = () => {
    const [a, b] = [...contacts.values()]
    return [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5]
  }
  let pinch, offset, first, pan
  function aim(p) {
    const q = world([p[0] - offset[0], p[1] - offset[1]])
    callbacks.place(q.x, q.z)
  }
  chart.onpointerdown = (e) => {
    if (!state || !view || !callbacks.idle() || e.button !== 0) return
    e.preventDefault()
    chart.setPointerCapture(e.pointerId)
    const p = screen(e)
    contacts.set(e.pointerId, p)
    if (contacts.size === 2) {
      pinch = { gap: gap() || 1, level: zoom, anchor: world(midpoint()) }
      moving = false
    } else if (contacts.size === 1) {
      pinch = null
      first = p
      const [x, y] = point(state.mark),
        nearTarget = hypot(p[0] - x, p[1] - y) < 23
      offset = nearTarget ? [p[0] - x, p[1] - y] : [0, 0]
      pan = zoom > 1 && !nearTarget ? world(p) : null
    }
  }
  chart.onpointermove = (e) => {
    if (!contacts.has(e.pointerId) || !callbacks.idle()) return
    const p = screen(e)
    contacts.set(e.pointerId, p)
    if (pinch) {
      if (contacts.size === 2) zoomTo((pinch.level * gap()) / pinch.gap, pinch.anchor, midpoint())
    } else if (moving || hypot(p[0] - first[0], p[1] - first[1]) > 3) {
      moving = true
      if (pan) zoomTo(zoom, pan, p)
      else aim(p)
    }
  }
  function release(e) {
    if (!contacts.has(e.pointerId)) return
    contacts.delete(e.pointerId)
    if (!contacts.size) {
      if (e.type === 'pointerup' && !pinch && callbacks.idle()) {
        if (!moving) {
          const q = world(screen(e))
          callbacks.place(q.x, q.z)
        } else if (!pan) aim(screen(e))
      }
      moving = false
      render()
    }
  }
  chart.onpointerup = chart.onpointercancel = chart.onlostpointercapture = release
  chart.onwheel = (e) => {
    e.preventDefault()
    if (!callbacks.idle() || !view) return
    const p = screen(e)
    zoomTo(zoom * Math.exp(-e.deltaY * 0.003), world(p), p)
  }
  $('expand').onclick = () => expand(!$('map').classList.contains('expanded'))
  $('zoomIn').onclick = () => zoomTo(zoom * 1.6, state.mark, [view.w / 2, view.h / 2])
  $('zoomOut').onclick = () => zoomTo(zoom / 1.6, center, [view.w / 2, view.h / 2])
  $('fitMap').onclick = () =>
    zoom > 1
      ? zoomTo(1, origin, [0, 0])
      : zoomTo(near ? 1.9 : 3.2, state.mark, [view.w / 2, view.h / 2])
  $('resetAim').onclick = () => {
    fit()
    saved = null
    callbacks.reset()
  }
  $('compare').onclick = () => {
    saved = saved ? null : { ...state.mark }
    render()
    describe()
  }
  $('comparison').onclick = () => {
    if (!saved) return
    const other = saved
    saved = { ...state.mark }
    fit()
    callbacks.place(other.x, other.z)
  }
  $('farther').onclick = () => callbacks.adjust(1)
  $('nearer').onclick = () => callbacks.adjust(-1)
  $('doneMap').onclick = () => expand(false)
}
