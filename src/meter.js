// A press is sampled at the event timestamp, on the same scale as the
// composited track. Allow a little more time to see the return.
export const touchInput = (type) => type === 'touch' || type === 'pen'
const duration = (seconds, type) => seconds * (touchInput(type) ? 1.45 : 1)
export const backswing = (level, type) => duration([1.89, 1.48, 1.13][level] * 1.12, type)
export const downswing = (level, type) => duration([1.25, 1.12, 0.823][level] * 1.15, type)

// Ramp up from rest while the power marker fades out. Keep speed constant
// across the entire scoring area, then ease to rest at the opposite edge.
// Both the compositor and a press between frames follow this same curve.
export const returnRamp = 0.06
export function returnPosition(t) {
  const ramp = returnRamp
  if (t < ramp) return (t * t) / (2 * ramp * (1 - ramp))
  if (t > 1 - ramp) return 1 - (1 - t) ** 2 / (2 * ramp * (1 - ramp))
  return (t - ramp / 2) / (1 - ramp)
}
export const center = 0.5
export const limitFor = (level, club) => (club === 9 || club === 8 ? 1 : [1.03, 1.07, 1.1][level])
export const fullMark = (max) => (max === 1 ? 1 : 0.84)
export const meterX = (power, max) => {
  const line = fullMark(max)
  return power <= 1 || line === 1
    ? Math.min(power, 1) * line
    : line + ((power - 1) / (max - 1)) * (1 - line)
}
export const powerAt = (x, max) => {
  const line = fullMark(max)
  if (x <= line || line === 1) return Math.min(1, x / line)
  // The needle reverses once through the extra band. No free max-power
  // shot at the end and no automatic switch to the strike input.
  return 1 + (max - 1) * Math.max(0, 1 - Math.abs(x - 1) / (1 - line))
}
export const powerWidth = () => 0.033
// Only the golfer's pose eases into the chosen swing length. Average a
// short history of the known meter path, independent of the frame rate.
// The cursor, power selection and shot physics always use the raw value.
export function posePower(x, max, span, lockedFor = 0) {
  if (lockedFor >= 0.1) return powerAt(x, max)
  let sum = 0
  for (let i = 0; i < 8; i++) {
    const ago = Math.max(0, ((i + 0.5) * 0.1) / 8 - lockedFor)
    sum += powerAt(Math.max(0, x - ago / span), max)
  }
  return sum / 8
}
const stress = (p) => Math.min(1, Math.max(0, (p - 1) * 10))
// Preserve the existing painted zones and miss penalties at every power.
export const strikeWidth = (level, p = 1) =>
  ([0.12, 0.09, 0.049][level] * (1 - 0.48 * stress(p))) / 1.05
export function errorAt(active, level, power = 1, putt = false) {
  const delta = (active - center) * 2,
    dead = strikeWidth(level, power)
  const miss = Math.max(0, Math.abs(delta) - dead) / (1 - dead)
  if (miss === 0) return 0
  if (putt) return Math.sign(delta) * Math.min(1, miss * 1.12)
  // Raise the cost of a miss continuously. Limit the extremes to avoid
  // absurd curves, while preserving small controllable fades and draws.
  const gain = 1.18 * (1.15 + 1.02 * stress(power))
  return Math.sign(delta) * Math.min(1.3, miss * gain)
}
// During selection drive the existing player's pose without launching a
// ball. The live shot continues from this same phase on the third press.
export function poseTime(club, power, travel = null, turnRatio = 0) {
  const peak = club === 9 ? -0.338 : club === 8 ? -0.369 : -0.292
  const rest = club === 9 ? -0.675 : club === 8 ? -0.8 : -1.1
  const fraction = Math.min(1, power)
  const motion = 1 - (1 - fraction) ** 4
  const short = club === 8 || club === 9
  // Ease the last few degrees of shoulder turn before the extra power band.
  const end = Math.max(0, (fraction - 0.85) / 0.15)
  const turn = fraction + 0.15 * end * end * (1 - end)
  const take = rest + (peak - rest) * (short ? motion : 0.67 * motion + 0.33 * turn)
  if (travel == null) return take
  // Carry the takeaway velocity into the turn when power is chosen early.
  const speed = 4 * (1 - fraction) ** 3
  const slope = short ? speed : 0.67 * speed + 0.33 * (1 + 2 * end - 3 * end * end)
  const velocity = (peak - rest) * slope * turnRatio
  const span = Math.max(0.02, Math.min(0.29, (2 * (peak - take)) / Math.max(0.0001, velocity)))
  const u = Math.min(1, travel / span)
  const drift = Math.min(2 * (peak - take), velocity * span)
  const top = take + (peak - take) * u * u * (3 - 2 * u) + drift * u * (1 - u) ** 2
  // Lead with the turn. Keep the club just short of impact until contact
  // is committed so a late click never produces a second swing.
  const t = travel <= 0.5 ? 0.67 * (travel * 2) ** 1.8 : 1 - 0.33 * Math.exp(-7.3 * (travel - 0.5))
  return top * (1 - t) + -0.022 * t
}

// Match the golfer's speed at the last press, then reach real time by
// impact. Only the last few frames before contact need this acceleration.
export function release(club, power, travel, span, turnRatio) {
  const at = poseTime(club, power, travel, turnRatio)
  const next = poseTime(club, power, travel + 0.0001, turnRatio)
  const rate = Math.min(1.5, Math.max(0, (next - at) / (0.0001 * span)))
  const ramp = Math.min(0.085, (-2 * at) / (1 + rate))
  const start = at - ((1 - rate) * ramp) / 2
  return { start, ramp, rate }
}
export function releaseTime(t, { start, ramp, rate }) {
  const left = Math.max(0, start + ramp - t)
  return t + ((1 - rate) * left * left) / (2 * ramp)
}
