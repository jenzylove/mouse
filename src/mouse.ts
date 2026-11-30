import { engine, Entity, Transform, MeshRenderer, Material, LightSource, MaterialTransparencyMode } from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4, Color3 } from '@dcl/sdk/math'

// Giant computer mouse boss. Local space: root at floor level, front (eyes, cable) toward +z.

type Kind = 'box' | 'cyl' | 'sph'
const C4 = Color4.create
const C3 = Color3.create
const V = Vector3.create
const Q = Quaternion.fromEulerDegrees
const ONE = V(1, 1, 1)
const SEG_COUNT = 11
const SEG_LEN = 0.9

function setMat(e: Entity, c: Color4, g?: Color3, gi = 0, metal = 0.1, rough = 0.8) {
  Material.setPbrMaterial(e, {
    albedoColor: c,
    emissiveColor: g,
    emissiveIntensity: gi,
    metallic: metal,
    roughness: rough,
    transparencyMode: c.a < 1 ? MaterialTransparencyMode.MTM_ALPHA_BLEND : MaterialTransparencyMode.MTM_OPAQUE
  })
}

function mk(
  kind: Kind, parent: Entity, pos: Vector3, scale: Vector3, c: Color4,
  g?: Color3, gi = 0, rot?: Quaternion, metal = 0.1, rough = 0.8
): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: pos, scale, rotation: rot ?? Quaternion.Identity(), parent })
  if (kind === 'box') MeshRenderer.setBox(e)
  else if (kind === 'cyl') MeshRenderer.setCylinder(e, 1, 1)
  else MeshRenderer.setSphere(e)
  setMat(e, c, g, gi, metal, rough)
  return e
}

function node(parent: Entity | undefined, pos: Vector3, rot?: Quaternion, scale: Vector3 = ONE): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: pos, scale, rotation: rot ?? Quaternion.Identity(), parent })
  return e
}

function light(parent: Entity, pos: Vector3, color: Color3, intensity: number, range: number): Entity {
  const e = node(parent, pos)
  LightSource.create(e, { type: LightSource.Type.Point({}), color, intensity, range, active: true })
  return e
}

// ---------------------------------------------------------------- state
type Eye = { iris: Entity; sclera: Entity }
type State = {
  root: Entity
  body: Entity
  btn: { left: Entity; right: Entity }
  btnT: { left: number; right: number }
  wheel: Entity
  wheelAngle: number
  wheelFast: boolean
  wheelSpeed: number
  eyes: Eye[]
  strips: Entity[]
  faceLight: Entity
  floorLight: Entity
  sensor: Entity
  halo: Entity
  segs: Entity[]
  plug: Entity
  cableRoot: Entity
  rage: number
  t: number
  whipT: number // seconds into whip, <0 means idle
  rimTimer: number
  visible: boolean
  yaw: number
}

const states = new Map<Entity, State>()
const BTN_REST = 17
const BTN_PRESS_ANGLE = 9
const BTN_DUR = 0.35
const WHIP_DUR = 0.6

export function createMouse(): Entity {
  const root = node(undefined, V(0, 0, 0))
  const body = node(root, V(0, 0, 0))

  const shell = C4(0.045, 0.045, 0.055, 1)
  const shell2 = C4(0.07, 0.07, 0.085, 1)
  const dark = C4(0.02, 0.02, 0.025, 1)

  // ---- body: skirt, egg, top shell
  mk('cyl', body, V(0, 0.25, 0), V(4.4, 0.5, 6.8), shell, undefined, 0, undefined, 0.85, 0.35)
  mk('sph', body, V(0, 1.0, 0), V(4.5, 3, 7), shell, C3(0.3, 0.02, 0.02), 0.15, undefined, 0.9, 0.25)
  mk('sph', body, V(0, 1.6, -0.1), V(4.3, 2.8, 6.2), shell2, undefined, 0, undefined, 0.95, 0.18)

  // ---- rim glow strips following the side curve
  const strips: Entity[] = []
  const zs = [-2.4, -1.2, 0, 1.2, 2.4]
  for (const side of [-1, 1]) {
    for (const z of zs) {
      const xf = (zz: number) => 2.25 * Math.sqrt(Math.max(0.05, 0.84 - (zz / 3.5) * (zz / 3.5)))
      const x = xf(z) + 0.03
      const slope = (xf(z + 0.3) - xf(z - 0.3)) / 0.6
      const yaw = (Math.atan(slope) * 180) / Math.PI
      strips.push(
        mk('box', body, V(side * x, 0.62, z), V(0.07, 0.11, 1.3), C4(0.3, 0.02, 0.02, 1), C3(1, 0.05, 0.05), 3, Q(0, side * yaw, 0))
      )
    }
  }

  // ---- seam between buttons
  mk('box', body, V(0, 2.82, 1.45), V(0.06, 0.08, 2.5), C4(0, 0, 0, 1), undefined, 0, Q(16, 0, 0), 0.5, 0.5)

  // ---- buttons on pivots (pivot at back edge, box extends forward)
  const makeBtn = (side: number) => {
    const piv = node(body, V(side * 0.8, 2.96, 0.35), Q(BTN_REST, 0, 0))
    mk('box', piv, V(0, -0.1, 1.0), V(1.1, 0.55, 2.1), C4(0.09, 0.09, 0.105, 1), C3(0.5, 0.03, 0.03), 0.25, undefined, 0.9, 0.2)
    // glowing front lip
    mk('box', piv, V(0, 0.05, 2.02), V(1.0, 0.1, 0.06), C4(0.4, 0.02, 0.02, 1), C3(1, 0.08, 0.05), 3)
    return piv
  }
  const btn = { left: makeBtn(-1), right: makeBtn(1) }

  // ---- scroll wheel
  const wheel = node(body, V(0, 2.85, 1.2))
  mk('cyl', wheel, V(0, 0, 0), V(0.54, 0.34, 0.54), C4(0.4, 0.02, 0.02, 1), C3(1, 0.06, 0.04), 4, Q(0, 0, 90))
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    mk(
      'box', wheel, V(0, Math.sin(a) * 0.27, Math.cos(a) * 0.27), V(0.36, 0.08, 0.1),
      C4(1, 0.5, 0.4, 1), C3(1, 0.3, 0.2), 6, Q((-a * 180) / Math.PI, 0, 0)
    )
  }

  // ---- eyes and brows
  const eyes: Eye[] = []
  for (const side of [-1, 1]) {
    const p = node(body, V(side * 1.0, 1.7, 2.55), Q(0, side * 12, 0))
    const sclera = mk('sph', p, V(0, 0, 0), V(1.05, 1.15, 0.75), C4(1, 0.92, 0.9, 1), C3(1, 0.2, 0.15), 0.5, undefined, 0.0, 0.3)
    const iris = mk('sph', p, V(0, 0, 0.22), V(0.72, 0.82, 0.4), C4(1, 0.1, 0.05, 1), C3(1, 0.1, 0.04), 5, undefined, 0, 0.3)
    mk('sph', p, V(0, 0, 0.37), V(0.22, 0.58, 0.16), C4(0, 0, 0, 1), undefined, 0, undefined, 0, 0.2)
    eyes.push({ iris, sclera })
    // angry brow, inner end lower
    mk('box', body, V(side * 1.05, 2.45, 2.35), V(1.55, 0.3, 0.6), C4(0.03, 0.03, 0.04, 1), C3(0.4, 0.02, 0.02), 0.2,
      Q(14, side * 10, side * 24), 0.9, 0.3)
  }
  const faceLight = light(body, V(0, 2.0, 4.0), C3(1, 0.1, 0.08), 3500, 14)

  // ---- floor decals (outside body pivot so they do not pulse)
  mk('cyl', root, V(0, 0.012, 0), V(8.2, 0.01, 11.2), C4(0, 0, 0, 0.55), undefined, 0, undefined, 0, 1)
  const halo = mk('cyl', root, V(0, 0.018, 0), V(6.2, 0.01, 9), C4(0.5, 0.02, 0.02, 0.35), C3(1, 0.05, 0.05), 1.5, undefined, 0, 1)
  const sensor = mk('cyl', root, V(0, 0.024, 0), V(1.0, 0.01, 1.0), C4(1, 0.1, 0.1, 0.9), C3(1, 0.05, 0.05), 6, undefined, 0, 1)
  const floorLight = light(root, V(0, 0.4, 0), C3(1, 0.05, 0.05), 2500, 9)

  // ---- cable tail
  const cableRoot = node(root, V(0, 1.0, 3.3))
  const segs: Entity[] = []
  for (let i = 0; i < SEG_COUNT; i++) {
    const r = 0.42 - (i / SEG_COUNT) * 0.12
    const glow = i % 3 === 1
    segs.push(
      mk('cyl', cableRoot, V(0, 0, i * SEG_LEN), V(r, SEG_LEN * 1.12, r), C4(0.03, 0.03, 0.035, 1),
        glow ? C3(1, 0.05, 0.05) : undefined, glow ? 1.2 : 0, Q(90, 0, 0), 0.4, 0.45)
    )
  }
  const plug = mk('box', cableRoot, V(0, 0, 10), V(0.85, 0.34, 1.2), C4(0.75, 0.78, 0.82, 1), undefined, 0, undefined, 1, 0.2)
  mk('box', plug, V(0, 0, 0.75), V(0.6, 0.18, 0.5), C4(0.02, 0.02, 0.03, 1), C3(1, 0.1, 0.05), 1.5, undefined, 0.5, 0.4)

  states.set(root, {
    root, body, btn, btnT: { left: -1, right: -1 }, wheel, wheelAngle: 0, wheelFast: false, wheelSpeed: 40,
    eyes, strips, faceLight, floorLight, sensor, halo, segs, plug, cableRoot,
    rage: 0, t: Math.random() * 10, whipT: -1, rimTimer: 0, visible: true, yaw: 0
  })
  poseCable(states.get(root)!)
  applyRage(states.get(root)!, 1)
  return root
}

export function placeMouse(root: Entity, pos: Vector3, yawDeg: number): void {
  const s = states.get(root)
  const t = Transform.getMutable(root)
  t.position = V(pos.x, 0, pos.z)
  t.rotation = Q(0, yawDeg, 0)
  if (s) s.yaw = yawDeg
}

export function pressButton(root: Entity, which: 'left' | 'right'): void {
  const s = states.get(root)
  if (s) s.btnT[which] = 0
}

export function spinWheel(root: Entity, fast: boolean): void {
  const s = states.get(root)
  if (s) s.wheelFast = fast
}

export function setRage(root: Entity, rage: number): void {
  const s = states.get(root)
  if (!s) return
  s.rage = Math.max(0, Math.min(1, rage))
  s.rimTimer = 0
}

export function whipCable(root: Entity): void {
  const s = states.get(root)
  if (s) s.whipT = 0
}

export function setMouseVisible(root: Entity, on: boolean): void {
  const s = states.get(root)
  if (!s) return
  s.visible = on
  Transform.getMutable(root).scale = on ? V(1, 1, 1) : V(0, 0, 0)
  for (const l of [s.faceLight, s.floorLight]) {
    const ls = LightSource.getMutableOrNull(l)
    if (ls) ls.active = on
  }
}

// ---------------------------------------------------------------- per frame
function applyRage(s: State, flicker: number) {
  const r = s.rage
  const gi = (5 + r * 9) * flicker
  const g = C3(1, 0.1 - r * 0.07, 0.04 - r * 0.03)
  for (const e of s.eyes) {
    setMat(e.iris, C4(1, 0.08, 0.04, 1), g, gi, 0, 0.3)
    setMat(e.sclera, C4(1, 0.92 - r * 0.3, 0.9 - r * 0.35, 1), C3(1, 0.2, 0.12), 0.5 + r * 1.2 * flicker, 0, 0.3)
  }
  const fl = LightSource.getMutableOrNull(s.faceLight)
  if (fl && s.visible) fl.intensity = (3000 + r * 7000) * flicker
}

function applyRim(s: State, pulse: number) {
  const r = s.rage
  const gi = (2.5 + r * 6) * pulse
  const g = C3(1, 0.07 - r * 0.04, 0.05 - r * 0.03)
  for (const e of s.strips) setMat(e, C4(0.3, 0.02, 0.02, 1), g, gi)
  setMat(s.halo, C4(0.5, 0.02, 0.02, 0.3 + r * 0.25), g, 1 + r * 2.5 * pulse, 0, 1)
  setMat(s.sensor, C4(1, 0.1, 0.1, 0.9), g, 4 + r * 6 * pulse, 0, 1)
  const fl = LightSource.getMutableOrNull(s.floorLight)
  if (fl && s.visible) fl.intensity = (2000 + r * 4000) * pulse
}

function poseCable(s: State) {
  const t = s.t
  const whipping = s.whipT >= 0
  const u = whipping ? Math.min(1, s.whipT / WHIP_DUR) : 0
  const env = whipping ? Math.sin(Math.PI * u) : 0
  const swayAmp = 7 + s.rage * 8
  let yaw = 0
  let pitch = 22
  let px = 0, py = 0, pz = 0
  for (let i = 0; i < SEG_COUNT; i++) {
    const f = i / (SEG_COUNT - 1)
    // idle sway as a travelling wave; whip adds a big fast wave plus lift
    yaw += swayAmp * Math.sin(t * 2.0 - i * 0.7) * (0.35 + f * 0.5) * 0.35
    yaw += env * 38 * Math.sin(u * 16 - i * 0.9)
    pitch = i < 2 ? 22 : Math.max(-10, 4 - env * (30 + f * 30))
    const q = Q(pitch, yaw, 0)
    const dir = Vector3.rotate(V(0, 0, 1), q)
    let cx = px + dir.x * SEG_LEN * 0.5
    let cy = py + dir.y * SEG_LEN * 0.5
    let cz = pz + dir.z * SEG_LEN * 0.5
    if (cy < -0.85) cy = -0.85 // cableRoot is 1 m above floor, keep tube on the floor
    const tr = Transform.getMutable(s.segs[i])
    tr.position = V(cx, cy, cz)
    tr.rotation = Quaternion.multiply(q, Q(90, 0, 0))
    px += dir.x * SEG_LEN
    py = Math.max(-0.85, py + dir.y * SEG_LEN)
    pz += dir.z * SEG_LEN
  }
  const last = Quaternion.multiply(Q(pitch, yaw, 0), Quaternion.Identity())
  const ld = Vector3.rotate(V(0, 0, 1), last)
  const pt = Transform.getMutable(s.plug)
  pt.position = V(px + ld.x * 0.6, py + 0.05, pz + ld.z * 0.6)
  pt.rotation = Q(0, yaw, 0)
}

export function mouseTick(root: Entity, dt: number): void {
  const s = states.get(root)
  if (!s || !s.visible) return
  s.t += dt

  // breathing
  const br = 1 + 0.03 * Math.sin(s.t * (1.6 + s.rage * 1.4))
  Transform.getMutable(s.body).scale = V(1 + (br - 1) * 0.6, br, 1 + (br - 1) * 0.6)

  // eyes flicker
  const flicker = 1 + 0.12 * Math.sin(s.t * 23) * Math.sin(s.t * 7.3) + (Math.sin(s.t * 1.7) > 0.985 ? -0.4 : 0)
  applyRage(s, flicker)

  // rim glow throttled
  s.rimTimer -= dt
  if (s.rimTimer <= 0) {
    s.rimTimer = 0.1
    applyRim(s, 1 + 0.15 * Math.sin(s.t * 3))
  }

  // buttons
  for (const k of ['left', 'right'] as const) {
    let ang = BTN_REST
    if (s.btnT[k] >= 0) {
      s.btnT[k] += dt
      const u = s.btnT[k] / BTN_DUR
      if (u >= 1) s.btnT[k] = -1
      else ang = BTN_REST + BTN_PRESS_ANGLE * (u < 0.3 ? u / 0.3 : 1 - (u - 0.3) / 0.7)
    }
    Transform.getMutable(s.btn[k]).rotation = Q(ang, 0, 0)
  }

  // wheel
  const target = s.wheelFast ? 900 : 40
  s.wheelSpeed += (target - s.wheelSpeed) * Math.min(1, dt * 6)
  s.wheelAngle = (s.wheelAngle + s.wheelSpeed * dt) % 360
  Transform.getMutable(s.wheel).rotation = Q(s.wheelAngle, 0, 0)

  // cable
  if (s.whipT >= 0) {
    s.whipT += dt
    if (s.whipT > WHIP_DUR) s.whipT = -1
  }
  poseCable(s)
}
