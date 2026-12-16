import { T, V, shader, mesh, RGB, U, staticWorld, scene } from './render.js'
import {
  height,
  PIN,
  hole,
  length,
  noise,
  lie,
  sand,
  fair,
  roughDepth,
  shore,
  hasWater,
  green,
  tee,
  TAU,
  cos,
  sin,
  rng,
  smooth,
  min,
  hypot,
  abs,
} from './course.js'
const blades = shader(
  `
 attribute vec3 tint;
 attribute vec3 bend;
 varying vec3 wp,shadeCol;
 void main(){
 vec3 p=position;
 float oscillation=sin(time*2.15+p.x*.95-p.z*1.08)+.52*sin(time*3.2+dot(p.xz,vec2(4.41,3.73)));
 p.xz+=windDir*oscillation*bend.y*breeze*.216;
 p.y+=bend.y; p.xz+=bend.xz;
 wp=p;shadeCol=tint;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
  `
 varying vec3 wp,shadeCol;
 void main(){
 if(shPass>.5||mirror>.5&&wp.y<0.)discard;
 float sh=min(treeShadow(wp+vec3(0.,.04,0.)),localShadow(wp+vec3(0.,.004,0.)));
 vec3 c=shadeCol*mix(vec3(.492,.58,.71),vec3(1.12,1.063,.933),sh);
 gl_FragColor=vec4(haze(c,wp),1.);
 }`,
  {},
  { side: T.DoubleSide },
)
function grassPatch(random, capacity = 178000) {
  let size = capacity * 9,
    cursor = 0,
    v = new Float32Array(size),
    col = new Float32Array(size),
    b = new Float32Array(size)
  function point(x, y, z, c, l, dx, h, dz) {
    if (cursor === size) {
      size *= 2
      const grow = (src) => {
        const dst = new Float32Array(size)
        dst.set(src)
        return dst
      }
      v = grow(v)
      col = grow(col)
      b = grow(b)
    }
    v[cursor] = x
    col[cursor] = c.r * l
    b[cursor++] = dx
    v[cursor] = y
    col[cursor] = c.g * l
    b[cursor++] = h
    v[cursor] = z
    col[cursor] = c.b * l
    b[cursor++] = dz
  }
  function blade(x, y, z, h, w, c) {
    const a = TAU * random(),
      dx = cos(a),
      dz = sin(a),
      f = random() * 0.69
    let value = 0.85 + 0.264 * random(),
      t = h * 0.075
    point(x + dx * w, y - t, z + dz * w, c, 0.52 * value, 0, 0, 0)
    point(x - dx * w, y - t, z - dz * w, c, 0.7 * value, 0, 0, 0)
    point(x, y - t, z, c, 1.194 * value, dz * h * f, h, -dx * h * f)
  }
  return {
    blade,
    build(parent = scene) {
      const geom = new T.BufferGeometry()
      for (const [name, values] of [
        ['position', v],
        ['tint', col],
        ['bend', b],
      ]) {
        geom.setAttribute(name, new T.BufferAttribute(values.subarray(0, cursor), 3))
      }
      const patch = mesh(geom, blades, parent)
      patch.layers.set(1)
      return patch
    },
  }
}
// At most two detailed patches are retained. Replaying a stroke can swap
// the origin and destination without rebuilding or uploading either one.
// A new location evicts the older patch before we allocate its replacement.
let currentGrass, previousGrass, pendingGrass
export function resetGrass() {
  if (currentGrass) scene.remove(currentGrass.patch)
  for (const entry of [currentGrass, previousGrass, pendingGrass]) entry?.patch?.geometry.dispose()
  currentGrass = previousGrass = pendingGrass = null
}
function readyAt(pos) {
  return (
    currentGrass?.quality === U.detail.value &&
    hypot(pos.x - currentGrass.x, pos.z - currentGrass.z) < 1.45
  )
}
function matches(entry, pos) {
  return entry?.quality === U.detail.value && entry.x === pos.x && entry.z === pos.z
}
// Grow blades in the same seeded order during flight. Only attach them
// at the original camera cue. Fast forward can exhaust the same iterator.
export function prepareGrass(pos, deadline) {
  if (readyAt(pos) || matches(previousGrass, pos)) return
  if (!matches(pendingGrass, pos)) {
    pendingGrass?.patch?.geometry.dispose()
    previousGrass?.patch.geometry.dispose()
    previousGrass = null
    pendingGrass = { x: pos.x, z: pos.z, quality: U.detail.value, steps: grow(pos), patch: null }
  }
  while (!pendingGrass.patch && performance.now() < deadline) {
    const step = pendingGrass.steps.next()
    if (step.done) pendingGrass.patch = step.value
  }
}
export function closeGrass(pos) {
  if (readyAt(pos)) return
  prepareGrass(pos, Infinity)
  const next = previousGrass ?? pendingGrass
  if (currentGrass) scene.remove(currentGrass.patch)
  previousGrass = currentGrass
  currentGrass = next
  pendingGrass = null
  scene.add(currentGrass.patch)
}
const roughLight = RGB(0x72883c),
  roughDeep = RGB(0x637330),
  putting = RGB(0x64843c),
  short = RGB(0x617d32)
function* grow(pos) {
  const count = [16700, 48500, 86000][U.detail.value]
  const r = rng(1635),
    patch = grassPatch(r, count),
    t = lie(pos.x, pos.z)
  for (let j = 0; j < count; j++) {
    if (j && j % 384 === 0) yield
    let a = r() * TAU,
      d = 6.4 * r() ** 0.93,
      x = pos.x + d * sin(a),
      z = pos.z + d * cos(a)
    let l =
      t === 'Green' && green(x, z) < -0.05
        ? 'Green'
        : t === 'Tee' && tee(x, z) < 0
          ? 'Tee'
          : lie(x, z)
    if (x * x + (z - PIN) ** 2 < 0.0036 || l === 'Bunker' || l === 'Water') continue
    let small = l === 'Green',
      rough = l === 'Rough'
    const depth = rough ? roughDepth(x, z) : 0
    // Part the nearest blades around the ball without changing the lie.
    const h = rough
      ? (0.026 + 0.062 * depth) * (0.28 + 0.72 * smooth(0.025, 0.115, d))
      : small
        ? 0.0041
        : 0.015
    const y = height(x, z),
      c = rough ? (depth < 0.18 ? roughLight : roughDeep) : small ? putting : short
    patch.blade(
      x,
      y - 0.001,
      z,
      h * (0.43 + 0.89 * r()),
      (small ? 0.00081 : 0.0012 + d * 0.00043) * (rough ? 1.18 + 0.62 * depth : 1),
      c,
    )
  }
  // Compute bounds before the first visible frame to avoid scanning
  // the entire position buffer on the first frame at the new lie.
  const result = patch.build(null)
  yield
  result.geometry.computeBoundingSphere()
  return result
}
const granite = shader(
  `
 varying vec3 wp,wn,tint;
 void main(){
 vec3 p=position;
 vec4 q=instanceMatrix*vec4(p,1.);
 wp=q.xyz;wn=normalize(mat3(instanceMatrix)*normal);tint=instanceColor;
 gl_Position=projectionMatrix*viewMatrix*q;
 }`,
  `
 varying vec3 wp,wn,tint;
 void main(){
 if(shPass>.5){gl_FragColor=vec4(1.);return;}
 if(mirror>.5&&wp.y<0.)discard;
 vec2 xy=wp.xz+wp.y*vec2(.71,.75)+wn.xy*.039;
 float grain=fb(xy*14.)*.66+fb(xy*66.)*.34;
 vec3 n=normalize(wn);
 vec3 c=mix(tint,tint*vec3(1.13,1.16,.72),smoothstep(.52,.67,fb(xy*5.)));
 c*=(.54+grain*.84)*(.62+.38*smoothstep(-.08,.29,wp.y));
 c=light(c,n,treeShadow(wp+n*.04),.81);
 gl_FragColor=vec4(haze(c,wp),1.);
 }`,
)
export function shoreLife() {
  const r = rng(24625 + hole.seed),
    rocks = [],
    patch = grassPatch(r)
  const colors = [0x646438, 0x7d7a32, 0x858438, 0x585f23, 0xa89a56, 0x99925a, 0x748035].map(RGB)
  const pebble = [0x7e7769, 0x858277, 0x655f54, 0x7d796d, 0x938772].map(RGB)
  const sample = (a) => a[Math.floor(a.length * r())]
  // Find the waterline on an irregular grid. The same elevation function drives collisions.
  if (hasWater())
    for (let z = hole.original ? -190 : PIN - 44; z < -12; z += hole.original ? 0.39 : 0.5)
      for (let x = -110; x < (hole.original ? 45 : 110); x += hole.original ? 0.4 : 0.5) {
        if (abs(shore(x, z)) > 3.1) continue
        const y = height(x, z)
        if (y < -0.39 || y > 1.46) continue
        let patchiness = noise(0.125 * x, 0.125 * z + 5)
        if (y < 0.47 && r() < 0.78) {
          let a = (0.14 + 0.94 * patchiness) * (0.27 + r() * 0.79)
          rocks.push([
            x,
            y - 0.14,
            z,
            a * (1 + r() * 0.88),
            a * (0.49 + r() * 0.62),
            a * (0.72 + r() * 0.5),
            sample(pebble),
          ])
        }
        if ((y > 0.16 && patchiness < 0.6) || (y > -0.24 && patchiness < 0.33)) {
          let h = 0.15 + 0.53 * r() * (1 - patchiness),
            pal = sample(colors)
          for (let i = 0; i < 19; i++)
            patch.blade(
              x + r() * 0.37,
              y - 0.087,
              z + 0.33 * r(),
              h * (0.61 + 0.67 * r()),
              0.012 + r() * 0.012,
              pal,
            )
        }
      }
  for (let j = 0; j < 34500; j++) {
    let z = -r() * (hole.original ? 195 : length + 45),
      x = hole.original ? -64 + 127 * r() : -80 + 160 * r()
    if (fair(x, z) < 0.16 || sand(x, z) < 0 || noise(x * 0.28, z * 0.28) < 0.34) continue
    let y = height(x, z)
    if (y < 0.31) continue
    let c = sample(colors),
      h = (0.092 + 0.27 * r()) * roughDepth(x, z) + 0.077
    for (let i = 0; i < 7; i++)
      patch.blade(
        x + 0.3 * r(),
        y - 0.054,
        z + 0.28 * r(),
        h * (0.47 + 0.67 * r()),
        0.012 + 0.014 * r(),
        c,
      )
  }
  for (let j = 0; j < 5200; j++) {
    let x = r() * 47 - 23.5,
      z = (hole.original ? -128 : PIN + 22) - r() * 45,
      k = sand(x, z)
    if (k < 0 || k > 0.72) continue
    for (let i = 0; i < 16; i++)
      patch.blade(
        x + 0.07 * r(),
        height(x, z) - 0.007,
        z + 0.07 * r(),
        0.035 + 0.046 * r(),
        0.007,
        sample(colors),
      )
  }
  patch.build()
  if (!rocks.length) return
  let geom = new T.IcosahedronGeometry(1, 1),
    p = geom.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    let v = V().fromBufferAttribute(p, i),
      u = v.clone().multiplyScalar(0.88 + 0.28 * noise(v.x * 7 + v.y, v.z * 10))
    u.y = Math.sign(u.y) * abs(u.y) ** 0.67
    p.setXYZ(i, u.x, u.y, u.z)
  }
  geom.computeVertexNormals()
  const m = new T.InstancedMesh(geom, granite, rocks.length),
    d = new T.Object3D()
  rocks.forEach(([x, y, z, s, h, w, c], i) => {
    d.position.set(x, y, z)
    d.scale.set(s, h, w)
    d.rotation.set(r() * 0.51, TAU * r(), r() * 0.48)
    d.updateMatrix()
    m.setMatrixAt(i, d.matrix)
    m.setColorAt(i, c)
  })
  staticWorld.add(m)
}
