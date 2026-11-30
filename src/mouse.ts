import { engine, Entity, Transform, MeshRenderer, Material, LightSource, MaterialTransparencyMode } from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4, Color3 } from '@dcl/sdk/math'

// Giant computer mouse boss. Local space: root at floor level, front (eyes, cable) toward +z.
// Scale 1 is about 6 m long (z), 4 m wide (x), 2.6 m tall (y).
// Glossy white shell, dark grey buttons, glowing seam, red scroll wheel, red base rim,
// big angry red eyes on the front face, thick cable tail ending in a USB plug.

type Kind = 'box' | 'cyl' | 'sph'
const C4 = Color4.create
const C3 = Color3.create
const V = Vector3.create
const Q = Quaternion.fromEulerDegrees
const ONE = V(1, 1, 1)
const SEG_COUNT = 9
const SEG_LEN = 0.8
const CABLE_Y = 0.45
const CABLE_FLOOR = -0.15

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
  else if (kind === 'cyl') MeshRenderer.setCylinder(e, 0.5, 0.5) // scale = diameter, same as spheres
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
type Eye = { iris: Entity; core: Entity }
type Glow = { e: Entity; mul: number }
type State = {
  root: Entity
  body: Entity
  pose: Entity
  shell: Entity[]
  stand: number
  standTo: number
  btn: { left: Entity; right: Entity }
  btnT: { left: number; right: number }
  wheel: Entity
  wheelAngle: number
  wheelFast: boolean
  wheelSpeed: number
  eyes: Eye[]
  glow: Glow[]
  faceLight: Entity | undefined
  floorLight: Entity | undefined
  halo: Entity
  halo2: Entity
  segs: Entity[]
  plug: Entity
  cableRoot: Entity
  starsPivot: Entity
  rage: number
  t: number
  whipT: number // seconds into whip, <0 means idle
  rimTimer: number
  eyeTimer: number
  visible: boolean
  yaw: number
  scale: number
  dizzy: boolean
  tint: Color3
}

const states = new Map<Entity, State>()
const BTN_REST = 14
const BTN_PRESS_ANGLE = 8
const BTN_DUR = 0.35
const WHIP_DUR = 0.6

export function createMouse(): Entity {
  return createMouseScaled(1, true)
}

export function createMouseScaled(scale: number, withLights: boolean): Entity {
  const root = node(undefined, V(0, 0, 0), undefined, V(scale, scale, scale))
  // pose pivot: lying flat like a real mouse on a desk, or standing upright on its back end like a monster
  const pose = node(root, V(0, 0, 0), Q(0, 180, 0))
  const body = node(pose, V(0, 0, 0), undefined, V(1, 0.82, 1.2))
  const shell: Entity[] = []

  const white = C4(0.93, 0.93, 0.96, 1)
  const white2 = C4(0.88, 0.89, 0.93, 1)
  const WG = C3(0.85, 0.88, 1) // faint self light so the shell reads at night
  const btnC = C4(0.17, 0.17, 0.2, 1)
  const red = C3(1, 0.07, 0.05)
  const glow: Glow[] = []

  // ---- body: skirt, rim strip, egg (wide back sphere + narrower front sphere)
  shell.push(mk('cyl', body, V(0, 0.25, -0.1), V(3.95, 0.5, 5.9), white2, WG, 0.25, undefined, 0.1, 0.3))
  glow.push({ e: mk('cyl', body, V(0, 0.3, -0.1), V(4.08, 0.16, 6.02), C4(0.5, 0.04, 0.04, 1), red, 5), mul: 1.3 })
  shell.push(mk('sph', body, V(0, 0.9, -0.45), V(4.0, 3.4, 5.4), white, WG, 0.3, undefined, 0.1, 0.25))
  shell.push(mk('sph', body, V(0, 0.9, 1.15), V(3.0, 2.9, 3.5), white, WG, 0.3, undefined, 0.1, 0.25))

  // ---- seam between buttons (bright glowing line along the gap)
  const seamPiv = node(body, V(0, 2.5, 0), Q(BTN_REST, 0, 0))
  glow.push({ e: mk('box', seamPiv, V(0, -0.05, 1.2), V(0.16, 0.36, 2.5), C4(0.6, 0.05, 0.05, 1), red, 6), mul: 1.6 })

  // ---- buttons on pivots (pivot at back edge, box extends forward), dark grey, raised, glowing edges
  const makeBtn = (side: number) => {
    const piv = node(body, V(side * 0.74, 2.5, 0), Q(BTN_REST, 0, 0))
    mk('box', piv, V(0, 0, 1.15), V(1.3, 0.34, 2.3), btnC, C3(0.6, 0.04, 0.04), 0.25, undefined, 0.4, 0.2)
    glow.push({ e: mk('box', piv, V(0, 0.0, 2.32), V(1.3, 0.3, 0.07), C4(0.5, 0.04, 0.04, 1), red, 5), mul: 1 })
    glow.push({ e: mk('box', piv, V(side * 0.66, 0.0, 1.15), V(0.07, 0.3, 2.3), C4(0.5, 0.04, 0.04, 1), red, 4), mul: 0.8 })
    return piv
  }
  const btn = { left: makeBtn(-1), right: makeBtn(1) }

  // ---- scroll wheel between buttons, sticking up, red emissive with ribs
  mk('box', body, V(0, 2.45, 0.9), V(0.55, 0.12, 1.0), C4(0.03, 0.03, 0.04, 1), undefined, 0, Q(BTN_REST, 0, 0))
  const wheel = node(body, V(0, 2.55, 0.9))
  const wheelCore = mk('cyl', wheel, V(0, 0, 0), V(0.6, 0.34, 0.6), C4(0.6, 0.04, 0.04, 1), C3(1, 0.1, 0.05), 5, Q(0, 0, 90))
  glow.push({ e: wheelCore, mul: 1.4 })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    mk('box', wheel, V(0, Math.sin(a) * 0.31, Math.cos(a) * 0.31), V(0.38, 0.07, 0.12),
      C4(1, 0.5, 0.4, 1), C3(1, 0.4, 0.25), 8, Q((-a * 180) / Math.PI, 0, 0))
  }

  // ---- eyes on the top face just below the buttons: when it stands up they stare at you
  const eyes: Eye[] = []
  for (const side of [-1, 1]) {
    const p = node(body, V(side * 0.88, 2.46, -0.62), Q(-90, 0, 0))
    mk('sph', p, V(0, 0, -0.02), V(1.2, 1.2, 0.4), C4(0.02, 0.02, 0.03, 1), undefined, 0, undefined, 0.3, 0.3)
    const iris = mk('sph', p, V(0, 0, 0.1), V(1.0, 1.0, 0.45), C4(1, 0.08, 0.04, 1), C3(1, 0.08, 0.04), 7, undefined, 0, 0.3)
    const core = mk('sph', p, V(0, 0, 0.22), V(0.24, 0.24, 0.2), C4(1, 0.3, 0.2, 1), C3(1, 0.25, 0.1), 6, undefined, 0, 0.3)
    mk('sph', p, V(0, 0, 0.3), V(0.12, 0.7, 0.16), C4(0, 0, 0, 1), undefined, 0, undefined, 0, 0.2)
    eyes.push({ iris, core })
    // angry brow, inner end lower
    mk('box', p, V(0, -0.78, 0.12), V(1.4, 0.3, 0.3), C4(0.04, 0.04, 0.05, 1), C3(0.5, 0.03, 0.03), 0.3, Q(0, 0, -side * 24), 0.5, 0.3)
  }
  let faceLight: Entity | undefined
  let floorLight: Entity | undefined
  if (withLights) faceLight = light(pose, V(0, 5, 1), C3(1, 0.1, 0.08), 3500, 16)

  // ---- floor underglow (outside body so it does not pulse)
  const halo = mk('cyl', root, V(0, 0.018, 0), V(5.6, 0.01, 5.6), C4(0.5, 0.02, 0.02, 0.3), red, 2, undefined, 0, 1)
  const halo2 = mk('cyl', root, V(0, 0.024, 0), V(4.2, 0.01, 4.2), C4(1, 0.1, 0.1, 0.25), red, 4, undefined, 0, 1)
  if (withLights) floorLight = light(root, V(0, 0.4, 0), C3(1, 0.05, 0.05), 2500, 9)

  // ---- dizzy stars
  const starsPivot = node(root, V(0, 8.4, 0.6), undefined, V(0, 0, 0))
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    mk('sph', starsPivot, V(Math.cos(a) * 1.2, Math.sin(a * 2) * 0.1, Math.sin(a) * 1.2), V(0.3, 0.3, 0.3),
      C4(1, 0.9, 0.2, 1), C3(1, 0.85, 0.1), 6)
  }

  // ---- cable tail (front, curving forward) and USB plug
  // the cable rises from its back and curls over like a scorpion tail, the USB plug as the stinger
  const cableRoot = node(pose, V(0, 0.7, 3.3), Quaternion.create(0, 0.7071, 0.7071, 0))
  const segs: Entity[] = []
  for (let i = 0; i < SEG_COUNT; i++) {
    const glowSeg = i % 3 === 1
    segs.push(
      mk('cyl', cableRoot, V(0, 0, i * SEG_LEN), V(0.42, SEG_LEN * 1.12, 0.42), C4(0.12, 0.12, 0.14, 1),
        glowSeg ? C3(1, 0.05, 0.05) : undefined, glowSeg ? 1.5 : 0, Q(90, 0, 0), 0.3, 0.45)
    )
  }
  const plug = mk('box', cableRoot, V(0, 0, 8), V(0.7, 0.26, 0.9), C4(0.8, 0.82, 0.86, 1), undefined, 0, undefined, 1, 0.2)
  mk('box', plug, V(0, 0, 0.62), V(0.5, 0.14, 0.4), C4(0.02, 0.02, 0.03, 1), C3(1, 0.1, 0.05), 1.5, undefined, 0.5, 0.4)

  states.set(root, {
    root, body, pose, shell, stand: 0, standTo: 0, btn, btnT: { left: -1, right: -1 }, wheel, wheelAngle: 0, wheelFast: false, wheelSpeed: 40,
    eyes, glow, faceLight, floorLight, halo, halo2, segs, plug, cableRoot, starsPivot,
    rage: 0, t: Math.random() * 10, whipT: -1, rimTimer: 0, eyeTimer: 0, visible: true, yaw: 0,
    scale, dizzy: false, tint: C3(1, 0.07, 0.05)
  })
  const s = states.get(root)!
  applyPose(s)
  poseCable(s)
  applyEyes(s, 1)
  applyRim(s, 1)
  return root
}

// 0 = lying flat on the desk like a real mouse, 1 = standing upright on its back end facing you
function applyPose(s: State) {
  const k = s.stand
  const e = k * k * (3 - 2 * k)
  const t = Transform.getMutable(s.pose)
  t.rotation = Q(-90 * e, 180, 0)
  t.position = V(0, 3.85 * e, 0.6 * e)
}
export function standUp(root: Entity, on: boolean, instant = false): void {
  const s = states.get(root)
  if (!s) return
  s.standTo = on ? 1 : 0
  if (instant) {
    s.stand = s.standTo
    applyPose(s)
  }
}
export function setShell(root: Entity, dark: boolean): void {
  const s = states.get(root)
  if (!s) return
  const c = dark ? C4(0.07, 0.07, 0.09, 1) : C4(0.93, 0.93, 0.96, 1)
  const g = dark ? C3(0.4, 0.02, 0.02) : C3(0.85, 0.88, 1)
  for (const e of s.shell) setMat(e, c, g, dark ? 0.6 : 0.3, dark ? 0.6 : 0.1, dark ? 0.2 : 0.25)
}

export function placeMouse(root: Entity, pos: Vector3, yawDeg: number): void {
  placeMouseAt(root, V(pos.x, 0, pos.z), yawDeg)
}

export function placeMouseAt(root: Entity, pos: Vector3, yawDeg: number): void {
  const s = states.get(root)
  const t = Transform.getMutable(root)
  t.position = V(pos.x, pos.y, pos.z)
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
  s.eyeTimer = 0
}

export function setDizzy(root: Entity, on: boolean): void {
  const s = states.get(root)
  if (!s) return
  s.dizzy = on
  s.eyeTimer = 0
  Transform.getMutable(s.starsPivot).scale = on ? V(1, 1, 1) : V(0, 0, 0)
}

export function setMouseTint(root: Entity, r: number, g: number, b: number): void {
  const s = states.get(root)
  if (!s) return
  s.tint = C3(r, g, b)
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
  const k = on ? s.scale : 0
  Transform.getMutable(root).scale = V(k, k, k)
  for (const l of [s.faceLight, s.floorLight]) {
    if (!l) continue
    const ls = LightSource.getMutableOrNull(l)
    if (ls) ls.active = on
  }
}

// ---------------------------------------------------------------- per frame
function applyEyes(s: State, flicker: number) {
  const r = s.rage
  if (s.dizzy) {
    const yellow = Math.sin(s.t * 28) > 0
    const c = yellow ? C4(1, 0.9, 0.2, 1) : C4(1, 1, 1, 1)
    const g = yellow ? C3(1, 0.85, 0.1) : C3(1, 1, 1)
    for (const e of s.eyes) {
      setMat(e.iris, c, g, 7, 0, 0.3)
      setMat(e.core, C4(1, 1, 1, 1), C3(1, 1, 0.9), yellow ? 6 : 10, 0, 0.3)
    }
  } else {
    // saturated red: low glow so the light does not blow out to yellow
    const gi = (2.2 + r * 2) * flicker
    for (const e of s.eyes) {
      setMat(e.iris, C4(0.85, 0.02, 0.02, 1), C3(1, 0.03, 0.02), gi, 0, 0.3)
      setMat(e.core, C4(1, 0.12, 0.06, 1), C3(1, 0.1, 0.04), (3.5 + r * 2.5) * flicker, 0, 0.3)
    }
  }
  if (s.faceLight) {
    const fl = LightSource.getMutableOrNull(s.faceLight)
    if (fl && s.visible) fl.intensity = (3000 + r * 7000) * flicker
  }
}

function applyRim(s: State, pulse: number) {
  const r = s.rage
  const t = s.tint
  const base = (3 + r * 6) * pulse
  const g = C3(t.r, Math.max(0, t.g - r * 0.03), Math.max(0, t.b - r * 0.02))
  const alb = C4(t.r * 0.5, t.g * 0.5, t.b * 0.5, 1)
  for (const p of s.glow) setMat(p.e, alb, g, base * p.mul)
  setMat(s.halo, C4(t.r * 0.5, t.g * 0.3, t.b * 0.3, 0.3 + r * 0.25), g, 1 + r * 2.5 * pulse, 0, 1)
  setMat(s.halo2, C4(t.r, t.g, t.b, 0.3), g, 3 + r * 5 * pulse, 0, 1)
  if (s.floorLight) {
    const fl = LightSource.getMutableOrNull(s.floorLight)
    if (fl && s.visible) {
      fl.intensity = (2000 + r * 4000) * pulse
      fl.color = g
    }
  }
}

function poseCable(s: State) {
  const t = s.t
  const whipping = s.whipT >= 0
  const u = whipping ? Math.min(1, s.whipT / WHIP_DUR) : 0
  const env = whipping ? Math.sin(Math.PI * u) : 0
  const swayAmp = 7 + s.rage * 8
  let yaw = 0
  let pitch = 12
  let px = 0, py = 0, pz = 0
  for (let i = 0; i < SEG_COUNT; i++) {
    const f = i / (SEG_COUNT - 1)
    yaw += swayAmp * Math.sin(t * 2.0 - i * 0.7) * (0.35 + f * 0.5) * 0.35
    yaw += env * 38 * Math.sin(u * 16 - i * 0.9)
    pitch = -75 + f * 175 + env * 25 * Math.sin(u * 10 - i * 0.8)
    const q = Q(pitch, yaw, 0)
    const dir = Vector3.rotate(V(0, 0, 1), q)
    const cy = py + dir.y * SEG_LEN * 0.5
    const tr = Transform.getMutable(s.segs[i])
    tr.position = V(px + dir.x * SEG_LEN * 0.5, cy, pz + dir.z * SEG_LEN * 0.5)
    tr.rotation = Quaternion.multiply(q, Q(90, 0, 0))
    px += dir.x * SEG_LEN
    py = py + dir.y * SEG_LEN
    pz += dir.z * SEG_LEN
  }
  const ld = Vector3.rotate(V(0, 0, 1), Q(pitch, yaw, 0))
  const pt = Transform.getMutable(s.plug)
  pt.position = V(px + ld.x * 0.45, py + ld.y * 0.45, pz + ld.z * 0.45)
  pt.rotation = Q(pitch, yaw, 0)
}

export function mouseTick(root: Entity, dt: number): void {
  const s = states.get(root)
  if (!s || !s.visible) return
  s.t += dt

  // standing up / lying down
  if (s.stand !== s.standTo) {
    const step = dt / 0.9
    s.stand = s.standTo > s.stand ? Math.min(s.standTo, s.stand + step) : Math.max(s.standTo, s.stand - step)
    applyPose(s)
  }

  // breathing
  const br = 1 + 0.03 * Math.sin(s.t * (1.6 + s.rage * 1.4))
  Transform.getMutable(s.body).scale = V(1 + (br - 1) * 0.6, 0.82 * br, 1.2 * (1 + (br - 1) * 0.6))

  // eyes flicker (throttled, material writes are not free)
  s.eyeTimer -= dt
  if (s.eyeTimer <= 0) {
    s.eyeTimer = s.dizzy ? 0.05 : 0.08
    const flicker = 1 + 0.12 * Math.sin(s.t * 23) * Math.sin(s.t * 7.3) + (Math.sin(s.t * 1.7) > 0.985 ? -0.4 : 0)
    applyEyes(s, flicker)
  }

  // rim glow throttled
  s.rimTimer -= dt
  if (s.rimTimer <= 0) {
    s.rimTimer = 0.12
    applyRim(s, 1 + 0.15 * Math.sin(s.t * 3))
  }

  // stars
  if (s.dizzy) Transform.getMutable(s.starsPivot).rotation = Q(0, (s.t * 220) % 360, 0)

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
