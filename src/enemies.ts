import { engine, Entity, Transform, MeshRenderer, Material, MaterialTransparencyMode } from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4, Color3 } from '@dcl/sdk/math'

// Small enemies: red virus Bug and flying pop-up Ad. No lights. Both face +z.

type Kind = 'box' | 'sph'
const C4 = Color4.create
const C3 = Color3.create
const V = Vector3.create
const Q = Quaternion.fromEulerDegrees
const ONE = V(1, 1, 1)

type Mat = { c: Color4; g?: Color3; gi: number }

function setMat(e: Entity, m: Mat, metal = 0.1, rough = 0.6) {
  Material.setPbrMaterial(e, {
    albedoColor: m.c,
    emissiveColor: m.g,
    emissiveIntensity: m.gi,
    metallic: metal,
    roughness: rough,
    transparencyMode: m.c.a < 1 ? MaterialTransparencyMode.MTM_ALPHA_BLEND : MaterialTransparencyMode.MTM_OPAQUE
  })
}

function mk(kind: Kind, parent: Entity, pos: Vector3, scale: Vector3, m: Mat, rot?: Quaternion): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: pos, scale, rotation: rot ?? Quaternion.Identity(), parent })
  if (kind === 'box') MeshRenderer.setBox(e)
  else MeshRenderer.setSphere(e)
  setMat(e, m)
  return e
}

function node(parent: Entity | undefined, pos: Vector3, rot?: Quaternion): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: pos, scale: ONE, rotation: rot ?? Quaternion.Identity(), parent })
  return e
}

// ---------------------------------------------------------------- state
type EState = {
  kind: 'bug' | 'ad'
  all: Entity[]
  inner: Entity // body node that bobs or wobbles
  legs: { piv: Entity; baseYaw: number; phase: number }[]
  flashTargets: { e: Entity; base: Mat }[]
  t: number
  gait: number
  flashT: number // seconds left, 0 idle
  popT: number // seconds left of scale pop
  baseY: number
}

const states = new Map<Entity, EState>()
const FLASH_DUR = 0.12
const POP_DUR = 0.18

// builder that records every entity it makes
function tracker(list: Entity[]) {
  return {
    mk: (kind: Kind, parent: Entity, pos: Vector3, scale: Vector3, m: Mat, rot?: Quaternion) => {
      const e = mk(kind, parent, pos, scale, m, rot)
      list.push(e)
      return e
    },
    node: (parent: Entity | undefined, pos: Vector3, rot?: Quaternion) => {
      const e = node(parent, pos, rot)
      list.push(e)
      return e
    }
  }
}

// ---------------------------------------------------------------- bug (22 entities)
export function createBug(): Entity {
  const all: Entity[] = []
  const b = tracker(all)
  const root = b.node(undefined, V(0, 0, 0))
  const inner = b.node(root, V(0, 0.32, 0))

  const shellM: Mat = { c: C4(0.35, 0.03, 0.04, 1), g: C3(0.6, 0.02, 0.02), gi: 0.6 }
  const headM: Mat = { c: C4(0.25, 0.02, 0.03, 1), g: C3(0.5, 0.02, 0.02), gi: 0.5 }
  const seamM: Mat = { c: C4(1, 0.1, 0.05, 1), g: C3(1, 0.08, 0.04), gi: 4 }
  const legM: Mat = { c: C4(0.15, 0.02, 0.03, 1), g: C3(0.7, 0.03, 0.03), gi: 1 }
  const eyeM: Mat = { c: C4(1, 0.85, 0.2, 1), g: C3(1, 0.7, 0.1), gi: 8 }

  const shell = b.mk('sph', inner, V(0, 0, -0.1), V(0.72, 0.46, 0.85), shellM)
  const head = b.mk('sph', inner, V(0, -0.03, 0.42), V(0.42, 0.32, 0.4), headM)
  b.mk('box', inner, V(0, 0.225, -0.1), V(0.05, 0.03, 0.78), seamM) // long seam
  b.mk('box', inner, V(0, 0.19, -0.2), V(0.5, 0.03, 0.04), seamM, Q(0, 0, 0)) // cross seam
  b.mk('sph', inner, V(-0.11, 0.04, 0.58), V(0.13, 0.13, 0.1), eyeM)
  b.mk('sph', inner, V(0.11, 0.04, 0.58), V(0.13, 0.13, 0.1), eyeM)
  // antennae
  b.mk('box', inner, V(-0.1, 0.18, 0.7), V(0.025, 0.025, 0.4), legM, Q(-30, -15, 0))
  b.mk('box', inner, V(0.1, 0.18, 0.7), V(0.025, 0.025, 0.4), legM, Q(-30, 15, 0))

  // six legs: pivot at body side, thin box extends along local +z, which is yawed outward and tilted down
  const legs: EState['legs'] = []
  const zs = [0.22, -0.1, -0.42]
  for (const side of [-1, 1]) {
    zs.forEach((z, i) => {
      const yaw = side > 0 ? 90 + (i - 1) * 28 : -90 - (i - 1) * 28
      const piv = b.node(inner, V(side * 0.3, -0.05, z), Q(40, yaw, 0))
      b.mk('box', piv, V(0, 0, 0.3), V(0.05, 0.05, 0.62), legM)
      legs.push({ piv, baseYaw: yaw, phase: (i + (side > 0 ? 1 : 0)) % 2 === 0 ? 0 : Math.PI })
    })
  }

  states.set(root, {
    kind: 'bug', all, inner, legs,
    flashTargets: [{ e: shell, base: shellM }, { e: head, base: headM }],
    t: Math.random() * 10, gait: 0, flashT: 0, popT: 0, baseY: 0.32
  })
  return root
}

// ---------------------------------------------------------------- ad (16 entities)
export function createAd(): Entity {
  const all: Entity[] = []
  const b = tracker(all)
  const root = b.node(undefined, V(0, 0, 0))
  const inner = b.node(root, V(0, 1.0, 0))

  const frameM: Mat = { c: C4(0.5, 0.05, 0.05, 1), g: C3(1, 0.1, 0.05), gi: 3 }
  const bodyM: Mat = { c: C4(0.95, 0.95, 0.97, 1), g: C3(0.9, 0.9, 1), gi: 0.5 }
  const titleM: Mat = { c: C4(0.1, 0.3, 0.9, 1), g: C3(0.1, 0.3, 1), gi: 1.5 }
  const xM: Mat = { c: C4(0.9, 0.1, 0.08, 1), g: C3(1, 0.1, 0.05), gi: 4 }
  const whiteM: Mat = { c: C4(1, 1, 1, 1), g: C3(1, 1, 1), gi: 2 }
  const lineM: Mat = { c: C4(0.35, 0.37, 0.42, 1), gi: 0 }
  const buyM: Mat = { c: C4(1, 0.85, 0.05, 1), g: C3(1, 0.8, 0.05), gi: 5 }
  const inkM: Mat = { c: C4(0.1, 0.05, 0.02, 1), gi: 0 }

  const frame = b.mk('box', inner, V(0, 0, -0.01), V(1.7, 1.2, 0.05), frameM)
  const panel = b.mk('box', inner, V(0, 0, 0.02), V(1.6, 1.1, 0.06), bodyM)
  b.mk('box', inner, V(0, 0.45, 0.06), V(1.6, 0.2, 0.03), titleM)
  b.mk('box', inner, V(0.68, 0.45, 0.085), V(0.17, 0.15, 0.02), xM)
  b.mk('box', inner, V(0.68, 0.45, 0.1), V(0.12, 0.025, 0.01), whiteM, Q(0, 0, 45))
  b.mk('box', inner, V(0.68, 0.45, 0.1), V(0.12, 0.025, 0.01), whiteM, Q(0, 0, -45))
  b.mk('box', inner, V(-0.1, 0.18, 0.06), V(1.3, 0.06, 0.02), lineM)
  b.mk('box', inner, V(-0.2, 0.05, 0.06), V(1.1, 0.06, 0.02), lineM)
  b.mk('box', inner, V(-0.3, -0.08, 0.06), V(0.9, 0.06, 0.02), lineM)
  const buy = b.mk('box', inner, V(0, -0.32, 0.07), V(1.2, 0.26, 0.03), buyM)
  // blocky letters on the BUY NOW bar
  b.mk('box', inner, V(-0.28, -0.32, 0.09), V(0.42, 0.11, 0.02), inkM)
  b.mk('box', inner, V(0.22, -0.32, 0.09), V(0.52, 0.11, 0.02), inkM)
  void buy

  states.set(root, {
    kind: 'ad', all, inner, legs: [],
    flashTargets: [{ e: frame, base: frameM }, { e: panel, base: bodyM }],
    t: Math.random() * 10, gait: 0, flashT: 0, popT: 0, baseY: 1.0
  })
  return root
}

// ---------------------------------------------------------------- api
export function placeEnemy(e: Entity, pos: Vector3, yawDeg: number): void {
  const t = Transform.getMutable(e)
  t.position = V(pos.x, pos.y, pos.z)
  t.rotation = Q(0, yawDeg, 0)
}

export function enemyTick(e: Entity, dt: number, moving: boolean): void {
  const s = states.get(e)
  if (!s) return
  s.t += dt

  if (s.kind === 'bug') {
    s.gait += ((moving ? 1 : 0) - s.gait) * Math.min(1, dt * 8)
    const ph = s.t * 20
    for (const l of s.legs) {
      const sw = Math.sin(ph + l.phase) * 22 * s.gait
      const lift = Math.max(0, Math.cos(ph + l.phase)) * 12 * s.gait
      Transform.getMutable(l.piv).rotation = Q(40 - lift, l.baseYaw + sw, 0)
    }
    const bob = Math.abs(Math.sin(ph)) * 0.04 * s.gait + Math.sin(s.t * 3) * 0.01
    const it = Transform.getMutable(s.inner)
    it.position = V(0, s.baseY + bob, 0)
    it.rotation = Q(0, Math.sin(ph * 0.5) * 5 * s.gait, Math.sin(ph) * 3 * s.gait)
  } else {
    const it = Transform.getMutable(s.inner)
    it.position = V(0, s.baseY + Math.sin(s.t * 2.2) * 0.1, 0)
    it.rotation = Q(Math.sin(s.t * 1.7) * 4, Math.sin(s.t * 1.3) * 9, Math.sin(s.t * 2.6) * 6)
  }

  if (s.flashT > 0) {
    s.flashT -= dt
    if (s.flashT <= 0) {
      s.flashT = 0
      for (const f of s.flashTargets) setMat(f.e, f.base)
    }
  }
  if (s.popT > 0) {
    s.popT -= dt
    const k = s.popT <= 0 ? 1 : 1 + 0.25 * (s.popT / POP_DUR)
    if (s.popT <= 0) s.popT = 0
    Transform.getMutable(e).scale = V(k, k, k)
  }
}

export function hitFlash(e: Entity): void {
  const s = states.get(e)
  if (!s) return
  if (s.flashT <= 0) {
    for (const f of s.flashTargets) setMat(f.e, { c: C4(1, 1, 1, 1), g: C3(1, 1, 1), gi: 6 })
  }
  s.flashT = FLASH_DUR
  s.popT = POP_DUR
  Transform.getMutable(e).scale = V(1.25, 1.25, 1.25)
}

export function removeEnemy(e: Entity): void {
  const s = states.get(e)
  if (s) {
    for (const x of s.all) engine.removeEntity(x)
    states.delete(e)
  } else {
    engine.removeEntityWithChildren(e)
  }
}

// ---------------------------------------------------------------- kill burst
type Bit = { e: Entity; vx: number; vy: number; vz: number; life: number; size: number }
const bits: Bit[] = []
const BURST_LIFE = 0.6
const BURST_COLORS: Mat[] = [
  { c: C4(1, 0.1, 0.05, 1), g: C3(1, 0.1, 0.05), gi: 6 },
  { c: C4(1, 0.45, 0.05, 1), g: C3(1, 0.4, 0.05), gi: 6 },
  { c: C4(1, 0.9, 0.3, 1), g: C3(1, 0.85, 0.2), gi: 6 }
]
let burstSystemAdded = false

function burstSystem(dt: number) {
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i]
    b.life -= dt
    if (b.life <= 0) {
      engine.removeEntity(b.e)
      bits.splice(i, 1)
      continue
    }
    b.vy -= 9 * dt
    const t = Transform.getMutable(b.e)
    const y = Math.max(0.05, t.position.y + b.vy * dt)
    t.position = V(t.position.x + b.vx * dt, y, t.position.z + b.vz * dt)
    const k = b.size * (b.life / BURST_LIFE)
    t.scale = V(k, k, k)
    t.rotation = Q(b.life * 400, b.life * 300, 0)
  }
}

export function killBurst(at: Vector3): void {
  if (!burstSystemAdded) {
    burstSystemAdded = true
    engine.addSystem(burstSystem, 5, 'enemies-burst')
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.random() * 0.5
    const sp = 2.5 + Math.random() * 2.5
    const size = 0.12 + Math.random() * 0.08
    const e = engine.addEntity()
    Transform.create(e, { position: V(at.x, at.y + 0.5, at.z), scale: V(size, size, size) })
    MeshRenderer.setBox(e)
    setMat(e, BURST_COLORS[i % BURST_COLORS.length], 0, 0.5)
    bits.push({ e, vx: Math.cos(a) * sp, vy: 2.5 + Math.random() * 3, vz: Math.sin(a) * sp, life: BURST_LIFE, size })
  }
}
