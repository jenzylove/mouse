import {
  engine, Entity, Transform, MeshRenderer, MeshCollider, Material, TextShape, Billboard,
  BillboardMode, ColliderLayer, LightSource, Tween, EasingFunction, MaterialTransparencyMode, TextAlignMode
} from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4, Color3 } from '@dcl/sdk/math'

// ---------------------------------------------------------------- public constants
export const CENTER = Vector3.create(32, 0, 34)
export const DUEL_PLAYER = Vector3.create(32, 0, 26)
export const DUEL_ENEMY = Vector3.create(32, 0, 31)
export const BIN_POS = Vector3.create(8, 0, 56)

// ---------------------------------------------------------------- helpers
type Kind = 'box' | 'cyl' | 'sph'
type Opts = { parent?: Entity; rot?: Quaternion; collide?: boolean; metal?: number; rough?: number }

const Z0 = Vector3.create(0, 0, 0)
const ONE = Vector3.create(1, 1, 1)

function mat(e: Entity, c: Color4, g?: Color3, gi = 0, metal = 0.1, rough = 0.8) {
  Material.setPbrMaterial(e, {
    albedoColor: c,
    emissiveColor: g,
    emissiveIntensity: gi,
    metallic: metal,
    roughness: rough,
    transparencyMode: c.a < 1 ? MaterialTransparencyMode.MTM_ALPHA_BLEND : MaterialTransparencyMode.MTM_OPAQUE
  })
}

function mk(kind: Kind, pos: Vector3, scale: Vector3, c: Color4, g?: Color3, gi = 0, o: Opts = {}): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: pos, scale, rotation: o.rot ?? Quaternion.Identity(), parent: o.parent })
  if (kind === 'box') MeshRenderer.setBox(e)
  else if (kind === 'cyl') MeshRenderer.setCylinder(e, 1, 1)
  else MeshRenderer.setSphere(e)
  if (o.collide) {
    if (kind === 'box') MeshCollider.setBox(e, ColliderLayer.CL_PHYSICS)
    else if (kind === 'cyl') MeshCollider.setCylinder(e, 1, 1, ColliderLayer.CL_PHYSICS)
    else MeshCollider.setSphere(e, ColliderLayer.CL_PHYSICS)
  }
  mat(e, c, g, gi, o.metal ?? 0.1, o.rough ?? 0.8)
  return e
}

function node(pos: Vector3, scale = ONE, rot?: Quaternion, parent?: Entity): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: pos, scale, rotation: rot ?? Quaternion.Identity(), parent })
  return e
}

function text(
  s: string, pos: Vector3, size: number, color: Color4 = Color4.White(),
  o: { billboard?: boolean; rot?: Quaternion; parent?: Entity; width?: number } = {}
): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: pos, rotation: o.rot ?? Quaternion.Identity(), parent: o.parent })
  TextShape.create(e, {
    text: s, fontSize: size, textColor: color, outlineWidth: 0.12, outlineColor: Color4.Black(),
    textAlign: TextAlignMode.TAM_MIDDLE_CENTER, width: o.width, height: 0
  })
  if (o.billboard) Billboard.create(e, { billboardMode: BillboardMode.BM_Y })
  return e
}

function point(pos: Vector3, color: Color3, intensity: number, range: number, parent?: Entity): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: pos, parent })
  LightSource.create(e, { type: LightSource.Type.Point({}), color, intensity, range, active: true })
  return e
}

function rect(cx: number, cz: number, w: number, d: number, t: number, y: number, c: Color4, g: Color3, gi: number, reg?: (e: Entity) => void) {
  const parts = [
    mk('box', Vector3.create(cx, y, cz - d / 2), Vector3.create(w + t, 0.03, t), c, g, gi),
    mk('box', Vector3.create(cx, y, cz + d / 2), Vector3.create(w + t, 0.03, t), c, g, gi),
    mk('box', Vector3.create(cx - w / 2, y, cz), Vector3.create(t, 0.03, d), c, g, gi),
    mk('box', Vector3.create(cx + w / 2, y, cz), Vector3.create(t, 0.03, d), c, g, gi)
  ]
  if (reg) parts.forEach(reg)
  return parts
}

const C4 = Color4.create
const C3 = Color3.create

// ---------------------------------------------------------------- mood registry
type MoodKind = 'wall' | 'grid' | 'logo' | 'glow'
type Reg = { e: Entity; kind: MoodKind; c: Color4; g: Color3; i: number }
type LightReg = { e: Entity; color: Color3; intensity: number }
const moodItems: Reg[] = []
const moodLights: LightReg[] = []

function reg(e: Entity, kind: MoodKind, c: Color4, g: Color3, i: number) {
  moodItems.push({ e, kind, c, g, i })
}
function regLight(e: Entity, color: Color3, intensity: number) {
  moodLights.push({ e, color, intensity })
}
function light(pos: Vector3, color: Color3, intensity: number, range: number, parent?: Entity) {
  const e = point(pos, color, intensity, range, parent)
  regLight(e, color, intensity)
  return e
}

export function setMood(mood: 'normal' | 'blue' | 'black'): void {
  for (const r of moodItems) {
    let c = r.c
    let g = r.g
    let i = r.i
    if (mood === 'blue') {
      if (r.kind === 'wall') { c = C4(0.05, 0.2, 0.9, 1); g = C3(0.1, 0.3, 1); i = 1.4 }
      else if (r.kind === 'grid') { c = C4(1, 1, 1, 1); g = C3(1, 1, 1); i = 1.6 }
      else if (r.kind === 'logo') { c = C4(0.7, 0.85, 1, r.c.a); g = C3(0.7, 0.85, 1); i = r.i * 0.7 }
      else { c = C4(r.c.r * 0.5, r.c.g * 0.7, Math.min(1, r.c.b + 0.4), r.c.a); g = C3(0.3, 0.55, 1); i = r.i }
    } else if (mood === 'black') {
      if (r.kind === 'glow') { c = C4(r.c.r * 0.2, r.c.g * 0.2, r.c.b * 0.2, r.c.a); i = r.i * 0.1 }
      else { c = C4(0, 0, 0, r.c.a); i = 0 }
    }
    mat(r.e, c, g, i, 0.1, 0.8)
  }
  for (const l of moodLights) {
    const ls = LightSource.getMutableOrNull(l.e)
    if (!ls) continue
    if (mood === 'normal') { ls.color = l.color; ls.intensity = l.intensity }
    else if (mood === 'blue') { ls.color = C3(0.35, 0.55, 1); ls.intensity = l.intensity }
    else ls.intensity = 0
  }
}

// ---------------------------------------------------------------- desktop
const WALL_X0 = 7
const WALL_X1 = 57
const WALL_Z0 = 11
const WALL_Z1 = 57

function folderIcon(x: number, z: number, scale: number, body: Color4, tab: Color4): Entity {
  const root = node(Vector3.create(x, 0, z), Vector3.create(scale, scale, scale))
  mk('box', Vector3.create(0, 1.3, 0), Vector3.create(3.8, 2.6, 0.9), body, C3(0.9, 0.6, 0.1), 0.25, { parent: root, collide: true })
  mk('box', Vector3.create(-1.0, 2.8, 0), Vector3.create(1.6, 0.5, 0.9), tab, C3(0.9, 0.6, 0.1), 0.25, { parent: root })
  mk('box', Vector3.create(0, 1.1, -0.47), Vector3.create(3.4, 1.9, 0.06), C4(1, 0.9, 0.45, 1), C3(1, 0.8, 0.3), 0.5, { parent: root })
  return root
}

function buildWallpaper() {
  // dark ground plane
  mk('box', Vector3.create(32, -0.05, 32), Vector3.create(64, 0.1, 64), C4(0.02, 0.02, 0.04, 1), undefined, 0, { collide: true })
  // gradient strips, deep blue (south) to teal (north)
  const n = 12
  const sz = (WALL_Z1 - WALL_Z0) / n
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const r = 0.03 + (0.0 - 0.03) * t
    const g = 0.07 + (0.5 - 0.07) * t
    const b = 0.32 + (0.5 - 0.32) * t
    const c = C4(r * 0.6, g * 0.6, b * 0.6, 1)
    const e = mk('box', Vector3.create(32, 0.02, WALL_Z0 + sz * (i + 0.5)), Vector3.create(WALL_X1 - WALL_X0, 0.04, sz + 0.02), c, C3(r, g, b), 1.1, { rough: 0.35 })
    reg(e, 'wall', c, C3(r, g, b), 1.1)
  }
  // grid
  const gc = C4(0.3, 0.8, 0.9, 1)
  const gg = C3(0.35, 0.9, 1)
  for (let x = WALL_X0; x <= WALL_X1; x += 5) {
    const e = mk('box', Vector3.create(x, 0.05, (WALL_Z0 + WALL_Z1) / 2), Vector3.create(0.08, 0.02, WALL_Z1 - WALL_Z0), gc, gg, 0.9)
    reg(e, 'grid', gc, gg, 0.9)
  }
  for (let z = WALL_Z0 + 1; z <= WALL_Z1; z += 5) {
    const e = mk('box', Vector3.create(32, 0.05, z), Vector3.create(WALL_X1 - WALL_X0, 0.02, 0.08), gc, gg, 0.9)
    reg(e, 'grid', gc, gg, 0.9)
  }
  // soft glow under the logo
  const halo = mk('cyl', Vector3.create(CENTER.x, 0.06, CENTER.z), Vector3.create(14, 0.02, 14), C4(0.2, 0.7, 0.9, 0.18), C3(0.2, 0.8, 1), 0.8)
  reg(halo, 'logo', C4(0.2, 0.7, 0.9, 0.18), C3(0.2, 0.8, 1), 0.8)
  // original logo: 2x2 rounded panes in four hues
  const panes: [number, number, Color3][] = [
    [-3.2, -3.2, C3(1, 0.35, 0.45)],
    [3.2, -3.2, C3(1, 0.8, 0.2)],
    [-3.2, 3.2, C3(0.3, 1, 0.65)],
    [3.2, 3.2, C3(0.35, 0.6, 1)]
  ]
  for (const [dx, dz, col] of panes) {
    const c = C4(col.r * 0.7, col.g * 0.7, col.b * 0.7, 1)
    const px = CENTER.x + dx
    const pz = CENTER.z + dz
    const a = mk('box', Vector3.create(px, 0.1, pz), Vector3.create(5.4, 0.08, 5.0), c, col, 1.0)
    const b = mk('box', Vector3.create(px, 0.1, pz), Vector3.create(5.0, 0.09, 5.4), c, col, 1.0)
    reg(a, 'logo', c, col, 1.0)
    reg(b, 'logo', c, col, 1.0)
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const k = mk('cyl', Vector3.create(px + sx * 2.5, 0.1, pz + sy * 2.5), Vector3.create(0.5, 0.08, 0.5), c, col, 1.0)
        reg(k, 'logo', c, col, 1.0)
      }
    }
  }
}

function buildTaskbar() {
  const dark = C4(0.04, 0.05, 0.09, 1)
  const slab = (x0: number, x1: number) =>
    mk('box', Vector3.create((x0 + x1) / 2, 0.6, 10), Vector3.create(x1 - x0, 1.2, 2.5), dark, undefined, 0, { collide: true, metal: 0.8, rough: 0.15 })
  slab(7, 29)
  slab(35, 57)
  // glowing edge strip on the front face
  const edge = (x0: number, x1: number) => {
    const c = C4(0.1, 0.5, 0.7, 1)
    const e = mk('box', Vector3.create((x0 + x1) / 2, 1.22, 10), Vector3.create(x1 - x0, 0.05, 2.5), c, C3(0.2, 0.8, 1), 1.2)
    reg(e, 'glow', c, C3(0.2, 0.8, 1), 1.2)
  }
  edge(7, 29)
  edge(35, 57)
  // start button
  const sc = C4(0.1, 0.5, 0.7, 1)
  const start = mk('cyl', Vector3.create(10, 1.3, 10), Vector3.create(0.95, 0.2, 0.95), sc, C3(0.2, 0.9, 1), 2.2)
  reg(start, 'glow', sc, C3(0.2, 0.9, 1), 2.2)
  light(Vector3.create(10, 3, 10), C3(0.2, 0.9, 1), 1500, 9)
  // tiles
  const tiles: [number, Color3][] = [[14, C3(1, 0.5, 0.3)], [17, C3(0.4, 1, 0.6)], [20, C3(0.7, 0.5, 1)], [23, C3(1, 0.85, 0.3)]]
  for (const [x, col] of tiles) {
    const c = C4(col.r * 0.5, col.g * 0.5, col.b * 0.5, 1)
    const e = mk('box', Vector3.create(x, 1.3, 10), Vector3.create(1.8, 0.2, 1.6), c, col, 1.0)
    reg(e, 'glow', c, col, 1.0)
  }
  // clock
  text('23:59', Vector3.create(53, 1.6, 8.7), 1.4, C4(0.8, 1, 1, 1), { rot: Quaternion.fromEulerDegrees(60, 0, 0) })
  text('Mouse.exe', Vector3.create(25.5, 1.55, 8.7), 0.8, C4(0.7, 0.9, 1, 1), { rot: Quaternion.fromEulerDegrees(60, 0, 0) })
}

function buildBin() {
  const root = node(BIN_POS)
  const g = C3(0.3, 1, 0.55)
  const c = C4(0.1, 0.4, 0.25, 1)
  mk('cyl', Vector3.create(0, 0.1, 0), Vector3.create(1.8, 0.2, 1.8), C4(0.05, 0.1, 0.08, 1), g, 0.4, { parent: root, collide: true })
  const inner = mk('cyl', Vector3.create(0, 1.9, 0), Vector3.create(1.6, 3.5, 1.6), C4(0.2, 1, 0.5, 0.12), g, 0.5, { parent: root })
  reg(inner, 'glow', C4(0.2, 1, 0.5, 0.12), g, 0.5)
  const n = 14
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const slat = mk('box', Vector3.create(Math.sin(a) * 1.85, 2.0, Math.cos(a) * 1.85), Vector3.create(0.16, 3.8, 0.28), c, g, 0.9, { parent: root, rot: Quaternion.fromEulerDegrees(0, (a * 180) / Math.PI, 0) })
    reg(slat, 'glow', c, g, 0.9)
    if (i % 2 === 0) {
      const rim = mk('box', Vector3.create(Math.sin(a) * 1.85, 3.95, Math.cos(a) * 1.85), Vector3.create(0.4, 0.2, 0.9), c, g, 1.4, { parent: root, rot: Quaternion.fromEulerDegrees(0, (a * 180) / Math.PI, 0) })
      reg(rim, 'glow', c, g, 1.4)
    }
  }
  // a collider so it reads as solid
  const col = engine.addEntity()
  Transform.create(col, { position: Vector3.create(0, 1.9, 0), scale: Vector3.create(1.9, 3.8, 1.9), parent: root })
  MeshCollider.setCylinder(col, 1, 1, ColliderLayer.CL_PHYSICS)
  light(Vector3.create(0, 2.5, 0), g, 1800, 9, root)
  text('Recycle Bin', Vector3.create(BIN_POS.x, 5.0, BIN_POS.z), 1.8, C4(0.7, 1, 0.8, 1), { billboard: true })
}

function buildIcons() {
  // My Files
  folderIcon(56, 22, 1, C4(0.9, 0.65, 0.12, 1), C4(0.8, 0.55, 0.1, 1))
  text('My Files', Vector3.create(56, 0.9, 20.4), 1.6, Color4.White(), { billboard: true })

  // Notes.txt
  const nr = node(Vector3.create(56, 0, 34))
  mk('box', Vector3.create(0, 1.9, 0), Vector3.create(2.8, 3.8, 0.5), C4(0.92, 0.92, 0.88, 1), C3(0.9, 0.9, 0.8), 0.15, { parent: nr, collide: true })
  mk('box', Vector3.create(1.05, 3.45, -0.3), Vector3.create(0.8, 0.8, 0.12), C4(0.45, 0.45, 0.5, 1), undefined, 0, { parent: nr, rot: Quaternion.fromEulerDegrees(0, 0, 45) })
  for (let i = 0; i < 5; i++) {
    mk('box', Vector3.create(-0.1, 2.7 - i * 0.55, -0.28), Vector3.create(i === 4 ? 1.2 : 2.0, 0.14, 0.06), C4(0.25, 0.3, 0.4, 1), undefined, 0, { parent: nr })
  }
  text('Notes.txt', Vector3.create(56, 0.9, 32.4), 1.6, Color4.White(), { billboard: true })

  // Game.exe
  const gr = node(Vector3.create(56, 0, 46))
  mk('box', Vector3.create(0, 1.5, 0), Vector3.create(4, 3, 1), C4(0.25, 0.1, 0.4, 1), C3(0.6, 0.2, 1), 0.3, { parent: gr, collide: true })
  mk('box', Vector3.create(0, 1.5, -0.52), Vector3.create(3.2, 2.2, 0.06), C4(0.1, 0.5, 0.6, 1), C3(0.2, 1, 1), 1.3, { parent: gr })
  mk('box', Vector3.create(-0.8, 1.5, -0.58), Vector3.create(1.0, 0.3, 0.06), C4(1, 1, 1, 1), C3(1, 1, 1), 1.5, { parent: gr })
  mk('box', Vector3.create(-0.8, 1.5, -0.58), Vector3.create(0.3, 1.0, 0.06), C4(1, 1, 1, 1), C3(1, 1, 1), 1.5, { parent: gr })
  mk('sph', Vector3.create(0.8, 1.7, -0.6), Vector3.create(0.5, 0.5, 0.2), C4(1, 0.3, 0.5, 1), C3(1, 0.3, 0.5), 2, { parent: gr })
  mk('sph', Vector3.create(1.3, 1.3, -0.6), Vector3.create(0.5, 0.5, 0.2), C4(1, 0.9, 0.3, 1), C3(1, 0.9, 0.3), 2, { parent: gr })
  text('Game.exe', Vector3.create(56, 0.9, 44.4), 1.6, Color4.White(), { billboard: true })

  // Browser globe at the top
  const br = node(Vector3.create(34, 0, 58))
  mk('sph', Vector3.create(0, 2.4, 0), Vector3.create(3.6, 3.6, 3.6), C4(0.1, 0.3, 0.6, 1), C3(0.2, 0.6, 1), 0.7, { parent: br, collide: true })
  mk('cyl', Vector3.create(0, 2.4, 0), Vector3.create(1.9, 0.12, 1.9), C4(0.5, 0.9, 1, 1), C3(0.5, 0.9, 1), 1.6, { parent: br })
  mk('box', Vector3.create(0, 2.4, 0), Vector3.create(0.12, 3.7, 0.12), C4(0.5, 0.9, 1, 1), C3(0.5, 0.9, 1), 1.6, { parent: br })
  text('Browser', Vector3.create(34, 0.6, 55.9), 1.6, Color4.White(), { billboard: true })
}

function buildPopups() {
  const defs: { p: Vector3; tilt: [number, number, number]; title: string; lines: string[] }[] = [
    { p: Vector3.create(8, 14, 60), tilt: [4, 10, -3], title: 'Error', lines: ['Cursor has stopped', 'responding.'] },
    { p: Vector3.create(30, 17, 63), tilt: [-3, -6, 2], title: 'Warning', lines: ['Delete all files?', 'This cannot be undone.'] },
    { p: Vector3.create(52, 13, 58), tilt: [3, -12, 4], title: 'Update', lines: ['Installing 1 of 1', 'Do not look away.'] },
    { p: Vector3.create(3, 11, 36), tilt: [2, 25, -2], title: 'Alert', lines: ['Someone is', 'watching you.'] },
    { p: Vector3.create(61, 12, 36), tilt: [-2, -25, 3], title: 'Virus.exe', lines: ['You have 1 new', 'problem.'] }
  ]
  for (const d of defs) {
    const root = node(d.p, ONE, Quaternion.fromEulerDegrees(d.tilt[0], d.tilt[1], d.tilt[2]))
    mk('box', Vector3.create(0, 0, 0), Vector3.create(7, 4.4, 0.2), C4(0.85, 0.87, 0.92, 1), C3(0.8, 0.85, 1), 0.25, { parent: root })
    mk('box', Vector3.create(0, 1.85, -0.12), Vector3.create(7, 0.7, 0.12), C4(0.1, 0.25, 0.85, 1), C3(0.2, 0.4, 1), 1.2, { parent: root })
    mk('box', Vector3.create(3.05, 1.85, -0.2), Vector3.create(0.55, 0.55, 0.1), C4(0.9, 0.1, 0.12, 1), C3(1, 0.1, 0.1), 1.8, { parent: root })
    mk('box', Vector3.create(3.05, 1.85, -0.27), Vector3.create(0.34, 0.07, 0.04), Color4.White(), C3(1, 1, 1), 1, { parent: root, rot: Quaternion.fromEulerDegrees(0, 0, 45) })
    mk('box', Vector3.create(3.05, 1.85, -0.27), Vector3.create(0.34, 0.07, 0.04), Color4.White(), C3(1, 1, 1), 1, { parent: root, rot: Quaternion.fromEulerDegrees(0, 0, -45) })
    text(d.title, Vector3.create(-2.3, 1.85, -0.22), 0.9, Color4.White(), { parent: root, width: 3 })
    text(d.lines[0], Vector3.create(0, 0.6, -0.2), 0.9, C4(0.05, 0.05, 0.15, 1), { parent: root, width: 6 })
    text(d.lines[1], Vector3.create(0, -0.2, -0.2), 0.9, C4(0.05, 0.05, 0.15, 1), { parent: root, width: 6 })
    mk('box', Vector3.create(1.8, -1.45, -0.2), Vector3.create(1.6, 0.6, 0.1), C4(0.7, 0.72, 0.8, 1), undefined, 0, { parent: root })
    text('OK', Vector3.create(1.8, -1.45, -0.27), 0.8, C4(0.05, 0.05, 0.15, 1), { parent: root, width: 1.5 })
    light(Vector3.create(d.p.x, d.p.y, d.p.z - 3), C3(0.35, 0.5, 1), 1200, 14)
  }
}

export function buildDesktop(): void {
  buildWallpaper()
  buildTaskbar()
  buildBin()
  buildIcons()
  buildPopups()

  // duel spot rings
  const pc = C4(0.1, 0.6, 0.7, 1)
  const pg = C3(0.2, 0.95, 1)
  const ec = C4(0.7, 0.1, 0.12, 1)
  const eg = C3(1, 0.15, 0.2)
  rect(DUEL_PLAYER.x, DUEL_PLAYER.z - 0.4, 6, 3.4, 0.14, 0.08, pc, pg, 2.5, (e) => reg(e, 'glow', pc, pg, 2.5))
  rect(DUEL_ENEMY.x, DUEL_ENEMY.z + 0.4, 6, 3.4, 0.14, 0.08, ec, eg, 2.5, (e) => reg(e, 'glow', ec, eg, 2.5))

  // lights
  const spot = engine.addEntity()
  Transform.create(spot, { position: Vector3.create(CENTER.x, 28, CENTER.z - 10), rotation: Quaternion.fromEulerDegrees(70, 0, 0) })
  LightSource.create(spot, { type: LightSource.Type.Spot({ innerAngle: 28, outerAngle: 50 }), color: C3(0.75, 0.9, 1), intensity: 70000, range: 70, shadow: false, active: true })
  regLight(spot, C3(0.75, 0.9, 1), 70000)
  light(Vector3.create(10, 8, 20), C3(0.2, 0.7, 1), 3500, 22)
  light(Vector3.create(54, 8, 20), C3(0.9, 0.3, 0.8), 3500, 22)
  light(Vector3.create(10, 8, 50), C3(0.3, 1, 0.6), 3500, 22)
  light(Vector3.create(54, 8, 50), C3(0.4, 0.5, 1), 3500, 22)
  light(Vector3.create(CENTER.x, 6, CENTER.z), C3(0.4, 0.8, 1), 3000, 20)

  // title
  text('MOUSE.EXE', Vector3.create(32, 7, 9), 9, C4(0.85, 1, 1, 1), { billboard: true })
  text("Don't get deleted.", Vector3.create(32, 3.8, 9), 3, C4(1, 0.4, 0.45, 1), { billboard: true })
}

// ---------------------------------------------------------------- cursor
const BITMAP = [
  'B',
  'BB',
  'BWB',
  'BWWB',
  'BWWWB',
  'BWWWWB',
  'BWWWWWB',
  'BWWWWWWB',
  'BWWWWWWWB',
  'BWWWWWWWWB',
  'BWWWWWWWWWB',
  'BWWWWWWBBBBB',
  'BWWWBWWB',
  'BWWB BWWB',
  'BWB  BWWB',
  'BB    BWWB',
  'B     BWWB',
  '       BWWB',
  '        BB'
]
const VOX = 0.8
const TILT = 55
const TIP_LIFT = 0.67
const shadows = new Map<Entity, Entity>()

export function createCursor(): Entity {
  const root = node(Vector3.create(32, TIP_LIFT, 40))
  const pivot = node(Vector3.create(0, 0, 0), ONE, Quaternion.fromEulerDegrees(-TILT, 0, 0), root)
  const black = C4(0.02, 0.02, 0.03, 1)
  const white = C4(0.95, 0.95, 1, 1)
  const wg = C3(0.85, 0.92, 1)
  BITMAP.forEach((row, r) => {
    let i = 0
    while (i < row.length) {
      const ch = row[i]
      if (ch === ' ') { i++; continue }
      let j = i
      while (j + 1 < row.length && row[j + 1] === ch) j++
      const w = (j - i + 1) * VOX
      const x = ((i + j) / 2) * VOX
      if (ch === 'B') {
        mk('box', Vector3.create(x, 0, r * VOX), Vector3.create(w, 1.2, VOX), black, undefined, 0, { parent: pivot, metal: 0.6, rough: 0.2 })
      } else {
        mk('box', Vector3.create(x, 0.06, r * VOX), Vector3.create(w, 1.3, VOX), white, wg, 0.45, { parent: pivot, rough: 0.5 })
      }
      i = j + 1
    }
  })
  // glow inside the body
  point(Vector3.create(3.2, 1.6, 6.5), C3(0.8, 0.9, 1), 4500, 16, pivot)
  // floor shadow
  const sh = mk('cyl', Vector3.create(32, 0.04, 43), Vector3.create(4, 0.02, 4), C4(0, 0, 0, 0.45))
  shadows.set(root, sh)
  return root
}

export function setCursorPose(root: Entity, tip: Vector3, height: number): void {
  const t = Transform.getMutable(root)
  t.position = Vector3.create(tip.x, tip.y + height + TIP_LIFT, tip.z)
  const sh = shadows.get(root)
  if (sh) {
    const r = Math.min(9, 3 + height * 0.5)
    const s = Transform.getMutable(sh)
    s.position = Vector3.create(tip.x + 2.5, tip.y + 0.04, tip.z + 3 + Math.min(height, 6) * 0.2)
    s.scale = Vector3.create(r, 0.02, r * 1.3)
  }
}

// ---------------------------------------------------------------- wheel
type Wheel = { spin: Entity; light: Entity; on: boolean; angle: number }
const wheels = new Map<Entity, Wheel>()
let wheelSystem = false

export function createWheel(): Entity {
  const root = node(Vector3.create(32, 0, 34), Vector3.create(0, 0, 0))
  const spin = node(Vector3.create(0, 2.4, 0), ONE, undefined, root)
  const n = 8
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const k = (i + 1) / n
    const s = 0.3 + 0.35 * k
    mk('sph', Vector3.create(Math.cos(a) * 2, Math.sin(a) * 2, 0), Vector3.create(s, s, s), C4(0.3 * k, 0.6 * k, 1 * k, 1), C3(0.4, 0.8, 1), 0.4 + 3 * k, { parent: spin })
  }
  const l = point(Vector3.create(0, 2.4, -1), C3(0.4, 0.8, 1), 0, 10, root)
  wheels.set(root, { spin, light: l, on: false, angle: 0 })
  if (!wheelSystem) {
    wheelSystem = true
    engine.addSystem((dt: number) => {
      for (const w of wheels.values()) {
        if (!w.on) continue
        w.angle = (w.angle - 260 * dt) % 360
        Transform.getMutable(w.spin).rotation = Quaternion.fromEulerDegrees(0, 0, w.angle)
      }
    })
  }
  return root
}

export function showWheel(root: Entity, on: boolean): void {
  const w = wheels.get(root)
  if (!w) return
  w.on = on
  const t = Transform.getMutable(root)
  t.scale = on ? Vector3.create(1, 1, 1) : Vector3.create(0, 0, 0)
  const ls = LightSource.getMutableOrNull(w.light)
  if (ls) ls.intensity = on ? 2500 : 0
}

// ---------------------------------------------------------------- uninstall button
export function createUninstallButton(): Entity {
  const root = node(Vector3.create(32, 0, 20))
  mk('cyl', Vector3.create(0, 0.03, 0), Vector3.create(3.1, 0.06, 3.1), C4(0.6, 0.1, 0.1, 1), C3(1, 0.2, 0.2), 1.8, { parent: root })
  mk('cyl', Vector3.create(0, 0.07, 0), Vector3.create(2.75, 0.1, 2.75), C4(0.08, 0.02, 0.03, 1), undefined, 0, { parent: root })
  mk('cyl', Vector3.create(0, 0.075, 0), Vector3.create(2.4, 0.15, 2.4), C4(0.8, 0.05, 0.08, 1), C3(1, 0.1, 0.12), 2.2, { parent: root, collide: true, rough: 0.3 })
  text('UNINSTALL', Vector3.create(0, 0.17, 0), 2.6, Color4.White(), { parent: root, rot: Quaternion.fromEulerDegrees(90, 0, 0), width: 5 })
  point(Vector3.create(0, 2, 0), C3(1, 0.15, 0.15), 1800, 9, root)
  return root
}

// ---------------------------------------------------------------- power button
const powerLights = new Map<Entity, Entity>()

export function createPowerButton(): Entity {
  const root = node(Vector3.create(32, 0, 34), Vector3.create(0, 0, 0))
  mk('cyl', Vector3.create(0, 0.25, 0), Vector3.create(3.25, 0.5, 3.25), C4(0.1, 0.5, 0.6, 1), C3(0.2, 0.9, 1), 1.6, { parent: root })
  mk('cyl', Vector3.create(0, 0.3, 0), Vector3.create(3.0, 0.6, 3.0), C4(0.04, 0.05, 0.08, 1), undefined, 0, { parent: root, collide: true, metal: 0.7, rough: 0.2 })
  const wc = C4(0.9, 1, 1, 1)
  const wg = C3(0.7, 1, 1)
  const segs = 20
  for (let i = 0; i < segs; i++) {
    const a = 35 + (290 * i) / (segs - 1)
    const r = (a * Math.PI) / 180
    mk('box', Vector3.create(Math.sin(r) * 1.7, 0.65, Math.cos(r) * 1.7), Vector3.create(0.5, 0.12, 0.6), wc, wg, 2.5, { parent: root, rot: Quaternion.fromEulerDegrees(0, a, 0) })
  }
  mk('box', Vector3.create(0, 0.65, 0.8), Vector3.create(0.5, 0.12, 1.9), wc, wg, 2.5, { parent: root })
  const l = point(Vector3.create(0, 2, 0), C3(0.5, 0.95, 1), 0, 12, root)
  powerLights.set(root, l)
  return root
}

export function raisePowerButton(root: Entity, at: Vector3): void {
  const t = Transform.getMutable(root)
  t.position = Vector3.create(at.x, at.y - 0.9, at.z)
  t.scale = Vector3.create(1, 1, 1)
  Tween.deleteFrom(root)
  Tween.create(root, {
    mode: Tween.Mode.Move({ start: Vector3.create(at.x, at.y - 0.9, at.z), end: Vector3.create(at.x, at.y, at.z) }),
    duration: 1400,
    easingFunction: EasingFunction.EF_EASEOUTQUAD
  })
  const l = powerLights.get(root)
  const ls = l ? LightSource.getMutableOrNull(l) : null
  if (ls) ls.intensity = 2500
}

// ---------------------------------------------------------------- winner icons
let winnerEntities: Entity[] = []

function fmtTime(ms: number): string {
  const s = Math.max(0, ms) / 1000
  const m = Math.floor(s / 60)
  const rest = s - m * 60
  return `${m}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`
}

export function setWinnerIcons(rows: { name: string; timeMs: number }[]): void {
  for (const e of winnerEntities) engine.removeEntity(e)
  winnerEntities = []
  rows.slice(0, 5).forEach((r, i) => {
    const z = 20 + i * 6
    const root = node(Vector3.create(6, 0, z), Vector3.create(0.8, 0.8, 0.8))
    mk('box', Vector3.create(0, 1.3, 0), Vector3.create(3.6, 2.6, 0.9), C4(0.9, 0.65, 0.12, 1), C3(0.9, 0.6, 0.1), 0.3, { parent: root })
    mk('box', Vector3.create(-1.0, 2.8, 0), Vector3.create(1.6, 0.5, 0.9), C4(0.8, 0.55, 0.1, 1), C3(0.9, 0.6, 0.1), 0.3, { parent: root })
    mk('box', Vector3.create(0, 1.1, -0.47), Vector3.create(3.2, 1.8, 0.06), C4(1, 0.9, 0.45, 1), C3(1, 0.8, 0.3), 0.6, { parent: root })
    const rank = text(`${i + 1}`, Vector3.create(0, 1.1, -0.55), 2.4, C4(0.35, 0.2, 0.02, 1), { parent: root, width: 2 })
    const name = text(r.name.length > 14 ? r.name.slice(0, 13) + '.' : r.name, Vector3.create(6, 0.95, z - 0.9), 1.3, Color4.White(), { billboard: true, width: 6 })
    const time = text(fmtTime(r.timeMs), Vector3.create(6, 0.4, z - 0.9), 1.1, C4(0.5, 1, 0.9, 1), { billboard: true, width: 6 })
    winnerEntities.push(root, rank, name, time)
    // children of root need removing too
  })
  // track children via query on parent
  const all: Entity[] = []
  for (const [e, t] of engine.getEntitiesWith(Transform)) {
    if (t.parent && winnerEntities.indexOf(t.parent) >= 0) all.push(e)
  }
  winnerEntities.push(...all)
}

// ---------------------------------------------------------------- target marker
export function createTarget(): Entity {
  const root = node(Vector3.create(32, 0.1, 34), Vector3.create(0, 0, 0))
  const c = C4(0.8, 0.05, 0.08, 1)
  const g = C3(1, 0.1, 0.12)
  const n = 28
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    mk('box', Vector3.create(Math.sin(a) * 2.4, 0, Math.cos(a) * 2.4), Vector3.create(0.22, 0.04, 0.62), c, g, 3, { parent: root, rot: Quaternion.fromEulerDegrees(0, (a * 180) / Math.PI, 0) })
  }
  for (const s of [-1, 1]) {
    mk('box', Vector3.create(s * 1.8, 0, 0), Vector3.create(1.8, 0.04, 0.14), c, g, 3, { parent: root })
    mk('box', Vector3.create(0, 0, s * 1.8), Vector3.create(0.14, 0.04, 1.8), c, g, 3, { parent: root })
  }
  mk('cyl', Vector3.create(0, 0, 0), Vector3.create(0.22, 0.04, 0.22), c, g, 3.5, { parent: root })
  return root
}

// ---------------------------------------------------------------- drag box
export function createDragBox(): Entity {
  const root = node(Vector3.create(32, 0.12, 30), Vector3.create(0, 0, 0))
  mk('box', Vector3.create(0.5, 0, 0.5), Vector3.create(1, 0.02, 1), C4(0.2, 0.5, 1, 0.35), C3(0.2, 0.5, 1), 0.8, { parent: root })
  const c = C4(0.4, 0.75, 1, 1)
  const g = C3(0.4, 0.8, 1)
  const t = 0.025
  mk('box', Vector3.create(0.5, 0.01, 0), Vector3.create(1, 0.03, t), c, g, 3, { parent: root })
  mk('box', Vector3.create(0.5, 0.01, 1), Vector3.create(1, 0.03, t), c, g, 3, { parent: root })
  mk('box', Vector3.create(0, 0.01, 0.5), Vector3.create(t, 0.03, 1), c, g, 3, { parent: root })
  mk('box', Vector3.create(1, 0.01, 0.5), Vector3.create(t, 0.03, 1), c, g, 3, { parent: root })
  return root
}

void Z0
