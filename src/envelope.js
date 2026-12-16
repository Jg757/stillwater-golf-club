// Rest surface for the hands, in millimetres. Blend the distance to tapered
// bones and palm pads before meshing, so knuckles, fingertips and thumb webs
// form a continuous surface even when viewed from beneath the handle.
import { attr, geoFrom, mesh, RGB } from './render.js'
import { cloth } from './tailor.js'
import { clamp, mix } from './course.js'
const { min, max, sqrt, ceil, floor } = Math

export function envelope(sign) {
  const step = 2,
    origin = sign < 0 ? [-54, -50, -76] : [-54, -104, -48],
    size = sign < 0 ? [62, 86, 76] : [76, 99, 87]
  const [nx, ny, nz] = size,
    stride = [1, nx, nx * ny]
  const field = new Float32Array(nx * ny * nz).fill(1000)
  function add(low, high, k, dist) {
    const [x0, y0, z0] = low.map((v, i) => max(0, floor((v - k - 5 - origin[i]) / step)))
    const [x1, y1, z1] = high.map((v, i) => min(size[i], ceil((v + k + 5 - origin[i]) / step)))
    for (let z = z0; z < z1; z++)
      for (let y = y0; y < y1; y++) {
        let b = (z * ny + y) * nx
        for (let x = x0; x < x1; x++) {
          let d = dist(origin[0] + x * step, origin[1] + y * step, origin[2] + z * step)
          let old = field[b + x],
            blend = max(0, k - Math.abs(d - old))
          field[b + x] = min(d, old) - (blend * blend) / (4 * k)
        }
      }
  }
  function pad(cx, cy, cz, rx, ry, rz, k = 6) {
    const h = min(rx, ry, rz)
    add(
      [cx - rx, cy - ry, cz - rz],
      [cx + rx, cy + ry, cz + rz],
      k,
      (x, y, z) =>
        h * (sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2) - 1),
    )
  }
  function segment(a, b, k) {
    const [u, v, w, r] = a,
      dx = b[0] - u,
      dy = b[1] - v,
      dz = b[2] - w
    const f = 1 / (dx * dx + dy * dy + dz * dz)
    add(
      a.map((x, i) => min(x - r, b[i] - b[3])),
      a.map((x, i) => max(x + r, b[i] + b[3])),
      k,
      (x, y, z) => {
        x -= u
        y -= v
        z -= w
        const t = clamp((x * dx + y * dy + z * dz) * f)
        return sqrt((x - dx * t) ** 2 + (y - dy * t) ** 2 + (z - dz * t) ** 2) - mix(r, b[3], t)
      },
    )
  }
  function build(parent, [c, finish]) {
    // One shared vertex in every surface cell. Stitch the four incident
    // cells once per crossing, using the sign of the field for winding.
    const xyz = [],
      ix = [],
      uv = [],
      dye = [],
      fabric = []
    const ids = new Int32Array(field.length).fill(-1)
    const rgb = RGB(c)
    const corners = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1]
    const edges = []
    for (let i = 0; i < 8; i++)
      for (let d = 0; d < 3; d++)
        if (!(i & (1 << d)))
          edges.push([corners[i], corners[i + (1 << d)], i & 1, (i >> 1) & 1, i >> 2, d])
    for (let z = 0; z < nz - 1; z++)
      for (let y = 0; y < ny - 1; y++)
        for (let x = 0; x < nx - 1; x++) {
          const b = x + y * nx + z * nx * ny
          const inside = field[b] < 0
          let j = 1
          while (j < 8 && field[b + corners[j]] < 0 === inside) j++
          if (j === 8) continue
          let vx = 0,
            vy = 0,
            vz = 0,
            count = 0
          for (const [p, q, i, j, k, d] of edges) {
            let a = field[b + p],
              v = field[b + q]
            if (a < 0 === v < 0) continue
            const t = a / (a - v)
            vx += i + (d === 0 ? t : 0)
            vy += j + (d === 1 ? t : 0)
            vz += k + (d === 2 ? t : 0)
            count++
          }
          const px = origin[0] + (x + vx / count) * step,
            py = origin[1] + (y + vy / count) * step,
            pz = origin[2] + (z + vz / count) * step
          const id = (ids[b] = xyz.length / 3)
          xyz.push(px * 0.001, py * 0.001, pz * 0.001)
          uv.push((px + 40) * 0.004, (py + pz * 0.25) * 0.004)
          const shade = clamp((sqrt(px * px + pz * pz) - 12) * 0.04)
          const tip = sign > 0 ? clamp((-py - 15) / 52) * clamp((27 - py) * 0.045) : 0
          dye.push(rgb.r, rgb.g * (1 - tip * 0.087), rgb.b * (1 - tip * 0.048))
          // Small creases end at each knuckle. Keep the back of the hand clear.
          const band = (d, w) => Math.exp(-((d / w) ** 2))
          const back = sign > 0 ? clamp((pz - 23) / 14) : 0
          const knuckle = (x, y, k) => {
            const u = px - x,
              v = py - y
            const line = u - k * v + v * v * 0.044
            return (
              band(v, 6) *
              (0.089 * band(line + 4.4, 1.7) +
                0.052 * band(line + 7.8, 1.4) -
                0.03 * band(line - 1, 4.2))
            )
          }
          const creases = back
            ? back * (knuckle(-13, -9, -0.14) + knuckle(-8, -27, -0.18) + knuckle(4, -46, -0.33))
            : 0
          const thumb = clamp((px - 27) / 7)
          const seam =
            (band(py + 40 + pz * 0.25, 1.38) + 0.47 * band(py + 36 + pz * 0.25, 1)) *
            band(pz + 2, 10)
          const thenar = band(pz + 12 - 0.16 * py, 2.1) * band(py - 1, 14)
          const index = band(py + 46 - 0.21 * pz, 1.34) * band(pz - 21, 6)
          const web = band(pz - 12 + px * 0.09 + py * 0.03, 1.16) * band(py + 29, 13)
          const fold = band(py + 57 - 0.15 * px, 1.33) * band(px - 9, 13) * clamp((pz - 26) / 8)
          const crease =
            sign > 0
              ? thumb * (0.165 * seam + 0.43 * web + 0.16 * thenar + 0.13 * index) + 0.089 * fold
              : 0
          fabric.push(finish, 0.77 + shade * 0.23 - creases - crease)
          for (let d = 0; d < 3; d++) {
            if (field[b + stride[d]] < 0 === inside) continue
            const a = stride[(d + 1) % 3],
              e = stride[(d + 2) % 3]
            const v = ids[b - a],
              w = ids[b - a - e],
              h = ids[b - e]
            if (v < 0 || w < 0 || h < 0) throw Error('Open hand surface')
            if (inside) ix.push(id, v, h, v, w, h)
            else ix.push(id, h, v, v, h, w)
          }
        }
    const geo = geoFrom(xyz, ix)
    attr(geo, 'uv', uv, 2)
    attr(geo, 'dye', dye)
    attr(geo, 'fabric', fabric, 2)
    return mesh(geo, cloth, parent)
  }
  // Project small leather trim onto the actual back of the glove.
  function back(x, y) {
    const u = (x - origin[0]) / step,
      v = (y - origin[1]) / step
    const i = floor(u),
      j = floor(v),
      f = u - i,
      g = v - j
    let b = i + j * nx,
      last = 1000
    for (let z = 0; z < nz; z++, b += nx * ny) {
      const val = mix(mix(field[b], field[b + 1], f), mix(field[b + nx], field[b + nx + 1], f), g)
      if (val <= 0) return origin[2] + step * (z + val / (last - val))
      last = val
    }
    return 0
  }
  return { pad, segment, build, back }
}
