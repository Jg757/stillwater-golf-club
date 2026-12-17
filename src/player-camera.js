import { clamp } from './course.js'

const home = { yaw: 0, pitch: 0, zoom: 0, blend: 0 }
const tau = Math.PI * 2

export function bindPlayerCamera(canvas, { available, putting, enter, stopAiming }) {
  const desired = { ...home },
    current = { ...home },
    pointers = new Map()
  let active = false
  let dragging = false
  let orbitDrag = false

  function start() {
    if (active) return
    active = true
    desired.blend = 1
    enter()
  }
  function zoom(delta) {
    start()
    desired.zoom = clamp(desired.zoom + delta, -0.18, 1.35)
  }
  function capture(event) {
    event.preventDefault()
    event.stopImmediatePropagation()
    canvas.setPointerCapture(event.pointerId)
  }
  canvas.addEventListener('wheel', (event) => {
    if (!available() || !event.deltaY) return
    event.preventDefault()
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 320 : 1)
    zoom(clamp(pixels * 0.0021, -0.24, 0.24))
  }, { passive: false })

  canvas.addEventListener('pointerdown', (event) => {
    if (!available() || event.button !== 0 || pointers.size >= 2) return
    const orbit = event.shiftKey || (active && !putting())
    if (!orbit && event.pointerType !== 'touch') return
    pointers.set(event.pointerId, [event.clientX, event.clientY])
    if (!orbit && pointers.size === 1) return
    start()
    stopAiming()
    dragging = true
    orbitDrag = orbit
    capture(event)
  }, true)
  canvas.addEventListener('pointermove', (event) => {
    const point = pointers.get(event.pointerId)
    if (!point) return
    const x = event.clientX,
      y = event.clientY
    const dx = x - point[0],
      dy = y - point[1]
    if (dragging && available()) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (pointers.size === 2) {
        const other = [...pointers.values()].find((candidate) => candidate !== point)
        const before = Math.hypot(point[0] - other[0], point[1] - other[1])
        const after = Math.hypot(x - other[0], y - other[1])
        if (before > 8 && after > 8) zoom(Math.log(before / after))
      } else if (orbitDrag) {
        desired.yaw += dx * 0.009
        desired.pitch = clamp(desired.pitch + dy * 0.005, -0.39, 0.94)
      }
    }
    point[0] = x
    point[1] = y
  }, true)
  function release(event) {
    if (!pointers.delete(event.pointerId)) return
    if (dragging) event.stopImmediatePropagation()
    if (!pointers.size) dragging = false
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(event, release, true)

  function cancelDrag() {
    const held = [...pointers.keys()]
    pointers.clear()
    dragging = false
    orbitDrag = false
    for (const id of held)
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }
  return {
    get active() {
      return active
    },
    get orbit() {
      return current.blend > 0 ? current : null
    },
    step(dt) {
      const response = 1 - Math.exp(-18 * dt)
      let changed = false
      for (const key of ['yaw', 'pitch', 'zoom', 'blend']) {
        if (current[key] === desired[key]) continue
        current[key] += (desired[key] - current[key]) * response
        if (Math.abs(desired[key] - current[key]) < 0.0001) current[key] = desired[key]
        changed = true
      }
      if (Math.abs(current.yaw) > tau && Math.abs(desired.yaw - current.yaw) < tau) {
        const turn = Math.trunc(current.yaw / tau) * tau
        current.yaw -= turn
        desired.yaw -= turn
      }
      return changed
    },
    cancelDrag,
    reset(immediate = false) {
      cancelDrag()
      active = false
      desired.yaw = current.yaw - Math.atan2(Math.sin(current.yaw), Math.cos(current.yaw))
      desired.pitch = desired.zoom = desired.blend = 0
      if (immediate) {
        Object.assign(desired, home)
        Object.assign(current, home)
      }
    },
  }
}
