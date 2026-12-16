// Anatomical face fitted to the Stillwater cap in Blender. The packed asset
// includes only the visible head, UVs, index and smooth seam normals.
import { T, V, shader, mesh } from './render.js'
import { TAU, mix, smooth } from './course.js'
import { ink, cream, node, bake, ball, pipe, patch, crest } from './tailor.js'
import face from './player/face.bin'
import complexion from './player/complexion.jpg'
import relief from './player/relief.jpg'
const { cos, sin, PI } = Math
function hat(parent) {
  const g = node(parent)
  // A fitted six-panel cap, curved brim with a dark underside, seam welt,
  // ventilation holes, rear clasp and a small embroidered club crest.
  const cap = (a, v) => {
    const c = cos(a),
      s = sin(a),
      r = Math.cos(PI * 0.5 * v) ** 0.79
    const tuck = 1 - 0.017 * Math.cos(6 * a + PI) ** 8 * (1 - v) * 0.52
    return V(
      -0.009 - 0.007 * v + 0.116 * c * r * tuck,
      0.028 + 0.009 * c * r + 0.104 * sin(v * PI * 0.5),
      0.089 * s * r * tuck,
    )
  }
  patch(
    g,
    cream,
    84,
    20,
    true,
    (u, v) => 0.92 + 0.08 * smooth(0, 0.25, v),
  )((u, v) => cap(u * TAU, v))
  patch(
    g,
    ink,
    84,
    3,
    true,
  )((u, v) => cap(u * TAU, 0).lerp(V(-0.01 + 0.098 * cos(u * TAU), 0.029, 0.08 * sin(u * TAU)), v))
  patch(
    g,
    [0xd8dacf, 3],
    100,
    3,
    true,
  )((u, v) => {
    const p = cap(u * TAU, 0.028 * v)
    return p.add(V(0.001 * cos(TAU * u), 0, 0.001 * sin(TAU * u)))
  })
  for (let i = 0; i < 6; i++) {
    let a = ((i + 0.5) * PI) / 3
    pipe(
      g,
      [0xd6d6cd, 3],
      Array.from({ length: 19 }, (_, j) => cap(a, j / 18)),
      0.00088,
    )
    const p = cap(a + PI / 6, 0.385)
    ball(g, [0x727572, 3], p.x, p.y, p.z, 0.0021, 0.0021, 0.0021)
  }
  ball(g, cream, -0.016, 0.133, 0, 0.008, 0.004, 0.008)
  const visor = (u, v, d) => {
    const w = u * 2 - 1
    return V(
      mix(0.078 - 0.031 * w * w, 0.17 - 0.038 * w * w - 0.017 * w ** 10, v),
      0.042 - 0.009 * v - 0.013 * w * w + d,
      0.082 * w * (1 - 0.056 * v ** 6),
    )
  }
  for (const [d, c] of [
    [-0.004, ink],
    [0, cream],
  ]) {
    patch(g, c, 42, 8, false)((u, v) => visor(u, v, d))
  }
  patch(g, cream, 42, 1, false)((u, v) => visor(u, 1, -0.004 * v))
  for (const s of [0, 1]) patch(g, cream, 20, 1, false)((u, v) => visor(s, u, -0.004 * v))
  for (let k = 0; k < 3; k++)
    pipe(
      g,
      [0xd1d0c8, 3],
      Array.from({ length: 28 }, (_, i) => visor(i / 27, 0.93 - 0.055 * k, 0.0001)),
      0.00056,
    )
  pipe(
    g,
    ink,
    Array.from({ length: 40 }, (_, i) => cap((i / 39) * TAU, 0.0036)),
    0.0014,
    66,
  )
  crest(g, V(0.104, 0.06, 0), 0.027, ink)
  for (let s of [-1, 1]) {
    pipe(
      g,
      ink,
      [
        [-0.118, 0.03, s * 0.029],
        [-0.122, 0.029, s * 0.014],
        [-0.125, 0.029, 0],
      ],
      0.005,
    )
    pipe(
      g,
      ink,
      [
        [0.02, 0.049, s * 0.086],
        [0.034, 0.051, s * 0.082],
      ],
      0.0022,
    )
  }
  return bake(g)
}

// Both images are data URLs in the single-file build. Wait for decode before
// the first frame, including an immediate skip from the hole flyover.
const loader = new T.TextureLoader()
function skinMap(src) {
  const tex = loader.loadAsync(src).then((t) => {
    t.flipY = false
    t.colorSpace = T.NoColorSpace
    t.anisotropy = 4
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.needsUpdate = true
    return t
  })
  return tex
}
const portraitMaps = Promise.all([skinMap(complexion), skinMap(relief)])
export const portraitReady = portraitMaps.then(
  () => true,
  () => false,
)

function facialGeometry() {
  const { buffer, byteOffset: off } = face
  const [count, n] = new Uint32Array(buffer, off, 2)
  const pos = new Int16Array(buffer, off + 8, 3 * count)
  const tex = new Uint16Array(buffer, off + 8 + 6 * count, 2 * count)
  const idx = new Uint16Array(buffer, off + 8 + 10 * count, n)
  const norm = new Int8Array(buffer, off + 8 + 10 * count + n * 2, 3 * count)
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.BufferAttribute(
      Float32Array.from(pos, (v) => v / 200000),
      3,
    ),
  )
  g.setAttribute('uv', new T.BufferAttribute(tex, 2, true))
  g.setAttribute('normal', new T.BufferAttribute(norm, 3, true))
  g.setIndex(new T.BufferAttribute(idx, 1))
  return g
}

function skinMaterial() {
  const pigment = new T.DataTexture(new Uint8Array([184, 125, 98, 255]), 1, 1)
  const flat = new T.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1)
  pigment.needsUpdate = flat.needsUpdate = true
  const color = { value: pigment },
    relief = { value: flat }
  portraitMaps.then(
    ([a, b]) => {
      color.value = a
      relief.value = b
      pigment.dispose()
      flat.dispose()
    },
    () => console.warn('Using untextured material for golfer.'),
  )
  return shader(
    `
    varying vec3 wp,wn,pt;
    varying vec2 tc;
    uniform vec3 neckBase,neckTip;
    void main(){
      // Carry only the nape into the collar. Leave the jaw and eyes rigid.
      float w=(1.-smoothstep(0.,.057,.117+position.y+.31*max(0.,position.x)))
           *(1.-smoothstep(-.005,.059,position.x));
      vec3 mid=mix(neckTip,neckBase,clamp((-position.y-.02)/.154,.08,.98));
      vec3 local=mix(position,mid-vec3(.002,0.,0.),w*vec3(.93,.85,.97));
      wp=(modelMatrix*vec4(local,1.)).xyz;
      wn=normalize(mat3(modelMatrix)*normal);pt=position;tc=uv;
      gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
    }`,
    `
    varying vec3 wp,wn,pt;
    varying vec2 tc;
    uniform sampler2D skinColor;
    uniform sampler2D skinNormal;
    void main(){
      if(shPass>.5){gl_FragColor=vec4(1.);return;}
      if(mirror>.5&&wp.y<0.)discard;
      vec3 v=normalize(cameraPosition-wp);
      vec3 n=normalize(wn);
      vec3 p1=dFdx(wp),p2=dFdy(wp);
      vec2 uv1=dFdx(tc),uv2=dFdy(tc);
      vec3 a=cross(p2,n),b=cross(n,p1);
      vec3 T=a*uv1.x+b*uv2.x,B=a*uv1.y+b*uv2.y;
      float scale=inversesqrt(max(1.e-20,max(dot(T,T),dot(B,B))));
      vec2 tangentXY=texture2D(skinNormal,tc).rg*2.-1.;
      n=normalize(n+.54*(tangentXY.x*T+tangentXY.y*B)*scale);
      vec3 base=texture2D(skinColor,tc).rgb;
      float eyes=smoothstep(.061,.066,pt.x)*(1.-smoothstep(.009,.013,abs(pt.z-(pt.z>0.?.033:-.029))))*(1.-smoothstep(.004,.006,abs(pt.y+.0039)));
      if(eyes>0.){
        vec2 u=vec2((pt.z>0.?pt.z-.033:-pt.z-.03)*.99,pt.y+.006);
        float r=length(u);
        vec3 iris=mix(vec3(.121,.079,.055),vec3(.31,.222,.151),smoothstep(.002,.0049,r));
        iris*=.85+.18*ns(u*570.);
        iris*=1.-.57*smoothstep(.0048,.0056,r);
        vec3 eye=mix(iris,vec3(.035,.026,.023),1.-smoothstep(.0017,.0027,r));
        eye+=vec3(.8,.9,1.)*(1.-smoothstep(.00034,.00094,length(u-vec2(.0012,.00255))));
        vec3 white=vec3(.5,.395,.36)*(.8+.2*smoothstep(-.001,.005,-pt.y));
        base=mix(base,mix(eye,white,smoothstep(.00535,.006,r)),eyes*.53);
      }
      base*=vec3(.962,.903,.844);
      float whiskers=(1.-smoothstep(-.088,-.036,pt.y-.010*cos(pt.x*41.)))*smoothstep(-.048,.003,pt.x);
      base*=1.-whiskers*(.14+.27*(ns(tc*vec2(1091.,1337.))-.5)*(1.-smoothstep(.001,.005,fwidth(tc.x))));
      vec3 p=wp+n*.003;
      vec3 dx=vec3(.0025,0.,.002);
      float vis=treeShadow(p+n*.022)*(
        .5*shade(charMap,charMat,p,1./1024.,.00028)
       +.25*shade(charMap,charMat,p+dx,1./1024.,.00028)
       +.25*shade(charMap,charMat,p-dx,1./1024.,.00028));
      float d=dot(n,sun);
      float lambert=sat((d+.21)/1.21)*vis;
      float cap=1.-.38*smoothstep(-.028,.038,pt.y);
      float ao=cap*(.78+.22*smoothstep(-.143,-.077,pt.y));
      vec3 sky=mix(vec3(.43,.36,.31),vec3(.6,.69,.79),.5+.5*n.y);
      vec3 lit=base*sqrt(sky*sky+vec3(1.34,1.08,.84)*lambert);
      float rim=pow(sat(1.-abs(dot(n,v))),3.);
      float h=sat(dot(normalize(v+sun),n));
      lit+=vec3(.089,.042,.024)*sat(1.-abs(d))*.65;
      lit+=base*vec3(.082,.064,.05)*(1.-lambert);
      lit+=vec3(1.,.92,.82)*.059*pow(h,24.)*vis;
      lit+=vec3(.76,.87,1.)*.075*rim*sat(.66+.45*n.y);
      gl_FragColor=vec4(lit*ao,1.);
    }`,
    { skinColor: color, skinNormal: relief, neckBase: { value: V() }, neckTip: { value: V() } },
    { side: T.DoubleSide },
  )
}

// Transform the moving neck endpoints into the head's local frame once.
// The small blend is evaluated on the GPU, keeping the mesh buffers static.
export function portrait(parent) {
  const root = node(parent)
  const shell = hat(root)
  const material = skinMaterial()
  const head = mesh(facialGeometry(), material, root)
  head.rotation.z = shell.rotation.z = -0.058
  head.frustumCulled = false
  const inverse = new T.Quaternion()
  const { neckBase, neckTip } = material.uniforms
  function fitNeck(a, b) {
    inverse.copy(root.quaternion).multiply(head.quaternion).invert()
    neckBase.value.copy(a).sub(root.position).applyQuaternion(inverse)
    neckTip.value.copy(b).sub(root.position).applyQuaternion(inverse)
  }
  return { root, fitNeck }
}
