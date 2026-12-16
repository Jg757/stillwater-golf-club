// Interpolate the same survey stations for the scorecard and the playing surface.
// Cache a cross-section every 25 cm, then use linear interpolation between rows.
export function survey(h) {
  if (h.original) return
  const end = h.yards * 0.9144,
    points = h.route
  const values = []
  for (let i = 0; i <= Math.ceil(end * 4); i++) {
    const t = Math.min(1, i / 4 / end)
    let k = 0
    while (k < points.length - 2 && t > points[k + 1][0]) k++
    const a = points[Math.max(0, k - 1)],
      b = points[k],
      c = points[k + 1],
      d = points[Math.min(points.length - 1, k + 2)]
    const span = c[0] - b[0],
      f = (t - b[0]) / span
    for (let j = 1; j <= 5; j++) {
      const m = (span * (c[j] - a[j])) / (c[0] - a[0]),
        n = (span * (d[j] - b[j])) / (d[0] - b[0])
      values.push(b[j] + (c[j] - b[j]) * f * f * (3 - 2 * f) + f * (1 - f) * ((1 - f) * m - f * n))
    }
  }
  const row = new Float64Array(values),
    max = 4 * end - 0.00001
  return (s, col = 0) => {
    const v = Math.min(max, Math.max(0, s * 4)),
      j = v | 0,
      k = j * 5 + col
    return row[k] + (v - j) * (row[k + 5] - row[k])
  }
}
