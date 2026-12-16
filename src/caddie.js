// Solve for an advisory swing and aim. No forces or target data are fed back
// into the finished shot. All shots, including demonstration swings, are live.
import { simulate, suggestClub } from './physics.js'
import { hole, length, profile, pin, loc, lie, PIN, sin, cos, min, max, hypot } from './course.js'
// Live play can pause between individual trial shots. The synchronous
// callers (club changes, tests and captures) exhaust the same calculation.
export function finishPlan(steps) {
  let result
  do {
    result = steps.next()
  } while (!result.done)
  return result.value
}
export function advice(o, accurate = false, goal = pin) {
  return finishPlan(adviceSteps(o, accurate, goal))
}
export function* adviceSteps(o, accurate = false, goal = pin) {
  const { from, club } = o,
    putt = club === 9,
    d = hypot(goal.x - from.x, goal.z - from.z),
    target = Math.atan2(goal.x - from.x, from.z - goal.z),
    ux = sin(target),
    uz = -cos(target)
  if (club === 10 && lie(from.x, from.z) === 'Tee' && hole.par !== 3 && goal !== pin) {
    // A driving lane sets direction, never a per-hole limit on driver power.
    let aim = target,
      shot
    for (let i = 0; i < 3; i++) {
      shot = simulate({ ...o, power: 1, aim, timing: 0, ghost: true }, !accurate)
      yield
      if (i < 2) {
        const actual = Math.atan2(shot.pos.x - from.x, from.z - shot.pos.z)
        aim += target - actual
      }
    }
    return { aim, power: 1, shot }
  }
  let aim = target,
    power = 1,
    limit = putt ? min(0.32, max(0.16, d * 0.052)) : 0,
    best = Infinity,
    result
  const evaluate = (p, a) => {
    const s = simulate({ ...o, power: p, aim: a, timing: 0, ghost: true }, !accurate)
    const dx = s.pos.x - goal.x,
      dz = s.pos.z - goal.z
    const longer = dx * ux + dz * uz - limit,
      across = -dx * uz + dz * ux,
      error = hypot(longer, across)
    if (error < best) {
      best = error
      result = { power: p, aim: a, shot: s }
    }
    return { longer, across }
  }
  for (let k = 0; k < (putt ? 4 : 2); k++) {
    let lower = 0.001,
      upper = 1
    let delta = evaluate(1, aim)
    yield
    if (delta.longer < 0) {
      power = 1
    } else {
      for (let i = 0; i < (putt ? 12 : 9); i++) {
        power = 0.5 * (lower + upper)
        delta = evaluate(power, aim)
        yield
        if (delta.longer < 0) lower = power
        else upper = power
      }
    }
    aim -= Math.atan2(delta.across, d + limit + delta.longer) * 0.985
    if (best < 0.006) break
  }
  if (putt && d > 0.1) {
    // Correct for break at the cup plane, before the last few inches of rollout.
    for (let i = 0; i < 3; i++) {
      const sim = simulate({ ...o, aim: result.aim, power: result.power, timing: 0, ghost: true })
      yield
      let closest = Infinity,
        offset = 0
      for (const f of sim.frames) {
        let range = hypot(f.x, f.z - PIN)
        if (range < closest) {
          closest = range
          offset = -f.x * uz + (f.z - PIN) * ux
        }
      }
      if (closest < 0.004) break
      result.aim -= offset / max(0.12, d)
    }
  }
  return result
}
export function demoRound(options) {
  let shot = simulate(options),
    shots = [shot]
  for (let i = 0; i < 5 && shot.end !== 'cup'; i++) {
    if (shot.end !== 'rest') break
    let from = shot.pos,
      club = lie(from.x, from.z) === 'Green' ? 9 : 8,
      o = { ...options, from, club, shape: 0, timing: 0 }
    const { aim, power } = advice(o, true)
    shot = simulate({ ...o, aim, power })
    shots.push(shot)
  }
  return shots
}

// Landing stations are choices, never waypoints applied to the moving ball.
export function optionsFor(from) {
  const n = hole.no,
    mat = lie(from.x, from.z),
    s = -from.z
  const approach = { label: 'Flag', goal: pin, club: suggestClub(from) }
  const place = (label, d, club, x = profile(d)) => ({ label, goal: loc(x, -d), club })
  if (hole.par === 3 || mat === 'Green' || mat === 'Fringe') return [approach]
  if (mat === 'Tee') {
    const d = hole.club === 10 ? 255 - from.z : hole.stations[0]
    const line = profile(d) + (n === 8 ? 5 : n === 9 ? -1.5 : 0)
    if (hole.lanes)
      return hole.lanes.map((offset, i) =>
        place(i ? 'Right lane' : 'Left lane', d, hole.club, line + offset),
      )
    if (n === 15)
      return [place('High shelf', d, hole.club, line), place('Carry the cove', 253 - from.z, 10, 9)]
    const drive = place('Fairway', d, hole.club, line)
    if (n === 5) return [drive, place('Cut the corner', 248, 10, -8)]
    return [drive]
  }
  if (n === 9 && s >= 194 && s < length * 0.72) {
    const shelf = place('Lay up', hole.stations[1], s < 225 ? 1 : s < 258 ? 3 : 5)
    if (mat === 'Bunker' || mat === 'Rough') shelf.club = 0
    return [shelf, { ...approach, label: 'Go for green', club: 11 }]
  }
  if ((n === 12 || n === 16) && s >= 171 && s < length * 0.69) {
    // The inside bank guards the direct line. Offer the long shot after
    // a good drive, but point down the fairway for the conventional layup.
    const d = hole.stations[1]
    const layup = place('Lay up', d, 0)
    const gap = hypot(d - s, layup.goal.x - from.x)
    layup.club =
      mat === 'Bunker'
        ? 0
        : mat === 'Rough'
          ? 12
          : gap > 198
            ? 11
            : gap > 174
              ? 12
              : gap > 155
                ? 0
                : gap > 140
                  ? 2
                  : gap > 118
                    ? 4
                    : 5
    if (s > length - 250 && mat === 'Fairway')
      return [layup, { ...approach, label: 'Go for green', club: 11 }]
    return [layup]
  }
  if (n === 4 && s >= 183 && s < length * 0.68) {
    const shelf = place('Lay up', hole.stations[1], s < 231 ? 12 : s < 263 ? 1 : 3)
    if (mat === 'Bunker' || mat === 'Rough') shelf.club = 0
    return [shelf]
  }
  if (length - s > 230) {
    const d = Math.min(
      s + (mat === 'Bunker' ? 95 : mat === 'Rough' ? 163 : 217),
      (n <= 9 ? hole.stations[0] : (hole.stations.find((d) => d > s + 35) ?? length - 48)) + 20,
    )
    // Keep a recovery after a topped drive on the wider side of Long Hollow.
    const line = profile(d) + (hole.lanes && d > 182 && d < 295 ? hole.lanes[0] : 0)
    return [place('Fairway', d, mat === 'Bunker' ? 0 : mat === 'Rough' ? 12 : 11, line)]
  }
  return [approach]
}
