import {
  engine, Entity, Transform, MeshRenderer, MeshCollider, Material, TextShape, Billboard,
  BillboardMode, ColliderLayer, LightSource
} from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4, Color3 } from '@dcl/sdk/math'
import { CENTER, ARENA_RADIUS, PYLON_RADIUS, GATE_POS } from './config'

export function mat(e: Entity, color: Color4, glow?: Color3, intensity = 0, metallic = 0.1, roughness = 0.8) {
  Material.setPbrMaterial(e, {
    albedoColor: color,
    emissiveColor: glow,
    emissiveIntensity: intensity,
    metallic,
    roughness
  })
}

function piece(pos: Vector3, scale: Vector3, kind: 'box' | 'cyl' | 'sphere', color: Color4, glow?: Color3, intensity = 0, collide = true, rot?: Quaternion): Entity {
  const e = engine.addEntity()
  Transform.create(e, { position: pos, scale, rotation: rot ?? Quaternion.Identity() })
  if (kind === 'box') MeshRenderer.setBox(e)
  else if (kind === 'cyl') MeshRenderer.setCylinder(e, 1, 1)
  else MeshRenderer.setSphere(e)
  if (collide) {
    if (kind === 'box') MeshCollider.setBox(e, ColliderLayer.CL_PHYSICS)
    else if (kind === 'cyl') MeshCollider.setCylinder(e, 1, 1, ColliderLayer.CL_PHYSICS)
    else MeshCollider.setSphere(e, ColliderLayer.CL_PHYSICS)
  }
  mat(e, color, glow, intensity)
  return e
}

const STONE = Color4.create(0.13, 0.12, 0.16, 1)
const STONE_DARK = Color4.create(0.06, 0.06, 0.08, 1)
const GOLD = Color3.create(1, 0.72, 0.25)
const CYAN = Color3.create(0.2, 0.95, 1)

export type Pylon = { root: Entity; crystal: Entity; plate: Entity; pos: Vector3; top: Vector3; light: Entity }
export const pylons: Pylon[] = []
export let gatePlate: Entity

export function buildArena() {
  // ground outside the arena
  piece(Vector3.create(32, -0.05, 32), Vector3.create(64, 0.1, 64), 'box', STONE_DARK)
  // arena disc, slightly raised
  piece(Vector3.create(CENTER.x, 0.0, CENTER.z), Vector3.create(ARENA_RADIUS + 1, 0.12, ARENA_RADIUS + 1), 'cyl', STONE)
  // inner rings (decor, no collision)
  for (const [r, g] of [[ARENA_RADIUS + 1.02, 2.2], [11, 0.9], [5, 1.6]] as const) {
    piece(Vector3.create(CENTER.x, 0.07, CENTER.z), Vector3.create(r, 0.02, r), 'cyl', Color4.create(0.3, 0.22, 0.1, 1), GOLD, g, false)
    piece(Vector3.create(CENTER.x, 0.075, CENTER.z), Vector3.create(r - 0.35, 0.02, r - 0.35), 'cyl', STONE, undefined, 0, false)
  }
  // the giant's dais
  piece(Vector3.create(CENTER.x, 0.25, CENTER.z), Vector3.create(4.2, 0.5, 4.2), 'cyl', Color4.create(0.09, 0.08, 0.11, 1))

  // colonnade of broken pillars
  const n = 14
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.11
    // leave the south side open for the gate
    if (Math.abs(Math.sin(a) + 1) < 0.08 && Math.cos(a) > -0.3 && Math.cos(a) < 0.3) continue
    const r = ARENA_RADIUS + 3.5
    const h = 6 + ((i * 7) % 5) * 1.6
    const x = CENTER.x + Math.cos(a) * r
    const z = CENTER.z + Math.sin(a) * r
    if (z < 10 && Math.abs(x - 32) < 6) continue
    piece(Vector3.create(x, h / 2, z), Vector3.create(1.3, h, 1.3), 'box', STONE)
    piece(Vector3.create(x, h + 0.2, z), Vector3.create(1.8, 0.4, 1.8), 'box', STONE_DARK)
    piece(Vector3.create(x, 0.6, z), Vector3.create(1.9, 0.3, 1.9), 'box', Color4.create(0.25, 0.18, 0.08, 1), GOLD, 0.6, false)
  }

  // floating debris above the arena
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4
    const r = 8 + ((i * 13) % 14)
    piece(
      Vector3.create(CENTER.x + Math.cos(a) * r, 16 + ((i * 5) % 9), CENTER.z + Math.sin(a) * r),
      Vector3.create(0.6 + (i % 3) * 0.5, 0.5 + (i % 2) * 0.6, 0.7 + (i % 4) * 0.3),
      'box', STONE, undefined, 0, false,
      Quaternion.fromEulerDegrees(i * 31, i * 47, i * 11)
    )
  }

  // pylons on the diagonals
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    const x = CENTER.x + Math.cos(a) * PYLON_RADIUS
    const z = CENTER.z + Math.sin(a) * PYLON_RADIUS
    const root = piece(Vector3.create(x, 3, z), Vector3.create(0.9, 6, 0.9), 'box', STONE)
    piece(Vector3.create(x, 0.3, z), Vector3.create(2.2, 0.6, 2.2), 'box', STONE_DARK)
    const crystal = piece(Vector3.create(x, 7, z), Vector3.create(1.3, 1.3, 1.3), 'sphere', Color4.create(0.1, 0.2, 0.25, 1), CYAN, 0.2, false)
    const plate = piece(Vector3.create(x - Math.cos(a) * 2.2, 0.09, z - Math.sin(a) * 2.2), Vector3.create(1.6, 0.04, 1.6), 'cyl', Color4.create(0.1, 0.2, 0.25, 1), CYAN, 0.2, false)
    const light = engine.addEntity()
    Transform.create(light, { position: Vector3.create(x, 7.5, z) })
    LightSource.create(light, { type: LightSource.Type.Point({}), color: CYAN, intensity: 0, range: 14, active: true })
    pylons.push({ root, crystal, plate, pos: Vector3.create(x, 0, z), top: Vector3.create(x, 7, z), light })
  }

  // the gate (start plate) on the south edge
  gatePlate = piece(Vector3.create(GATE_POS.x, 0.1, GATE_POS.z), Vector3.create(2.4, 0.05, 2.4), 'cyl', Color4.create(0.3, 0.2, 0.05, 1), GOLD, 2.5, false)
  piece(Vector3.create(GATE_POS.x - 3.2, 3, GATE_POS.z), Vector3.create(0.8, 6, 0.8), 'box', STONE)
  piece(Vector3.create(GATE_POS.x + 3.2, 3, GATE_POS.z), Vector3.create(0.8, 6, 0.8), 'box', STONE)
  piece(Vector3.create(GATE_POS.x, 6.2, GATE_POS.z), Vector3.create(7.4, 0.6, 0.9), 'box', STONE_DARK, GOLD, 0.15)

  // warm light on the giant and the gate
  const bossLight = engine.addEntity()
  Transform.create(bossLight, { position: Vector3.create(CENTER.x, 26, CENTER.z - 8), rotation: Quaternion.fromEulerDegrees(70, 0, 0) })
  LightSource.create(bossLight, { type: LightSource.Type.Spot({ innerAngle: 25, outerAngle: 45 }), color: GOLD, intensity: 60000, range: 60, shadow: true, active: true })
  const gateLight = engine.addEntity()
  Transform.create(gateLight, { position: Vector3.create(GATE_POS.x, 4, GATE_POS.z) })
  LightSource.create(gateLight, { type: LightSource.Type.Point({}), color: GOLD, intensity: 3000, range: 10, active: true })

  const title = engine.addEntity()
  Transform.create(title, { position: Vector3.create(GATE_POS.x, 7.6, GATE_POS.z) })
  TextShape.create(title, { text: 'EFFIGY', fontSize: 6, textColor: Color4.create(1, 0.8, 0.35, 1), outlineWidth: 0.2, outlineColor: Color4.Black() })
  Billboard.create(title, { billboardMode: BillboardMode.BM_Y })

  const sub = engine.addEntity()
  Transform.create(sub, { position: Vector3.create(GATE_POS.x, 1.8, GATE_POS.z - 2.2) })
  TextShape.create(sub, { text: 'Stand on the gold circle to fight', fontSize: 2, textColor: Color4.White(), outlineWidth: 0.15, outlineColor: Color4.Black() })
  Billboard.create(sub, { billboardMode: BillboardMode.BM_Y })
}

export function setPylonLit(index: number, lit: boolean) {
  const p = pylons[index]
  const c = lit ? Color4.create(0.2, 0.9, 1, 1) : Color4.create(0.1, 0.2, 0.25, 1)
  mat(p.crystal, c, CYAN, lit ? 6 : 0.2)
  mat(p.plate, c, CYAN, lit ? 4 : 0.2)
  LightSource.getMutable(p.light).intensity = lit ? 8000 : 0
}

export function setGateLit(lit: boolean) {
  mat(gatePlate, Color4.create(0.3, 0.2, 0.05, 1), GOLD, lit ? 2.5 : 0.1)
}
