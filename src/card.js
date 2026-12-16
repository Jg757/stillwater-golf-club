import { survey } from './atlas.js'
const sea = '#20737b',
  cream = '#fcf7df',
  pine = '#123e34',
  ochre = '#eaca89'
export function plate(el, h, point) {
  const g = el.getContext('2d'),
    W = el.width,
    H = el.height
  let D = h.yards * 0.9144,
    behind = (h.championship - h.yards) * 0.9144,
    scale = (H - 94) / (D + behind)
  const at = survey(h),
    adj =
      h.cardOffset ?? (h.original ? -9 : h.no === 9 ? 20 : h.no === 2 ? 14 : h.no === 5 ? -15 : 0)
  const stretch = h.original ? W / 120 : h.par === 3 ? W / 111 : W / 161
  const px = (x) => W * 0.5 + (x - adj) * stretch,
    py = (s) => H - 40 - scale * (s + behind)
  const disc = (x, y, r, c) => {
    g.fillStyle = c
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  const seed = (x, y) => {
    let r = Math.sin(342 * x + 74.89 * y + h.seed) * 11543
    return r - Math.floor(r)
  }
  g.fillStyle = sea
  g.fillRect(0, 0, W, H)
  const cells = []
  for (let y = 0; y < H; y += 2)
    for (let x = 0; x < W; x += 2) {
      const s = (H - y - 40) / scale - behind,
        u = (x - W * 0.5) / stretch + adj
      const m = point(u, -s)
      const col =
        m === 'Water'
          ? ['#19616b', '#206b74']
          : m === 'Bunker'
            ? ['#f3ddaa', '#fee9b6']
            : m === 'Green'
              ? ['#c8e28c', '#bbd883']
              : m === 'Fairway' || m === 'Tee'
                ? ['#88b867', '#92be6b']
                : m === 'Fringe'
                  ? ['#78a45e', '#7aa55f']
                  : ['#448059', '#4b865c']
      g.fillStyle =
        col[
          m === 'Water'
            ? Math.sin(y * 0.16 + x * 0.045) + Math.cos(x * 0.071 + 0.02 * y) > 1.4
              ? 1
              : 0
            : m === 'Fairway'
              ? (((y + x * 0.31) / 17) | 0) % 2
              : seed(x, y) < 0.56
                ? 0
                : 1
        ]
      g.fillRect(x, y, 2, 2)
      if (
        m === 'Rough' &&
        Math.abs(u - (at?.(s) || 0)) > (h.par === 3 ? 18 : 26) &&
        seed(x + 17, y + 4) > 0.955
      )
        cells.push([x, y])
    }
  for (let [x, y] of cells) {
    const r = 2 + seed(y, x) * 5.4
    disc(x + 1.5, y + 2, r, '#15493685')
    disc(x, y, r, seed(x, y) < 0.56 ? '#24573e' : '#2b6743')
    disc(x - r * 0.27, y - r * 0.24, r * 0.65, '#4377479a')
  }
  for (const lane of h.lanes ?? [0]) {
    const spots = [
      [px(0), py(0)],
      ...h.stations.map((s) => [px(at(s) + lane), py(s)]),
      [px(0), py(D)],
    ]
    g.strokeStyle = '#1a4235aa'
    g.lineWidth = 4
    g.beginPath()
    spots.forEach((p) => g.lineTo(...p))
    g.stroke()
    g.strokeStyle = '#fff7cf'
    g.lineWidth = 2.3
    g.setLineDash([7, 6])
    g.stroke()
    g.setLineDash([])
    for (let [x, y] of spots.slice(1, -1)) {
      disc(x, y, 5.8, pine)
      disc(x, y, 3.8, ochre)
    }
  }
  const x = px(0),
    y = py(D)
  disc(x, py(-behind), 8.5, pine)
  disc(x, py(-behind), 5.8, '#f1ba51')
  disc(x, py(0), 9, pine)
  disc(x, py(0), 6, cream)
  disc(x, y, 6, pine)
  disc(x, y, 3.4, cream)
  g.fillStyle = cream
  g.fillRect(x - 1.8, y - 33, 3.6, 34)
  g.fillStyle = '#f35d3c'
  g.beginPath()
  g.moveTo(x + 1, y - 34)
  g.lineTo(x + 31, y - 25)
  g.lineTo(x + 1, y - 16)
  g.fill()
}
