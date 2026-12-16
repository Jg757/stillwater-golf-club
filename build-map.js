// Render the turf and bathymetry from the game's survey once at build time.
// On the device we only need to add its actual tree list and live markers.
// Optional asset regeneration: node build-map.js (requires cwebp).
// Each file packs a full course view above a close-up of the green.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { holes } from './src/routing.js'
import { deflateSync, crc32 } from 'node:zlib'
import {
  chooseHole,
  pin,
  green,
  fair,
  tee,
  sand,
  height,
  shore,
  noise,
  rng,
  smooth,
  clamp,
} from './src/course.js'
const w = 600
const stride = w * 3 + 1
function paint(close, image) {
  const h = close ? 600 : 1200,
    r = rng(947)
  const X = (i) => (i - w / 2) * (close ? 0.08 : 0.5),
    Z = (t) => (close ? (t - 300) * 0.08 + pin.z : (t - 1100) * 0.5)
  const elevations = new Float32Array(w * h)
  for (let t = 0; t < h; t++) for (let i = 0; i < w; i++) elevations[t * w + i] = height(X(i), Z(t))
  for (let t = 0; t < h; t++)
    for (let i = 0; i < w; i++) {
      const x = X(i),
        z = Z(t),
        y = elevations[t * w + i]
      let c,
        ink =
          (r() - 0.5) * 9 +
          12 * (noise(x * 0.27, z * 0.27) - 0.5) +
          17 * (noise(x * 0.064, z * 0.064) - 0.5)
      const f = fair(x, z),
        g = green(x, z),
        s = sand(x, z),
        a = tee(x, z)
      const emboss = clamp(
        (elevations[t * w + Math.min(i + 1, w - 1)] - elevations[t * w + Math.max(0, i - 1)]) *
          0.6 +
          (elevations[Math.min(t + 1, h - 1) * w + i] - elevations[Math.max(0, t - 1) * w + i]) *
            0.4,
        -0.5,
        0.5,
      )
      if (y < 0) {
        const d = -shore(x, z)
        const swell = smooth(0, 26, d),
          waves = noise(x * 0.19, z * 1.6)
        c = [69 - 42 * swell, 160 - 73 * swell, 161 - 58 * swell]
        ink =
          ink * 0.35 +
          12 * waves +
          25 * (1 - smooth(0.15, 1.65, -y)) +
          (Math.abs(d - 6) < 0.27 ? 11 : 0)
      } else {
        ink += emboss * 63
        if (s < 0) {
          c = [253, 228, 169]
          ink -= s > -0.85 ? 23 : 0
        } else if (g < 0) {
          c = [180, 216, 104]
          ink = ink * 0.48 + (Math.sin(0.93 * (x + z)) > 0 ? 6 : -2)
        } else if (g < 1.32) {
          c = [67, 124, 60]
        } else if (a < 0) {
          c = [173, 202, 102]
        } else if (f < 0) {
          c = [123, 177, 78]
          ink =
            ink * 0.5 +
            (Math.sin((z + 0.3 * x) * 0.4) > 0 ? 8 : -6) +
            (Math.sin((x - 0.35 * z) * 0.43) > 0 ? 3 : 0)
        } else if (f < 2) {
          c = [87, 145, 70]
        } else {
          c = [60, 110, 67]
          ink += 22 * smooth(32, 1, f) + 10 * noise(x * 0.06, z * 0.03)
          if (y < 0.55) c = [158, 167, 117]
        }
      }
      for (let k = 0; k < 3; k++)
        image[stride * t + i * 3 + 1 + k] = Math.round(clamp(c[k] + ink, 0, 255))
    }
}

mkdirSync('src/charts', { recursive: true })
const dir = mkdtempSync(join(tmpdir(), 'stillwater-maps-'))
const file = join(dir, 'sheet.png')
try {
  for (const { no } of holes) {
    chooseHole(no)
    const h = 1800
    const image = Buffer.alloc(stride * h)
    paint(false, image)
    paint(true, image.subarray(stride * 1200))
    const u32 = (n) => {
      const a = Buffer.alloc(4)
      a.writeUInt32BE(n)
      return a
    }
    function chunk(type, data) {
      const body = Buffer.concat([Buffer.from(type), data])
      return Buffer.concat([u32(data.length), body, u32(crc32(body))])
    }
    const input = Buffer.concat([
      Buffer.from('89504e470d0a1a0a', 'hex'),
      chunk('IHDR', Buffer.concat([u32(w), u32(h), Buffer.from([8, 2, 0, 0, 0])])),
      chunk('IDAT', deflateSync(image)),
      chunk('IEND', Buffer.alloc(0)),
    ])
    writeFileSync(file, input)
    execFileSync('cwebp', ['-quiet', '-q', '85', file, '-o', 'src/charts/' + no + '.webp'])
    console.log('Yardage book', no)
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
