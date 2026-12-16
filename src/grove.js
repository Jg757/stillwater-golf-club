// Branch templates are grown once, then planted with independent yaw, colour,
// scale, phase and lean. Only the small needle/leaf sprays use cutout geometry.
import { T, attr, geoFrom, RGB, shader, staticWorld, registerGrove, V } from './render.js'
import {
  flora,
  profile,
  hole,
  length,
  noise,
  rng,
  height,
  green,
  tee,
  backZ,
  shore,
  sand,
  fair,
  TAU,
  sin,
  cos,
  hypot,
  max,
  min,
  abs,
  mix,
  clamp,
  smooth,
} from './course.js'
function sprays() {
  let c = document.createElement('canvas'),
    ctx = c.getContext('2d'),
    rand = rng(4281)
  c.width = 1024
  c.height = 512
  ctx.lineCap = 'round'
  function line(a, b, x, y, w, color) {
    ctx.strokeStyle = color
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.moveTo(a, b)
    ctx.lineTo(x, y)
    ctx.stroke()
  }
  function pine(x, y, a, l, n, v) {
    let dx = sin(a),
      dy = -cos(a)
    let bx = x + dx * l,
      by = y + dy * l
    if (!n) {
      let br = (98 + 120 * v + 24 * rand()) | 0
      ctx.strokeStyle = 'rgb(' + br + ',' + (br + 4) + ',' + br + ')'
      ctx.lineWidth = 1.6 + rand()
      ctx.beginPath()
      for (let j = 0; j < 10; j++) {
        let t = rand(),
          s = j % 2 ? 1 : -1
        let u = x + dx * l * t,
          w = y + dy * l * t
        ctx.moveTo(u, w)
        ctx.lineTo(u + dx * 9 + dy * (rand() * 9 + 3) * s, w + dy * 9 - dx * (rand() * 9 + 3) * s)
      }
      ctx.stroke()
      return
    }
    line(x, y, bx, by, n * n * 0.72, '#604f38')
    let count = [0, 7, 8, 16][n]
    for (let i = 0; i < count; i++) {
      let r = (i + rand()) / count,
        t = i % 2 === 1 ? 1 : -1
      pine(
        x + dx * l * r,
        y + dy * l * r,
        a + t * (0.39 + rand() * 0.93) * (1 - 0.5 * r),
        l * (0.54 - r * 0.28) * (0.48 + 0.69 * rand()),
        n - 1,
        clamp(0.48 * v + 0.35 * r + 0.26 * rand()),
      )
    }
  }
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, 512, 512)
  ctx.clip()
  pine(253, 503, 0.016, 428, 3, 0.6)
  ctx.restore()
  function leaf(x, y, a, s) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    ctx.fillStyle = 'hsl(78,8%,' + (42 + rand() * 55) + '%)'
    ctx.beginPath()
    ctx.ellipse(0, 0, s * 0.51, s, 0, 0, TAU)
    ctx.fill()
    ctx.restore()
  }
  for (let i = 0; i < 32; i++) {
    let a = i * 2.39,
      r = Math.sqrt(rand()) * 174
    let x = 768 + cos(a) * r,
      y = 244 + sin(a) * r
    line(768, 453, x, y, 1.7, '#675f4f')
    for (let j = 0; j < 26; j++) {
      let b = rand() * TAU,
        s = Math.sqrt(rand()) * (36 + rand() * 43)
      leaf(x + sin(b) * s, y + cos(b) * s, b + rand() * 1.5, 5 + rand() * 8)
    }
  }
  const t = new T.CanvasTexture(c)
  t.flipY = true
  t.anisotropy = 2
  return t
}
const branchMat = shader(
  `
attribute vec3 tint;
attribute float flex;
varying vec3 wp,nrm,col;
varying vec2 coords;
void main(){
 vec4 p=instanceMatrix*vec4(position,1.);
 vec2 w=p.xz;
 float gust=sin(w.x*.53+w.y*.28+time*1.72)+sin(w.y*1.4-time*2.12)*.51;
 p.xz+=windDir*gust*flex*breeze*.142;
 wp=p.xyz;coords=uv;col=tint*instanceColor;
 nrm=normalize(mat3(instanceMatrix)*normal);
 gl_Position=projectionMatrix*viewMatrix*p;
}`,
  `
varying vec3 wp,nrm,col;varying vec2 coords;
uniform sampler2D sprig;
void main(){
 float leaf=step(0.,coords.x);
 vec4 t=texture2D(sprig,coords);
 float d=distance(cameraPosition,wp);
 // Use fractional pixel coverage along fine branches on multisampled
 // targets. Shadow maps and single-sample reflections keep a hard cut.
 float coverage=1.;
 if(leaf>.5){
   float edge=mix(.378,.25,smoothstep(38.,178.,d));
   if(shPass>.5||mirror>.5||detail<.5){
     if(t.a<edge)discard;
   }else{
     coverage=smoothstep(edge-.19,edge+.21,t.a);
     if(coverage<=0.)discard;
   }
 }
 if(shPass>.5){gl_FragColor=vec4(1.);return;}
 if(mirror>.5&&wp.y<0.)discard;
 vec3 n=normalize(nrm);
 vec3 view=normalize(cameraPosition-wp);
 float sh=treeShadow(wp+sun*.049)*mix(1.,cloudShadow(wp),smoothstep(20.,57.,abs(wp.x)+.16*abs(wp.z)));
 float facing=sat(.38+.66*dot(n,sun));
 float sky=sat(n.y*.54+.52);

 vec3 c;
 if(leaf>.5){
   float soft=sat(.65*sky+.35*facing);
   float thin=smoothstep(.55,.96,t.g);
   float broad=step(.50,coords.x);
   float scatter=pow(max(0.,dot(-view,sun)),3.);
   float sunlit=sh*mix(.54,1.,facing);
   vec3 ambient=mix(vec3(.235,.280,.36),vec3(.594,.667,.806),soft);
   vec3 radiance=ambient+vec3(1.06,.957,.696)*sunlit;
   float canopy=fb(wp.xz*.71+wp.y*.38);
   float local=mix(.75,1.22,canopy);
   vec3 lit=col*(.25+1.07*t.g)*radiance*local;
   lit+=vec3(.188,.198,.089)*thin*sunlit*(.24+scatter)*(.74+.56*broad);
   lit+=vec3(.054,.055,.047)*pow(sat(1.-dot(n,view)),4.)*sunlit*(.32+thin);
   c=lit+vec3(.012,.022,.022);
 }else{
   float groove=fb(vec2((wp.z+wp.x)*13.,wp.y*1.56));
   float bark=.7+.46*groove+.17*(nv(vec2(wp.x+wp.z,wp.y)*123.)-.45);
   vec3 timber=mix(vec3(.179,.141,.105),vec3(.332,.287,.244),groove);
   c=light(timber*bark,n,sh,.91)*(.74+.17*sky);
 }
 gl_FragColor=vec4(haze(c,wp),coverage);
}`,
  { sprig: { value: sprays() } },
  { side: T.DoubleSide, alphaToCoverage: true },
)
// Tapered branch segments and non-coplanar foliage whorls.
function treeGeometry(id, broad, level) {
  const r = rng(219 + id * 41 + level * 17),
    v = [],
    n = [],
    uv = [],
    col = [],
    ix = [],
    wind = []
  const xaxis = V(1, 0, 0)
  function push(p, N, c, f, a = -1, b = 0) {
    v.push(p.x, p.y, p.z)
    n.push(N.x, N.y, N.z)
    col.push(...c)
    uv.push(a, b)
    wind.push(f)
  }
  function wood(p, q, ra, rb, count) {
    const i = v.length / 3,
      w = q.clone().sub(p).normalize(),
      u = w.clone().cross(xaxis).normalize(),
      t = u.clone().cross(w)
    for (let j = 0; j < count; j++) {
      const a = (j * TAU) / count,
        N = u.clone().multiplyScalar(sin(a)).addScaledVector(t, cos(a)),
        k = i + j * 2,
        m = i + 2 * ((j + 1) % count)
      push(p.clone().addScaledVector(N, ra), N, [0.32, 0.251, 0.189], p.y * 0.1)
      push(q.clone().addScaledVector(N, rb), N, [0.297, 0.235, 0.175], q.y * 0.1)
      ix.push(k, k + 1, m, k + 1, m + 1, m)
    }
  }
  function spray(p, q, width, N, brightness, b) {
    let w = q.clone().sub(p),
      side = w
        .clone()
        .cross(N)
        .normalize()
        .multiplyScalar(width * 0.5)
    if (side.length() < 0.001) return
    let mid = v.length / 3,
      offset = b ? 0.5 : 0
    for (let j = 0; j < 4; j++) {
      const s = j % 2 ? 1 : -1,
        y = j > 1
      let P = (y ? q : p).clone().addScaledVector(side, s * (y ? 0.92 : 0.75))
      let normal = N.clone()
        .addScaledVector(side, s * 7)
        .addScaledVector(w, (y ? 1 : -1) * 3)
        .normalize()
      let B = brightness * (y ? 1.23 : 0.74)
      push(
        P,
        normal,
        [B, B, B],
        P.y * (y ? 1.3 : 0.63),
        offset + (j % 2 ? 0.497 : 0.003),
        y ? 0.998 : 0.002,
      )
    }
    ix.push(mid, mid + 2, mid + 1, mid + 1, mid + 2, mid + 3)
  }
  const lean = (r() - 0.5) * 0.082
  const top = V(lean, 1, 0),
    start = V(0, -0.03, 0),
    mid = V(lean * 0.36, 0.48, 0)
  wood(start, mid, 0.014, 0.009, level === 0 ? 10 : 5)
  wood(mid, top, 0.009, 0.001, level === 0 ? 8 : 4)
  if (!broad) {
    // Ragged skirts of whorled boughs with intermittent dead limbs and exposed trunk.
    const root = 0.147 + 0.17 * r() + 0.107 * (id === 1),
      wide = 0.17 + 0.074 * r(),
      tiers = [23, 17, 13][level]
    const suppress = r() * TAU,
      basePhi = r() * TAU
    const core = (h) => V(lean * (h < 0.48 ? 0.75 * h : 0.36 + (0.64 * (h - 0.48)) / 0.52), h, 0)
    for (let k = 0; k < tiers; k++) {
      const t = (k + 0.25 * r()) / tiers,
        y = root + (0.975 - root) * t,
        a0 = basePhi + k * 2.18 + 0.55 * r()
      const size =
        wide *
        Math.pow(1 - t * 0.955, 0.76) *
        (0.75 + 0.44 * r()) *
        (0.84 + 0.16 * smooth(0.0, 0.13, t))
      const num = [7, 6, 5][level] - (k % 5 === 0 ? 1 : 0)
      for (let j = 0; j < num; j++) {
        if (t < 0.2 && r() < 0.23) continue
        const a = a0 + ((j + r() * 0.54) * TAU) / num
        const L =
          size * (0.68 + 0.53 * r()) * (1 - 0.44 * smooth(0.57, 1, cos(a - suppress)) * (1 - t))
        const h = y + (r() - 0.5) * 0.019
        const source = core(h),
          slope = -0.27 + 0.43 * t + 0.28 * (r() - 0.64)
        const mid = source
          .clone()
          .add(V(0.5 * sin(a) * L, L * (0.6 * slope - 0.052), 0.5 * cos(a) * L))
        const tip = source.clone().add(V(L * sin(a), L * slope + 0.003, L * cos(a)))
        if (level < 2) {
          wood(source, mid, 0.0024 * (1 - 0.53 * t), 0.00145, 3)
          if (!level) wood(mid, tip, 0.00145, 0.0003, 3)
        }
        if (r() < 0.26 * (1 - t) * (1 - t)) continue
        const hue = (0.7 + 0.35 * r()) * (0.72 + 0.45 * t)
        const counts = [8, 5, 3][level]
        for (let m = 0; m < counts; m++) {
          const f = m === 0 ? 0.34 : (m - 1 + r() * 0.68) / counts + 0.095,
            side = m % 2 ? 1 : -1
          const begin = source.clone().lerp(tip, f)
          begin.y -= 0.042 * L * sin(f * 3.14)
          const yaw = m === 0 ? a : a + side * (0.63 + 0.51 * r())
          const len =
            m === 0 ? L * 0.82 : L * (0.28 + 0.27 * r()) * (1 - 0.44 * f) * [1, 1.24, 1.46][level]
          const lift = (0.07 + 0.55 * t + 0.38 * (r() - 0.5)) * (m === 0 ? 0.62 : 1)
          const end = begin.clone().add(V(sin(yaw) * len, len * lift + 0.005 * r(), cos(yaw) * len))
          const N = V(
            0.56 * sin(yaw) + 0.64 * side * cos(a),
            0.42 + 0.8 * r(),
            0.56 * cos(yaw) - 0.64 * side * sin(a),
          ).normalize()
          spray(begin, end, len * [0.87, 1.18, 1.56][level], N, hue * (0.73 + r() * 0.48), false)
          if (level === 0 && m < 6) {
            const fork = begin.clone().lerp(end, 0.34)
            const tip = end
              .clone()
              .add(
                V(
                  0.019 * side * cos(yaw),
                  -0.026 + 0.013 * sin(7.9 * k + j),
                  -0.019 * side * sin(yaw),
                ),
              )
            spray(fork, tip, len * 0.69, V(sin(yaw), 0.24, cos(yaw)).normalize(), hue * 0.88, false)
          }
        }
      }
    }
    for (let k = 0; k < 4; k++)
      spray(
        core(0.905),
        V(lean + 0.017 * sin(k * 1.57), 1.012 - 0.014 * r(), 0.016 * cos(k * 1.57)),
        0.056,
        V(sin(k * 1.57), 0.2, cos(k * 1.57)),
        0.94,
        false,
      )
  } else {
    // Crooked limbs, irregular crown boundary and small terminal leaf fans.
    const azimuth = r() * 6.28,
      trunk = 0.18 + r() * 0.19,
      reach = 0.25 + 0.092 * r()
    const limbs = [19, 14, 11][level]
    for (let j = 0; j < limbs; j++) {
      const f = (j + r()) / limbs,
        a = j * 2.4 + azimuth + 0.46 * r()
      const dx = sin(a),
        dz = cos(a),
        rr = reach * (0.72 + 0.42 * r()) * Math.sqrt(1 - 0.94 * f * f)
      const ht = trunk + 0.09 * r() + 0.29 * f
      const fork = V(lean * ht * 0.78, ht, 0)
      const mid = V(
        dx * rr * 0.46 + lean * 0.4,
        ht + (0.14 + 0.14 * f) * (0.73 + 0.43 * r()),
        dz * rr * 0.46,
      )
      const topY = 0.45 + 0.45 * f + 0.105 * (r() - 0.43)
      const end = V(dx * rr * 0.8 + lean * 0.6, topY - 0.076, dz * rr * 0.8)
      wood(fork, mid, 0.0082 * (1 - 0.43 * f), 0.0046, 4)
      wood(mid, end, 0.0049, 0.0023, 3)
      const sub = [7, 5, 4][level]
      for (let i = 0; i < sub; i++) {
        const b = a + 2.42 * i + 0.7 * r(),
          t = 0.018 + 0.094 * r()
        const pos = end
          .clone()
          .add(V(t * sin(b) + 0.024 * dx, 0.1 + 0.07 * r() - 0.65 * t, cos(b) * t + 0.024 * dz))
        if (level < 2) wood(end, pos, 0.0024, 0.00058, 3)
        const count = [6, 4, 3][level],
          size = [0.101, 0.129, 0.155][level] * (0.77 + 0.5 * r())
        const val = (0.69 + 0.31 * r()) * (0.78 + 0.32 * f)
        for (let u = 0; u < count; u++) {
          const phi = u * 2.399 + b + 0.63 * r()
          const vertical = -0.46 + (1.43 * (u + r())) / count
          const radius = Math.sqrt(1 - vertical * vertical)
          const N = V(radius * sin(phi), vertical, radius * cos(phi))
          const center = pos.clone().addScaledVector(N, size * 0.35)
          const normal = N.clone()
            .add(V(dx * 0.17, 0.46, dz * 0.17))
            .normalize()
          const w = V(0.77 * sin(phi) + 0.25 * dx, 0.42 + 0.94 * r(), 0.77 * cos(phi) + 0.25 * dz)
            .normalize()
            .multiplyScalar(size * 0.69)
          spray(
            center.clone().sub(w),
            center.clone().add(w),
            size * 1.62,
            normal,
            val * (0.86 + 0.33 * r()),
            true,
          )
        }
      }
    }
  }
  let g = attr(
    attr(attr(attr(geoFrom(v, ix, false), 'normal', n), 'uv', uv, 2), 'tint', col),
    'flex',
    wind,
    1,
  )
  return g
}
export function grove() {
  const r = rng(12345 + hole.seed * 17),
    sets = new Map()
  const conifers = [0x3f522b, 0x37523a, 0x324838, 0x32462a, 0x3c5230, 0x405831]
  const deciduous =
    hole.no === 12 || hole.no === 13
      ? [0x9ca13e, 0xcd8b28, 0xc2ab36, 0x74922b, 0xecbb41, 0x95a535, 0x668339, 0xc98330]
      : [0x648137, 0x7d8734, 0x547239, 0x889043, 0x526834, 0x5e7a35, 0xaf7e35]
  function tree(x, z, h, b = false, level = 0, id = 0, plantedY = null) {
    if (hole.landmark && plantedY === null) {
      const d = -z - length
      if (hole.landmark === 'lodge' && d > 6 && abs(x) < 24 + 0.3 * d + 6 * sin(d * 0.085)) return
      if (hole.landmark === 'mill' && d > -135 && d < 39 && x > 9 + 0.03 * d && x < 45 + 0.06 * d)
        return
      if (hole.landmark === 'falls' && d > 8 && d < 59 && abs(x + 9) < 32) return
    }
    if (hole.no === 10 && -z > 50 && -z < 310 && x > 6 && x < 78 && abs(x + 0.212 * z) < 23) return
    id += Math.floor(12 * noise(x * 0.36, z * 0.25)) % 6
    const key = id + ' ' + b + ' ' + level
    if (!sets.has(key)) sets.set(key, { id, b, level, list: [] })
    const tint = b ? deciduous : conifers,
      color = RGB(tint[Math.floor(r() * tint.length)]).multiplyScalar(0.85 + r() * 0.29)
    const w = (b ? 1.04 : 0.94) + r() * 0.46,
      y = plantedY ?? height(x, z)
    const angle = r() * TAU
    if (z > 6 && z < backZ + 26 && abs(x) < 15) return
    sets.get(key).list.push({ x, y, z, h, w, color, angle })
    flora.push({ x, y, z, h, r: h * w * (b ? 0.31 : 0.16) })
  }
  if (hole.original) {
    let plots = [
      [-11, -10, 17],
      [-15, -7, 22],
      [-13, -19, 11, true],
      [13.6, -12, 19],
      [15, -13, 24],
      [21, -16, 14, true],
      [-30, -147, 23],
      [-32, -140, 20],
      [-25, -136, 13, true],
      [-21, -167, 24],
      [24, -158, 17],
      [30, -160, 19, true],
      [19, -172, 22],
      [21, -172, 18],
      [-14, -177, 28],
    ]
    for (let [x, z, h, b] of plots)
      if (height(x, z) > 0.16) tree(x, z, h, b, 0, Math.floor(r() * 4))
    for (let j = 0; j < 4300; j++) {
      let x = r() * 286 - 143,
        z = 56 - r() * 304,
        y = height(x, z)
      if (
        y < 1.8 ||
        shore(x, z) < 2 ||
        fair(x, z) < 4.5 ||
        sand(x, z) < 5 ||
        green(x, z) < 10 ||
        tee(x, z) < 7
      )
        continue
      if (
        (x > 6 && x < 45 && z < -167 && z > -192) ||
        (x < 0 && x > -38 && z > -7 && z < 23) ||
        (z < -172 && abs(x) < 22 && r() < 0.84)
      )
        continue
      let edge = min(hypot(x, z), hypot(x, z + 151)),
        l = edge < 42 ? 0 : edge < 87 ? 1 : 2
      if (edge < 55 && abs(x) < 11) continue
      if (noise(x * 0.055, z * 0.06) < 0.21 && r() < 0.89) continue
      let h = 6 + r() * 16,
        b = r() < 0.29
      if (flora.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (l === 2 ? 17 : l === 1 ? 22 : 28)))
        continue
      tree(x, z, h * (b ? 0.72 : 1), b, l, Math.floor(r() * (l === 2 ? 2 : 4)))
    }
    for (let j = 0; j < 530; j++) {
      const x = r() * 152 - 76,
        z = 16 - r() * 221
      if (
        (z > -32 && abs(x) < 19) ||
        (z < -95 && z > -181 && abs(x) < 23) ||
        fair(x, z) < 2 ||
        height(x, z) < 0.56 ||
        tee(x, z) < 6 ||
        sand(x, z) < 3
      )
        continue
      tree(x, z, 2.7 + r() * 4, true, 2, 0)
      if (r() > 0.53) tree(x + 2, z + 0.6, 2.2 + r() * 3, true, 2, 1)
    }
    // Additional groves of younger, irregularly spaced shore pines.
    for (let j = 0; j < 640; j++) {
      const x = r() * 234 - 126,
        z = 18 - r() * 247
      if ((abs(x) < 43 && z > -184) || height(x, z) < 0.98 || fair(x, z) < 1.86) continue
      const k = noise(x * 0.054, z * 0.046)
      if (k < 0.28) continue
      tree(x, z, 4.1 + r() * (k * 14), r() < 0.4, 2, Math.floor(r() * 2))
    }
  } else {
    // Preserve the sight lines between landing stations, including the
    // inside corners of the doglegs and the two routes across Eagle Bay.
    const edge = hole.island ? 51 : hole.no === 8 ? 22 : 25
    for (let i = 0; i < Math.round(2420 + length * 8.6); i++) {
      const x = r() * 288 - 144,
        s = r() * (length + 149) - 55,
        z = -s
      const off = abs(x - profile(s)),
        inLane = s > -22 && s < length + 31
      if (inLane && (abs(x) < (s < 55 ? 16 : 19) || off < (s < 45 ? 16 : edge))) continue
      if (s < 4 && s > -18 && abs(x) < 25) continue
      if (
        height(x, z) < 1.6 ||
        shore(x, z) < 2 ||
        fair(x, z) < 5 ||
        sand(x, z) < 4 ||
        green(x, z) < 12
      )
        continue
      const near = min(hypot(x, z), hypot(x, length - s)),
        level = near < 42 ? 0 : near < 84 || off < 41 ? 1 : 2
      const grove = noise(x * 0.037 + hole.seed, s * 0.045)
      if (grove < 0.21 && r() < 0.87) continue
      if (flora.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < (level === 2 ? 25 : 31))) continue
      const broad =
        r() <
        ((hole.no === 12 || hole.no === 13) && s > length - 95
          ? 0.68
          : 0.16 + 0.28 * grove + 0.12 * sin(hole.no))
      const size = (6 + r() * (11.2 + grove * 8)) * (broad ? 0.74 : 1)
      tree(x, z, size, broad, level, Math.floor(r() * (level === 2 ? 2 : 4)))
    }
    for (let j = 0; j < 830; j++) {
      const x = r() * 175 - 87,
        s = r() * (length + 61) - 18,
        z = -s
      if (s < length + 27 && (abs(x) < 20 || abs(x - profile(s)) < edge)) continue
      if (height(x, z) < 0.87 || fair(x, z) < 4 || sand(x, z) < 4) continue
      tree(x, z, 2.2 + r() * 5.3, true, 2, j % 2)
    }
  }
  // Small plantings on the mill bank, shaded ledges and the home lawn.
  // Root these on the modelled stone rather than the ground underneath.
  const plant = (x, d, y, h, broad = true, level = 1) =>
    tree(x, -length - d, h, broad, level, Math.floor(r() * 2), y)
  if (hole.no === 10) {
    // Trees overhanging the near cove frame the more open far bank.
    for (const [x, d, h, b] of [
      [-9, 13, 14, true],
      [-6.3, 17, 10, true],
      [-8.6, 16, 12, false],
      [-5, 18, 6, true],
      [-11, 12, 17, false],
      [-17, 10, 15, true],
    ]) {
      plant(x, d - length, height(x, -d), h, b, 0)
    }
  }
  if (hole.landmark === 'mill') {
    for (const [x, d, h] of [
      [40, 24, 10],
      [43, 22, 12],
      [11, 26, 12],
      [7, 31, 8],
      [13, 24, 7],
      [12, 27, 16],
      [9, 22, 9],
      [37, 16, 5],
      [42, 16, 8],
      [16, 24, 4],
    ]) {
      plant(x, d, 1, h)
    }
    for (let i = 0; i < 43; i++) {
      let left = r() < 0.5
      plant(left ? 10 + r() * 7 : 35 + r() * 9, 12 + r() * 14, 0.94, 1.7 + r() * 3.1, true, 2)
    }
  }
  if (hole.landmark === 'falls') {
    for (let i = 0; i < 160; i++) {
      const side = i % 2 ? 1 : -1
      const x = -9 + side * (10 + r() * 18),
        d = 32 + r() * 12
      const upper = i % 3 === 0
      plant(
        x,
        upper ? d + 5 : d,
        upper ? 8 + r() * 5 : 0.32,
        upper ? 4.4 + r() * 6 : 3 + r() * 7,
        r() < 0.75,
        2,
      )
    }
    for (let i = 0; i < 57; i++) {
      const x = -9 + (i % 2 ? 1 : -1) * (10 + r() * 26)
      plant(x, 49 + 7 * r(), 13.2 + 3.2 * r(), 7 + 12 * r(), r() < 0.68, 1)
    }
  }
  if (hole.landmark === 'lodge') {
    for (let i = 0; i < 488; i++) {
      const d = 70 + r() * 335,
        x = (i % 2 === 0 ? 1 : -1) * (14 + 0.193 * d + 71 * r())
      if (abs(x) > 158 || (abs(x) < 78 && d > 265 && d < 352)) continue
      plant(x, d, height(x, -length - d), 7 + 17 * r(), r() < 0.4, 2)
    }
    for (let i = 0; i < 107; i++) {
      const x = -130 + 260 * r(),
        d = 359 + r() * 67
      plant(x, d, height(x, -length - d), 14 + 19 * r(), r() < 0.25, 2)
    }
    for (let i = 0; i < 138; i++) {
      const d = 258 + 27 * r(),
        x = (i % 2 === 0 ? 1 : -1) * (21 + r() * 59)
      plant(x, d, height(x, -length - d), 2 + r() * 4.1, true, 2)
    }
  }
  const dummy = new T.Object3D()
  const batches = []
  for (let { b, id, level, list } of sets.values()) {
    if (!list.length) continue
    const g = treeGeometry(id, b, level)
    // Share a single instance buffer for each species, shape and level.
    const m = new T.InstancedMesh(g, branchMat, list.length)
    m.frustumCulled = false
    m.matrixAutoUpdate = false
    g.computeBoundingBox()
    const bounds = []
    let wind = 0
    for (const f of g.attributes.flex.array) wind = Math.max(wind, Math.abs(f))
    // The bending shader combines two waves with a maximum breeze of 1.23.
    const sway = wind * 1.51 * 1.23 * 0.142 + 0.01
    list.forEach(({ x, y, z, h, w, color, angle }, i) => {
      dummy.position.set(x, y - 0.08, z)
      dummy.rotation.y = angle
      const span = w * h * (h < 7 ? 1.27 : 1)
      dummy.scale.set(span, h, span)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
      m.setColorAt(i, color)
      bounds.push(g.boundingBox.clone().applyMatrix4(dummy.matrix).expandByScalar(sway))
    })
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.instanceColor.setUsage(T.DynamicDrawUsage)
    staticWorld.add(m)
    batches.push({
      m,
      bounds,
      transforms: m.instanceMatrix.array.slice(),
      colors: m.instanceColor.array.slice(),
      visible: Int32Array.from(list, (_, i) => i),
    })
  }
  const frustum = new T.Frustum(),
    projection = new T.Matrix4(),
    last = new T.Matrix4()
  let all = true
  registerGrove((camera) => {
    if (camera) {
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      if (!all && projection.equals(last)) return
      last.copy(projection)
      frustum.setFromProjectionMatrix(projection)
    } else if (all) return
    all = !camera
    for (const { m, bounds, transforms, colors, visible } of batches) {
      const matrices = m.instanceMatrix.array,
        tints = m.instanceColor.array
      let count = 0,
        dirty = false
      for (let i = 0; i < bounds.length; i++) {
        if (camera && !frustum.intersectsBox(bounds[i])) continue
        if (visible[count] !== i) {
          visible[count] = i
          for (let j = 0; j < 16; j++) matrices[16 * count + j] = transforms[16 * i + j]
          for (let j = 0; j < 3; j++) tints[3 * count + j] = colors[3 * i + j]
          dirty = true
        }
        count++
      }
      m.visible = count > 0
      m.count = count
      if (dirty) {
        m.instanceMatrix.needsUpdate = true
        m.instanceColor.needsUpdate = true
      }
    }
  })
}
