// Keep the golfer, lights, camera, props and all shared shaders. Recycle
// only terrain and plant geometry when the player moves to another tee.
import { scene, staticWorld, U, invalidate } from './render.js'
import { chooseHole } from './course.js'
import { placeCourse } from './camera.js'
import { land, ambientMap } from './terrain.js'
import { grove } from './grove.js'
import { shoreLife, resetGrass } from './groundcover.js'
import { landmarks } from './landmarks.js'

let generated = []
const contents = () => [...staticWorld.children, ...scene.children]
export function buildHole(no, set) {
  resetGrass()
  const geometry = new Set()
  for (const part of generated) {
    part.removeFromParent()
    part.traverse((child) => {
      if (child.geometry) geometry.add(child.geometry)
      if (child.isInstancedMesh) child.dispose()
    })
  }
  for (const g of geometry) g.dispose()
  U.aoMap.value?.dispose()
  const permanent = new Set(contents())
  chooseHole(no, set)
  placeCourse()
  land()
  grove()
  ambientMap()
  shoreLife()
  landmarks()
  generated = contents().filter((part) => !permanent.has(part))
  invalidate()
}
