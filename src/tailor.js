// Parametric pattern surfaces, shared by the tailored garments and rigid
// accessories. Blender panels store a displacement and color at each vertex.
import patterns from './player/patterns.json'
import { T, V, mesh, geoFrom, attr, RGB, shader } from './render.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { TAU, clamp, mix } from './course.js'
const { sin, cos } = Math
// Decode only at construction. One signed 0.1 mm normal offset per point
// followed by RGB8 colors. Glove and grip have color data only.
export function applyFit(geometry, name) {
  const { dye, position } = geometry.attributes
  const data = atob(patterns[name])
  const n = position.count,
    start = name === 'glove' ? 0 : n
  if (data.length !== start + 3 * n) throw Error('Unexpected topology for ' + name)
  for (let i = 0; i < 3 * n; i++) dye.array[i] = data.charCodeAt(start + i) / 255
  if (!start) return
  const offset = new Float32Array(n)
  for (let i = 0; i < n; i++) offset[i] = ((data.charCodeAt(i) << 24) >> 24) * 0.0001
  return offset
}
const neckToHead = new T.Matrix4()
const sourceFrame = new T.Matrix4()
// A small set of soft occluders moves with the body. Evaluate at the
// vertices, keeping the full screen cost independent of player detail.
const occluders = Array.from({ length: 19 }, () => new T.Vector4())
export function shadePlayer(root, body) {
  const { legs, arms, skull, spine, neck, hips } = body
  sourceFrame.compose(skull, body.gaze, root.scale)
  neckToHead.compose(root.position, root.quaternion, root.scale).multiply(sourceFrame).invert()
  let i = 0
  function sphere(p, r) {
    const w = p.clone().applyQuaternion(root.quaternion).add(root.position)
    occluders[i++].set(w.x, w.y, w.z, r)
  }
  sphere(skull, 0.105)
  sphere(neck, 0.083)
  sphere(spine, 0.134)
  sphere(spine.clone().lerp(hips, 0.36), 0.162)
  sphere(hips.clone().lerp(spine, 0.27), 0.139)
  sphere(hips, 0.148)
  for (let a of arms) {
    sphere(a.seam, 0.072)
    sphere(a.seam.clone().lerp(a.elbow, 0.52), 0.063)
    sphere(a.elbow, 0.048)
    sphere(a.elbow.clone().lerp(a.wrist, 0.55), 0.044)
    sphere(a.wrist, 0.036)
  }
  for (let a of legs) sphere(a.hip.clone().lerp(a.knee, 0.48), 0.098)
  sphere(body.swing.grip, 0.047)
}
export const cloth = shader(
  `
uniform vec4 joints[19];

attribute vec3 dye;
attribute vec2 fabric;
varying vec3 wp,wn,pigment;
varying vec2 pattern,finish;
void main(){
 vec4 w=modelMatrix*vec4(position,1.);
 wp=w.xyz; wn=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
 pigment=dye;pattern=uv;finish=fabric;
 if(shPass<.5){
   float ambient=0.;
   for(int j=0;j<19;j++){
     vec3 d=joints[j].xyz-wp;
     float invL=inversesqrt(dot(d,d)+.00035);
     float s=joints[j].w*invL;
     ambient+=min(1.,s*s)*sat(dot(wn,d)*invL+.17)*smoothstep(.19,.84,s);
   }
   finish.y*=1.-.34*(1.-exp(-ambient*1.15));
 }
 gl_Position=projectionMatrix*viewMatrix*w;
}`,
  `
uniform mat4 headInv;
varying vec3 wp,wn,pigment;
varying vec2 pattern,finish;
void main(){
 if(shPass>.5){gl_FragColor=vec4(1.);return;}
 if(mirror>.5&&wp.y<0.)discard;
 vec3 n=normalize(wn);
 vec3 v=normalize(cameraPosition-wp);
 if(dot(v,n)<0.)n=-n;
 float f=finish.x;
 float skin=1.-step(.49,abs(f-1.));
 float knit=1.-step(.49,abs(f-2.));
 float cotton=1.-step(.49,abs(f-3.));
 float steel=1.-step(.49,abs(f-4.));
 float fiber=1.-step(.49,abs(f-6.));
 float rim=pow(sat(1.-abs(dot(n,v))),3.);
 vec2 uv=pattern;
 float grain=ns(uv*vec2(641.,724.))-.5;
 float mottling=fb(uv*vec2(90.,155.))-.5;
 vec3 base=pigment;
 if(abs(f-.94)<.005||abs(f-1.04)<.005){
 float lower=smoothstep(.49,.60,uv.y)*(1.-smoothstep(.87,.97,uv.y));
 float bundle=uv.x*25.13274+.7*uv.y;
 float phase=.87*uv.y+3.*sin(uv.y*4.);
 float veins=sin(bundle*3.0+phase+.18*sin(uv.y*15.+bundle));
 float wide=max(.001,fwidth(uv.x));
 float tendon=smoothstep(.93,1.,veins)*lower*(1.-smoothstep(.001,.005,wide));
 base=mix(base,base*vec3(.79,.92,.99),tendon*.28);
 base*=1.+.033*lower*sin(bundle*4.+phase);
 float speckle=ns(uv*vec2(269.,413.));
 base*=1.-.154*smoothstep(.89,.96,speckle)*(1.-smoothstep(.001,.0045,wide))*(1.-smoothstep(.9,.98,uv.y));
 }
 if(abs(f-.84)<.005){
 vec3 local=(headInv*vec4(wp,1.)).xyz;
 float edge=smoothstep(.044,.069,-local.x)*smoothstep(-.085,-.047,local.y+ns(uv*vec2(196.,64.))*.003);
 base=mix(base,vec3(.217,.115,.069)*(.8+ns(uv*vec2(245.,38.))*.4),edge);
 }
 float line=abs(fract(uv.y*37.+.5)-.5);
 float px=max(.0001,fwidth(uv.y)*37.);
 float stripe=(1.-smoothstep(.028-px*.5,.079+px*.5,line))*(1.-smoothstep(.23,.85,px));
 base+=knit*vec3(.053,.068,.079)*stripe;
 base+=knit*vec3(.024,.037,.039)*(ns(uv*vec2(174.,844.))-.5);
 if(abs(f-2.15)<.01){
 vec2 crest=vec2(uv.x-.086,uv.y-.113)*vec2(.91,1.);
 float aa=max(.00054,.6*fwidth(crest.x));
 float pinestem=(1.-smoothstep(.0004,.0014+aa,abs(crest.x)))*(1.-smoothstep(.011,.013,abs(crest.y)));
 float thread=pinestem;
 for(int r=0;r<3;r++){
   float l=float(r);
   float rr=abs(crest.x);
   float d=abs(crest.y+.012-l*.0067-rr*.80);
   thread=max(thread,(1.-smoothstep(.00064,.0017+aa,d))*(1.-smoothstep(.006+l*.003,.007+l*.003+aa,rr)));
 }
 base=mix(base,vec3(.883,.895,.84),thread*.94);
 }
 float yarn=sin(uv.y*1694.+sin(975.*uv.x)*.47)*sin(uv.x*1980.);
 base*=1.+knit*.026*yarn*(1.-smoothstep(.001,.003,fwidth(uv.y)));
 base*=1.+(knit+cotton)*(.108*grain+.068*mottling)+skin*(.09*grain+.048*mottling)+fiber*(.36*grain+.18*mottling);
 // Sub-millimetre beard grain fades with distance. The UVs stay fixed
 // on the face during the turn.
 float beard=skin*sat((f-1.)*2.5);
 float hairGrain=ns(uv*vec2(501.,208.))-.5;
 base*=1.+beard*.52*hairGrain*(1.-smoothstep(.0012,.007,fwidth(uv.y)));
 base*=1.+fiber*.31*(ns(uv*vec2(698.,41.))-.5);
 vec3 p=wp+n*.005;
 float vis=treeShadow(p+n*.022);
 float d=dot(n,sun);
 bool bareArm=f>.90&&f<.99;
 if(d>-.3 || bareArm){
   float a=shade(charMap,charMat,p,1./1024.,.00034);
   vec3 x=vec3(.0035,0.,.0025);
   a=.5*a+.25*shade(charMap,charMat,p+x,1./1024.,.00036)+.25*shade(charMap,charMat,p-x,1./1024.,.00036);
   vis*=bareArm?mix(.60,a,smoothstep(-.67,.29,d)):a;
 }
 float ndl=sat((d+.06+.13*skin)/(1.06+.13*skin))*vis;
 if(bareArm){
   float lambert=(d+.22)/1.22;
   float soften=.5*(lambert+sqrt(lambert*lambert+.032));
   ndl=soften*(.069+.931*vis);
 }
 float ao=finish.y;
 vec3 sky=mix(vec3(.36,.35,.29),vec3(.57,.66,.78),.5+.5*n.y);
 vec3 lit=base*sqrt(sky*sky+vec3(1.35,1.09,.83)*ndl);
 lit+=vec3(.074,.017,.006)*skin*(.38+.62*vis)*sat(1.-abs(d));
 lit+=skin*base*vec3(.049,.039,.034)*(1.-ndl);
 float h=sat(dot(normalize(v+sun),n));
 float gloss=.018+skin*.044+steel*.88;
 lit+=vec3(1.,.92,.82)*gloss*pow(h,16.+steel*110.)*vis;
 lit+=vec3(.76,.87,1.)*(.045+.074*(knit+cotton)+.11*fiber)*rim*sat(.66+.45*n.y);
 vec3 ref=reflect(-v,n);
 vec3 env=mix(vec3(.16,.21,.16),vec3(.73,.83,.94),smoothstep(-.035,.12,ref.y));
 lit=mix(lit,lit*.48+env*.62,steel);
 float shoeAO=smoothstep(.0,.13,wp.y-stance.y);
 lit*=mix(.68,1.,shoeAO);
 gl_FragColor=vec4(lit*ao,1.);
}`,
  { joints: { value: occluders }, headInv: { value: neckToHead } },
  { side: T.DoubleSide },
)
export const ink = [0x143048, 3],
  polo = [0x427f9f, 2],
  rim = [0x5685a0, 3],
  cream = [0xebece5, 3],
  pants = [0x404b57, 3],
  thread = [0x27303c, 3],
  skin = [0xc6815e, 1],
  flush = [0xae674b, 1],
  sole = [0x25323c, 0],
  leather = [0x34251e, 0],
  white = [0xf4f5ef, 0],
  metal = [0xbac7ce, 4],
  dark = [0x181d20, 0],
  gold = [0xe7bb6e, 0]
export function node(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
const colors = new Map()
function colour(col) {
  if (!colors.has(col)) colors.set(col, RGB(col))
  return colors.get(col)
}
function paint(g, [col, f = 0], tone) {
  const a = g.attributes,
    count = a.position.count,
    rgb = colour(col)
  const dye = [],
    fabric = []
  for (let i = 0; i < count; i++) {
    let u = a.uv.getX(i),
      v = a.uv.getY(i)
    const k = tone ? tone(u, v, i) : 1
    dye.push(rgb.r, rgb.g, rgb.b)
    fabric.push(f, k)
  }
  return attr(attr(g, 'dye', dye), 'fabric', fabric, 2)
}
// Collapse static detail into a single draw per moving piece.
export function bake(group) {
  group.updateWorldMatrix(true, true)
  const inv = group.matrixWorld.clone().invert(),
    parts = []
  group.traverse((m) => {
    if (!m.isMesh) return
    let g = m.geometry.index ? m.geometry.clone() : m.geometry.toNonIndexed()
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, m.matrixWorld))
    parts.push(g)
  })
  const result = mergeGeometries(parts)
  group.clear()
  mesh(result, cloth, group)
  return group
}
export const place = (obj, p, q) => {
  obj.position.copy(p)
  obj.quaternion.copy(q)
}
export function ball(parent, c, x, y, z, a, b, d) {
  const obj = mesh(paint(new T.SphereGeometry(1, 20, 13), c), cloth, parent)
  obj.position.set(x, y, z)
  obj.scale.set(a, b, d)
  return obj
}
export function block(parent, c, x, y, z, a, b, d) {
  const obj = mesh(paint(new T.BoxGeometry(a, b, d), c), cloth, parent)
  obj.position.set(x, y, z)
  return obj
}
export function pipe(parent, c, pts, r, steps = 0) {
  let path = new T.CatmullRomCurve3(pts.map((p) => (Array.isArray(p) ? V(...p) : p)))
  return mesh(
    paint(new T.TubeGeometry(path, steps || Math.max(3, pts.length * 2), r, 7, false), c),
    cloth,
    parent,
  )
}
export function line(parent, c, a, b, r1, r2 = r1) {
  const d = b.clone().sub(a),
    m = mesh(paint(new T.CylinderGeometry(r2, r1, d.length(), 14), c), cloth, parent)
  m.position.lerpVectors(a, b, 0.5)
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize())
  return m
}
// All moving panels are indexed triangles in packed float buffers. Sum the
// same area-weighted face normals in place without per-triangle object work.
function patchNormals(index, positions, normals) {
  normals.fill(0)
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i],
      b = 3 * index[i + 1],
      c = 3 * index[i + 2]
    const u = positions[c] - positions[b],
      v = positions[c + 1] - positions[b + 1],
      w = positions[c + 2] - positions[b + 2]
    const x = positions[a] - positions[b],
      y = positions[a + 1] - positions[b + 1],
      z = positions[a + 2] - positions[b + 2]
    const nx = v * z - w * y,
      ny = w * x - u * z,
      nz = u * y - v * x
    for (let j = i; j < i + 3; j++) {
      const k = 3 * index[j]
      normals[k] += nx
      normals[k + 1] += ny
      normals[k + 2] += nz
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const x = normals[i],
      y = normals[i + 1],
      z = normals[i + 2]
    const inv = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
    normals[i] *= inv
    normals[i + 1] *= inv
    normals[i + 2] *= inv
  }
}
// Mutable rectangular patches, optionally joined in the circumference direction.
export function patch(parent, c, n, m, wrap = true, shade = null, coords = null) {
  const stride = wrap ? n : n + 1,
    uv = [],
    ix = []
  for (let i = 0; i <= m; i++)
    for (let j = 0; j < stride; j++) {
      const k = i * stride + j,
        a = k - stride,
        b = i * stride + ((j + 1) % stride)
      uv.push(...(coords ? coords(j / n, i / m, i, j) : [j / n, i / m]))
      if (i && j < n) ix.push(a, k, b, b, b - stride, a)
    }
  let geo = attr(geoFrom(new Float32Array((m + 1) * stride * 3), ix, false), 'uv', uv, 2)
  paint(geo, c, shade)
  const obj = mesh(geo, cloth, parent)
  obj.frustumCulled = false
  const { position: pos } = geo.attributes
  pos.setUsage(T.DynamicDrawUsage)
  const normals = new T.BufferAttribute(new Float32Array(pos.array.length), 3).setUsage(
    T.DynamicDrawUsage,
  )
  geo.setAttribute('normal', normals)
  let sculpt
  const update = (fn) => {
    for (let i = 0; i <= m; i++)
      for (let j = 0; j < stride; j++) {
        const p = fn(j / n, i / m, i, j)
        pos.setXYZ(i * stride + j, p.x, p.y, p.z)
      }
    pos.needsUpdate = true
    patchNormals(geo.index.array, pos.array, normals.array)
    if (sculpt) {
      // These positions have just been evaluated in the moving panel.
      // Apply the rest drape once in that frame, with no cumulative drift.
      const p = pos.array,
        n = normals.array
      for (let j = 0, k = 0; j < sculpt.length; j++) {
        const d = sculpt[j]
        for (let a = 0; a < 3; a++, k++) p[k] += n[k] * d
      }
      patchNormals(geo.index.array, p, n)
    }
    normals.needsUpdate = true
    return obj
  }
  update.fit = (name) => {
    sculpt = applyFit(geo, name)
  }
  update.obj = obj
  return update
}
export function loft(parent, c, sections, mod = null, n = 36, shade = null) {
  return patch(
    parent,
    c,
    n,
    sections.length - 1,
    true,
    shade,
  )((u, v, i) => {
    const [y, d, w, x = 0, z = 0] = sections[i]
    const a = u * TAU
    const p = V(x + d * cos(a), y, z + w * sin(a))
    return mod ? mod(p, a, i) : p
  })
}
export const bell = (x, center, width) => Math.exp(-(((x - center) / width) ** 2))
export function widths(list, x) {
  let i = 0
  while (i < list.length - 2 && x > list[i + 1][0]) i++
  const a = list[i],
    b = list[i + 1]
  const t = clamp((x - a[0]) / (b[0] - a[0]))
  return a.slice(1).map((v, k) => mix(v, b[k + 1], t))
}
export const at = (o, q, x, y, z) => V(x, y, z).applyQuaternion(q).add(o)
export function crest(parent, base, size, c) {
  const v = (y, z) => [base.x, base.y + y * size, base.z + z * size]
  for (let j = 0; j < 3; j++) {
    let w = 0.27 + 0.104 * j,
      h = 0.45 - 0.275 * j
    pipe(parent, c, [v(h - 0.33, -w), v(h, 0), v(h - 0.33, w)], size * 0.063, 7)
  }
  pipe(parent, c, [v(-0.54, 0), v(0.36, 0)], size * 0.046, 3)
}
