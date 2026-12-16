// A single pass in course coordinates. The route stays inside the
// playing corridor. The camera looks ahead through a softened bend.
import { hole, length, start, pin, smooth, mix, clamp, profile } from './course.js'
const approaches = {
  mill: { distance: 39, x: -11, subject: 7, raise: 3.45, fov: 40, span: 0.545 },
  falls: { distance: 29, x: 5, subject: -2, raise: 4.25, fov: 39 },
  lodge: { distance: 34, x: 0, subject: 0, raise: 3.94, fov: 34, span: 0.43 },
}
export const flyTime = () => 6.6 + (length + start.z) / 50
export function aerial(t, duration = flyTime(), aspect = 1) {
  const u = clamp(t / duration)
  // Trapezoidal velocity profile. Ease into the view and brake near the cup.
  const a = 0.17,
    b = 0.29,
    velocity = 1 / (1 - (a + b) / 2)
  const f =
    velocity *
    (u < a ? (u * u) / (2 * a) : u > 1 - b ? 1 / velocity - (1 - u) ** 2 / (2 * b) : u - a / 2)
  // Let the green and its setting share the closing shot.
  const view = approaches[hole.landmark]
  const offset = view?.distance ?? 13
  const begin = -start.z - 17,
    s = mix(begin, length - offset, f)
  function lane(d) {
    if (hole.original || hole.island || d < 0 || d >= length) return 0
    return (
      (profile(d - 13) + profile(d) * 2 + profile(d + 13)) *
      0.25 *
      smooth(0, 23, d) *
      smooth(length, length - 25, d)
    )
  }
  const elev = (d) =>
    hole.original ? mix(start.y, pin.y, smooth(0, length * 0.65, d)) : profile(d, 4)
  const rise = smooth(0, 0.31, u),
    finish = smooth(0.62, 0.99, u)
  const x = view ? mix(lane(s), view.x, finish) : lane(s)
  const alt = mix(
    mix(start.y + 6.5, Math.max(elev(s) + 30, 33), rise),
    pin.y + (hole.landmark ? 5.6 : 9.2),
    finish,
  )
  const ahead = mix(mix(27, 67, rise), offset + 10, finish)
  const d = Math.min(s + ahead, length)
  const target = mix(elev(d), pin.y + (view?.raise ?? 0.85), finish)
  // Leave room for both the pin and the outer wing in portrait.
  const endFov = Math.max(
    view?.fov ?? 43,
    Math.min(70, (360 / Math.PI) * Math.atan((view?.span ?? 0) / (2 * aspect))),
  )
  return {
    eye: [x, alt, -s],
    look: [lane(d) + (view?.subject ?? 0) * finish, target, -d],
    fov: mix(57, endFov, finish),
  }
}
