import { engine, Entity, Transform, GltfContainer } from '@dcl/sdk/ecs'
import { Vector3, Quaternion } from '@dcl/sdk/math'

type LoopState = 'waiting' | 'moving'

type MoverData = {
  entity: Entity | null
  start: Vector3
  end: Vector3
  periodSeconds: number
  moveSeconds: number
  timer: number
  state: LoopState
}

/**
 * Starts a perpetual loop that moves an existing entity from start to end over `moveSeconds`,
 * then instantly resets to start and waits the remaining time so the full cycle is `periodSeconds`.
 * The loop runs forever while the scene is active.
 */
export function startMoverLoop(
  uniqueEntityName: string | string[] | Entity,
  start: Vector3,
  end: Vector3,
  options?: { periodSeconds?: number; moveSeconds?: number; startImmediately?: boolean; glbSrcEndsWith?: string }
) {
  const periodSeconds = options?.periodSeconds ?? 60
  const moveSeconds = options?.moveSeconds ?? 3
  const startImmediately = options?.startImmediately ?? false
  const glbSrcEndsWith = options?.glbSrcEndsWith

  function resolveEntity(): Entity | null {
    // Entity is a number at runtime
    if (typeof uniqueEntityName === 'number') {
      return uniqueEntityName
    }
    if (typeof uniqueEntityName === 'string') {
      const direct = engine.getEntityOrNullByName(uniqueEntityName)
      if (direct) return direct
      // Try common case variants
      const variants = [uniqueEntityName.toLowerCase(), uniqueEntityName.toUpperCase(),
        uniqueEntityName[0].toUpperCase() + uniqueEntityName.slice(1).toLowerCase()]
      for (const v of variants) {
        const e = engine.getEntityOrNullByName(v)
        if (e) return e
      }
      // Fallback: locate by GLB src suffix if provided
      if (glbSrcEndsWith) {
        for (const [e] of engine.getEntitiesWith(GltfContainer)) {
          const gc = GltfContainer.getOrNull(e)
          if (gc && gc.src && gc.src.endsWith(glbSrcEndsWith)) return e
        }
      }
      return null
    }
    // Array of candidate names
    if (Array.isArray(uniqueEntityName)) {
      for (const n of uniqueEntityName) {
        const e = engine.getEntityOrNullByName(n)
        if (e) return e
      }
      if (glbSrcEndsWith) {
        for (const [e] of engine.getEntitiesWith(GltfContainer)) {
          const gc = GltfContainer.getOrNull(e)
          if (gc && gc.src && gc.src.endsWith(glbSrcEndsWith)) return e
        }
      }
      return null
    }
    return null
  }

  function idsToString(id: string | string[] | Entity): string {
    if (typeof id === 'string') return id
    if (Array.isArray(id)) return id.join(', ')
    return String(id)
  }

  const entity = resolveEntity()
  if (!entity) {
    console.log(`[mover] entity not found yet: ${idsToString(uniqueEntityName)}`)
    // Keep a system to try resolving later
  }

  // Ensure transform exists and set only position (preserve rotation/scale)
  if (entity) {
    const tr = Transform.getMutableOrNull(entity)
    if (tr) {
      tr.position = Vector3.create(start.x, start.y, start.z)
    } else {
      Transform.create(entity, { position: Vector3.create(start.x, start.y, start.z) })
    }
    console.log(`[mover] attached: ${idsToString(uniqueEntityName)} start=${start.x},${start.y},${start.z}`)
  }

  const data: MoverData = {
    entity,
    start: Vector3.create(start.x, start.y, start.z),
    end: Vector3.create(end.x, end.y, end.z),
    periodSeconds,
    moveSeconds,
    timer: startImmediately ? moveSeconds : periodSeconds,
    state: startImmediately ? 'moving' : 'waiting'
  }

  engine.addSystem((dt: number) => {
    // Handle edge cases gracefully
    if (data.moveSeconds <= 0 || data.periodSeconds <= 0) return
    if (data.moveSeconds > data.periodSeconds) return

    // Lazy resolve if initially not found
    if (!data.entity) {
      const newly = resolveEntity()
      if (newly) {
        data.entity = newly
        const trNew = Transform.getMutableOrNull(newly)
        if (trNew) {
          trNew.position = Vector3.create(data.start.x, data.start.y, data.start.z)
        } else {
          Transform.create(newly, { position: Vector3.create(data.start.x, data.start.y, data.start.z) })
        }
        console.log(`[mover] resolved and attached at ${data.start.x},${data.start.y},${data.start.z}`)
      } else {
        return
      }
    }

    switch (data.state) {
      case 'waiting': {
        data.timer -= dt
        if (data.timer <= data.moveSeconds) {
          // switch to moving phase; timer now counts the move window
          // move start
          data.state = 'moving'
        }
        break
      }
      case 'moving': {
        // progress within the 3s move window, from 0 to 1
        const timeIntoMove = Math.max(0, data.moveSeconds - Math.max(0, data.timer))
        const t = Math.min(1, timeIntoMove / data.moveSeconds)

        const transform = Transform.getMutableOrNull(data.entity)
        if (transform) {
          transform.position = Vector3.lerp(data.start, data.end, t)
        }

        data.timer -= dt

        if (data.timer <= 0) {
          // Cycle complete: reset position instantly and restart timer
          const tr = Transform.getMutableOrNull(data.entity)
          if (tr) tr.position = Vector3.create(data.start.x, data.start.y, data.start.z)
          // move end; reset to start
          data.timer = data.periodSeconds
          data.state = 'waiting'
        }
        break
      }
    }
  })
}

type RandomPath = {
  name: string
  start: Vector3
  end: Vector3
  moveSeconds?: number
}

type RandomMoverState = {
  paths: RandomPath[]
  entities: Array<Entity | null>
  periodSeconds: number
  defaultMoveSeconds: number
  timer: number
  activeIndex: number
  activeMoveSeconds: number
  moveWindowStart: number
  pendingIndices: number[]
}

/**
 * Starts a perpetual loop that, every cycle, randomly picks one path and moves only that entity
 * from start to end over `moveSeconds`. At the end of the window it resets that entity to start,
 * waits the remaining time so the whole period is `periodSeconds`, and repeats forever.
 */
export function startRandomMoverLoop(
  paths: RandomPath[],
  options?: { periodSeconds?: number; moveSeconds?: number }
) {
  if (!paths || paths.length === 0) return

  const periodSeconds = options?.periodSeconds ?? 60
  const defaultMoveSeconds = options?.moveSeconds ?? 3
  if (defaultMoveSeconds <= 0 || periodSeconds <= 0) return

  const entities: Array<Entity | null> = paths.map((p) => engine.getEntityOrNullByName(p.name))

  // Initialize all found entities at their start positions (position-only, preserve rotation/scale)
  for (let i = 0; i < paths.length; i++) {
    const ent = entities[i]
    if (ent) {
      const s = paths[i].start
      const tr = Transform.getMutableOrNull(ent)
      if (tr) {
        tr.position = Vector3.create(s.x, s.y, s.z)
      } else {
        Transform.create(ent, { position: Vector3.create(s.x, s.y, s.z) })
      }
    }
  }

  const data: RandomMoverState = {
    paths,
    entities,
    periodSeconds,
    defaultMoveSeconds,
    timer: periodSeconds,
    activeIndex: -1,
    activeMoveSeconds: defaultMoveSeconds,
    moveWindowStart: periodSeconds - defaultMoveSeconds,
    pendingIndices: []
  }

  function refillPending() {
    data.pendingIndices = []
    for (let i = 0; i < data.paths.length; i++) {
      // Prefer entities that exist, but include all so the selection remains fair
      data.pendingIndices.push(i)
    }
  }

  function chooseNextForCycle() {
    if (data.pendingIndices.length === 0) refillPending()
    const idx = Math.floor(Math.random() * data.pendingIndices.length)
    const chosen = data.pendingIndices[idx]
    data.pendingIndices.splice(idx, 1)

    data.activeIndex = chosen
    const chosenMove = data.paths[chosen].moveSeconds ?? data.defaultMoveSeconds
    // Cap to period to avoid invalid config
    data.activeMoveSeconds = Math.min(chosenMove, data.periodSeconds)
    data.moveWindowStart = data.periodSeconds - data.activeMoveSeconds

    const ent = data.entities[chosen]
    const s = data.paths[chosen].start
    if (ent) {
      const tr = Transform.getMutableOrNull(ent)
      if (tr) {
        tr.position = Vector3.create(s.x, s.y, s.z)
      } else {
        Transform.create(ent, { position: Vector3.create(s.x, s.y, s.z) })
      }
    }
  }

  // Start first cycle
  chooseNextForCycle()

  engine.addSystem((dt: number) => {
    // Lazily resolve entities that may not exist at startup; snap them to start when first found
    for (let i = 0; i < data.entities.length; i++) {
      if (!data.entities[i]) {
        const ent = engine.getEntityOrNullByName(data.paths[i].name)
        if (ent) {
          data.entities[i] = ent
          const s = data.paths[i].start
          const tr = Transform.getMutableOrNull(ent)
          if (tr) {
            tr.position = Vector3.create(s.x, s.y, s.z)
          } else {
            Transform.create(ent, { position: Vector3.create(s.x, s.y, s.z) })
          }
        }
      }
    }

    data.timer -= dt
    const elapsed = data.periodSeconds - data.timer // seconds into current minute

    // Move window
    if (data.activeIndex >= 0 && elapsed >= data.moveWindowStart && elapsed <= data.periodSeconds) {
      const ent = data.entities[data.activeIndex]
      if (ent) {
        const p = data.paths[data.activeIndex]
        const tr = Transform.getMutableOrNull(ent)
        if (tr) {
          const t = Math.min(1, (elapsed - data.moveWindowStart) / data.activeMoveSeconds)
          tr.position = Vector3.lerp(p.start, p.end, t)
        }
      }
    }

    // End-of-move reset
    if (data.activeIndex >= 0 && elapsed > data.moveWindowStart + data.activeMoveSeconds) {
      const ent = data.entities[data.activeIndex]
      const s = data.paths[data.activeIndex].start
      if (ent) {
        const tr = Transform.getMutableOrNull(ent)
        if (tr) tr.position = Vector3.create(s.x, s.y, s.z)
      }
      // ensure we don't reset multiple times; keep activeIndex until cycle end
    }

    // End of cycle: pick next and reset timer
    if (data.timer <= 0) {
      data.timer = data.periodSeconds
      chooseNextForCycle()
    }
  })
}


type Placement = {
  position: Vector3
  rotationEuler: Vector3
  scale: Vector3
}

type AppearanceLoopState = {
  entity: Entity | null
  resolve: () => Entity | null
  placements: Placement[]
  periodSeconds: number
  visibleSeconds: number
  elapsed: number
  pendingIndices: number[]
  currentIndex: number
}

/**
 * Shows an entity briefly every cycle at a random placement (no repeats until all used), then hides it.
 * - periodSeconds: total cycle length (e.g., 300 for 5 minutes)
 * - visibleSeconds: time the entity is visible each cycle (e.g., 5 seconds)
 */
export function startAppearanceRandomLoop(
  uniqueEntityName: string | string[] | Entity,
  placements: Placement[],
  options?: { periodSeconds?: number; visibleSeconds?: number; glbSrcEndsWith?: string }
) {
  if (!placements || placements.length === 0) return

  const periodSeconds = options?.periodSeconds ?? 300
  const visibleSeconds = options?.visibleSeconds ?? 5
  const glbSrcEndsWith = options?.glbSrcEndsWith

  function resolveEntity(): Entity | null {
    if (typeof uniqueEntityName === 'number') return uniqueEntityName
    const candidates = Array.isArray(uniqueEntityName)
      ? uniqueEntityName
      : [uniqueEntityName]
    for (const n of candidates) {
      const e = engine.getEntityOrNullByName(n)
      if (e) return e
    }
    if (glbSrcEndsWith) {
      for (const [e] of engine.getEntitiesWith(GltfContainer)) {
        const gc = GltfContainer.getOrNull(e)
        if (gc?.src && gc.src.endsWith(glbSrcEndsWith)) return e
      }
    }
    return null
  }

  const state: AppearanceLoopState = {
    entity: null,
    resolve: resolveEntity,
    placements,
    periodSeconds,
    visibleSeconds,
    elapsed: 0,
    pendingIndices: [],
    currentIndex: -1
  }

  function refillPending() {
    state.pendingIndices = []
    for (let i = 0; i < state.placements.length; i++) state.pendingIndices.push(i)
  }

  function choosePlacementIndex(): number {
    if (state.pendingIndices.length === 0) refillPending()
    const idx = Math.floor(Math.random() * state.pendingIndices.length)
    const chosen = state.pendingIndices[idx]
    state.pendingIndices.splice(idx, 1)
    return chosen
  }

  function applyPlacement(e: Entity, p: Placement) {
    const tr = Transform.getMutableOrNull(e)
    if (tr) {
      tr.position = Vector3.create(p.position.x, p.position.y, p.position.z)
      tr.rotation = Quaternion.fromEulerDegrees(p.rotationEuler.x, p.rotationEuler.y, p.rotationEuler.z)
      tr.scale = Vector3.create(p.scale.x, p.scale.y, p.scale.z)
    } else {
      Transform.create(e, {
        position: Vector3.create(p.position.x, p.position.y, p.position.z),
        rotation: Quaternion.fromEulerDegrees(p.rotationEuler.x, p.rotationEuler.y, p.rotationEuler.z),
        scale: Vector3.create(p.scale.x, p.scale.y, p.scale.z)
      })
    }
  }

  function hideEntity(e: Entity) {
    const tr = Transform.getMutableOrNull(e)
    if (tr) {
      tr.scale = Vector3.create(0, 0, 0)
    } else {
      Transform.create(e, { position: Vector3.create(0, 0, 0), scale: Vector3.create(0, 0, 0) })
    }
  }

  engine.addSystem((dt: number) => {
    // Resolve if needed
    if (!state.entity) {
      const e = state.resolve()
      if (e) state.entity = e
      else return
    }

    state.elapsed += dt
    // At cycle start, choose placement and show
    if (state.elapsed <= state.visibleSeconds) {
      if (state.currentIndex < 0) {
        state.currentIndex = choosePlacementIndex()
        const p = state.placements[state.currentIndex]
        applyPlacement(state.entity, p)
      }
    } else {
      // Hide after visible window
      hideEntity(state.entity)
    }

    // End of cycle: reset
    if (state.elapsed >= state.periodSeconds) {
      state.elapsed = 0
      state.currentIndex = -1
    }
  })
}


