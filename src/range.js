// A club has one benchmark in calm air on level ground. The player can
// measure a different target without changing the benchmark or the swing.
import { clubs } from './physics.js'
import { YARD, pin, clamp, loc, sin, cos } from './course.js'

export const stockYards = (club) => Math.round(clubs[club].carry)

// Stop at the edge along the line of aim. Near the green, a long club
// can reach beyond the map. The edge limits the stick only.
export function onLine(from, aim, distance) {
  const dx = sin(aim)
  const dz = -cos(aim)
  const edgeX = dx ? ((dx > 0 ? 87 : -87) - from.x) / dx : Infinity
  const edgeZ = dz ? ((dz > 0 ? 32 : pin.z - 45) - from.z) / dz : Infinity
  const d = clamp(distance, 0.6, Math.min(edgeX, edgeZ))
  return loc(from.x + dx * d, from.z + dz * d)
}

export function aimPost({ from, club, aim, goal, custom }) {
  if (club === 9) return null
  return custom ? { ...goal } : onLine(from, aim, stockYards(club) * YARD)
}
