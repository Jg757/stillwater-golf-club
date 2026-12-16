import { view as viewport } from './viewport.js'
import {
  T,
  V,
  mesh,
  surface,
  shader,
  staticWorld,
  dynamic,
  scene,
  U,
  RGB,
  camera,
} from './render.js'
import {
  hole as layout,
  start,
  backZ,
  height,
  R,
  pin,
  PIN,
  TAU,
  rng,
  sin,
  cos,
  clamp,
  hypot,
  mix,
} from './course.js'
const enamel = surface(0xf8f2d9, 0.19),
  brass = surface(0xc79b54, 0.36),
  black = surface(0x151d1e, 0.08),
  ceramic = surface(0xf7f5e6, 0.03),
  dark = surface(0x1a3834, 0.26)
export function courseProps() {
  let pole = new T.Group(),
    hole = new T.Group()
  dynamic.add(pole, hole)
  function tube(r, h, m, y, p = pole, open = false) {
    const a = mesh(new T.CylinderGeometry(r, r, h, 36, 1, open), m, p)
    a.position.y = y
    return a
  }
  tube(0.011, 2.318, enamel, 1.126)
  for (let i = 0; i < 3; i++) tube(0.0118, 0.32, black, 0.16 + i * 0.64)
  tube(0.019, 0.04, brass, 2.302)
  tube(0.054, 0.13, black, -0.062, hole, true)
  tube(0.053, 0.095, ceramic, -0.068, hole, true)
  tube(0.053, 0.016, black, -0.12, hole)
  // Lightweight cloth strips move in a travelling wave. The hem lags the leading edge.
  const markers = []
  const flag = document.createElement('canvas')
  flag.width = 256
  flag.height = 160
  const number = new T.CanvasTexture(flag)
  let mat = shader(
    `
 varying vec2 coord;varying vec3 wp;
 void main(){
 float u=uv.x,v=uv.y;
 float phase=11.*u-time*(4.+breeze*4.)+sin(u*6.+v*2.-time);
 float wave=sin(phase)*(.018+.041*u)+.031*sin(phase*1.6+v);
 vec2 dir=normalize(windDir+vec2(.033,.11*sin(time*.72)));
 vec2 pos=dir*(u*(.47+.134*breeze)) + vec2(-dir.y,dir.x)*wave*u;
 vec4 p=modelMatrix*vec4(pos.x,2.285-.383*(1.-v)-.185*(1.-breeze)*u*u+wave*u*.37,pos.y,1.);
 coord=uv;wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
 }`,
    `
 uniform sampler2D numberMap;
 varying vec2 coord;varying vec3 wp;
 void main(){
 if(shPass>.5){gl_FragColor=vec4(1.);return;}
 vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
 vec3 c=mix(vec3(.907,.147,.079),vec3(.741,.079,.048),step(.965,coord.y)+step(coord.y,.035));
 c=mix(c,vec3(.99,.97,.92),float(coord.x<.043));
 float digit=texture2D(numberMap,vec2(gl_FrontFacing?coord.x:1.-coord.x,coord.y)).a;
 c=mix(c,vec3(1.,.95,.83),clamp(digit,0.,1.));
 gl_FragColor=vec4(haze(c*(.78+.4*abs(dot(n,sun))),wp),1.);
 }`,
    { numberMap: { value: number } },
    { side: T.DoubleSide },
  )
  mesh(new T.PlaneGeometry(1, 1, 32, 12), mat, pole)
  for (let back of [false, true])
    for (let s of [-1, 1]) {
      const m = new T.Group()
      staticWorld.add(m)
      markers.push(m)
      m.userData.back = back
      m.position.set(s * 2.01, height(s * 2.01, -0.5), -0.5)
      tube(0.108, 0.023, brass, 0.013, m)
      tube(0.099, 0.117, dark, 0.076, m)
      tube(0.1, 0.016, back ? brass : enamel, 0.135, m)
      let cap = mesh(new T.SphereGeometry(0.101, 24, 16), back ? brass : enamel, m)
      cap.scale.y = 0.41
      cap.position.y = 0.14
      const pinstripe = mesh(new T.TorusGeometry(0.042, 0.004, 6, 32), brass, m)
      pinstripe.position.set(0, 0.079, 0.095)
      for (let j = 0; j < 3; j++) {
        let a = mesh(new T.ConeGeometry(0.023 - j * 0.004, 0.028, 3), brass, m)
        a.scale.z = 0.15
        a.position.set(0, 0.07 + 0.011 * j, 0.1)
      }
    }
  const peg = tube(0.004, 0.037, enamel, 0.015, staticWorld)
  function placeCourse() {
    pole.position.set(0, pin.y - R, PIN)
    hole.position.copy(pole.position)
    peg.position.set(0, start.y - R - 0.001, start.z)
    for (const marker of markers) {
      const z = (marker.userData.back ? backZ : 0) - 0.5
      marker.position.z = z
      marker.position.y = height(marker.position.x, z)
    }
    const g = flag.getContext('2d')
    g.clearRect(0, 0, 256, 160)
    g.textAlign = 'center'
    g.fillStyle = '#fff'
    g.font = 'bold 114px Georgia,serif'
    g.fillText(String(layout.no), 128, 116)
    number.needsUpdate = true
  }
  placeCourse()
  return { pole, hole, peg, placeCourse }
}
const ballMat = shader(
  `
 varying vec3 wp,norm,sph;
 void main(){
 wp=(modelMatrix*vec4(position,1.)).xyz;
 norm=normalize(mat3(modelMatrix)*normal);
 sph=normal;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }`,
  `
 varying vec3 wp,norm,sph;
 void main(){
 vec3 n=normalize(norm),e=normalize(cameraPosition-wp);
 float lon=atan(sph.z,sph.x),lat=acos(clamp(sph.y,-1.,1.));
 float row=lat*5.42,ct=floor(34.*sin((floor(row)+.5)/5.42)+.5);
 vec2 q=fract(vec2(lon*.159155*ct+mod(floor(row),2.)*.5,row))-.5;
 float near=smoothstep(3.6,.45,distance(wp,cameraPosition));
 float dimple=1.-smoothstep(.18,.47,length(q));
 float sh=min(treeShadow(wp),localShadow(wp));
 vec3 c=light(vec3(.97,.965,.95),n,sh,1.)+vec3(.104,.086,.053);
 c+=pow(max(0.,dot(n,normalize(e+sun))),37.)*.46;
 c+=near*dimple*(-.164+q.y*.55);
 float band=1.-smoothstep(.02,.04,abs(sph.y));
 c=mix(c,vec3(.047,.098,.107),band*smoothstep(.66,.73,sph.z));
 gl_FragColor=vec4(c,1.);
 }`,
)
export const golfBall = mesh(new T.SphereGeometry(R, 48, 32), ballMat, dynamic)
export function placeBall(pos, shot) {
  U.ballPos.value.copy(pos)
  golfBall.position.copy(pos)
  let axis = shot ? V(shot.info.wx, shot.info.wy, shot.info.wz) : V(1, 0, 0)
  if (pos.roll && hypot(pos.vx, pos.vz) > 0.01) axis = V(-pos.vz, 0, pos.vx).normalize()
  golfBall.quaternion.setFromAxisAngle(axis, pos.rot || 0)
  let d = camera.position.distanceTo(golfBall.position)
  const pixel = (d * Math.tan(camera.fov * 0.00872665) * 2) / viewport.height
  golfBall.scale.setScalar(Math.max(1, (pixel * 2.95) / R))
}
export function particles() {
  let r = rng(299),
    n = 790,
    attr = new Float32Array(n * 3),
    speed = new Float32Array(n * 3)
  let geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.BufferAttribute(attr, 3).setUsage(T.DynamicDrawUsage))
  for (let i = 0; i < n; i++) {
    let a = r() * TAU,
      d = 0.16 + 2.76 * r() ** 1.85
    speed[i * 3] = sin(a) * d
    speed[i * 3 + 1] = 0.56 + r() ** 1.6 * (6.4 - d * 0.84)
    speed[i * 3 + 2] = cos(a) * d
  }
  const color = { value: new T.Color() },
    size = { value: 1 },
    age = { value: 0 }
  // Each droplet writes depth so the water post-process can occlude the
  // descending particles individually. Submerged particles are discarded.
  let mat = shader(
    `
 varying float brightness;
 uniform float size;
 void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  brightness=hash(vec2(float(gl_VertexID),.618));
  gl_PointSize=clamp(size*(.32+brightness*.96)/max(1.,-p.z),.6,7.);
  gl_Position=projectionMatrix*p;
 }`,
    `
 varying float brightness;uniform vec3 sprayColor;uniform float age;
 void main(){
  vec2 q=gl_PointCoord-.5;
  if(length(q)>.49||brightness<age*.44)discard;
  gl_FragColor=vec4(sprayColor*(.62+.46*brightness+q.y*.35),.71-.31*age);
 }`,
    { size, sprayColor: color, age },
    { transparent: true, depthWrite: true },
  )
  let spray = new T.Points(geom, mat)
  spray.frustumCulled = false
  spray.visible = false
  scene.add(spray)
  // Some drivers defer the first point draw even after shader compilation.
  // Submit one point beyond the far plane while the course first renders.
  let primed = false
  return (e, t) => {
    if (!primed) {
      primed = true
      if (!e) {
        spray.position.set(0, -100000, 0)
        geom.setDrawRange(0, 1)
        spray.visible = true
        return
      }
    }
    spray.visible = Boolean(e) && t >= 0 && t < 1.41
    if (!spray.visible) return
    let water = e.kind === 'water',
      sand = e.mat === 'Bunker'
    let s = water ? clamp(e.amp / 25, 0.44, 0.96) : sand ? 0.68 : 0.34
    spray.position.set(e.x, e.y, e.z)
    color.value.copy(RGB(water ? 0xe5f5f9 : sand ? 0xe1c891 : 0x7a9240))
    const count = water ? n : sand ? 330 : 47
    geom.setDrawRange(0, count)
    size.value = viewport.height * (water ? 0.037 : sand ? 0.016 : 0.01)
    age.value = t / 1.4
    for (let i = 0; i < count * 3; i += 3) {
      let y = speed[i + 1] * s * t - 4.905 * t * t
      attr[i] = speed[i] * t * s
      attr[i + 1] = y > 0 ? y : -190
      attr[i + 2] = speed[i + 2] * t * s
      if (!water) {
        attr[i] += sin(e.aim || 0) * t * 1.78
        attr[i + 2] -= cos(e.aim || 0) * t * 1.78
      }
    }
    geom.attributes.position.clearUpdateRanges()
    geom.attributes.position.addUpdateRange(0, count * 3)
    geom.attributes.position.needsUpdate = true
  }
}
