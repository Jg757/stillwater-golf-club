import { view as viewport, measureView } from './viewport.js'
// A forward WebGL2 renderer. The scene target stores display-referred RGB, with a
// separate hardware depth attachment for lens effects and the water interface.
import * as T from 'three'
import { rng, hasWater } from './course.js'
export { T }
export const V = (...p) => new T.Vector3(...p)
export const sun = V(-0.88, 0.68, 0.39).normalize()
// Fixed weather for a round. Change the light direction and its color together
// so geometry, reflection, local contact shadows and turf see the same sun.
const daylight = {
  morning: {
    sun: [-0.91, 0.39, 0.27],
    key: [1.04, 0.86, 0.63],
    ambient: [0.94, 1.02, 1.1],
    air: [0.95, 1.01, 1.04],
    sky: [0.9, 0.98, 1.04],
    glow: 1.12,
  },
  afternoon: {
    sun: [-0.88, 0.68, 0.39],
    key: [1.01, 0.878, 0.651],
    ambient: [1, 1, 1],
    air: [1, 1, 1],
    sky: [1, 1, 1],
    glow: 1,
  },
  golden: {
    sun: [-0.94, 0.245, -0.24],
    key: [1.34, 0.98, 0.59],
    ambient: [0.97, 0.94, 0.92],
    air: [1.13, 0.98, 0.9],
    sky: [1.06, 0.94, 0.86],
    glow: 1.47,
  },
}
export const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(39, 1, 0.035, 5400)
camera.layers.enable(1)
function createRenderer() {
  const canvas = document.querySelector('canvas')
  try {
    return new T.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    })
  } catch (error) {
    document.querySelector('#loading .small').textContent =
      'Enable WebGL 2 and hardware acceleration, then reload.'
    document.querySelector('#loading .small').style.cssText =
      'white-space:normal;text-align:center;max-width:300px;line-height:1.7'
    throw error
  }
}
export const renderer = createRenderer()
renderer.info.autoReset = false
export const staticWorld = new T.Group(),
  dynamic = new T.Group()
scene.add(staticWorld, dynamic)
function texture() {
  const n = 512,
    a = new Uint8Array(n * n * 4),
    random = rng(284)
  for (let i = 0; i < a.length; i++) a[i] = random() * 256
  let t = new T.DataTexture(a, n, n)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
const uniform = (value) => ({ value })
export const U = {
  time: uniform(0),
  backTee: uniform(0),
  sun: uniform(sun),
  directTint: uniform(V(...daylight.afternoon.key)),
  ambientTint: uniform(V(1, 1, 1)),
  airTint: uniform(V(1, 1, 1)),
  skyTint: uniform(V(1, 1, 1)),
  skyGlow: uniform(1),
  tex: uniform(texture()),
  breeze: uniform(0.5),
  windDir: uniform(new T.Vector2(0.94, -0.35)),
  scar: uniform(new T.Vector4(0, -100, 0, 0)),
  stance: uniform(new T.Vector4(0, -100, 0, 0)),
  shMap: uniform(null),
  shMat: uniform(new T.Matrix4()),
  charMap: uniform(null),
  charMat: uniform(new T.Matrix4()),
  flagMap: uniform(null),
  flagMat: uniform(new T.Matrix4()),
  shPass: uniform(0),
  mirror: uniform(0),
  detail: uniform(2),
  shadowStep: uniform(1 / 4096),
  ballPos: uniform(V()),
  hole: uniform(V()),
  aoMap: uniform(null),
  aoBounds: uniform(new T.Vector2(218, 256)),
}
export const common = `
uniform float backTee, time, breeze, shPass, mirror, detail;
uniform vec3 sun,ballPos,hole,directTint,ambientTint,airTint,skyTint;
uniform float skyGlow;
uniform vec4 stance, scar;
uniform vec2 windDir;
uniform vec2 aoBounds;
uniform sampler2D tex,shMap,charMap,flagMap,aoMap;
uniform mat4 shMat,charMat,flagMat;
uniform float shadowStep;
float sat(float x){return clamp(x,0.,1.);}
float nv(vec2 p){return texture2D(tex,(p+.5)/512.).r;}
float ns(vec2 p){vec2 a=fract(p);vec2 q=floor(p)+a*a*(3.-2.*a);return textureLod(tex,(q+.5)/512.,0.).r;}
float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float fb(vec2 p){
 mat2 r=mat2(1.645,1.21,-1.21,1.645);
 return ns(p)*.513+ns(r*p)*.263+ns(r*r*p)*.144+ns(r*r*r*p)*.08;
}
float shade(sampler2D map, mat4 m, vec3 p,float stepUV,float bias){
 vec3 a=(m*vec4(p,1.)).xyz*.5+.5;
 if(max(abs(a.x-.5),abs(a.y-.5))>.498||a.z>1.||a.z<.0)return 1.;
 vec2 f=fract(a.xy/stepUV-.5);
 vec2 uv=(floor(a.xy/stepUV-.5)+.5)*stepUV;
 vec2 s=vec2(0,stepUV);
 float d=a.z-bias;
 return mix(mix(step(d,texture2D(map,uv).x),step(d,texture2D(map,uv+s.yx).x),f.x),
 mix(step(d,texture2D(map,uv+s.xy).x),step(d,texture2D(map,uv+s.yy).x),f.x),f.y);
}
float treeShadow(vec3 p){
 return shade(shMap,shMat,p,shadowStep,.000124);
}
float localShadow(vec3 p){
 return min(shade(charMap,charMat,p,1./1024.,.00032),shade(flagMap,flagMat,p,1./512.,.00048));
}
float occlusion(vec3 p){
 vec2 uv=(p.xz+vec2(128.,aoBounds.x))/vec2(256.,aoBounds.y);
 return texture2D(aoMap,clamp(uv,vec2(0.),vec2(1.))).r;
}
float cloudShadow(vec3 p){
 vec2 st=(p.xz-sun.xz*p.y/max(.10,sun.y)-time*windDir*.47)*.013;
 return .58+.42*smoothstep(.229,.587,fb(st+vec2(8.1,4.61)));
}
vec3 haze(vec3 rgb,vec3 p){
 vec3 d=p-cameraPosition;
 float dist=length(d);
 float s=pow(max(0.,dot(d/dist,sun)),5.);
 float a=1.-exp(-dist*(.00106+.00054*s)*exp(-max(0.,p.y-25.)*.00063));
 return mix(rgb,mix(vec3(.682,.801,.907),vec3(1.,.905,.755),s)*airTint,a);
}
vec3 light(vec3 base,vec3 n,float shadow,float ambient){
 float key=max(0.,dot(n,sun))*shadow;
 vec3 sky=mix(vec3(.315,.294,.229),vec3(.518,.618,.736),.5+.5*n.y)*ambient*ambientTint;
 vec3 direct=directTint*key;
 return base*sqrt(sky*sky+direct*1.62);
}
`
export function shader(vertexShader, fragmentShader, uniforms = {}, opts = {}) {
  return new T.ShaderMaterial({
    uniforms: { ...U, ...uniforms },
    vertexShader: common + vertexShader,
    fragmentShader: common + fragmentShader,
    ...opts,
  })
}
export const worldVertex = `
varying vec3 wp,wn;varying vec2 coord;
void main(){
 coord=uv;
 vec4 v=modelMatrix*vec4(position,1.);
 wp=v.xyz;wn=normalize(mat3(modelMatrix)*normal);
 gl_Position=projectionMatrix*viewMatrix*v;
}`
export function mesh(geo, mat, parent = staticWorld) {
  const m = new T.Mesh(geo, mat)
  parent?.add(m)
  return m
}
export function attr(geo, name, data, size = 3) {
  geo.setAttribute(name, new T.Float32BufferAttribute(data, size))
  return geo
}
export function geoFrom(vertices, indices, normals = true) {
  let g = attr(new T.BufferGeometry(), 'position', vertices)
  if (indices) g.setIndex(indices)
  if (normals) g.computeVertexNormals()
  return g
}
export function RGB(hex) {
  return new T.Color(hex).convertLinearToSRGB()
}
export function surface(color, gloss = 0.03, textile = 0) {
  return shader(
    worldVertex,
    `
 varying vec3 wp,wn;varying vec2 coord;
 uniform vec3 base;uniform float gloss,grain;
 void main(){
 if(shPass>.5){gl_FragColor=vec4(1.);return;}
 if(mirror>.5&&wp.y<0.)discard;
 vec3 n=normalize(wn);if(!gl_FrontFacing)n=-n;
 vec3 view=normalize(cameraPosition-wp);
 float shadow=min(treeShadow(wp+n*.022),localShadow(wp+n*.005));
 float fleck=texture2D(tex,coord*2.).g-.5;
 vec3 c=base*(1.+grain*fleck);
 if(grain>.1){
 vec2 tc=coord*vec2(249.,331.);
 c*=1.+.023*sin(tc.y*2.7)*sin(tc.x*1.76);
 }
 
 float rim=pow(1.-sat(dot(n,view)),3.);
 vec3 h=normalize(view+sun);
 vec3 a=light(c,n,shadow,1.);
 if(abs(wp.y-stance.y)<2.15){
  float v=wp.y-stance.y;
  a*=.85+.15*smoothstep(-.03,.45,v);
  if(grain>.1)a*=1.-.063*exp(-abs(v-1.06)*8.);
 }
 a+=gloss*(.42*rim+pow(sat(dot(h,n)),32.)*1.6*shadow+.18*pow(sat(dot(n,view)),5.));
 a+=rim*vec3(.042,.055,.072);
 gl_FragColor=vec4(haze(a,wp),1.);
 }`,
    { base: uniform(RGB(color)), gloss: uniform(gloss), grain: uniform(textile) },
    { side: T.DoubleSide },
  )
}
// Sky dome with advected multi-octave cloud banks at two altitudes.
const sky = mesh(
  new T.SphereGeometry(4800, 40, 24),
  shader(
    `
varying vec3 ray;
void main(){
 ray=position;gl_Position=(projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.)).xyww;
}`,
    `
varying vec3 ray;
float cloud(vec2 p){
 return fb(p)*.77+fb(p*4.81)*.18+ns(p*27.)*.05;
}
void main(){
 vec3 v=normalize(ray);
 float h=max(.001,v.y);
 float d=sat(dot(v,sun)),glow=pow(d,6.);
 vec3 horizon=vec3(.92,.932,.923)+vec3(.1,.047,-.01)*glow;
 vec3 blue=mix(vec3(.26,.545,.788),vec3(.077,.264,.506),h);
 vec3 c=mix(horizon,blue,1.-exp(-h*5.9));
 c+=skyGlow*(vec3(.33,.235,.143)*glow+vec3(.64,.55,.38)*pow(d,110.));
 c+=vec3(1.,.84,.45)*smoothstep(.99992,.99998,d);
 if(v.y>0.){
 vec2 uv=v.xz/(h+.045)*1.32+vec2(23.4,11.3)-time*windDir*.0026;
 float b=cloud(uv);
 float a=smoothstep(.512,.691,b)*smoothstep(.01,.15,h);
 float edge=sat(.52+7.*(b-cloud(uv+sun.xz*.095)));
 vec3 cumulus=mix(vec3(.683,.758,.829),vec3(1.097,1.065,1.),edge);
 c=mix(c,cumulus+glow*.17,a*.94);
 c+=.084*smoothstep(.49,.76,fb(uv*vec2(1.4,4.2)+8.))*(1.-a);
 }
 gl_FragColor=vec4(c*skyTint,1.);
}`,
    {},
    { side: T.BackSide, depthWrite: false, depthFunc: T.LessEqualDepth },
  ),
  scene,
)
sky.frustumCulled = false
sky.renderOrder = 100
function target(w, h = w, depth = true) {
  const a = new T.WebGLRenderTarget(w, h, { depthBuffer: true })
  if (depth) a.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType)
  return a
}
let main = target(2),
  reflect = target(2, 2, false),
  landShadow = target(4096),
  manShadow = target(1024),
  poleShadow = target(512)
let mirrorCam = camera.clone(),
  shadowCam = new T.OrthographicCamera(),
  postCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const postScene = new T.Scene()
const postU = {
  frame: uniform(null),
  depth: uniform(null),
  refl: uniform(null),
  inv: uniform(new T.Matrix4()),
  reflection: uniform(new T.Matrix4()),
  eye: uniform(V()),
  res: uniform(new T.Vector2()),
  focus: uniform(0),
  aperture: uniform(0),
  blur: uniform(new T.Vector2()),
  hasLake: uniform(1),
  lakeWind: uniform(4),
  splash: uniform(new T.Vector4(0, 0, 0, 100)),
  exposure: uniform(1),
}
const post = mesh(
  new T.PlaneGeometry(2, 2),
  shader(
    `
varying vec2 vuv;
void main(){vuv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    `
varying vec2 vuv;
uniform sampler2D frame,depth,refl;
uniform mat4 inv,reflection;
uniform vec3 eye;
uniform vec2 res,blur;
uniform float focus,aperture,exposure,hasLake,lakeWind;
uniform vec4 splash;
vec3 pos(vec2 uv){
 float d=texture2D(depth,uv).r;
 vec4 r=inv*vec4(uv*2.-1.,d*2.-1.,1.);
 return r.xyz/r.w;
}
vec2 surfaceSlope(vec2 p,float wind,float chop,out float sheen,out float streak){
 vec2 crosswind=vec2(-windDir.y,windDir.x);
 vec2 q=vec2(dot(p,windDir),dot(p,crosswind));
 // Slow gusts move across the lake, with longer crests perpendicular to the wind.
 vec2 field=(q-vec2(time*.62,0.))*vec2(.047,.083);
 vec2 gust=texture2D(tex,(field+vec2(93.4,68.7))/512.).rg;
 vec2 a=vec2(.97,.24),b=vec2(.85,-.53),c=vec2(.99,-.14);
 float rippleA=cos(dot(q,a)*2.6-time*2.48+gust.x*3.1);
 float rippleB=cos(dot(q,b)*4.7-time*3.73+gust.y*4.2);
 // Strong wind adds longer, faster-travelling crests without resetting wave phase.
 float crest=cos(dot(q,c)*1.48-time*2.92+gust.y*3.6);
 float pack=.64+.52*smoothstep(.18,.72,gust.x);
 vec2 fine=texture2D(tex,(q*vec2(4.9,2.26)-vec2(time*4.28,time*.35))/512.).gb-.5;
 float strength=.085+1.88*sqrt(wind)+.18*wind*wind;
 vec2 slope=(pack*(.072*a*rippleA+.043*b*rippleB)+fine*.086)*strength;
 slope+=c*(.156*chop*crest*pack);
 sheen=((.62*rippleA+.38*rippleB)*min(strength,1.42)+.48*chop*crest)*pack;
 streak=chop*smoothstep(.54,.98,crest)*smoothstep(.32,.73,gust.x);
 slope=windDir*slope.x+crosswind*slope.y;
 if(splash.w<3.8){
 vec2 e=p-splash.xz;float r=length(e),a=r-1.52*splash.w;
 slope+=normalize(e+.0001)*cos(a*23.+ns(p*3.)*.65)*.21*exp(-a*a*5.-splash.w*.92);
 }
 return slope;
}
vec3 lake(vec3 p,vec3 bottom,vec3 ray,float d){
 float wind=sat(lakeWind/22.),chop=smoothstep(.19,.73,wind);
 float sheen,streak;
 vec2 grad=surfaceSlope(p.xz,wind,chop,sheen,streak);
 vec3 norm=normalize(vec3(grad.x,1.,grad.y));
 float deep=length(bottom-p),depthFactor=1.-exp(-deep*.65);
 vec4 a=reflection*vec4(p,1.);
 vec2 uv=a.xy/a.w*.5+.5;
 float scale=.94+clamp(26./d,.0,1.);
 vec2 ripple=grad*vec2(.145,.19)*scale;
 vec3 mirrored=texture2D(refl,clamp(uv+ripple,.001,.999)).rgb;
 vec2 ruv=vuv-ripple*.65*sat(deep);
 if(pos(ruv).y>0.)ruv=vuv;
 vec3 bed=texture2D(frame,ruv).rgb;
 vec3 pigment=mix(vec3(.192,.395,.334),vec3(.04,.252,.295),depthFactor);
 float sh=treeShadow(p);
 vec3 trans=mix(bed,pigment*(.67+.33*sh),depthFactor);
 float fres=.032+.93*pow(1.-sat(dot(-ray,norm)),3.75);
 float lightAngle=sat(dot(reflect(ray,norm),sun));
 float glint=pow(lightAngle,mix(420.,225.,chop))+.075*pow(lightAngle,88.);
 vec3 rgb=mix(trans,mirrored*vec3(.956,.991,1.),fres);
 // Moving crests pick up a little more skylight, even away from direct sun.
 float skySheen=(sheen*(.024+.026*wind)+.071*streak)*(.35+.65*fres);
 rgb+=vec3(.78,.94,1.)*skySheen;
 if(splash.w<2.2){
 float r=length(p.xz-splash.xz);
 float turb=fb(p.xz*19.+splash.w*2.);
 float foam=smoothstep(.19,.79,turb)*exp(-r*r/(.048+.71*splash.w)-splash.w*2.25);
 rgb=mix(rgb,vec3(.87,.95,.97),foam);
 }
 return rgb+directTint*vec3(.990,1.048,1.121)*glint*sh*2.2;
}
void main(){
 vec2 uv=vuv;
 vec3 w=pos(uv),v=w-eye;
 float d=length(v);vec3 ray=v/d;
 vec3 col=texture2D(frame,uv).rgb;
 if(hasLake>.5&&w.y<0.&&eye.y>.01&&ray.y<0.){
 float t=-eye.y/ray.y;
 if(t<420.)col=lake(eye+ray*t,w,ray,t);
 }
 else{
 float coc=clamp(abs(1.-focus/max(d,.05))*aperture,0.,6.);
 vec2 r=coc/res;
 if(coc>.39||dot(blur,blur)>.04){
 vec3 total=col*2.;
 for(int i=0;i<10;i++){
 float j=float(i)+.5;
 vec2 o=vec2(cos(j*2.4),sin(j*2.4))*sqrt(j*.1)*r+blur/res*(j*.1-.5);
 total+=texture2D(frame,uv+o).rgb;
 }
 col=total/12.;
 }
 }
 vec2 q=uv-.5;
 col=(col-.42)*1.046+.42;col=mix(vec3(dot(col,vec3(.25,.58,.17))),col,.919);
 col*=exposure*(1.02-.33*dot(q,q))*vec3(1.019,1.005,.979);
 // Spatial dithering stays fixed between frames.
 col+=.005*(hash(gl_FragCoord.xy)-.5);
 gl_FragColor=vec4(col,1.);
}`,
    postU,
    { depthTest: false, depthWrite: false },
  ),
  postScene,
)
post.frustumCulled = false
function shadow(rt, root, center, span, mat, texture) {
  let c = shadowCam,
    L = span * 0.5
  c.left = c.bottom = -L
  c.right = c.top = L
  c.near = 0.05
  c.far = span * 2.5
  c.position.copy(center).addScaledVector(sun, span * 1.2)
  c.lookAt(center)
  c.updateProjectionMatrix()
  c.updateMatrixWorld()
  mat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
  U.shPass.value = 1
  texture.value = null
  renderer.setRenderTarget(rt)
  renderer.render(root, c)
  texture.value = rt.depthTexture
  U.shPass.value = 0
}
let dirty = true,
  reflectionTime = -5,
  oldFov = 0,
  oldDir = V(),
  oldPosition = V(0, -900, 0)
// Terrain supplies conservative boxes around the water surface. Check
// these before drawing the course a second time for reflections.
export const waterBounds = []
const viewFrustum = new T.Frustum(),
  projectionView = new T.Matrix4()
function canSeeLake() {
  if (!hasWater() || !waterBounds.length) return false
  viewFrustum.setFromProjectionMatrix(
    projectionView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
  for (const bounds of waterBounds) {
    if (viewFrustum.intersectsBox(bounds) && bounds.distanceToPoint(camera.position) < 421)
      return true
  }
  return false
}
// The main view, mirrored view and shadow map can see different trees.
// Update their instance lists before Three.js uploads any instance buffers.
let setGroveView
export function registerGrove(callback) {
  setGroveView = callback
}
export function invalidate() {
  dirty = true
  reflectionTime = -5
}
export function setTimeOfDay(name) {
  const preset = daylight[name]
  if (!preset) return
  sun.set(...preset.sun).normalize()
  U.directTint.value.set(...preset.key)
  U.ambientTint.value.set(...preset.ambient)
  U.airTint.value.set(...preset.air)
  U.skyTint.value.set(...preset.sky)
  U.skyGlow.value = preset.glow
  invalidate()
}
export function resize(q = U.detail.value, scale = 0) {
  measureView()
  let ratio =
    scale ||
    Math.min(
      window.devicePixelRatio * [0.72, 0.9, 1.08][q],
      [0.85, 1.32, 2.0][q],
      Math.sqrt(([1.04, 2.35, 5.75][q] * 1e6) / viewport.width / viewport.height),
    )
  U.detail.value = q
  renderer.setPixelRatio(ratio)
  renderer.setSize(viewport.width, viewport.height, false)
  let { width: w, height: h } = renderer.domElement
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  const samples = [0, 2, 4][q]
  if (main.samples !== samples && w === main.width && h === main.height) main.dispose()
  main.samples = samples
  main.setSize(w, h)
  const r = [0.32, 0.45, 0.6][q]
  reflect.setSize(Math.floor(w * r), Math.floor(h * r))
  let n = q === 0 ? 2048 : 4096
  landShadow.setSize(n, n)
  U.shadowStep.value = 1 / n
  postU.res.value.set(w, h)
  invalidate()
}
export function draw({ time, player, flag, focus = 12, aperture = 0, blur = 0, flash = 1 }) {
  renderer.info.reset()
  U.time.value = time
  postU.eye.value.copy(camera.position)
  camera.updateMatrixWorld()
  if (dirty) {
    // Compile the world shaders against the actual offscreen colour space.
    // Include hidden effects so the first divot never compiles at impact.
    renderer.setRenderTarget(main)
    renderer.compile(scene, camera)
    setGroveView?.(null)
    shadow(
      landShadow,
      staticWorld,
      V(0, 1, Math.min(-82, U.hole.value.z * 0.5)),
      Math.max(280, 110 - U.hole.value.z),
      U.shMat,
      U.shMap,
    )
    dirty = false
  }
  U.stance.value.set(
    player.position.x,
    player.visible ? player.position.y : -100,
    player.position.z,
    -player.rotation.y,
  )
  if (player.visible && player.position.distanceTo(camera.position) < 90)
    shadow(manShadow, player, player.position.clone().add(V(0, 1, 0)), 5.6, U.charMat, U.charMap)
  else U.charMat.value.makeTranslation(1000, 1000, 1000)
  shadow(poleShadow, flag, flag.position.clone().add(V(0, 1, 0)), 6.8, U.flagMat, U.flagMap)
  const q = U.detail.value
  // Surface ripples are composed every frame. Static views can reuse
  // the planar capture between updates, while pursuit cameras refresh it.
  const dir = camera.getWorldDirection(V())
  postU.hasLake.value = canSeeLake() ? 1 : 0
  if (
    postU.hasLake.value &&
    (time - reflectionTime > [0.6, 0.42, 0.32][q] ||
      Math.abs(camera.fov - oldFov) > 1.5 ||
      time < reflectionTime ||
      oldDir.dot(dir) < 0.9996 ||
      oldPosition.distanceTo(camera.position) > 0.6)
  ) {
    oldFov = camera.fov
    oldDir.copy(dir)
    oldPosition.copy(camera.position)
    reflectionTime = time
    const m = mirrorCam
    m.copy(camera, false)
    m.layers.disable(1)
    m.position.y *= -1
    dir.y *= -1
    m.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    m.up.y *= -1
    m.lookAt(dir.add(m.position))
    m.updateMatrixWorld()
    postU.reflection.value.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse)
    U.mirror.value = 1
    renderer.setRenderTarget(reflect)
    setGroveView?.(m)
    renderer.render(scene, m)
    U.mirror.value = 0
  }
  renderer.setRenderTarget(main)
  setGroveView?.(camera)
  renderer.render(scene, camera)
  postU.inv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
  postU.frame.value = main.texture
  postU.depth.value = main.depthTexture
  postU.refl.value = reflect.texture
  postU.focus.value = focus
  postU.aperture.value = aperture
  postU.blur.value.set(0, blur)
  postU.exposure.value = flash
  renderer.setRenderTarget(null)
  renderer.render(postScene, postCam)
}
export function ripple(p, t) {
  postU.splash.value.set(p.x, 0, p.z, t)
}
export function setLakeWind(mph) {
  postU.lakeWind.value = mph
}
