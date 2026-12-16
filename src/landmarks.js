// Build only the scenery in view on this hole. Bake solid parts into a single
// mesh in course coordinates. The moving wheel has a separate local origin.
import { T, V, shader, geoFrom, attr, RGB, mesh } from './render.js'
import { PIN, YARD, hole, rng } from './course.js'
import { clubhouseYards } from './routing.js'

const building = (spin) =>
  shader(
    `
attribute vec3 tint;
uniform float spin;
varying vec3 wp,wn,col;
void main(){
 float a=time*spin;
 mat3 R=mat3(cos(a),sin(a),0.,-sin(a),cos(a),0.,0.,0.,1.);
 wp=(modelMatrix*vec4(R*position,1.)).xyz;
 wn=mat3(modelMatrix)*R*normal;
 col=tint;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`,
    `
varying vec3 wp,wn,col;
void main(){
 if(shPass>.5){gl_FragColor=vec4(1.);return;}
 if(mirror>.5&&wp.y<0.)discard;
 vec3 n=normalize(wn);if(!gl_FrontFacing)n=-n;
 vec2 q=wp.xy+wp.z*vec2(.71,-.25);
 float fleck=.68+.46*fb(q*1.7)+.18*ns(q*vec2(7.,19.));
 // Sedimentary bedding and fine flecks on the exposed grey rock.
 if(max(col.r,col.g)-min(col.g,col.b)<.115&&col.r>.29&&col.r<.59){
   float grit=fb(q*2.6);
   float strata=fb(vec2(wp.x*.32+wp.z*.23,wp.y*4.5+.17*wp.x+grit));
   fleck*=.53+.52*strata+.4*grit;
   fleck*=.88+.22*smoothstep(.22,.65,strata);
 }
 vec3 c=light(col*fleck,n,treeShadow(wp+n*.16),.95);
 gl_FragColor=vec4(mix(c,haze(c,wp),.87),1.);
}`,
    { spin: { value: spin } },
    { side: T.DoubleSide },
  )
const solid = building(0),
  moving = building(-0.25)
const water = shader(
  `
attribute vec3 flow; varying vec3 uvw,wp;
void main(){
 uvw=flow;wp=position;
 if(flow.z<.5)wp.z+=sin(11.*flow.x+time*2.7+flow.y*6.)*.036;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`,
  `
varying vec3 uvw,wp;
void main(){
 if(shPass>.5||wp.y<0.)discard;
 float k=0.,alpha=1.;
 if(uvw.z<.5){
  float u=uvw.x+.035*sin(1.5*wp.y+time*1.8);
  float y=sqrt(uvw.y+.35)*2.-time*3.3;
  float veins=fb(vec2(u*2.8+wp.z*.21,y*1.4));
  float spray=fb(vec2(u*6.,y*3.2));
  k=smoothstep(.15,.85,veins*.72+spray*.28+.17*sat(.6-wp.y*.2));
  alpha=.45+.52*k;
 }else{
  float r=length(uvw.xy);
  float foam=fb(wp.xz*1.7+vec2(.3*time,-time));
  float ring=.5+.5*sin(33.*r+foam*8.-time*3.);
  k=.54+.42*foam;
  alpha=sat(1.1-r*1.5+foam*.57)*(.38+ring*.56);
  if(uvw.z>1.5){
   k=.91;alpha=(1.-smoothstep(.25,1.,r))*(.14+.5*fb(wp.xy*.64-vec2(.1,.64)*time));
  }
 }
 vec3 c=mix(vec3(.275,.50,.53),vec3(1.,1.,.956),k);
 gl_FragColor=vec4(haze(c,wp),alpha);
}`,
  {},
  { side: T.DoubleSide, transparent: true, depthWrite: false },
)
const PI = Math.PI
const cube = new T.BoxGeometry().toNonIndexed().getAttribute('position')
const up = V(0, 1, 0),
  axis = V(0, 0, 1)
const qz = (a) => new T.Quaternion().setFromAxisAngle(axis, a)
class Batch {
  xyz = []
  rgb = []
  add(pt, c) {
    this.xyz.push(...pt)
    this.rgb.push(c.r, c.g, c.b)
  }
  tri(a, b, c, color) {
    const rgb = RGB(color)
    for (const p of [a, b, c]) this.add(p, rgb)
  }
  quad(a, b, c, d, color) {
    this.tri(a, b, c, color)
    this.tri(c, d, a, color)
  }
  box(x, y, z, w, h, d, color, rot) {
    const c = RGB(color),
      v = V()
    for (let i = 0; i < cube.count; i++) {
      v.set(cube.getX(i) * w, cube.getY(i) * h, cube.getZ(i) * d)
      if (rot) v.applyQuaternion(rot)
      this.xyz.push(v.x + x, v.y + y, v.z + z)
      this.rgb.push(c.r, c.g, c.b)
    }
  }
  beam(a, b, w, color, depth = w) {
    const mid = V(...a).lerp(V(...b), 0.5),
      dir = V(...b).sub(V(...a))
    this.box(
      ...mid,
      w,
      dir.length(),
      depth,
      color,
      new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
    )
  }
  finish(material = solid, key = 'tint') {
    return mesh(attr(geoFrom(this.xyz, null, material !== water), key, this.rgb), material)
  }
}
const stone = [0x736963, 0x827974, 0x575451, 0x8e8378, 0x706e6a, 0x6a655b, 0x555253]
function crag(b, r, x, y, d, w, h, l, moss = false) {
  const count = 7 + Math.floor(r() * 3),
    z = PIN - d
  const angles = Array.from({ length: count }, (_, i) => ((i + r() * 0.48) * 2 * PI) / count)
  const top = stone[Math.floor(r() * stone.length)],
    tilt = (r() - 0.5) * 0.28
  let ring
  for (const [scale, level] of [
    [0.73, -1],
    [1, -0.45],
    [0.93, 0.49],
    [0.64, 0.94],
  ]) {
    const next = angles.map((a) => {
      const radius = scale * (0.9 + r() * 0.25)
      return [
        x + w * Math.cos(a) * radius,
        y + h * (level + tilt * Math.cos(a) + r() * 0.16),
        z + l * Math.sin(a) * radius,
      ]
    })
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count
      if (ring) b.quad(ring[i], next[i], next[j], ring[j], level < 0 ? 0x514e49 : top)
      if (level > 0.9) b.tri([x, y + h * 1.14, z], next[j], next[i], moss ? 0x66682f : top)
    }
    ring = next
  }
}
// Each ribbon follows a surveyed polyline, including the lip and runout
// of each drop. Its shader scrolls by arc length for a continuous flow.
function drop(b, x, width, path, phase = 0) {
  const n = Math.ceil(width * 3)
  let prev,
    travel = 0
  for (let j = 0; j < path.length; j++) {
    const [y, d, delta, scale = 1] = path[j]
    if (j) travel += Math.hypot(path[j - 1][0] - y, path[j - 1][1] - d)
    const row = []
    for (let i = 0; i <= n; i++) {
      const t = i / n - 0.5,
        u = width * t
      const p = [
        x + delta + u * scale,
        y,
        PIN - d + 0.03 * Math.sin(u * 4 + phase) + 0.08 * Math.cos(7 * t + j * 0.8),
      ]
      row.push([p, { r: x + u + phase, g: travel, b: 0 }])
      if (prev && i)
        for (const a of [prev[i - 1], row[i - 1], prev[i], prev[i], row[i - 1], row[i]]) b.add(...a)
    }
    prev = row
  }
}
function froth(b, x, d, rx, rz, h = 0.1, mist = false) {
  const center = [x, h, PIN - d]
  const point = (a) => [
    [
      x + rx * Math.cos(a),
      h + (mist ? rz * Math.sin(a) : 0),
      PIN - d + (mist ? 0 : rz * Math.sin(a)),
    ],
    { r: Math.cos(a), g: Math.sin(a), b: mist ? 2 : 1 },
  ]
  for (let i = 0; i < 24; i++) {
    b.add(center, { r: 0, g: 0, b: mist ? 2 : 1 })
    b.add(...point((i * PI) / 12))
    b.add(...point(((i + 1) * PI) / 12))
  }
}
function falls(b, f, r) {
  // Irregular strata on both banks, with a broken shelf between falls.
  for (let i = -6; i <= 6; i++) {
    const x = i * 5.4 - 10
    const high =
      20.4 + Math.min(1, Math.abs(i) / 2) * (r() * 10 - 3) - Math.max(0, Math.abs(i) - 3) * 2.45
    for (let j = 0; j < 6; j++) {
      const side = Math.min(1, Math.max(0, (Math.abs(i) - 1.5) * 0.6))
      const depth = 46.8 + j * 1.63 - (2 + r() * 7) * side + (Math.abs(i) < 2 ? 2.5 : 0)
      crag(
        b,
        r,
        x + 1.6 * r(),
        ((j + 0.15) * high) / 6,
        depth,
        4.8 + r() * 2,
        high * (0.122 + 0.03 * r()),
        6.4 + r() * 1.2,
        r() > 0.36,
      )
    }
  }
  for (let i = 0; i < 10; i++)
    crag(b, r, -21 + i * 2.55, 3.4, 44 + r() * 1.8, 5.2, 3.3 + r(), 5.1, i % 2 === 0)
  for (let i = 0; i < 53; i++) {
    const x = -9 + (i % 2 ? 1 : -1) * (9.5 + r() * 22)
    crag(
      b,
      r,
      x,
      r() * 5,
      36 + r() * 9,
      1.7 + r() * 4.5,
      1.3 + r() * 3.2,
      1.2 + r() * 4,
      r() > 0.28,
    )
  }
  for (let i = 0; i < 95; i++) {
    const side = i % 2 ? 1 : -1,
      x = -9 + side * (7 + r() * 23)
    const y = r() * 18,
      d = (y < 7 ? 36 : 42) + r() * 4
    crag(b, r, x, y, d, 1.5 + r() * 3, 0.85 + r() * 1.88, 1.65 + r() * 3, r() > 0.37)
  }
  for (let i = 0; i < 37; i++)
    crag(
      b,
      r,
      -35 + r() * 44,
      -0.32,
      30 + r() * 10,
      0.6 + r() * 2.4,
      0.55 + r() * 1.4,
      0.6 + r() * 2,
      i % 5 === 1,
    )
  for (const [x, w, top, step] of [
    [-16.5, 2.7, 20.5, 8],
    [-12.4, 4.6, 21.1, 8.4],
    [-8, 3.9, 20.9, 7.8],
    [-4.5, 1.7, 20.1, 7.6],
    [-2.4, 0.82, 19.8, 8.2],
  ]) {
    drop(
      f,
      x,
      w,
      [
        [top - 0.5, 57, 0],
        [top, 51.4, 0],
        [top - 0.6, 48, 0.1],
        [top - 2.6, 46.5, 0.25],
        [step + 3, 44.25, 0.6],
        [step - 0.25, 44.2, 0.87, 1.18],
      ],
      x * 0.17,
    )
    drop(
      f,
      x,
      w * 1.15,
      [
        [step, 45, 0.54],
        [step + 0.2, 42, 0.9],
        [step - 0.38, 39.2, 1.2],
        [step - 2, 37.4, 1.4],
        [0.2, 35.8, 1.65, 1.17],
        [-0.45, 35.2, 1.67, 1.18],
      ],
      x * 0.37,
    )
    froth(f, x + 0.8, 42.1, w * 1.1, 2.8, step + 0.4, true)
    froth(f, x + 0.92, 41.8, w * 1.15, 2.3, step + 0.36)
    froth(f, x + 1.7, 35, w * 2, 5.9)
    froth(f, x + 1.7, 34, w * 1.5, 3.85, 1.3, true)
  }
}

const oak = 0x523628,
  iron = 0x28262a,
  ash = 0xe1d7b8,
  glass = 0x293941,
  slate = 0x384552
function gable(b, x, y, z, w, rise, depth, wall, roof, trim) {
  const left = x - w / 2,
    right = x + w / 2,
    top = y + rise
  for (const sign of [-1, 1]) {
    const end = z + (sign * depth) / 2
    b.tri([left, y, end], [right, y, end], [x, top, end], wall)
    for (const edge of [left, right])
      b.beam([edge, y, end + sign * 0.53], [x, top, end + sign * 0.53], 0.36, trim)
    b.box(x, y, end + 0.18 * sign, w + 0.6, 0.4, 0.58, trim)
    b.beam([x, y, end + 0.15 * sign], [x, top, end + 0.15 * sign], 0.28, trim)
    const angle = Math.atan2(rise, w / 2)
    b.box(
      x + (sign * w) / 4,
      y + rise / 2 + 0.11,
      z,
      Math.hypot(w / 2, rise) + 1.42,
      0.29,
      depth + 1.15,
      roof,
      qz(-sign * angle),
    )
  }
  b.box(x, top + 0.23, z, 0.42, 0.25, depth + 1.2, trim)
}
function windowBay(b, x, y, z, w, h, trim, glazing = glass) {
  b.box(x, y, z, w + 0.29, h + 0.35, 0.22, trim)
  b.box(x, y, z + 0.14, w, h, 0.12, glazing)
  b.box(x, y, z + 0.24, 0.103, h, 0.09, trim)
  b.box(x, y + h * 0.06, z + 0.24, w, 0.11, 0.09, trim)
  b.box(x, y - h / 2 - 0.16, z + 0.22, w + 0.53, 0.15, 0.42, trim)
}
function mill(b, f, r) {
  // Timber siding and a fieldstone foundation, rising from the tailrace.
  const z = PIN - 30,
    x = 34,
    front = z + 7.1
  for (let i = 0; i < 45; i++) {
    const a = i * 2.4
    crag(
      b,
      r,
      x + Math.cos(a) * (5 + r() * 5),
      0.3 + r() * 1.2,
      30 + Math.sin(a) * 10,
      2 + r() * 2.3,
      1.3 + r() * 2.1,
      1 + r() * 3,
      i % 3 === 0,
    )
  }
  b.box(x, 1.3, z, 11.5, 6.1, 13.9, 0x635951)
  b.box(x, 9.45, z, 11.9, 10.6, 13.9, 0x49352d)
  const planks = [0x946448, 0x885d42, 0x795541, 0x986f54, 0x76543a, 0x745140]
  for (let i = 0; i < 34; i++)
    b.box(x, 4.42 + i * 0.31, z, 12, 0.281, 14, planks[Math.floor(r() * 6)])
  for (const y of [4.3, 9.4, 14.8]) b.box(x, y, z, 12.26, 0.34, 14.25, oak)
  for (const side of [-1, 1]) {
    for (const d of [-7, 0, 7]) b.box(x + side * 5.92, 9.45, z + d, 0.25, 10.58, 0.23, oak)
    for (const y of [6.8, 11.87]) {
      windowBay(b, x + side * 3.85, y, front, 1.58, 2.65, ash, 0x251f21)
      // Side sash windows are visible from the green.
      if (side === -1)
        for (let i = 0; i < 3; i++) {
          const zz = z + i * 4.7 - 4.7
          b.box(x - 6.03, y, zz, 0.14, 2.87, 1.88, ash)
          b.box(x - 6.12, y, zz, 0.09, 2.61, 1.59, 0x231f1c)
          b.box(x - 6.2, y, zz, 0.08, 2.68, 0.09, ash)
          b.box(x - 6.21, y, zz, 0.08, 0.1, 1.6, ash)
        }
    }
  }
  gable(b, x, 14.85, z, 12.9, 5.72, 14.7, 0x745542, 0x918b82, 0x65493b)
  for (let i = 0; i < 12; i++) {
    const t = i / 12
    b.box(x, 15 + t * 5.72, z, 12.9 * (1 - t), 0.105, 15, 0x54372c)
    for (const s of [-1, 1])
      b.box(x + s * (6.86 - t * 6.45), 14.88 + t * 5.72, z, 0.11, 0.122, 15.9, 0x746e63)
  }
  windowBay(b, x, 17.02, front + 0.53, 1.16, 1.83, ash, 0x352721)
  b.box(x, 6.32, front + 0.16, 2.25, 3.93, 0.21, oak)
  for (const y of [5.2, 7.7]) b.box(x, y, front + 0.33, 2.2, 0.16, 0.16, iron)
  // The wheel rotates around a horizontal axle. Slats join two iron-bound rims.
  const pivot = [26, 4.6, PIN - 21.55],
    wheel = new Batch()
  const ring = (a, radius, z) => [Math.cos(a) * radius, Math.sin(a) * radius, z]
  for (let i = 0; i < 36; i++) {
    const a = (PI * i) / 18
    wheel.box(...ring(a, 3.84, 0), 0.77, 0.129, 2.36, i % 2 ? 0x714228 : 0x895532, qz(a))
    for (const d of [-1.21, 1.21]) {
      for (const radius of [3.58, 4.02])
        wheel.beam(ring(a, radius, d), ring(a + PI / 18, radius, d), 0.22, 0x693b23)
      if (i % 4 === 0) wheel.beam([0, 0, d], ring(a, 3.78, d), 0.247, 0xa75d34)
      if (i % 3 === 0) wheel.box(...ring(a, 3.67, d * 1.1), 0.14, 0.14, 0.11, iron)
    }
  }
  wheel.box(0, 0, 0, 0.88, 0.88, 3.1, oak)
  wheel.finish(moving).position.set(...pivot)
  b.box(26, 4.6, PIN - 24, 0.38, 0.38, 11, iron)
  b.box(26, 1.74, PIN - 19.51, 0.49, 5.83, 0.42, oak)
  for (const side of [-1, 1])
    b.beam([26 + side * 2.1, 0.07, PIN - 19.51], [26, 4.47, PIN - 19.51], 0.32, oak)
  // Head race and open trestle toward the upstream bank.
  for (const d of [23.9, 27.3]) {
    b.box(20, 8.86, PIN - d, 19, 0.8, 0.37, 0x825037)
    for (let i = 0; i < 4; i++) {
      const x = 11 + i * 4
      b.box(x, 4, PIN - d, 0.44, 9.5, 0.46, oak)
      b.beam([x, 3, PIN - d], [x + 4, 8.65, PIN - d], 0.33, 0x896349)
      b.beam([x + 4, 3, PIN - d], [x, 8.65, PIN - d], 0.33, oak)
    }
  }
  b.box(20, 8.56, PIN - 25.6, 19, 0.28, 3.47, oak)
  drop(f, 26, 1.71, [
    [8.83, 26, 0],
    [8.96, 23.6, 0],
    [8.56, 22.55, 0.2],
    [8.01, 21.8, 0.45],
  ])
  drop(f, 30, 0.76, [
    [5.54, 21.3, 0],
    [3.58, 21.2, 0.53],
    [0.11, 20, 0.22, 1.88],
  ])
  froth(f, 29.7, 20, 4, 3)
  // Flat ledges down to the downstream pool in front of the wheel.
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 7; j++)
      crag(
        b,
        r,
        15 + j * 3.94,
        1.04 - 0.49 * i,
        17 - 2.65 * i,
        2.9 + r(),
        1.2 - 0.28 * i,
        2.4 + r(),
        r() > 0.65,
      )
  }
  for (let i = 0; i < 25; i++)
    crag(
      b,
      r,
      13 + 25 * r(),
      -0.37,
      3 + 8 * r(),
      0.53 + 1.58 * r(),
      0.56 + 1.26 * r(),
      0.55 + 1.45 * r(),
      r() > 0.6,
    )
  for (const x of [17, 19, 23.4, 25, 28.8, 32]) {
    drop(f, x, 0.5 + r() * 1.5, [
      [2.58, 17, 0],
      [2.51, 14.6, 0.1],
      [1.66, 13, 0.17],
      [1.44, 11, 0.2],
      [0.72, 9.5, 0.39],
      [0, 8.7, 0.65, 1.55],
    ])
    froth(f, x + 0.66, 8.7, 2, 2.4)
  }
}

function lodge(b) {
  // The centre of the main range sits on the home axis. All measurements
  // are in metres from the cup, independently of the selected tee set.
  const z = PIN - clubhouseYards * YARD,
    y = 36.1,
    cream = 0xf4e7ce,
    wood = 0x664636
  // Stepped stone terrace, flanked by low retaining walls.
  b.box(0, y - 1, z, 146, 7, 52, 0x9f907d)
  b.box(0, y + 2.5, z, 147, 0.39, 53, ash)
  for (let i = 0; i < 10; i++)
    b.box(0, y + 2.5 - 0.287 * i, z + 26.6 + i * 0.82, 29 + i * 0.64, 0.48, 1, 0xb7ac95)
  for (const side of [-1, 1]) {
    b.box(side * 44, y + 3.27, z + 25.6, 55, 1.2, 0.8, 0xad9e87)
    b.box(side * 44, y + 4, z + 25.6, 55, 0.3, 0.98, cream)
    for (let i = 0; i < 9; i++)
      b.box(side * (17 + i * 6.8), y + 3.55, z + 25.6, 1.3, 1.98, 1.3, cream)
  }
  // Long slate roof, projecting gable wings, stone stacks and dormers.
  b.box(0, y + 9, z, 134, 13, 27, 0xc9b798)
  const eaves = y + 15.4,
    peak = eaves + 10
  for (const s of [-1, 1]) {
    b.box(
      0,
      eaves + 5,
      z + 7.5 * s,
      137,
      0.72,
      Math.hypot(15, 10),
      slate,
      new T.Quaternion().setFromAxisAngle(V(1, 0, 0), s * Math.atan2(10, 15)),
    )
  }
  b.box(0, eaves, z, 137, 0.85, 30.5, cream)
  b.box(0, peak, z, 136, 0.72, 0.83, iron)
  for (const side of [-1, 1]) {
    for (const d of [18, 47, 64]) {
      b.box(side * d, y + 20, z + 0.75, 3.24, 14, 4.1, 0x927761)
      b.box(side * d, y + 27, z + 0.75, 3.86, 0.78, 4.76, 0xd5c8a8)
      for (const pot of [-0.7, 0.7])
        b.box(side * d + pot, y + 28, z + 0.75, 0.88, 1.34, 1.77, 0x875643)
    }
    for (let i = 0; i < 4; i++) {
      const x = (20 + 7.1 * i) * side
      b.box(x, y + 18, z + 9, 4.4, 4.7, 6, cream)
      windowBay(b, x, y + 18.7, z + 12.15, 2.72, 2.86, wood)
      gable(b, x, y + 20.4, z + 9, 5, 2.16, 6, cream, slate, ash)
    }
    for (let i = 0; i < 7; i++) {
      const x = side * (15.5 + i * 4.78)
      for (const yy of [y + 5.43, y + 11.94]) {
        windowBay(b, x, yy, z + 13.61, 3.69, 4.54, wood)
        const xx = x - 2.36 * side
        b.box(xx, yy, z + 18.27, 0.67, 6.7, 0.67, cream)
        b.box(xx, yy + 2.79, z + 18.27, 1.03, 0.49, 1.03, ash)
        b.box(xx, yy - 2.34, z + 18.27, 0.95, 1.2, 0.95, cream)
        for (const s of [-1, 1])
          b.beam([xx, yy + 1.56, z + 18.25], [xx + s * 1.36, yy + 2.92, z + 18.25], 0.28, wood)
      }
    }
    b.box(side * 31, y + 8.46, z + 16, 36, 0.69, 6.8, ash)
    b.box(side * 31, y + 14.86, z + 16, 38, 0.69, 7.6, slate)
    for (const yy of [y + 9.01, y + 10.24]) b.box(side * 31, yy, z + 18.83, 36, 0.25, 0.28, cream)
    for (let i = 0; i < 61; i++)
      b.box(side * (14 + i * 0.58), y + 9.6, z + 18.84, 0.137, 1.18, 0.14, cream)
  }
  for (const x of [-56, 0, 56]) {
    const mid = x === 0,
      w = mid ? 28 : 21,
      front = z + (mid ? 23.4 : 21.2)
    const h = mid ? 19.4 : 16.86,
      g = mid ? 10 : 8.8
    b.box(
      x,
      y + 1.39 + h / 2,
      (front + z - 16) / 2,
      w,
      h - 2.4,
      front - z + 16,
      mid ? 0xbeab8d : cream,
    )
    gable(b, x, y + h, z + 5, w + 2, g, 2 * (front - z - 5), cream, slate, wood)
    b.box(x, y + h + g * 0.33, front + 0.09, w * 0.46, g * 0.54, 0.5, glass)
    b.tri(
      [x - w * 0.23, y + h + g * 0.59, front + 0.38],
      [x + w * 0.23, y + h + g * 0.59, front + 0.38],
      [x, y + h + g * 0.87, front + 0.38],
      glass,
    )
    for (let i = -2; i <= 2; i++) {
      const xx = x + i * w * 0.173
      for (const f of [0, 1])
        windowBay(
          b,
          xx,
          y + 2.5 + (f + 0.5) * (h - 2.5) * 0.5,
          front + 0.25,
          w * 0.136,
          (h - 2.5) * 0.39,
          wood,
          i === 0 && mid && !f ? 0x332a23 : glass,
        )
      b.beam(
        [x + i * w * 0.096, y + h, front + 0.6],
        [x + i * w * 0.096, y + h + g * (0.95 - 0.17 * Math.abs(i)), front + 0.6],
        0.39,
        wood,
      )
    }
    for (let i = -2.5; i < 3; i++) {
      const xx = x + i * w * 0.173
      b.box(xx, y + 1.35 + h / 2, front + 0.79, 0.78, h - 2.57, 1.14, cream)
      b.box(xx, y + 3.93, front + 0.8, 1.24, 2.9, 1.59, 0x9c8976)
      b.box(xx, y + h - 0.49, front + 0.79, 1.15, 0.54, 1.57, ash)
    }
    b.box(x, y + 1.35 + h / 2, front + 0.5, w, 0.58, 1.3, ash)
    for (const s of [-1, 1])
      b.beam(
        [x + s * w * 0.47, y + h, front + 0.67],
        [x, y + h + g * 0.92, front + 0.67],
        0.56,
        wood,
      )
  }
  // Sheltered entry overlooking the last green.
  for (const sign of [-1, 1]) {
    b.box(sign * 6.2, y + 6.43, z + 26, 0.76, 7.7, 0.85, cream)
    b.box(sign * 6.2, y + 3.69, z + 26, 1.48, 2.7, 1.55, 0x967d60)
    b.box(sign * 6.2, y + 9.7, z + 26, 1.37, 1.11, 1.24, ash)
  }
  gable(b, 0, y + 10.05, z + 24.86, 15, 3.18, 3.5, cream, slate, wood)
  b.box(0, y + 5.73, z + 24.2, 4, 6.4, 0.6, oak)
  for (const s of [-1, 1]) b.box(s * 0.925, y + 5.53, z + 24.57, 1.46, 5.1, 0.14, 0x815738)
  // Lantern, flared copper cap, finial and club pennant.
  b.box(0, peak + 2.4, z + 1, 8, 8, 8, cream)
  b.box(0, peak + 3.7, z + 1, 8.17, 4.25, 8.17, 0x253138)
  for (const s of [-3.8, -1.9, 0, 1.9, 3.8]) b.box(s, peak + 3.7, z + 5.15, 0.48, 4.67, 0.48, cream)
  b.box(0, peak + 6.38, z + 1, 9.77, 0.81, 9.77, ash)
  for (let i = 0; i < 4; i++) {
    const c = (t, rad) => [
      rad * Math.sign(Math.sin(((t + 0.5) * PI) / 2)),
      peak + 6.8,
      z + 1 + rad * Math.sign(Math.cos(((t + 0.5) * PI) / 2)),
    ]
    b.tri(c(i, 5.62), c(i + 1, 5.62), [0, peak + 14.25, z + 1], 0x3b5b58)
  }
  b.box(0, peak + 16, z + 1, 0.25, 7.4, 0.25, oak)
  b.tri([0, peak + 19.7, z + 1], [6.8, peak + 18.3, z + 1], [0, peak + 16.5, z + 1], 0xa94123)
}
export function landmarks() {
  if (!hole.landmark) return
  const rock = new Batch(),
    flow = new Batch(),
    r = rng(hole.seed + 44)
  if (hole.landmark === 'lodge') lodge(rock)
  if (hole.landmark === 'mill') mill(rock, flow, r)
  if (hole.landmark === 'falls') falls(rock, flow, r)
  rock.finish()
  if (flow.xyz.length) flow.finish(water, 'flow')
}
