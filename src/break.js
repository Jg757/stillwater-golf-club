// Sample the same surface as the rolling ball once per lie. The terrain
// material draws the grid, so golf equipment and the golfer occlude it.
import { T } from './render.js'
import { slope, clamp, distance } from './course.js'
const size = 32
const cells = new Uint8Array(size * size * 4)
const flow = new T.DataTexture(cells, size, size)
flow.needsUpdate = true
export const grid = { flow: { value: flow }, spacing: { value: 0 } }
let origin
export function readGreen(p) {
  const step = p ? clamp(distance(p) / 8, 0.32, 1.1) : 0
  grid.spacing.value = step
  if (!p || p === origin) return
  origin = p
  for (let i = 0; i < size; i++)
    for (let j = 0; j < size; j++) {
      const [dx, dz] = slope(p.x + step * (i - 15.5), p.z + step * (j - 15.5))
      const k = (j * size + i) * 4
      cells[k] = clamp(Math.round(128 - dx * 1400), 0, 255)
      cells[k + 1] = clamp(Math.round(128 - dz * 1400), 0, 255)
      cells[k + 3] = 255
    }
  flow.needsUpdate = true
}
export const greenFragment = `
uniform sampler2D flow;
uniform float spacing;
vec3 contours(vec3 rgb,vec2 rel,float edge){
  vec2 q=rel/spacing;
  vec2 cell=floor(q);
  vec2 grad=(texture2D(flow,(cell+16.5)/32.).rg*255.-128.)/1400.;
  float grade=length(grad);
  float mask=(1.-smoothstep(11.,15.5,length(q)))*(1.-smoothstep(-.45,.0,edge));
  vec2 gap=abs(fract(q)-.5);
  vec2 pixel=max(fwidth(q),vec2(.00001));
  vec2 lines=(.5-gap)/pixel;
  float lattice=1.-smoothstep(.12,.94,min(lines.x,lines.y));
  rgb=mix(rgb,vec3(.93,1.,.87),lattice*.53*mask);
  // Project the downhill direction through the local slope and camera.
  // Size the chevron in pixels so arrows are legible on the far slope.
  vec2 dx=dFdx(q),dy=dFdy(q);
  mat2 jac=mat2(dy.y,-dx.y,-dy.x,dx.x)/max(abs(dx.x*dy.y-dx.y*dy.x),.00000001);
  jac*=sign(dx.x*dy.y-dx.y*dy.x);
  vec2 dir=jac*grad;
  float cycle=fract(time*(.38+min(1.35,grade*36.)));
  vec2 heading=dir/max(.00001,length(dir));
  vec2 local=jac*(fract(q)-.5-.57*(cycle-.5)*grad/max(grade,.0001));
  vec2 xy=vec2(dot(local,heading),dot(local,vec2(-heading.y,heading.x)));
  float s=clamp(.13/max(pixel.x,pixel.y),1.65,7.5);
  float line=max(abs(xy.x+abs(xy.y)-s*.5),abs(xy.y)-s*.84);
  float alpha=mask*smoothstep(.0006,.002,grade)*(.35+.65*sin(cycle*3.14159))*(1.-smoothstep(.07,.2,max(pixel.x,pixel.y)));
  rgb=mix(rgb,vec3(.15,.29,.15),alpha*(1.-smoothstep(1.8,3.,line))*.7);
  return mix(rgb,vec3(1.,.94,.66),alpha*(1.-smoothstep(.76,2.1,line)));
}
`
