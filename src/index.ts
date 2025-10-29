import { Vector3, Color3, Color4, Quaternion } from '@dcl/sdk/math'
import { engine, Entity, Transform, MeshRenderer, Material, InputAction, PointerEvents, PointerEventType } from '@dcl/sdk/ecs'
import { startRandomMoverLoop, startAppearanceRandomLoop } from './mover'
// import { startMoverLoop } from './mover'
// import { EntityNames } from '../assets/scene/entity-names'

export function main() {
  // Random loop across all custom ghosts (no repeats until all used)
  startRandomMoverLoop([
    { name: 'Ghost1.glb', start: Vector3.create(87.61, 6, 80.55), end: Vector3.create(87, 2, 95), moveSeconds: 2 },
    { name: 'Ghost2.glb', start: Vector3.create(56.98, 3.5, 88), end: Vector3.create(94, 3.5, 88), moveSeconds: 3 },
    { name: 'Ghost3.glb', start: Vector3.create(72, 2.5, 81.97), end: Vector3.create(72, 2.5, 93.5), moveSeconds: 3 },
    { name: 'Ghost4.glb', start: Vector3.create(68.5, 1.65, 93.85), end: Vector3.create(62.5, 1.65, 83.5), moveSeconds: 2 },
    { name: 'Ghost5.glb', start: Vector3.create(88, 2, 80.56), end: Vector3.create(88, 2, 95), moveSeconds: 2 },
    { name: 'Ghost6.glb', start: Vector3.create(94.5, 6, 87), end: Vector3.create(56.95, 2.56, 87), moveSeconds: 3 },
    { name: 'Ghost7.glb', start: Vector3.create(79.26, 6, 95.14), end: Vector3.create(78, 2, 81.5), moveSeconds: 2 },
    { name: 'Ghost8.glb', start: Vector3.create(84, 2, 95.56), end: Vector3.create(84, 2, 81.32), moveSeconds: 2 }
  ], { periodSeconds: 30, moveSeconds: 3 })

  // Ghostlogo.glb appearance loop: every 5 minutes show for 5s at a random placement
  startAppearanceRandomLoop(
    'Ghostlogo.glb',
    [
      { position: Vector3.create(85.06, 4.64, 94.67), rotationEuler: Vector3.create(0, 180, 0), scale: Vector3.create(2, 2, 2) },
      { position: Vector3.create(69.44, 4.64, 92.9), rotationEuler: Vector3.create(0, 180, 0), scale: Vector3.create(2, 2, 2) },
      { position: Vector3.create(58.1, 4.64, 87.37), rotationEuler: Vector3.create(0, 90, 0), scale: Vector3.create(2, 2, 2) },
      { position: Vector3.create(71, 4.64, 83.37), rotationEuler: Vector3.create(0, 0, 0), scale: Vector3.create(2, 2, 2) },
      { position: Vector3.create(86.67, 4.64, 81.53), rotationEuler: Vector3.create(0, 0, 0), scale: Vector3.create(2, 2, 2) }
    ],
    { periodSeconds: 5, visibleSeconds: 5, glbSrcEndsWith: 'Ghostlogo.glb' }
  )

}
