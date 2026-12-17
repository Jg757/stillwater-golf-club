import { grid, greenFragment } from './break.js'
import { T, mesh, shader, U, scene, waterBounds } from './render.js'
import {
  height,
  hole,
  PIN,
  backZ,
  length,
  fair,
  green,
  sand,
  tee,
  noise,
  hash,
  TAU,
  PI,
  sin,
  cos,
  max,
  min,
  mix,
  range,
  abs,
  pin,
  flora,
} from './course.js'
const groundShader = shader(
  `
attribute vec4 mask;varying vec4 cut;
varying vec3 wp,wn;
void main(){
 wp=position;wn=normal;cut=mask;
 gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}`,
  `
varying vec3 wp,wn;varying vec4 cut;
${greenFragment}
// Small repaired divots with frayed edges interrupt the cut of the tee.
float divot(vec2 p,float angle,float size){
 vec2 o=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*p;
 float edge=length(o*vec2(1.73,1.))/size;
 if(edge>1.33)return 0.;
 return smoothstep(1.1,.53,edge+(nv(o*149.)-.48)*.73);
}
void main(){
 if(shPass>.5){gl_FragColor=vec4(1.);return;}
 if(mirror>.5&&wp.y<0.)discard;
 vec2 p=wp.xz;
 float d=distance(wp,cameraPosition);
 float footprint=max(length(dFdx(p)),length(dFdy(p)));
 // In the rippled reflection only the shore colour and large shadows resolve.
 if(mirror>.5){
   float wear=fb(p*.17);
   vec3 c=mix(vec3(.175,.278,.088),vec3(.491,.565,.217),wear);
   c=mix(c,vec3(.76,.67,.48),smoothstep(.04,-.12,cut.w));
   c=mix(vec3(.28,.29,.24),c,smoothstep(.1,.6,wp.y));
   gl_FragColor=vec4(haze(light(c,normalize(wn),treeShadow(wp+wn*.042),occlusion(wp)),wp),1.);
   return;
 }
 vec3 n=normalize(wn);
 vec2 tuft=texture2D(tex,p*.113).rg-.5;
 n=normalize(n+vec3(tuft.x,0.,tuft.y)*.087);
 vec3 tp=wp+.065*n;
 float shadeTree=treeShadow(tp)*.32+.17*(treeShadow(tp+vec3(.094,0.,.04))+treeShadow(tp+vec3(-.094,0.,-.04))+treeShadow(tp+vec3(-.04,0.,.094))+treeShadow(tp+vec3(.04,0.,-.094)));
 float charShadow = shade(charMap,charMat,wp+n*.005,1./1024.,.00032);
 // The pole shadow map covers only a few metres around the cup.
 float holeD=distance(p,hole.xz);
 float stickShadow=1.;
 if(holeD<9.){
   vec3 fp=wp+n*.004;
   float penumbra=.0025+min(.024,length(wp.xz-hole.xz)*.008)+min(.018,.0006*d);
   stickShadow=shade(flagMap,flagMat,fp,1./512.,.00048)*.34;
   for(int ii=0;ii<6;ii++){
    float theta=float(ii)*2.399;
    vec2 tap=vec2(cos(theta),sin(theta))*penumbra*sqrt((float(ii)+.5)/6.);
    stickShadow+=.11*shade(flagMap,flagMat,fp+vec3(tap.x,0.,tap.y),1./512.,.00048);
   }
 }
 float sh=min(shadeTree,min(charShadow,stickShadow));
 float ao=occlusion(wp);
 sh*=mix(1.,cloudShadow(wp),smoothstep(4.,57.,abs(p.x)+.16*abs(p.y)));
 float a=fb(p*.17), b=fb(1.4*p+17.8), f=.5,spec=nv(p*123.);
 if(footprint<.21) f=mix(fb(10.*p),.5,smoothstep(.04,.21,footprint));
 float wear=.52*a+.32*b+.16*f;
 float grit=texture2D(tex,p*.32).b-.5;
 vec2 turf=texture2D(tex,p*vec2(.063,.14)).rg-.5;
 float randEdge=(b-.5)*.21+(f-.5)*.13+(spec-.5)*.069;
 float g=cut.x+randEdge*.25;
 float t=cut.y+randEdge*.41;
 float l=cut.z+randEdge;
 float k=cut.w+randEdge;
 // Filter mowing stripes as the view approaches the horizon.
 float stripe=sin((p.x*.68+p.y*.61)+.24*sin(p.y*.16))*(1.-smoothstep(.85,3.8,footprint));
 vec3 fairway=mix(vec3(.172,.31,.127),vec3(.365,.48,.171),wear)*(1.+.105*smoothstep(-.36,.36,stripe));
 vec3 color=fairway;
 if(l>-.09){
   vec3 rough=mix(vec3(.161,.248,.062),vec3(.432,.486,.16),smoothstep(.21,.79,wear));
   rough=mix(rough,vec3(.539,.449,.208),smoothstep(.50,.76,fb(p*.31+12.))*.59);
   rough*=.92+.27*(b-.5)+.24*(f-.5);
   rough*=.94+.28*(fb(p*.397+9.1)-.5)+.19*(fb(p*3.81)-.5);
   // Lighter first cut along the edge of the fairway.
   rough=mix(mix(fairway,rough,.52),rough,smoothstep(.5,5.7,l));
   color=mix(fairway,rough,smoothstep(-.09,.1,l));
 }
 float edge=.968+.04*smoothstep(.14,.37,abs(l));
 color*=edge;
 if(t<.32){
   float m=sin((p.x+.38*p.y)*1.93);
   float m2=sin((p.y-.38*p.x)*1.90);
   float stripes=(smoothstep(-.21,.23,m)+smoothstep(-.28,.27,m2)-1.)*.063*(1.-smoothstep(.32,1.65,footprint));
   vec3 teeColor=mix(vec3(.24,.376,.131),vec3(.443,.549,.25),wear)*(.959+stripes*1.54);
   color=mix(color,teeColor,smoothstep(.04,-.04,t));
   color*=.87+.13*smoothstep(.05,.25,abs(t-.062));
 }
 if(g<1.38){
   // The closer cut has alternate mowing passes laid in different directions.
   // Compute the response of the nap against light and the line of sight.
   vec2 dir=normalize(vec2(.53,.86)), across=vec2(dir.y,-dir.x);
   vec2 local=p-hole.xz;
   float x=dot(local,across),y=dot(local,dir);
   vec3 V=normalize(cameraPosition-wp);
   float flow=.036*sin(y*.54+1.3)+.09*sin(y*.146)+.024*fb(local*.87);
   float wave=sin(3.14159*(x+flow-.13)/1.72);
   float older=sin(3.14159*(y+.08*sin(x*.67)+.033*wear)/2.24);
   float filterWidth=min(1.,footprint*.9);
   float mowed=(2.*smoothstep(-.135-filterWidth,.135+filterWidth,wave)-1.)*(1.-smoothstep(.28,1.67,footprint));
   float crosscut=(2.*smoothstep(-.26-filterWidth,.26+filterWidth,older)-1.)*(1.-smoothstep(.42,2.07,footprint));
   float edgeVerge=smoothstep(-.52,-.38,g);
   float grain=mowed*(.03+.060*dot(dir,V.xz)-.018*dot(dir,sun.xz))+
               crosscut*(.014-.038*dot(across,V.xz));
   float cleanup=.014+.027*dot(V.xz,normalize(local+.001));
   grain=mix(.53*grain,cleanup,edgeVerge);
   float bladeL=dot(V.xz,dir);
   vec3 slope=normalize(wn);
   float sheen=pow(1.-sat(dot(V,slope)),4.7);
   float lowSun=1.+.44*smoothstep(.53,.18,sun.y);
   float slopeLight=clamp(dot(slope.xz,sun.xz)*1.21*lowSun,-.12,.13);
   vec2 q=vec2(x,y);
   float streak=nv(q*vec2(78.,16.));
   float reel=(1.-smoothstep(.006,.026,footprint))*sin(x*114.+flow*42.+f*.9);
   float roll=fb(q*vec2(3.38,.94))-.5;
   float moisture=fb(q*.43+vec2(13.4,-17.5))-.5;
   float mottling=.21*(a-.5)+.22*moisture+.25*(b-.5)+.14*roll;
   vec3 bent=mix(vec3(.294,.422,.196),vec3(.451,.536,.282),.48+mottling*1.54);
   bent*=1.+grain+1.35*slopeLight+.013*reel+.042*(streak-.5)+.083*roll;
   bent+=vec3(.073,.082,.082)*sheen*(.67+.33*bladeL*bladeL);
   bent*=1.-.028*(1.-smoothstep(.014,.045,abs(wave)))*(1.-smoothstep(.005,.06,footprint));
   float rim=fb(q*vec2(12.2,6.))-.5;
   vec3 collar=mix(vec3(.204,.334,.122),vec3(.371,.465,.183),.52+mottling*1.5+rim*.35);
   collar*=.99+.06*dot(V.xz,normalize(local+.001))+.053*(b-.5);
   float cmask=smoothstep(-.043,.038,g)*smoothstep(1.10,.93,g);
   color=mix(color,bent,smoothstep(.067,-.032,g));
   color=mix(color,collar,cmask*.90);
   color*=1.-.069*(1.-smoothstep(.008,.074,abs(g)))-
              .045*(1.-smoothstep(.003,.055,abs(g-.94)));
 }
 // Old pitch marks, cut grain and narrow tracks along the mower pass.
 float spots=0.;
 if(footprint<.35)spots=smoothstep(.748,.859,fb(p*6.7))*.31*(1.-smoothstep(.08,.35,footprint));
 color=mix(color,vec3(.413,.328,.146),spots);
 color*=1.+.062*turf.r+.082*turf.g+.134*grit+.109*(spec-.5)+.068*(f-.5);
 float mark=sin(39.*(p.x+.34*p.y)+.94*ns(p*.6));
 color*=1.-.024*smoothstep(.9,1.,mark)*smoothstep(16.,2.,d);
 color=mix(vec3(.159,.132,.062),color,smoothstep(-.07,.13,k));
 if(k<.008){
   float track=sin((p.x*.52+p.y+sin(p.x*.55)*.44)*94.);
   track=mix(track,sin((p.y*.72-p.x+.2*cos(.84*p.y))*78.),smoothstep(.35,.56,a)*.91);
   track*=.39+.57*smoothstep(.25,.61,b);
   vec3 sand=mix(vec3(.677,.526,.341),vec3(.94,.854,.68),.48*a+.35*f+.17*b);
   sand*=1.+.18*grit+.085*track*smoothstep(24.,4.,d)+.11*(spec-.5);
   sand*=.72+.28*smoothstep(-.05,-.72,k);
   color=mix(color,sand,smoothstep(.008,-.085,k));
 }
 float bank=wp.y+.23*randEdge;
 vec3 gravel=mix(vec3(.202,.182,.14),vec3(.517,.449,.298),b*.65+f*.35)*(1.+.32*grit);
 color=mix(gravel,color,smoothstep(.12,.59,bank+wear*.26-.12));
 color*=.78+.22*smoothstep(.02,.28,bank);
 if(t<.3){
 vec2 boxPoint=p-vec2(0.,p.y>backTee*.5?backTee:0.);
 float cuts=divot(boxPoint-vec2(-1.18,-.91),-.38,.114)
    +divot(boxPoint-vec2(.65,-.57),.24,.087)
    +divot(boxPoint-vec2(.13,.91),.12,.052)
    +divot(boxPoint-vec2(1.38,-.44),.32,.083)
    +divot(boxPoint-vec2(1.68,.31),-.06,.091)
    +divot(boxPoint-vec2(1.63,.37),-.1,.07)
    +divot(boxPoint-vec2(-1.46,.57),.3,.058);
 color=mix(color,vec3(.407,.318,.186)*(.75+f*.54),sat(cuts)*.71);
 }
 if(k<0.&&abs(stance.y-wp.y)<.34){
 vec2 a=p-stance.xz;
 vec2 o=mat2(cos(stance.w),-sin(stance.w),sin(stance.w),cos(stance.w))*a;
 float heel=length(vec2(.43*(o.x+.743),abs(o.y)-.232));
 color*=1.-.22*smoothstep(.095,.067,heel+.009*grit);
 }
 if(abs(wp.y-scar.y)<.14){
 vec2 o=p-scar.xz;
 float div=divot(o-scar.w*vec2(.035,.11),-.17,.094);
 color=mix(color,vec3(.223,.15,.074)*(.64+f*.78),div*.84);
 }
 color*=.84+.16*smoothstep(.047,.064,holeD);
 // 1-3 millimetre directionally combed turf fibres at putting distance.
 if(footprint<.012){
   vec2 blades=texture2D(tex,mat2(.67,.46,-.37,.78)*p).rg-.5;
   float fine=1.-smoothstep(.00028,.012,footprint);
   vec2 u=mat2(.86,-.51,.51,.86)*p;
   vec3 strands=texture2D(tex,u*vec2(1.61,.71)).rgb-.5;
   vec3 tips=texture2D(tex,p*vec2(2.02,1.13)).rgb-.5;
   float dry=smoothstep(.19,.35,strands.x+.21*tips.y);
   float tipsLight=tips.y*.08+strands.x*.17+blades.x*.14+blades.y*.09;
   color*=1.+fine*(tipsLight+.046*dry);
   color+=fine*(dry*.044*vec3(1.,.79,.33)-vec3(.012,.01,.009));

   if(g<0.&&d<5.3){
     vec2 fiberUV=mat2(.862,-.51,.51,.862)*p;
     vec2 shear=(texture2D(tex,fiberUV*.055).rb-.5)*.18;
     float tufts=texture2D(tex,(fiberUV+shear*.012)*vec2(1.50,.42)).r-.5;
     float tip=texture2D(tex,fiberUV*vec2(1.37,1.51)).r-.5;
     float chaff=texture2D(tex,fiberUV*vec2(1.41,.54)).b-.5;
     float bladeLight=tufts*.22+tip*.16+chaff*.19;
     color+=fine*(vec3(.43,.54,.19)*bladeLight+vec3(.047,.038,.027)*smoothstep(.19,.35,tufts));
   }
   n=normalize(n+vec3(blades.x,0.,blades.y)*.106*fine);
 }
 color*=1.-.086*exp(-abs(holeD-.056)*142.);
 if(holeD<.054)discard;
 float ballOc=distance(p,ballPos.xz);
 float contact=1.-.81*exp(-46.*ballOc)*smoothstep(.087,0.,ballPos.y-wp.y);
 if(ballOc<.1){
   vec2 rel=wp.xz-ballPos.xz+sun.xz*.031;
   float ballShade=1.-smoothstep(.69,1.17,length(vec2(dot(rel,normalize(sun.xz))/.038,dot(rel,normalize(sun.zx*vec2(1.,-1.)))/.021)));
   sh*=1.-.91*ballShade*smoothstep(.076,0.,ballPos.y-wp.y);
 }
 vec3 result=light(color,n,sh,ao);
 result*=ao*contact;
 if(abs(wp.y-stance.y)<.26){
 vec2 r=p-stance.xz;
 vec2 foot=mat2(cos(stance.w),-sin(stance.w),sin(stance.w),cos(stance.w))*r;
 float feet=length(vec2(.71*(foot.x+.739),abs(foot.y)-.216));
 result*=1.-.79*exp(-37.*feet*feet)-.131*exp(-2.13*dot(r,r));
 }
 result*=1.-.44*exp(-66.*pow(length(vec2(abs(p.x)-2.01,p.y+.5-(p.y>backTee*.5?backTee:0.))),2.));
 result+=pow(1.-abs(dot(normalize(cameraPosition-wp),n)),4.)*vec3(.056,.068,.031)*sh;
 if(spacing>0. && g<0.)result=contours(result,p-ballPos.xz,g);
 gl_FragColor=vec4(haze(result,wp),1.);
}`,
  grid,
)
function axis(a, b, step) {
  let v = []
  for (let x = a; x < b; x += step(x)) v.push(x)
  v.push(b)
  return v
}
function buildGrid(xs, zs, fn) {
  const n = xs.length,
    N = n * zs.length,
    g = new T.BufferGeometry(),
    v = new Float32Array(N * 3),
    ix = new Uint32Array((n - 1) * (zs.length - 1) * 6)
  let j = 0
  zs.forEach((z, k) =>
    xs.forEach((x, i) => {
      const a = n * k + i
      fn(v, a, x, z)
      if (i * k) {
        ix[j++] = a - 1 - n
        ix[j++] = a - 1
        ix[j++] = a
        ix[j++] = a - 1 - n
        ix[j++] = a
        ix[j++] = a - n
      }
    }),
  )
  g.setAttribute('position', new T.BufferAttribute(v, 3))
  g.setIndex(new T.BufferAttribute(ix, 1))
  g.computeVertexNormals()
  return g
}
// Share the continuous normal field across tile borders. Each tile has
// its own index buffer and bounds, so offscreen sections can be culled.
function sections(source, material, columns, rows, nx, nz, parent) {
  const terrain = material === groundShader
  if (terrain) waterBounds.length = 0
  const idx = source.index.array,
    xyz = source.attributes.position.array
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x0 = Math.floor(((columns - 1) * i) / nx),
        x1 = Math.floor(((columns - 1) * (i + 1)) / nx)
      const z0 = Math.floor(((rows - 1) * j) / nz),
        z1 = Math.floor(((rows - 1) * (j + 1)) / nz)
      const ids = new Uint32Array(6 * (x1 - x0) * (z1 - z0))
      const water = terrain ? new T.Box3() : null,
        box = new T.Box3(),
        point = new T.Vector3()
      for (let z = z0; z <= z1; z++) {
        const offset = 6 * (z * (columns - 1) + x0)
        if (z < z1) ids.set(idx.subarray(offset, offset + 6 * (x1 - x0)), 6 * (z - z0) * (x1 - x0))
        for (let x = x0; x <= x1; x++) {
          box.expandByPoint(point.fromArray(xyz, 3 * (z * columns + x)))
          if (water && point.y <= 0) water.expandByPoint(point)
        }
      }
      if (water && !water.isEmpty()) {
        // Include any intersected neighbouring cell, even on the widest
        // grid spacing (2.26 m) or when only a corner is submerged.
        water.min.y = water.max.y = 0
        water.expandByVector(new T.Vector3(2.4, 0.1, 2.4))
        waterBounds.push(water)
      }
      const g = new T.BufferGeometry()
      for (const [k, v] of Object.entries(source.attributes)) g.setAttribute(k, v)
      g.setIndex(new T.BufferAttribute(ids, 1))
      g.boundingBox = box
      g.boundingSphere = box.getBoundingSphere(new T.Sphere())
      const part = mesh(g, material, parent)
      if (material === hills) part.renderOrder = 2
    }
}
function terrain() {
  const X = axis(-165, 165, (x) =>
    abs(x) < 31 ? 0.26 : abs(x) < (hole.original ? 60 : 78) ? (hole.original ? 0.68 : 0.56) : 2.26,
  )
  const Z = axis(hole.original ? -262 : PIN - (hole.landmark === 'lodge' ? 441 : 111), 70, (z) =>
    z < PIN - 111 && hole.landmark === 'lodge'
      ? 5.5
      : abs(z - (hole.original ? -150 : PIN)) < 31
        ? 0.244
        : min(abs(z), abs(z - backZ)) < 12
          ? 0.256
          : z > (hole.original ? -207 : PIN - 49) && z < 31
            ? hole.original
              ? 0.62
              : 0.78
            : 2.25,
  )
  const m = new Float32Array(X.length * Z.length * 4)
  const g = buildGrid(X, Z, (v, i, x, z) => {
    v[i * 3] = x
    v[i * 3 + 1] = height(x, z)
    v[i * 3 + 2] = z
    m.set([green(x, z), tee(x, z), fair(x, z), sand(x, z)], 4 * i)
  })
  g.setAttribute('mask', new T.BufferAttribute(m, 4))
  sections(g, groundShader, X.length, Z.length, 6, Math.ceil((length + 180) / 54))
}
// Multi-scale relief with ridged spurs and altitude-dependent weathering.
const hills = shader(
  `
 varying vec3 wp,wn;
 attribute vec2 relief;varying vec2 elev;
 void main(){
 wp=position;wn=normal;elev=relief;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
 }`,
  `
 varying vec3 wp,wn;varying vec2 elev;
 void main(){
 if(mirror>.5&&wp.y<0.)discard;
 vec3 n=normalize(wn);
 float g=fb(wp.xz*.025+wp.yy*.064);
 float f=fb(wp.xz*.006+wp.yy*.021);
 float s=fb(wp.xz*.17);
 float tone=sat(dot(n,sun)*.81+.23+g*.5-.27);
 float cliff=smoothstep(.79,.26,n.y+.38*(g-.5));
 float rock=smoothstep(135.,244.,wp.y+(f-.5)*170.);
 vec3 forest=mix(vec3(.085,.162,.168),vec3(.279,.38,.27),f+.21*s)*(s*.55+.56);
 vec3 stone=mix(vec3(.158,.189,.225),vec3(.511,.448,.359),g);
 vec3 c=mix(forest,stone,max(rock,cliff*.58));
 c*=.82+.28*fb(vec2(wp.x+.4*wp.z,wp.y)*.28);

 float snow=smoothstep(143.,175.,wp.y+66.*(f-.5)+76.*(g-.5)+73.*(n.y-.63));
 snow*=smoothstep(.12,.72,n.y+.86*(g-.5));
 c=mix(c,vec3(1.14,1.15,1.17),snow);
 c*=mix(vec3(.49,.58,.72),vec3(1.18,1.13,1.08),tone);
 c*=.76+.27*smoothstep(.24,.56,fb(wp.xz*.004+8.));
 float mass=1.-exp(-length(cameraPosition-wp)*.00079);
 vec3 atm=mix(vec3(.568,.717,.865),vec3(.904,.906,.87),pow(max(0.,dot(sun,normalize(wp-cameraPosition))),4.));
 gl_FragColor=vec4(mix(c,atm,mass),1.);
 }`,
  {},
  { side: T.DoubleSide },
)
function mountains() {
  const n = 1190,
    layers = [
      [157, 707, 55, 37],
      [554, 1580, 115, 52],
      [1150, 3420, 325, 94],
    ]
  for (let [i, [near, far, h, div]] of layers.entries()) {
    const attrs = new Float32Array((n + 1) * (div + 1) * 2)
    let g = buildGrid(
      range(n + 1, (j) => (j * TAU) / n),
      range(div + 1, (j) => j / div),
      (v, k, a, r) => {
        let radius = mix(near + (i === 0 && !hole.original ? max(0, length * 0.5 - 72) : 0), far, r)
        const x = radius * sin(a),
          z = -radius * cos(a)
        const u = x / h + 17.34 * i + hole.seed * 1.37,
          b = z / h - 13.48 * i
        const spur = (t, j = 0) => 1 - abs(2 * noise(u * t + j, b * t) - 1)
        let ridge =
          i === 0
            ? 0.28 +
              0.46 * noise(u * 0.43, b * 0.43) +
              0.13 * noise(u * 1.8, b * 1.8) +
              0.054 * spur(3.6)
            : i === 1
              ? 0.19 +
                0.54 * noise(u * 0.42, b * 0.42) +
                0.18 * spur(0.83) +
                0.098 * spur(2.23) +
                0.045 * spur(7)
              : 0.48 * spur(0.51) +
                0.31 * spur(1.24, 9) +
                0.131 * spur(2.82, 4) +
                0.062 * spur(6) +
                0.035 * spur(18)
        let scarp =
          i === 0
            ? 0.54 + 0.39 * noise(0.5 * u, 0.5 * b)
            : 0.69 + 0.57 * noise(0.56 * u + 8, 0.55 * b)
        let y = h * (0.14 + ridge) * scarp * sin(r * PI) ** 1.35 - 9
        y += i === 0 ? hash(k, 6) * 2.3 : i === 1 ? hash(k, 4) * 2 : 0
        if (hole.landmark === 'lodge' && i < 2 && z < -length * 0.5 - 60) {
          // Carry the mountain skirt under the lawn to keep the vista open.
          const d = -z - length * 0.5
          const cut =
            Math.min(1, Math.max(0, (565 - d) / 135)) *
            Math.min(1, Math.max(0, (220 - abs(x)) / 102))
          y = mix(y, -8, cut)
        }
        v.set([x, y, z - (hole.original ? 86 : length * 0.5)], k * 3)
        attrs.set([y, scarp], k * 2)
      },
    )
    g.setAttribute('relief', new T.BufferAttribute(attrs, 2))
    sections(g, hills, n + 1, div + 1, 16, 2, scene)
  }
}
export function ambientMap() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = hole.original ? 1024 : Math.ceil((length + 132) * 4)
  const offset = hole.original ? 218 : length + 66
  U.aoBounds.value.set(offset, c.height / 4)
  const ctx = c.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, c.width, c.height)
  for (const { x, z, r } of flora) {
    let u = (x + 128) * 4,
      v = (z + offset) * 4
    let fill = ctx.createRadialGradient(u, v, 0.1, u, v, 7 * r)
    fill.addColorStop(0, 'rgba(0,0,0,.57)')
    fill.addColorStop(0.37, 'rgba(0,0,0,.24)')
    fill.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = fill
    ctx.fillRect(u - 7 * r, v - 7 * r, 14 * r, 14 * r)
  }
  const t = new T.CanvasTexture(c)
  t.flipY = false
  U.aoMap.value = t
}
export function land() {
  terrain()
  mountains()
  U.backTee.value = backZ
  U.hole.value.set(pin.x, pin.y, pin.z)
}
