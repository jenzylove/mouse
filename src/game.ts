import {
  engine, Entity, Transform, MeshRenderer, AvatarShape, inputSystem, InputAction, PointerEventType, InputModifier,
  Material, TextShape, Billboard, BillboardMode, VirtualCamera, MainCamera, LightSource, MeshCollider
} from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4, Color3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/src/players'
import { triggerEmote, movePlayerTo } from '~system/RestrictedActions'
import { state, WAVES, POWER, PowerId } from './state'
import { play, musicOn } from './sfx'
import { loadBoard, startRun, finishRun } from './crown'
import { createWheel, showWheel, createPowerButton, raisePowerButton, setMood, setWinnerIcons, createTarget } from './world'
import {
  createMouseScaled, placeMouse, placeMouseAt, mouseTick, pressButton, spinWheel, setRage, whipCable,
  setMouseVisible, setDizzy, setMouseTint, standUp, setShell
} from './mouse'
import { createBug, createAd, placeEnemy, enemyTick, hitFlash, killBurst, removeEnemy } from './enemies'

// ================================================================ helpers
let clock = 0
let timers: { at: number; fn: () => void; tag: number }[] = []
let gen = 0
function later(secs: number, fn: () => void) {
  timers.push({ at: clock + secs, fn, tag: gen })
}
function cancelTimers() {
  gen++
  timers = []
}
function playerPos(): Vector3 {
  return Transform.getOrNull(engine.PlayerEntity)?.position ?? Vector3.create(32, 0, 4)
}
function flat(a: Vector3, b: Vector3) {
  const dx = a.x - b.x
  const dz = a.z - b.z
  return Math.sqrt(dx * dx + dz * dz)
}
function rand(a: number, b: number) {
  return a + Math.random() * (b - a)
}
function clampArena(p: Vector3): Vector3 {
  return Vector3.create(Math.max(10, Math.min(54, p.x)), 0, Math.max(15, Math.min(55, p.z)))
}
function yawTo(from: Vector3, to: Vector3) {
  return (Math.atan2(to.x - from.x, to.z - from.z) * 180) / Math.PI
}
function banner(text: string, secs = 2.2) {
  state.banner = text
  state.bannerT = secs
}
function popup(title: string, body: string, secs = 3.2) {
  state.popupTitle = title
  state.popupBody = body
  state.popupT = secs
}
function emote(id: string) {
  triggerEmote({ predefinedEmote: id }).catch(() => {})
}
function lockMovement(on: boolean) {
  if (on) InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableWalk: true, disableJog: true, disableRun: true, disableJump: true }) })
  else InputModifier.deleteFrom(engine.PlayerEntity)
}
function teleport(pos: Vector3, look: Vector3) {
  movePlayerTo({ newRelativePosition: pos, cameraTarget: look, avatarTarget: look }).catch(() => {})
}
function pressed(a: InputAction) {
  return inputSystem.isTriggered(a, PointerEventType.PET_DOWN)
}

type Look = { name: string; address: string; bodyShape: string; wearables: string[]; skin?: Color3; hair?: Color3; eye?: Color3 }
let me: Look | null = null
function readMe(): Look | null {
  const p = getPlayer()
  if (!p || !p.avatar) return null
  return {
    name: p.name || 'Player',
    address: p.userId || '',
    bodyShape: p.avatar.bodyShapeUrn,
    wearables: [...(p.wearables || [])],
    skin: p.avatar.skinColor as Color3 | undefined,
    hair: p.avatar.hairColor as Color3 | undefined,
    eye: p.avatar.eyesColor as Color3 | undefined
  }
}

// ================================================================ camera shots
let shotCam: Entity
let shotLook: Entity
function setupCamera() {
  shotLook = engine.addEntity()
  Transform.create(shotLook, { position: Vector3.create(32, 2.5, 50) })
  shotCam = engine.addEntity()
  Transform.create(shotCam, { position: Vector3.create(32, 5, 36) })
  VirtualCamera.create(shotCam, { lookAtEntity: shotLook, defaultTransition: { transitionMode: VirtualCamera.Transition.Time(1) } })
}
function cinematic(on: boolean, look?: Vector3, from?: Vector3) {
  if (on) {
    if (look) Transform.getMutable(shotLook).position = look
    if (from) Transform.getMutable(shotCam).position = from
  }
  const v = on ? (shotCam as number) : undefined
  const m = MainCamera.getMutableOrNull(engine.CameraEntity)
  if (m) m.virtualCameraEntity = v
  else MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: v })
  lockMovement(on)
}

// ================================================================ name tag
let tag: Entity
function setupTag() {
  tag = engine.addEntity()
  Transform.create(tag, { position: Vector3.create(32, 2.6, 4) })
  TextShape.create(tag, { text: '', fontSize: 2, textColor: Color4.create(0.6, 0.95, 1, 1), outlineWidth: 0.2, outlineColor: Color4.Black() })
  Billboard.create(tag, { billboardMode: BillboardMode.BM_Y })
}

// ================================================================ the boss
const HOME = Vector3.create(32, 0, 55)
// the Mouse is only on screen before the game, in the opening shot and in the boss fight
let mouseShown = true
let mouseY = 0
let mAnim: 'none' | 'leap' = 'none'
let leapFrom = Vector3.create(32, 0, 55)
let mAnimT = 0
let betweenAt = -1
let bossLand = Vector3.create(32, 0, 34)
const BOSS_SCALE = 1.6
let mouse: Entity
let target: Entity
const SHOCK_SEGS = 24
const shockSegs: Entity[] = []
let shockR = 0
let shockOn = false
let shockAt = Vector3.create(32, 0, 40)

const B = {
  pos: Vector3.create(HOME.x, 0, HOME.z),
  yaw: 180,
  mode: 'throne' as 'throne' | 'stalk' | 'lock' | 'pounce' | 'dizzy',
  t: 0,
  from: Vector3.create(32, 0, 50),
  aim: Vector3.create(32, 0, 40),
  next: 0,
  dizzyFor: 0,
  nextAds: 0
}

function showTarget(at: Vector3, on: boolean, size = 1) {
  const t = Transform.getMutable(target)
  t.position = Vector3.create(at.x, 0.08, at.z)
  t.scale = on ? Vector3.create(size, 1, size) : Vector3.Zero()
}
function startShock(at: Vector3) {
  shockAt = Vector3.create(at.x, 0, at.z)
  shockR = 0.5
  shockOn = true
}
function tickShock(dt: number) {
  if (!shockOn) return
  shockR += dt * 16
  const len = ((2 * Math.PI * shockR) / SHOCK_SEGS) * 0.9
  for (let i = 0; i < SHOCK_SEGS; i++) {
    const a = (i / SHOCK_SEGS) * Math.PI * 2
    const t = Transform.getMutable(shockSegs[i])
    t.position = Vector3.create(shockAt.x + Math.sin(a) * shockR, 0.3, shockAt.z + Math.cos(a) * shockR)
    t.rotation = Quaternion.fromEulerDegrees(0, (a * 180) / Math.PI, 0)
    t.scale = Vector3.create(len, 0.5, 0.3)
  }
  if (shockR > 7) {
    shockOn = false
    for (const s of shockSegs) Transform.getMutable(s).scale = Vector3.Zero()
  }
}

// ================================================================ enemies (waves)
type Foe = {
  e: Entity
  kind: 'bug' | 'mini' | 'ad'
  hp: number
  pos: Vector3
  y: number
  t: number
  mode: 'drop' | 'move' | 'lock' | 'hop' | 'rest'
  aim: Vector3
  cool: number
  from: Vector3
  ring: Entity | null
  mark: Entity | null
}
let foes: Foe[] = []

function spawnFoe(kind: Foe['kind'], at: Vector3) {
  const e = kind === 'bug' ? createBug() : kind === 'ad' ? createAd() : createMouseScaled(0.5, false)
  if (kind === 'mini') setMouseTint(e, 1, 0.5, 0.1)
  const f: Foe = { e, kind, hp: kind === 'bug' ? 2 : kind === 'mini' ? 3 : 1, pos: at, y: 16, t: 0, mode: 'drop', aim: at, cool: kind === 'mini' ? 1.5 + foes.filter((g) => g.kind === 'mini').length * 1.4 : rand(1, 2), from: at, ring: null, mark: null }
  if (kind !== 'mini') {
    const m = engine.addEntity()
    Transform.create(m, { position: Vector3.create(at.x, 20, at.z), scale: Vector3.create(0.18, 5, 0.18) })
    MeshRenderer.setCylinder(m, 1, 1)
    const c = kind === 'bug' ? Color3.create(1, 0.15, 0.1) : Color3.create(1, 0.8, 0.1)
    Material.setPbrMaterial(m, { albedoColor: Color4.create(c.r, c.g, c.b, 0.55), emissiveColor: c, emissiveIntensity: 4 })
    f.mark = m
  }
  foes.push(f)
  placeFoe(f, playerPos())
}
function placeFoe(f: Foe, look: Vector3) {
  const yaw = yawTo(f.pos, look)
  if (f.kind === 'mini') placeMouseAt(f.e, Vector3.create(f.pos.x, f.y, f.pos.z), yaw)
  else placeEnemy(f.e, Vector3.create(f.pos.x, f.y, f.pos.z), yaw)
  if (f.mark) {
    const t = Transform.getMutable(f.mark)
    t.position = Vector3.create(f.pos.x, f.y + 4.2, f.pos.z)
    t.scale = foes.length <= 2 ? Vector3.create(0.18, 5, 0.18) : Vector3.Zero()
  }
}
function dropMark(f: Foe) {
  if (f.mark) engine.removeEntity(f.mark)
  f.mark = null
}
function dropRing(f: Foe) {
  if (f.ring) engine.removeEntity(f.ring)
  f.ring = null
}
function clearFoes() {
  for (const f of foes) {
    dropRing(f)
    dropMark(f)
    removeEnemy(f.e)
  }
  foes = []
}

// each wave drops in small groups from the sky; the next group comes when you have almost cleared this one
const WAVE_GROUPS: Foe['kind'][][][] = [
  [['bug', 'bug'], ['bug', 'bug'], ['bug']],
  [['ad', 'ad'], ['bug', 'ad', 'bug'], ['ad', 'bug']]
]
let groups: Foe['kind'][][] = []
let nextGroupAt = -1
function dropGroup() {
  const g = groups.shift()
  if (!g) return
  const p0 = playerPos()
  const toward = Math.atan2(B.pos.x - p0.x, B.pos.z - p0.z)
  whipCable(mouse)
  pressButton(mouse, 'left')
  play('whip')
  later(0.15, () => play('alarm'))
  g.forEach((kind, k) => {
    const a = toward + (k - (g.length - 1) / 2) * 0.7
    let q = clampArena(Vector3.create(p0.x + Math.sin(a) * 7, 0, p0.z + Math.cos(a) * 7))
    if (flat(q, HOME) < 7) q = clampArena(Vector3.create(p0.x - Math.sin(a) * 7, 0, p0.z - Math.cos(a) * 7))
    later(0.5 + k * 0.45, () => spawnFoe(kind, q))
  })
}

function startWave(i: number) {
  state.phase = 'wave'
  state.wave = i
  betweenAt = -1
  clearFoes()
  groups = WAVE_GROUPS[i].map((g) => [...g])
  state.total = groups.reduce((n, g) => n + g.length, 0)
  state.left = state.total
  spinWheel(mouse, true)
  later(1.2, () => spinWheel(mouse, false))
  play('roar')
  musicOn(true, 'arena')
  if (i === 0) {
    if (state.guideDone) popup('Mouse.exe', `Wave 1: BUGS!
They drop from the sky. Walk up to one and press E.
Two hits kill a Bug.`, 4)
    else {
      state.guide = 'Press E to STRIKE'
      state.guideSub = 'Walk up to a Bug and press E (or click). Two hits kill one.'
    }
  } else {
    popup('Mouse.exe', `Wave 2: POP-UP ADS!
They fly at you. Press E when one is close.
One hit closes an ad.`, 4)
  }
  nextGroupAt = -1
  later(1.4, () => dropGroup())
}

function hurtPlayer(reason: string, from?: Vector3) {
  if (invuln > 0 || state.phase === 'lost') return
  if (state.phase === 'boss' && state.bossHp <= 0) return
  state.hearts--
  invuln = 1.2
  state.flash = 0.5
  play('hurt')
  emote('getHit')
  banner(state.hearts > 0 ? `${reason}  (${state.hearts} ${state.hearts === 1 ? 'heart' : 'hearts'} left)` : reason, 1.8)
  if (from) {
    const p = playerPos()
    const d = Math.max(0.1, flat(p, from))
    const to = clampArena(Vector3.create(p.x + ((p.x - from.x) / d) * 4, 0, p.z + ((p.z - from.z) / d) * 4))
    movePlayerTo({ newRelativePosition: to }).catch(() => {})
  }
  if (state.hearts <= 0) lose()
}

function tickFoes(dt: number, p: Vector3) {
  if (state.phase === 'wave' && groups.length && foes.length <= 1) {
    if (nextGroupAt < 0) nextGroupAt = clock + (foes.length ? 2.5 : 1.2)
    else if (clock >= nextGroupAt) {
      nextGroupAt = -1
      dropGroup()
    }
  }
  for (let i = foes.length - 1; i >= 0; i--) {
    const f = foes[i]
    f.t += dt
    f.cool -= dt
    let moving = false
    if (f.mode === 'drop') {
      const k = Math.min(1, f.t / 0.75)
      const restY = f.kind === 'ad' ? 1.4 : 0
      f.y = restY + (16 - restY) * (1 - k * k)
      if (k >= 1) {
        f.mode = 'move'
        f.y = restY
        f.cool = f.kind === 'ad' ? 1.2 : 1.0
        play('thud')
      }
      placeFoe(f, p)
      continue
    }
    if (f.kind === 'bug') {
      const d = flat(f.pos, p)
      if (d > 1.0) {
        const sp = state.guideDone ? 2.6 : 1.4
        const k = Math.min(1, (sp * dt) / d)
        f.pos = clampArena(Vector3.create(f.pos.x + (p.x - f.pos.x) * k, 0, f.pos.z + (p.z - f.pos.z) * k))
        moving = true
      }
      if (d < 1.3 && f.cool <= 0 && state.guideDone) {
        f.cool = 1.6
        hurtPlayer('A Bug bit you!')
        if (state.phase === 'lost') return
      }
    } else if (f.kind === 'ad') {
      const d = flat(f.pos, p)
      if (d > 0.8) {
        const k = Math.min(1, ((state.phase === 'boss' ? 2.4 : 3.2) * dt) / d)
        f.pos = clampArena(Vector3.create(f.pos.x + (p.x - f.pos.x) * k, 0, f.pos.z + (p.z - f.pos.z) * k))
      }
      f.y = 1.4 + Math.sin(f.t * 3) * 0.3
      moving = true
      if (d < 1.2 && f.cool <= 0) {
        f.cool = state.phase === 'boss' ? 3 : 1.8
        hurtPlayer('A pop-up ad hit you! Press E to close it')
        if (state.phase === 'lost') return
      }
    } else {
      // mini mouse: walk up, lock a red circle, hop onto it, sit dizzy
      if (f.mode === 'move') {
        const d = flat(f.pos, p)
        if (d > 5) {
          const k = Math.min(1, (2.4 * dt) / d)
          f.pos = clampArena(Vector3.create(f.pos.x + (p.x - f.pos.x) * k, 0, f.pos.z + (p.z - f.pos.z) * k))
          moving = true
        }
        if (f.cool <= 0 && d < 9) {
          f.mode = 'lock'
          f.t = 0
          f.aim = Vector3.create(p.x, 0, p.z)
          const ring = engine.addEntity()
          Transform.create(ring, { position: Vector3.create(f.aim.x, 0.07, f.aim.z), scale: Vector3.create(1.9, 0.02, 1.9) })
          MeshRenderer.setCylinder(ring, 1, 1)
          Material.setPbrMaterial(ring, { albedoColor: Color4.create(1, 0.1, 0.1, 0.5), emissiveColor: Color3.create(1, 0.1, 0.1), emissiveIntensity: 3 })
          f.ring = ring
          play('lock')
        }
      } else if (f.mode === 'lock') {
        if (f.t > 1.3) {
          f.mode = 'hop'
          f.t = 0
          f.from = f.pos
        }
      } else if (f.mode === 'hop') {
        const k = Math.min(1, f.t / 0.35)
        f.pos = Vector3.create(f.from.x + (f.aim.x - f.from.x) * k, 0, f.from.z + (f.aim.z - f.from.z) * k)
        f.y = Math.sin(k * Math.PI) * 1.8
        if (k >= 1) {
          f.y = 0
          f.mode = 'rest'
          f.t = 0
          play('click')
          dropRing(f)
          if (flat(p, f.aim) < 1.6) hurtPlayer('A Mini Mouse landed on you! Step out of the red circle', f.aim)
          if (state.phase === 'lost') return
          setDizzy(f.e, true)
        }
      } else {
        if (f.t > 2.8) {
          setDizzy(f.e, false)
          f.mode = 'move'
          f.cool = rand(1.2, 2.2)
        }
      }
    }
    // keep foes from stacking on each other
    for (const g of foes) {
      if (g === f) continue
      const d = flat(f.pos, g.pos)
      if (d < 1.3 && d > 0.01) f.pos = Vector3.create(f.pos.x + ((f.pos.x - g.pos.x) / d) * 0.04, 0, f.pos.z + ((f.pos.z - g.pos.z) / d) * 0.04)
    }
    placeFoe(f, p)
    if (f.kind !== 'mini') enemyTick(f.e, dt, moving)
  }
}

// ================================================================ striking
let strikeCool = 0
let eyeHits = 0
function strike() {
  if (strikeCool > 0) return
  if (state.phase !== 'wave' && state.phase !== 'boss') return
  strikeCool = 0.38
  emote('punch')
  const p = playerPos()
  let hitSomething = false
  // one strike hits the nearest enemy in reach
  let best = -1
  let bestD = 2.8
  for (let i = 0; i < foes.length; i++) {
    if (foes[i].mode === 'drop') continue
    const d = flat(foes[i].pos, p)
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  if (best >= 0) {
    const f = foes[best]
    hitSomething = true
    f.hp--
    if (f.kind !== 'mini') hitFlash(f.e)
    if (f.hp <= 0) {
      killBurst(Vector3.create(f.pos.x, f.y + 0.6, f.pos.z))
      play('delete')
      dropRing(f)
      dropMark(f)
      removeEnemy(f.e)
      foes.splice(best, 1)
      if (state.phase === 'wave') state.left--
      if (!state.guideDone) {
        state.guideDone = true
        state.guide = ''
        banner('Got one! Careful, now they bite back', 2)
      }
      if (state.left <= 0 && state.phase === 'wave') waveCleared()
    }
  }
  if (state.phase === 'boss' && B.mode === 'dizzy' && flat(B.pos, p) < 5.5 && eyeHits < 3) {
    hitSomething = true
    eyeHits++
    damageBoss(4, 'You hit its EYES!')
  }
  play(hitSomething ? 'punch' : 'guard')
}

// ================================================================ claims
let reward: Entity | null = null
let rewardLight: Entity | null = null
let rewardPos = Vector3.create(32, 0, 30)
function waveCleared() {
  state.phase = 'claim'
  const id = WAVES[state.wave].reward
  const p = playerPos()
  rewardPos = clampArena(Vector3.create(p.x, 0, p.z + 4 > 44 ? p.z - 4 : p.z + 4))
  reward = engine.addEntity()
  Transform.create(reward, { position: Vector3.create(rewardPos.x, 1.3, rewardPos.z), scale: Vector3.create(1.2, 1.2, 1.2) })
  MeshRenderer.setBox(reward)
  Material.setPbrMaterial(reward, { albedoColor: Color4.create(0.3, 0.95, 1, 1), emissiveColor: Color3.create(0.3, 0.95, 1), emissiveIntensity: 6 })
  rewardLight = engine.addEntity()
  Transform.create(rewardLight, { position: Vector3.create(rewardPos.x, 3, rewardPos.z) })
  LightSource.create(rewardLight, { type: LightSource.Type.Point({}), color: Color3.create(0.3, 0.95, 1), intensity: 8000, range: 10, active: true })
  play('progress')
  banner(`WAVE CLEARED! Grab the ${POWER[id].name} power`, 3)
  state.hearts = state.maxHearts
}
function claimReward() {
  const id = WAVES[state.wave].reward
  if (reward) engine.removeEntity(reward)
  if (rewardLight) engine.removeEntity(rewardLight)
  reward = null
  rewardLight = null
  state.owned[id] = true
  state.claimCard = id
  state.claimT = 3.5
  play('pickup')
  state.phase = 'between'
}

// ================================================================ boss fight
function startBossIntro() {
  state.bossStage = true
  setDizzy(mouse, false)
  showTarget(B.aim, false)
  clearFoes()
  state.phase = 'bossIntro'
  // it lands about 13 m in front of you, toward the middle of the desktop
  const pp = playerPos()
  const mid = Vector3.create(32, 0, 34)
  const dm = Math.max(0.1, flat(pp, mid))
  let land = dm > 13 ? Vector3.create(pp.x + ((mid.x - pp.x) / dm) * 13, 0, pp.z + ((mid.z - pp.z) / dm) * 13) : Vector3.create(pp.x + 0, 0, pp.z + 13)
  land = clampArena(land)
  if (flat(land, pp) < 9) land = clampArena(Vector3.create(pp.x - (land.x - pp.x), 0, pp.z - (land.z - pp.z)))
  B.yaw = yawTo(HOME, pp)
  const dl = Math.max(0.1, flat(pp, land))
  const back = Vector3.create(pp.x - ((land.x - pp.x) / dl) * 6, 5, pp.z - ((land.z - pp.z) / dl) * 6)
  cinematic(true, Vector3.create(land.x, 6, land.z), back)
  setMouseVisible(mouse, true)
  standUp(mouse, true)
  mouseShown = true
  leapFrom = Vector3.create(HOME.x, 0, HOME.z)
  B.pos = Vector3.create(HOME.x, 0, HOME.z)
  bossLand = land
  mouseY = 0
  mAnim = 'leap'
  mAnimT = -0.6
  setRage(mouse, 0.8)
  spinWheel(mouse, true)
  whipCable(mouse)
  musicOn(false)
  play('roar')
  popup('Mouse.exe', `You beat my creatures.\nNow I delete ${state.playerName}.exe myself.`, 3.2)
  // when it lands it switches to DARK MODE
  later(1.4, () => {
    setShell(mouse, true)
    setMouseTint(mouse, 1, 0.02, 0.15)
    play('roar')
  })
  later(3.0, () => {
    cinematic(false)
    spinWheel(mouse, false)
    musicOn(true, 'boss')
    placeUninstall()
    showCard('BEAT THE MOUSE', [
      'Find the red UNINSTALL button on the floor and stand on it.',
      'The Mouse aims a RED CIRCLE at you. Run off the button before it lands!',
      'It slams its own UNINSTALL button: each slam takes a quarter of its health.',
      'After every landing it is DIZZY: run in close and press E to hit its eyes.',
      'Press 1 for CUT (stuns it) and 2 for DELETE (a big hit up close).'
    ], () => {
      state.phase = 'bossIntro'
      play('crowd')
      state.vsT = 2.6
      later(2.4, () => startBossFight())
    }, 'rules')
  })
}

let powerTipShown = false
function startBossFight() {
  powerTipShown = false
  state.guide = ''
  state.hearts = state.maxHearts
  state.phase = 'boss'
  Transform.getMutable(throneBlock).scale = Vector3.Zero()
  B.mode = 'stalk'
  B.next = clock + 2.5
  B.nextAds = clock + 9
  state.used = { copy: false, cut: false, del: false }
}

// ---------------- the UNINSTALL button: lure the Mouse into clicking it
let uninstall: Entity
let uninstallLabel: Entity
let uninstallLight: Entity
let uninstallPos = Vector3.create(32, 0, 30)
function setupUninstall() {
  uninstall = engine.addEntity()
  Transform.create(uninstall, { position: Vector3.create(32, -5, 30), scale: Vector3.create(4.2, 0.35, 4.2) })
  MeshRenderer.setCylinder(uninstall, 0.5, 0.5)
  Material.setPbrMaterial(uninstall, { albedoColor: Color4.create(0.85, 0.05, 0.05, 1), emissiveColor: Color3.create(1, 0.05, 0.03), emissiveIntensity: 3, roughness: 0.3 })
  uninstallLabel = engine.addEntity()
  Transform.create(uninstallLabel, { position: Vector3.create(32, -5, 30) })
  TextShape.create(uninstallLabel, { text: 'UNINSTALL', fontSize: 4, textColor: Color4.create(1, 1, 1, 1), outlineWidth: 0.25, outlineColor: Color4.create(0.5, 0, 0, 1) })
  Billboard.create(uninstallLabel, { billboardMode: BillboardMode.BM_Y })
  uninstallLight = engine.addEntity()
  Transform.create(uninstallLight, { position: Vector3.create(32, -5, 30) })
  LightSource.create(uninstallLight, { type: LightSource.Type.Point({}), color: Color3.create(1, 0.1, 0.05), intensity: 6000, range: 8, active: false })
}
function placeUninstall() {
  // somewhere in the open, away from the Mouse, about 9 m from you
  const p = playerPos()
  let best = Vector3.create(32, 0, 30)
  let bestScore = -999
  for (let i = 0; i < 16; i++) {
    const q = clampArena(Vector3.create(rand(14, 50), 0, rand(18, 48)))
    const score = Math.min(flat(q, B.pos), 16) - Math.abs(flat(q, p) - 9) * 0.8
    if (flat(q, B.pos) > 8 && score > bestScore) {
      bestScore = score
      best = q
    }
  }
  uninstallPos = best
  Transform.getMutable(uninstall).position = Vector3.create(best.x, 0.18, best.z)
  Transform.getMutable(uninstallLabel).position = Vector3.create(best.x, 2.6, best.z)
  Transform.getMutable(uninstallLight).position = Vector3.create(best.x, 1.5, best.z)
  const l = LightSource.getMutableOrNull(uninstallLight)
  if (l) l.active = true
}
function hideUninstall() {
  if (!uninstall) return
  uninstallPos = Vector3.create(-100, 0, -100)
  Transform.getMutable(uninstall).position = Vector3.create(32, -5, 30)
  Transform.getMutable(uninstallLabel).position = Vector3.create(32, -5, 30)
  const l = LightSource.getMutableOrNull(uninstallLight)
  if (l) l.active = false
}

function damageBoss(n: number, why: string) {
  if (state.phase !== 'boss') return
  if (state.bossHp <= 0) return
  state.bossHp = Math.max(0, state.bossHp - n)
  setRage(mouse, 1 - state.bossHp / 100)
  play('progress')
  banner(`${why}  -${n}`, 1.4)
  if (state.bossHp <= 0) later(0.6, () => startFreeze())
}

let decoy: Entity | null = null
let decoyLeft = 0
function spawnDecoy() {
  const at = playerPos()
  decoy = engine.addEntity()
  Transform.create(decoy, { position: Vector3.create(at.x, 0, at.z) })
  const l = me ?? readMe()
  AvatarShape.create(decoy, {
    id: 'copy-of-you',
    name: `${state.playerName} (copy)`,
    bodyShape: l?.bodyShape ?? 'urn:decentraland:off-chain:base-avatars:BaseMale',
    wearables: l?.wearables ?? [],
    skinColor: l?.skin,
    hairColor: l?.hair,
    eyeColor: l?.eye,
    emotes: [],
    expressionTriggerId: 'wave',
    expressionTriggerTimestamp: 1
  })
  decoyLeft = 8
}
function clearDecoy() {
  if (decoy) engine.removeEntity(decoy)
  decoy = null
}

export function usePower(id: PowerId) {
  if (state.phase !== 'boss') return
  if (!state.owned[id]) {
    banner(`You did not claim ${POWER[id].name}`, 1.4)
    return
  }
  if (state.used[id]) return
  if (id === 'del' && flat(B.pos, playerPos()) > 10) {
    banner('Get closer to the Mouse to use DELETE', 1.6)
    return
  }
  state.used[id] = true
  play('power')
  if (id === 'copy') {
    spawnDecoy()
    banner('COPY! It wants your copy now', 1.8)
  } else if (id === 'cut') {
    whipCable(mouse)
    B.mode = 'dizzy'
    eyeHits = 0
    B.t = 0
    B.dizzyFor = 6
    showTarget(B.aim, false)
    setDizzy(mouse, true)
    banner('CUT! Its cable is cut: STUNNED. Hit its eyes!', 2.2)
  } else {
    killBurst(Vector3.create(B.pos.x, 2, B.pos.z))
    damageBoss(34, 'DELETE!')
  }
}

function bossTick(dt: number, p: Vector3) {
  if (decoy) {
    decoyLeft -= dt
    if (decoyLeft <= 0) clearDecoy()
  }
  const prey = decoy ? Transform.get(decoy).position : p
  const angry = state.bossHp < 50
  state.dizzy = B.mode === 'dizzy'
  switch (B.mode) {
    case 'stalk': {
      const d = flat(B.pos, prey)
      if (d > 9) {
        const k = Math.min(1, ((angry ? 5 : 4) * dt) / d)
        B.pos = clampArena(Vector3.create(B.pos.x + (prey.x - B.pos.x) * k, 0, B.pos.z + (prey.z - B.pos.z) * k))
      }
      B.yaw = yawTo(B.pos, prey)
      const onBtn = flat(prey, uninstallPos) < 2.6
      if (clock >= B.next && (onBtn || decoy || clock >= B.next + 5)) {
        B.mode = 'lock'
        B.t = 0
        B.aim = Vector3.create(prey.x, 0, prey.z)
        showTarget(B.aim, true, 1.45)
        play('lock')
      }
      state.hint = flat(p, uninstallPos) < 2.4 ? 'Good! Wait for the red circle, then RUN off the button' : 'Stand on the red UNINSTALL button'
      break
    }
    case 'lock': {
      B.t += dt
      B.yaw = yawTo(B.pos, B.aim)
      if (B.t >= (angry ? 0.8 : 1.0)) {
        B.mode = 'pounce'
        B.t = 0
        B.from = B.pos
        whipCable(mouse)
      }
      state.hint = 'RUN! Get out of the red circle'
      break
    }
    case 'pounce': {
      B.t += dt
      const k = Math.min(1, B.t / 0.32)
      B.pos = Vector3.create(B.from.x + (B.aim.x - B.from.x) * k, 0, B.from.z + (B.aim.z - B.from.z) * k)
      if (k >= 1) {
        showTarget(B.aim, false)
        play('click')
        startShock(B.aim)
        pressButton(mouse, 'left')
        play('slam')
        if (flat(p, B.aim) < 3.2) hurtPlayer('The Mouse landed on you! Run out of the red circle', B.aim)
        if (state.phase !== 'boss') return
        let free = false
        if (flat(B.aim, uninstallPos) < 2.8) {
          // it clicked its own UNINSTALL button
          state.uninstalls++
          state.flash = 0.2
          play('crowd')
          hideUninstall()
          damageBoss(25, `IT CLICKED UNINSTALL! (${state.uninstalls} of 4)`)
          if (state.phase !== 'boss') return
          free = true
          if (state.bossHp > 0) later(1.4, () => {
            if (state.phase === 'boss') placeUninstall()
          })
        }
        if (decoy && flat(Transform.get(decoy).position, B.aim) < 3.2) {
          clearDecoy()
          play('delete')
          free = true
        }
        B.mode = 'dizzy'
        eyeHits = 0
        B.t = 0
        B.dizzyFor = free ? 3.4 : angry ? 1.8 : 2.2
        setDizzy(mouse, true)
      }
      break
    }
    case 'dizzy': {
      B.t += dt
      const near = flat(B.pos, p) < 10
      const canDel = state.owned.del && !state.used.del
      const canCut = state.owned.cut && !state.used.cut
      if (state.bossHp <= 0) state.hint = ''
      else if (canDel && near) state.hint = 'Press 2 now: DELETE it! One big hit'
      else if (canDel) state.hint = 'Run close, then press 2 for DELETE (a big hit)'
      else if (canCut) state.hint = 'Press 1 now: CUT its cable, it stays stunned for 6 seconds'
      else state.hint = 'It is DIZZY! Run in close and press E to hit its eyes'
      if (!powerTipShown && state.bossHp > 0 && (canDel || canCut)) {
        powerTipShown = true
        state.guide = canDel ? 'Press 2: DELETE' : 'Press 1: CUT'
        state.guideSub = 'Use the powers you claimed while it is dizzy. 1 CUT keeps it stunned. 2 DELETE is a big hit up close.'
        later(3.5, () => {
          state.guide = ''
        })
      }
      if (B.t >= B.dizzyFor) {
        setDizzy(mouse, false)
        B.mode = 'stalk'
        B.next = clock + (angry ? 1.6 : 2.2)
      }
      break
    }
    default:
      break
  }
  const hop = B.mode === 'pounce' ? Math.sin(Math.min(1, B.t / 0.32) * Math.PI) * 3 : 0
  placeMouseAt(mouse, Vector3.create(B.pos.x, hop, B.pos.z), B.yaw)

  // it keeps spitting pop-up ads at you
  if (clock >= B.nextAds && foes.length < 1 && B.mode === 'stalk') {
    spawnFoe('ad', clampArena(Vector3.create(B.pos.x + rand(-3, 3), 0, B.pos.z + rand(-3, 3))))
    B.nextAds = clock + (angry ? 12 : 15)
    banner('It spits a pop-up ad at you!', 1.4)
  }
}

// ================================================================ finale
let wheel: Entity
let powerBtn: Entity
let beacon: Entity
const trail: Entity[] = []
function setupBeacon() {
  beacon = engine.addEntity()
  Transform.create(beacon, { position: Vector3.create(32, -30, 30), scale: Vector3.create(1.6, 40, 1.6) })
  MeshRenderer.setCylinder(beacon, 1, 1)
  Material.setPbrMaterial(beacon, { albedoColor: Color4.create(0.2, 1, 0.5, 0.35), emissiveColor: Color3.create(0.2, 1, 0.45), emissiveIntensity: 5 })
  for (let i = 0; i < 7; i++) {
    const d = engine.addEntity()
    Transform.create(d, { position: Vector3.create(32, -5, 30), scale: Vector3.create(0.45, 0.45, 0.45) })
    MeshRenderer.setSphere(d)
    Material.setPbrMaterial(d, { albedoColor: Color4.create(0.3, 1, 0.55, 1), emissiveColor: Color3.create(0.2, 1, 0.45), emissiveIntensity: 6 })
    trail.push(d)
  }
}
function showBeacon(on: boolean) {
  if (!beacon) return
  Transform.getMutable(beacon).position = on ? Vector3.create(powerPos.x, 20, powerPos.z) : Vector3.create(32, -30, 30)
  if (!on) for (const d of trail) Transform.getMutable(d).position = Vector3.create(32, -5, 30)
}
function tickTrail(p: Vector3) {
  const dx = powerPos.x - p.x
  const dz = powerPos.z - p.z
  const len = Math.sqrt(dx * dx + dz * dz)
  for (let i = 0; i < trail.length; i++) {
    const k = ((i + 1) * 1.8 + ((clock * 3) % 1.8)) / Math.max(len, 0.1)
    const t = Transform.getMutable(trail[i])
    t.position = k < 1 ? Vector3.create(p.x + dx * k, 0.35, p.z + dz * k) : Vector3.create(32, -5, 30)
  }
}
let wheelPos = Vector3.create(32, 0, 40)
let powerPos = Vector3.create(32, 0, 46)
function startFreeze() {
  if (state.phase !== 'boss') return
  state.phase = 'frozen'
  state.dizzy = false
  hideUninstall()
  clearFoes()
  clearDecoy()
  showTarget(B.aim, false)
  setDizzy(mouse, true)
  setRage(mouse, 0)
  play('freeze')
  musicOn(false)
  setMood('blue')
  state.tint = 'blue'
  popup('Mouse.exe (Not Responding)', 'The Mouse froze!\nFollow the green light: lead the spinning wheel onto the POWER button.', 5)
  wheelPos = Vector3.create(B.pos.x, 0, B.pos.z - 3)
  showWheel(wheel, true)
  const p = playerPos()
  powerPos = clampArena(Vector3.create(p.x + (p.x > 32 ? -12 : 12), 0, Math.max(20, Math.min(48, p.z))))
  raisePowerButton(powerBtn, powerPos)
  showBeacon(true)
}
let shrinkT = -1
function shutdown() {
  state.phase = 'shutdown'
  state.dizzy = false
  showBeacon(false)
  showWheel(wheel, false)
  state.elapsed = (clock - state.t0) * 1000
  // camera on the Mouse: it spins and shrinks away as it is uninstalled
  const pp = playerPos()
  cinematic(true, Vector3.create(B.pos.x, 4, B.pos.z), Vector3.create(pp.x + (pp.x - B.pos.x) * 0.25, 5, pp.z + (pp.z - B.pos.z) * 0.25))
  setDizzy(mouse, false)
  spinWheel(mouse, true)
  play('roar')
  shrinkT = 0
  later(1.5, () => {
    shrinkT = -1
    setMouseVisible(mouse, false)
    cinematic(false)
    play('shutdown')
    setMood('black')
    state.tint = 'black'
  })
  const full = ['Shutting down...', '', 'Mouse.exe deleted.', `Winner: ${state.playerName}`].join('\n')
  state.typed = ''
  let i = 0
  const typeNext = () => {
    if (i > full.length) return
    state.typed = full.slice(0, i)
    i++
    later(0.045, typeNext)
  }
  later(3.1, typeNext)
  later(5.3, () => {
    play('win')
    play('crowd')
    emote('Victory')
  })
  state.result = 'Saving your time...'
  if (me) finishRun(me.address, me.name, 5, () => loadBoard(() => setWinnerIcons(state.board)))
  else state.result = 'Your avatar could not be read, so this time was not saved.'
  later(17.5, () => resetToIntro())
}

// ================================================================ losing, quitting, resetting
let retryStage: 'wave' | 'boss' = 'wave'
function lose() {
  retryStage = state.phase === 'boss' ? 'boss' : 'wave'
  cancelTimers()
  state.phase = 'lost'
  state.retryIn = 5
  clearFoes()
  clearDecoy()
  hideUninstall()
  showTarget(B.aim, false)
  setDizzy(mouse, false)
  musicOn(false)
  play('lose')
  state.popupT = 0
  state.guide = ''
  lockMovement(true)
}
function retry() {
  state.popupT = 0
  lockMovement(false)
  state.hearts = state.maxHearts
  if (retryStage === 'boss') {
    state.bossHp = 100
    state.uninstalls = 0
    startBossIntro()
  } else {
    B.pos = Vector3.create(HOME.x, 0, HOME.z)
    startWave(state.wave)
  }
}

export function quitGame() {
  if (state.phase === 'intro' || state.phase === 'shutdown') return
  resetToIntro()
  state.popupT = 0
  popup('Game closed', 'Walk toward the Mouse to play again.', 3)
}
function resetToIntro() {
  armed = false
  cancelTimers()
  spinWheel(mouse, false)
  clearFoes()
  clearDecoy()
  if (reward) engine.removeEntity(reward)
  if (rewardLight) engine.removeEntity(rewardLight)
  reward = null
  rewardLight = null
  showTarget(B.aim, false)
  showWheel(wheel, false)
  Transform.getMutable(powerBtn).scale = Vector3.Zero()
  showBeacon(false)
  cinematic(false)
  teleport(Vector3.create(32, 0, 4), Vector3.create(32, 1, 30))
  setMood('normal')
  musicOn(false)
  state.phase = 'intro'
  state.tint = ''
  state.typed = ''
  state.result = ''
  state.guide = ''
  state.claimCard = ''
  state.cardTitle = ''
  afterCard = null
  B.pos = Vector3.create(HOME.x, 0, HOME.z)
  B.mode = 'throne'
  Transform.getMutable(throneBlock).scale = Vector3.create(8, 3, 12)
  mouseShown = true
  mouseY = 0
  mAnim = 'none'
  betweenAt = -1
  setMouseVisible(mouse, true)
  setDizzy(mouse, false)
  setRage(mouse, 0.25)
  setShell(mouse, false)
  setMouseTint(mouse, 1, 0.07, 0.05)
  standUp(mouse, false)
  hideUninstall()
  state.vsT = 0
  state.dizzy = false
  shrinkT = -1
  lockMovement(false)
}

function startGame() {
  cancelTimers()
  me = readMe() ?? me
  state.playerName = me?.name ?? 'You'
  state.t0 = clock
  state.owned = { copy: false, cut: false, del: false }
  state.used = { copy: false, cut: false, del: false }
  state.hearts = state.maxHearts
  state.bossHp = 100
  state.uninstalls = 0
  state.bossStage = false
  state.dizzy = false
  shrinkT = -1
  state.guideDone = false
  state.wave = 0
  musicOn(false)
  if (me) startRun(me.address, me.name)
  state.phase = 'bossIntro'
  // camera on the Mouse: it is lying on the desk like a normal mouse... then it stands up
  cinematic(true, Vector3.create(HOME.x, 6, HOME.z), Vector3.create(32, 3.5, 36))
  setRage(mouse, 0.6)
  later(0.6, () => {
    standUp(mouse, true)
    play('roar')
  })
  later(1.5, () => {
    whipCable(mouse)
    play('whip')
    spinWheel(mouse, true)
  })
  later(2.3, () => {
    whipCable(mouse)
    play('whip')
    pressButton(mouse, 'left')
    play('crowd')
  })
  later(3.6, () => {
    cinematic(false)
    spinWheel(mouse, false)
    musicOn(true, 'arena')
    state.threatPct = 0
    showCard('MOUSE.EXE', [], () => {
      showCard('HOW TO PLAY', [
        'W A S D to move.  E (or left click) to STRIKE whatever is next to you.',
        'The Mouse sends 2 waves of creatures. They drop from the sky. Kill them all.',
        'After each wave, walk into the glowing cube to claim a power (keys 1 and 2).',
        'Then the Mouse fights you itself. Trick it into clicking UNINSTALL.',
        'You have 5 hearts. Lose them all and you are deleted.'
      ], () => startWave(0), 'rules')
    }, 'threat')
  })
}

// ================================================================ rules cards (nothing moves until you press E)
let afterCard: (() => void) | null = null
function showCard(title: string, lines: string[], next: () => void, kind: 'threat' | 'rules' = 'rules') {
  state.phase = 'card'
  state.cardKind = kind
  state.cardTitle = title
  state.cardLines = lines
  state.cardFoot = kind === 'threat' ? 'Press E to continue' : 'Press E to START   |   F to quit'
  state.popupT = 0
  afterCard = next
  lockMovement(true)
}
function closeCard() {
  strikeCool = 0.6
  const next = afterCard
  afterCard = null
  state.cardTitle = ''
  lockMovement(false)
  if (next) next()
}

// ================================================================ setup and loop
let invuln = 0
let armed = true
let throneBlock: Entity
export function setupGame() {
  mouse = createMouseScaled(BOSS_SCALE, true)
  // a solid block where the Mouse sits on its throne, so nobody walks inside it
  throneBlock = engine.addEntity()
  Transform.create(throneBlock, { position: Vector3.create(HOME.x, 1.5, HOME.z), scale: Vector3.create(8, 3, 12) })
  MeshCollider.setBox(throneBlock)
  placeMouse(mouse, HOME, 180)
  standUp(mouse, false, true)
  setRage(mouse, 0.25)
  setupUninstall()
  setupBeacon()
  target = createTarget()
  wheel = createWheel()
  powerBtn = createPowerButton()
  for (let i = 0; i < SHOCK_SEGS; i++) {
    const s = engine.addEntity()
    Transform.create(s, { scale: Vector3.Zero() })
    MeshRenderer.setBox(s)
    Material.setPbrMaterial(s, { albedoColor: Color4.create(1, 0.4, 0.2, 1), emissiveColor: Color3.create(1, 0.35, 0.1), emissiveIntensity: 6 })
    shockSegs.push(s)
  }
  setupCamera()
  loadBoard(() => setWinnerIcons(state.board))

  engine.addSystem((dt: number) => {
    clock += dt
    if (timers.length) {
      const due = timers.filter((t) => clock >= t.at && t.tag === gen)
      timers = timers.filter((t) => clock < t.at && t.tag === gen)
      for (const t of due) t.fn()
    }
    if (!me) me = readMe()
    if (me) state.playerName = me.name
    const p = playerPos()

    if (state.bannerT > 0) state.bannerT -= dt
    if (state.popupT > 0) state.popupT -= dt
    if (state.claimT > 0) {
      state.claimT -= dt
      if (state.claimT <= 0) state.claimCard = ''
    }
    if (state.flash > 0) state.flash -= dt
    if (state.vsT > 0) state.vsT -= dt
    if (state.phase === 'card' && state.cardKind === 'threat') state.threatPct = Math.min(0.97, state.threatPct + dt * 0.22)
    if (state.phase === 'boss' && uninstall) {
      const pulse = 1 + 0.08 * Math.sin(clock * 6)
      const t = Transform.getMutable(uninstall)
      if (t.position.y > 0) t.scale = Vector3.create(4.2 * pulse, 0.35, 4.2 * pulse)
    }
    if (invuln > 0) invuln -= dt
    if (strikeCool > 0) strikeCool -= dt
    if (state.phase !== 'intro' && state.phase !== 'shutdown') state.elapsed = (clock - state.t0) * 1000

    mouseTick(mouse, dt)
    if (shrinkT >= 0) {
      shrinkT += dt
      const k = Math.min(1, shrinkT / 1.4)
      const sc = BOSS_SCALE * Math.max(0.02, 1 - k * k)
      Transform.getMutable(mouse).scale = Vector3.create(sc, sc, sc)
      placeMouseAt(mouse, Vector3.create(B.pos.x, k * 2, B.pos.z), B.yaw + k * 720)
    }
    for (const f of foes) if (f.kind === 'mini') mouseTick(f.e, dt)
    tickShock(dt)
    if (pressed(InputAction.IA_SECONDARY)) quitGame()
    if (pressed(InputAction.IA_PRIMARY) || pressed(InputAction.IA_POINTER)) strike()
    if (pressed(InputAction.IA_ACTION_3)) usePower('cut')
    if (pressed(InputAction.IA_ACTION_4)) usePower('del')

    // the Mouse watches from the back of the desktop and leaps into the arena for the boss fight
    if (mAnim === 'leap') {
      mAnimT += dt
      const k = Math.max(0, Math.min(1, mAnimT / 1.1))
      B.pos = Vector3.create(leapFrom.x + (bossLand.x - leapFrom.x) * k, 0, leapFrom.z + (bossLand.z - leapFrom.z) * k)
      mouseY = Math.sin(k * Math.PI) * 10
      if (k >= 1) {
        mAnim = 'none'
        mouseY = 0
        B.pos = Vector3.create(bossLand.x, 0, bossLand.z)
        startShock(B.pos)
        play('click')
        whipCable(mouse)
        state.flash = 0.25
      }
    }
    if (mouseShown && state.phase !== 'boss' && state.phase !== 'frozen' && state.phase !== 'shutdown') {
      B.yaw = yawTo(B.pos, p)
      placeMouseAt(mouse, Vector3.create(B.pos.x, mouseY, B.pos.z), B.yaw)
    }

    switch (state.phase) {
      case 'intro': {
        state.hint = 'Walk toward the giant Mouse'
        if (p.z < 10) armed = true
        if (!me && p.z > 14) me = readMe()
        if (armed && p.z > 14) {
          if (me) {
            armed = false
            startGame()
          } else state.hint = 'Loading your avatar...'
        }
        return
      }
      case 'wave': {
        tickFoes(dt, p)
        state.hint = state.guide
          ? ''
          : state.wave === 1
            ? `Popup ads and Bugs: ${state.left} left  ·  press E when one is close`
            : `${WAVES[state.wave].name}: ${state.left} left  ·  E to strike`
        return
      }
      case 'claim': {
        state.hint = 'Walk into the glowing cube to claim your power'
        if (reward) Transform.getMutable(reward).rotation = Quaternion.fromEulerDegrees(clock * 40, clock * 90, 0)
        if (flat(p, rewardPos) < 1.8) claimReward()
        return
      }
      case 'between': {
        const next = state.wave + 1
        if (state.claimT <= 0 && betweenAt < 0) {
          betweenAt = clock + (state.wave + 1 < WAVES.length ? 2.5 : 1.5)
          banner(next < WAVES.length ? 'Next wave coming. Get ready!' : 'The Mouse is coming!', 2)
        }
        state.hint = state.claimT > 0 ? '' : next < WAVES.length ? 'Next wave coming...' : 'The Mouse is coming...'
        if (betweenAt > 0 && clock >= betweenAt) {
          betweenAt = -1
          if (next < WAVES.length) startWave(next)
          else startBossIntro()
        }
        return
      }
      case 'card': {
        state.hint = ''
        if (pressed(InputAction.IA_PRIMARY) || pressed(InputAction.IA_POINTER)) closeCard()
        return
      }
      case 'bossIntro': {
        state.hint = ''
        return
      }
      case 'boss': {
        tickFoes(dt, p)
        bossTick(dt, p)
        return
      }
      case 'frozen': {
        state.hint = 'Follow the green light: walk onto the POWER button, the wheel follows you'
        tickTrail(p)
        const d = flat(wheelPos, p)
        if (d > 0.1) {
          const k = Math.min(1, (3.3 * dt) / d)
          wheelPos = Vector3.create(wheelPos.x + (p.x - wheelPos.x) * k, 0, wheelPos.z + (p.z - wheelPos.z) * k)
        }
        Transform.getMutable(wheel).position = Vector3.create(wheelPos.x, 0, wheelPos.z)
        if (flat(wheelPos, powerPos) < 3) {
          shutdown()
          return
        }
        if (d < 1.8 && invuln <= 0) {
          invuln = 1.2
          play('click')
          wheelPos = Vector3.create(wheelPos.x + (wheelPos.x - p.x) * 3, 0, wheelPos.z + (wheelPos.z - p.z) * 3)
        }
        return
      }
      case 'lost': {
        state.hint = 'GAME OVER   ·   E: try again   ·   F: quit'
        if (pressed(InputAction.IA_PRIMARY) || pressed(InputAction.IA_POINTER)) retry()
        return
      }
      default:
        return
    }
  })
}
