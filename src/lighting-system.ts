import { Vector3, Color3, Color4, Quaternion, Scalar } from '@dcl/sdk/math'
import { engine, Entity, Transform, MeshRenderer, Material, LightSource, GltfContainer } from '@dcl/sdk/ecs'

// Global registries to control scene-wide lighting effects (blackouts, strobes)
const registeredLights: Entity[] = []
const registeredTiles: Entity[] = []
const baseLightIntensity = new Map<Entity, number>()
const baseTileEmissive = new Map<Entity, number>()

function registerLight(entity: Entity, baseIntensity: number) {
  if (!baseLightIntensity.has(entity)) {
    registeredLights.push(entity)
    baseLightIntensity.set(entity, baseIntensity)
  }
}

function registerTile(entity: Entity, baseEmissive: number) {
  if (!baseTileEmissive.has(entity)) {
    registeredTiles.push(entity)
    baseTileEmissive.set(entity, baseEmissive)
  }
}

export function createMovingHeadLightSystem() {
  // Spooky color palette for the nightclub
  const spookyColors = [
    Color3.fromHexString('#FF0000'), // Blood Red
    Color3.fromHexString('#8B0000'), // Dark Red
    Color3.fromHexString('#FF4500'), // Orange Red
    Color3.fromHexString('#800080'), // Purple
    Color3.fromHexString('#483D8B'), // Dark Slate Blue
    Color3.fromHexString('#8B4513'), // Saddle Brown (amber-like)
  ]

  // Position the lights along the existing stone wall truss
  // Assuming the truss runs across the ceiling, we'll place lights at intervals
  const lightPositions = [
    Vector3.create(2, 8, 2),   // Near entrance
    Vector3.create(4, 8, 2),   // Center left
    Vector3.create(6, 8, 2),   // Center right
    Vector3.create(8, 8, 2),   // Near stage/back
    Vector3.create(10, 8, 2),  // Far side
  ]

  const movingLights: Entity[] = []

  // Create moving head light fixtures
  lightPositions.forEach((position, index) => {
    const lightEntity = engine.addEntity()

    // Add the light fixture model (using available light assets)
    GltfContainer.create(lightEntity, {
      src: 'assets/asset-packs/light_decor_7/Light_Decor7.glb'
    })

    // Position the light fixture
    Transform.create(lightEntity, {
      position: position,
      rotation: Quaternion.fromEulerDegrees(0, 0, 0),
      scale: Vector3.create(1, 1, 1)
    })

    // Create the actual spotlight component using SDK7 LightSource
    const created = LightSource.create(lightEntity, {
      color: spookyColors[index % spookyColors.length],
      intensity: 5,
      range: 15,
      active: true,
      type: LightSource.Type.Spot({
        innerAngle: 15,  // Narrow beam for dramatic effect
        outerAngle: 45   // Wider falloff
      })
    })

    // Register for global effects control
    registerLight(lightEntity, 5)

    movingLights.push(lightEntity)
  })

  let time = 0
  let colorIndex = 0

  // Animation loop for the moving lights
  engine.addSystem((dt: number) => {
    time += dt

    // Cycle through spooky colors every 3 seconds
    if (Math.floor(time) % 3 === 0) {
      colorIndex = (colorIndex + 1) % spookyColors.length
    }

    // Animate each moving light
    movingLights.forEach((lightEntity, index) => {
      const transform = Transform.getMutable(lightEntity)

      if (transform) {
        // Create swaying motion for the light heads
        const swayAmount = 30 // degrees of rotation
        const swaySpeed = 0.5 + (index * 0.2) // Different speeds for each light

        // Rotate around Y-axis (left-right sweep)
        const yRotation = Math.sin(time * swaySpeed) * swayAmount
        transform.rotation = Quaternion.fromEulerDegrees(0, yRotation, 0)

        // Create up-down tilt motion
        const tiltAmount = 20
        const tiltSpeed = 0.3 + (index * 0.1)
        const xRotation = Math.sin(time * tiltSpeed) * tiltAmount
        transform.rotation = Quaternion.multiply(
          transform.rotation,
          Quaternion.fromEulerDegrees(xRotation, 0, 0)
        )
      }
    })
  })

  console.log('🎃 Spooky Moving Head Lighting System Activated!')
  console.log(`Created ${movingLights.length} moving lights along the stone truss`)
}

// Spooky floor colors that pulse and change
const floorColors = [
  Color3.fromHexString('#FF0000'), // Blood Red
  Color3.fromHexString('#8B0000'), // Dark Red
  Color3.fromHexString('#FF4500'), // Orange Red
  Color3.fromHexString('#800080'), // Purple
  Color3.fromHexString('#4B0082'), // Indigo
  Color3.fromHexString('#8B4513'), // Saddle Brown (amber-like)
]

export function createDanceFloor() {
  console.log('🎵 Creating spooky dance floor...')

  const danceFloorSize = 8 // 8x8 grid
  const tileSize = 2 // 2x2 meter tiles
  const danceFloorEntities: Entity[] = []

  // Create the dance floor grid
  for (let x = 0; x < danceFloorSize; x += tileSize) {
    for (let z = 0; z < danceFloorSize; z += tileSize) {
      const tileEntity = engine.addEntity()

      // Position tiles in a grid pattern
      const position = Vector3.create(x, 0, z)

      // Create a simple glowing plane for each tile
      MeshRenderer.setPlane(tileEntity)

      // Add emissive material for the glow effect
      Material.setPbrMaterial(tileEntity, {
        emissiveColor: Color3.fromHexString('#8B0000'), // Start with dark red
        emissiveIntensity: 0.5
      })

      Transform.create(tileEntity, {
        position: position,
        scale: Vector3.create(tileSize, tileSize, tileSize)
      })

      danceFloorEntities.push(tileEntity)

      // Register tile for global blackout/strobe control
      registerTile(tileEntity, 0.5)
    }
  }

  console.log(`🎵 Created ${danceFloorEntities.length} dance floor tiles`)
  return danceFloorEntities
}

export function animateDanceFloor(danceFloorTiles: Entity[]) {
  let time = 0
  let patternPhase = 0

  engine.addSystem((dt: number) => {
    time += dt

    // Change pattern every 4 seconds
    if (Math.floor(time) % 4 === 0) {
      patternPhase = (patternPhase + 1) % 4
    }

    danceFloorTiles.forEach((tileEntity, index) => {
      const material = Material.getMutableOrNull(tileEntity)
      if (!material) return

      // Calculate tile position in grid
      const tilesPerRow = 4 // 8x8 grid with 2x2 tiles = 4 tiles per row
      const row = Math.floor(index / tilesPerRow)
      const col = index % tilesPerRow

      let intensity = 0.5
      let colorIndex = 0

      // Different animation patterns based on patternPhase
      switch (patternPhase) {
        case 0: // Pulsing waves
          const wave = Math.sin(time * 2 + (row + col) * 0.5) * 0.5 + 0.5
          intensity = wave
          colorIndex = Math.floor(time * 2) % floorColors.length
          break

        case 1: // Spiral pattern
          const distanceFromCenter = Math.sqrt((row - 2) ** 2 + (col - 2) ** 2)
          const spiral = Math.sin(time * 3 - distanceFromCenter) * 0.5 + 0.5
          intensity = spiral
          colorIndex = Math.floor(distanceFromCenter) % floorColors.length
          break

        case 2: // Random flickering
          if (Math.random() > 0.7) {
            intensity = Math.random() * 0.8 + 0.2
          } else {
            intensity = 0.2
          }
          colorIndex = Math.floor(Math.random() * floorColors.length)
          break

        case 3: // Breathing effect
          const breathe = Math.sin(time * 1.5) * 0.4 + 0.6
          intensity = breathe
          colorIndex = (row + col + Math.floor(time)) % floorColors.length
          break
      }

      // Apply the color and intensity
      const color = floorColors[colorIndex]
      if (material?.material?.$case === 'pbr') {
        material.material.pbr.emissiveColor = Color3.create(color.r, color.g, color.b)
        material.material.pbr.emissiveIntensity = intensity
      }
    })
  })

  console.log('🎵 Dance floor animation system activated!')
}

export function createAmbientFloorLighting() {
  // Additional floor lighting for atmosphere
  const floorLightPositions = [
    Vector3.create(4, 0.1, 4),
    Vector3.create(8, 0.1, 4),
    Vector3.create(12, 0.1, 4),
  ]

  floorLightPositions.forEach((position) => {
    const floorLight = engine.addEntity()

    LightSource.create(floorLight, {
      color: Color3.fromHexString('#8B0000'), // Dark red for spooky floor lighting
      intensity: 2,
      range: 8,
      active: true,
      type: LightSource.Type.Spot({
        innerAngle: 60,
        outerAngle: 120
      })
    })

    Transform.create(floorLight, {
      position: position,
      rotation: Quaternion.fromEulerDegrees(-90, 0, 0) // Point downward
    })

    // Register ambient floor lights for global effects
    registerLight(floorLight, 2)
  })
}

// Lightning strobe + blackout system (always running)
let lightningStarted = false
type StormState = 'idle' | 'fade' | 'strobeOn' | 'strobeOff' | 'restore'

export function startLightningStrobe() {
  if (lightningStarted) return
  lightningStarted = true

  let state: StormState = 'idle'
  let timer = 15 // ~15 seconds
  let flashesRemaining = 0

  const fadeDuration = 0.35
  const restoreDuration = 0.6
  const flashDuration = 0.08
  const betweenFlash = 0.12

  engine.addSystem((dt: number) => {
    timer -= dt

    switch (state) {
      case 'idle': {
        if (timer <= 0) {
          state = 'fade'
          timer = fadeDuration
        }
        break
      }
      case 'fade': {
        const progress = 1 - Math.max(0, timer) / fadeDuration // 0 -> 1
        // Dim lights towards 0 based on base intensity
        for (const e of registeredLights) {
          const base = baseLightIntensity.get(e) ?? 1
          const light = LightSource.getMutableOrNull(e)
          if (light) {
            light.intensity = Math.max(0, base * (1 - progress))
          }
        }
        // Dim tiles emissive
        for (const e of registeredTiles) {
          const base = baseTileEmissive.get(e) ?? 0.5
          const mat = Material.getMutableOrNull(e)
          if (mat?.material?.$case === 'pbr') {
            mat.material.pbr.emissiveIntensity = Math.max(0, base * (1 - progress))
          }
        }
        if (timer <= 0) {
          state = 'strobeOn'
          timer = flashDuration
          flashesRemaining = 2
          // Prep strobe: set lights to white before first flash
          for (const e of registeredLights) {
            const light = LightSource.getMutableOrNull(e)
            if (light) {
              light.color = Color3.White()
            }
          }
        }
        break
      }
      case 'strobeOn': {
        // Full blast
        for (const e of registeredLights) {
          const base = baseLightIntensity.get(e) ?? 1
          const light = LightSource.getMutableOrNull(e)
          if (light) {
            light.intensity = Math.min(base * 6, 24)
            light.color = Color3.White()
          }
        }
        for (const e of registeredTiles) {
          const mat = Material.getMutableOrNull(e)
          if (mat?.material?.$case === 'pbr') {
            mat.material.pbr.emissiveIntensity = 1
            mat.material.pbr.emissiveColor = Color3.White()
          }
        }
        if (timer <= 0) {
          state = 'strobeOff'
          timer = betweenFlash
        }
        break
      }
      case 'strobeOff': {
        // Back to black
        for (const e of registeredLights) {
          const light = LightSource.getMutableOrNull(e)
          if (light) light.intensity = 0
        }
        for (const e of registeredTiles) {
          const mat = Material.getMutableOrNull(e)
          if (mat?.material?.$case === 'pbr') {
            mat.material.pbr.emissiveIntensity = 0
          }
        }
        if (timer <= 0) {
          flashesRemaining--
          if (flashesRemaining > 0) {
            state = 'strobeOn'
            timer = flashDuration
          } else {
            state = 'restore'
            timer = restoreDuration
          }
        }
        break
      }
      case 'restore': {
        const progress = 1 - Math.max(0, timer) / restoreDuration // 0 -> 1
        for (const e of registeredLights) {
          const base = baseLightIntensity.get(e) ?? 1
          const light = LightSource.getMutableOrNull(e)
          if (light) {
            light.intensity = base * progress
          }
        }
        for (const e of registeredTiles) {
          const base = baseTileEmissive.get(e) ?? 0.5
          const mat = Material.getMutableOrNull(e)
          if (mat?.material?.$case === 'pbr') {
            // Restore emissive color to spooky red hues gradually
            mat.material.pbr.emissiveIntensity = base * progress
          }
        }
        if (timer <= 0) {
          state = 'idle'
          timer = 15 // ~15 seconds
        }
        break
      }
    }
  })
}

function randomRange(min: number, max: number) {
  return Math.random() * (max - min) + min
}
