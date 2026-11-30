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
  setMouseVisible, setDizzy, setMouseTint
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
const HOME = Vector3.create(32, 0, 46)
// the Mouse is only on screen before the game, in the opening shot and in the boss fight
let mouseShown = true
let mouseY = 0
let mAnim: 'none' | 'sink' | 'drop' = 'none'
let mAnimT = 0
let betweenAt = -1
const BOSS_SCALE = 1.7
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
  mode: 'move' | 'lock' | 'hop' | 'rest'
  aim: Vector3
  cool: number
  from: Vector3
  ring: Entity | null
}
let foes: Foe[] = []

function spawnFoe(kind: Foe['kind'], at: Vector3) {
  const e = kind === 'bug' ? createBug() : kind === 'ad' ? createAd() : createMouseScaled(0.5, false)
  if (kind === 'mini') setMouseTint(e, 1, 0.5, 0.1)
  const f: Foe = { e, kind, hp: kind === 'bug' ? 2 : kind === 'mini' ? 3 : 1, pos: at, y: kind === 'ad' ? 1.4 : 0, t: 0, mode: 'move', aim: at, cool: kind === 'mini' ? 1.5 + foes.filter((g) => g.kind === 'mini').length * 1.4 : rand(1, 2), from: at, ring: null }
  foes.push(f)
  placeFoe(f, playerPos())
}
function placeFoe(f: Foe, look: Vector3) {
  const yaw = yawTo(f.pos, look)
  if (f.kind === 'mini') placeMouseAt(f.e, Vector3.create(f.pos.x, f.y, f.pos.z), yaw)
  else placeEnemy(f.e, Vector3.create(f.pos.x, f.y, f.pos.z), yaw)
}
function dropRing(f: Foe) {
  if (f.ring) engine.removeEntity(f.ring)
  f.ring = null
}
function clearFoes() {
  for (const f of foes) {
    dropRing(f)
    removeEnemy(f.e)
  }
  foes = []
}

function startWave(i: number) {
  state.phase = 'wave'
  state.wave = i
  betweenAt = -1
  if (mouseShown && mAnim !== 'sink') {
    mAnim = 'sink'
    mAnimT = 0
    play('delete')
  }
  // creatures appear in the open in front of you, about 8 m away, never inside the Mouse
  const p0 = playerPos()
  const toward = Math.atan2(B.pos.x - p0.x, B.pos.z - p0.z)
  const spawnAt = (k: number, n: number) => {
    const a = toward + (k - (n - 1) / 2) * 0.55
    let q = clampArena(Vector3.create(p0.x + Math.sin(a) * 8, 0, p0.z + Math.cos(a) * 8))
    if (flat(q, HOME) < 7) q = clampArena(Vector3.create(p0.x - Math.sin(a) * 8, 0, p0.z - Math.cos(a) * 8))
    return q
  }
  pressButton(mouse, 'left')
  later(0.3, () => pressButton(mouse, 'right'))
  spinWheel(mouse, true)
  later(1.2, () => spinWheel(mouse, false))
  play('error')
  if (i === 0) {
    for (let k = 0; k < 5; k++) later(0.3 + k * 0.35, () => spawnFoe('bug', spawnAt(k, 5)))
    state.total = 5
    banner('WAVE 1: BUGS! Walk up and press E. Two hits each.', 3)
    if (!state.guideDone) {
      state.guide = 'Press E to STRIKE'
      state.guideSub = 'Walk up to a Bug and press E (or click). Two hits kill one.'
    }
  } else {
    for (let k = 0; k < 4; k++) later(0.3 + k * 0.4, () => spawnFoe('ad', spawnAt(k, 4)))
    for (let k = 0; k < 3; k++) later(2 + k * 0.5, () => spawnFoe('bug', spawnAt(k, 3)))
    state.total = 7
    banner('WAVE 2: POP-UP ADS! Hit them with E before they hit you.', 3)
  }
  state.left = state.total
}

function hurtPlayer(reason: string, from?: Vector3) {
  if (invuln > 0 || state.phase === 'lost') return
  if (state.phase === 'boss' && state.bossHp <= 0) return
  state.hearts--
  invuln = 1.2
  state.flash = 0.5
  play('hurt')
  emote('getHit')
  banner(reason, 1.4)
  if (from) {
    const p = playerPos()
    const d = Math.max(0.1, flat(p, from))
    const to = clampArena(Vector3.create(p.x + ((p.x - from.x) / d) * 4, 0, p.z + ((p.z - from.z) / d) * 4))
    movePlayerTo({ newRelativePosition: to }).catch(() => {})
  }
  if (state.hearts <= 0) lose()
}

function tickFoes(dt: number, p: Vector3) {
  for (let i = foes.length - 1; i >= 0; i--) {
    const f = foes[i]
    f.t += dt
    f.cool -= dt
    let moving = false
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
        const k = Math.min(1, (3.2 * dt) / d)
        f.pos = clampArena(Vector3.create(f.pos.x + (p.x - f.pos.x) * k, 0, f.pos.z + (p.z - f.pos.z) * k))
      }
      f.y = 1.4 + Math.sin(f.t * 3) * 0.3
      moving = true
      if (d < 1.2 && f.cool <= 0) {
        f.cool = 1.8
        hurtPlayer('A pop-up ad hit you!')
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
  if (state.phase === 'boss' && B.mode === 'dizzy' && flat(B.pos, p) < 7.5) {
    hitSomething = true
    damageBoss(5, 'You hit its EYES!')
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
  rewardPos = clampArena(Vector3.create(p.x, 0, p.z + 4))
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
  state.claimT = 6
  play('pickup')
  state.phase = 'between'
}

// ================================================================ boss fight
function startBossIntro() {
  setDizzy(mouse, false)
  showTarget(B.aim, false)
  state.phase = 'bossIntro'
  // it lands about 13 m in front of you, toward the middle of the desktop
  const pp = playerPos()
  const mid = Vector3.create(32, 0, 34)
  const dm = Math.max(0.1, flat(pp, mid))
  let land = dm > 13 ? Vector3.create(pp.x + ((mid.x - pp.x) / dm) * 13, 0, pp.z + ((mid.z - pp.z) / dm) * 13) : Vector3.create(pp.x + 0, 0, pp.z + 13)
  land = clampArena(land)
  if (flat(land, pp) < 9) land = clampArena(Vector3.create(pp.x - (land.x - pp.x), 0, pp.z - (land.z - pp.z)))
  B.pos = land
  B.yaw = yawTo(land, pp)
  const dl = Math.max(0.1, flat(pp, land))
  const back = Vector3.create(pp.x - ((land.x - pp.x) / dl) * 5, 4.5, pp.z - ((land.z - pp.z) / dl) * 5)
  cinematic(true, Vector3.create(land.x, 2.5, land.z), back)
  setMouseVisible(mouse, true)
  mouseShown = true
  mouseY = 26
  mAnim = 'drop'
  mAnimT = 0
  setRage(mouse, 0.8)
  spinWheel(mouse, true)
  whipCable(mouse)
  play('error')
  popup('Mouse.exe', `You beat my creatures.\nNow I delete ${state.playerName}.exe myself.`, 3.4)
  banner('THE MOUSE COMES FOR YOU', 3)
  later(1.0, () => pressButton(mouse, 'left'))
  later(1.5, () => pressButton(mouse, 'right'))
  later(3.6, () => {
    cinematic(false)
    spinWheel(mouse, false)
    showCard('BEAT THE MOUSE', [
      'A RED CIRCLE appears under you: run out of it, the Mouse is about to land there.',
      'After it lands it is DIZZY (stars over its head): run in and press E to hit its eyes.',
      'Press 1 for CUT: it is stunned for 6 seconds.',
      'Press 2 for DELETE: one huge hit when you stand close.',
      'Bring its red health bar to zero.'
    ], () => startBossFight())
  })
}

function startBossFight() {
  {
    state.phase = 'boss'
    Transform.getMutable(throneBlock).scale = Vector3.Zero()
    B.mode = 'stalk'
    B.next = clock + 2.5
    B.nextAds = clock + 7
    state.used = { copy: false, cut: false, del: false }
  }
}

function damageBoss(n: number, why: string) {
  if (state.phase !== 'boss') return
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
        const k = Math.min(1, ((angry ? 6 : 4.5) * dt) / d)
        B.pos = clampArena(Vector3.create(B.pos.x + (prey.x - B.pos.x) * k, 0, B.pos.z + (prey.z - B.pos.z) * k))
      }
      B.yaw = yawTo(B.pos, prey)
      if (clock >= B.next) {
        B.mode = 'lock'
        B.t = 0
        B.aim = Vector3.create(prey.x, 0, prey.z)
        showTarget(B.aim, true, 1.2)
        play('lock')
      }
      state.hint = 'Watch for the red target, then step out of it'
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
      state.hint = 'MOVE! It is about to pounce'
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
        if (flat(p, B.aim) < 4) hurtPlayer('The Mouse slammed you!', B.aim)
        if (state.phase !== 'boss') return
        let free = false
        if (decoy && flat(Transform.get(decoy).position, B.aim) < 3.2) {
          clearDecoy()
          play('delete')
          free = true
        }
        B.mode = 'dizzy'
        B.t = 0
        B.dizzyFor = free ? 3.5 : angry ? 1.8 : 2.2
        setDizzy(mouse, true)
      }
      break
    }
    case 'dizzy': {
      B.t += dt
      state.hint = 'It is DIZZY! Run in and press E to hit its eyes'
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
  if (clock >= B.nextAds && foes.length < 3 && B.mode === 'stalk') {
    spawnFoe('ad', clampArena(Vector3.create(B.pos.x + rand(-3, 3), 0, B.pos.z + rand(-3, 3))))
    B.nextAds = clock + (angry ? 6 : 8)
    banner('It spits a pop-up ad at you!', 1.4)
  }
}

// ================================================================ finale
let wheel: Entity
let powerBtn: Entity
let wheelPos = Vector3.create(32, 0, 40)
let powerPos = Vector3.create(32, 0, 46)
function startFreeze() {
  if (state.phase !== 'boss') return
  state.phase = 'frozen'
  clearFoes()
  clearDecoy()
  showTarget(B.aim, false)
  setDizzy(mouse, true)
  setRage(mouse, 0)
  play('freeze')
  musicOn(false)
  setMood('blue')
  state.tint = 'blue'
  popup('Mouse.exe (Not Responding)', 'The Mouse froze!\nLead the spinning loading wheel onto the POWER button to shut it down.', 5)
  wheelPos = Vector3.create(B.pos.x, 0, B.pos.z - 3)
  showWheel(wheel, true)
  const p = playerPos()
  powerPos = clampArena(Vector3.create(p.x + (p.x > 32 ? -12 : 12), 0, Math.max(20, Math.min(48, p.z))))
  raisePowerButton(powerBtn, powerPos)
}
function shutdown() {
  state.phase = 'shutdown'
  showWheel(wheel, false)
  setMouseVisible(mouse, false)
  play('shutdown')
  setMood('black')
  state.tint = 'black'
  state.elapsed = (clock - state.t0) * 1000
  const full = ['Shutting down...', '', 'Mouse.exe deleted.', `Winner: ${state.playerName}`].join('\n')
  state.typed = ''
  let i = 0
  const typeNext = () => {
    if (i > full.length) return
    state.typed = full.slice(0, i)
    i++
    later(0.045, typeNext)
  }
  later(1.6, typeNext)
  later(3.8, () => {
    play('win')
    emote('Victory')
  })
  state.result = 'Saving your time...'
  if (me) finishRun(me.address, me.name, 5, () => loadBoard(() => setWinnerIcons(state.board)))
  else state.result = 'Your avatar could not be read, so this time was not saved.'
  later(16, () => resetToIntro())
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
  showTarget(B.aim, false)
  setDizzy(mouse, false)
  play('lose')
  popup('GAME OVER', `${state.playerName}.exe was deleted by the Mouse.

Press E to try this part again.
Press F to quit.`, 9999)
}
function retry() {
  state.popupT = 0
  state.hearts = state.maxHearts
  if (retryStage === 'boss') {
    state.bossHp = 100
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
  Transform.getMutable(throneBlock).scale = Vector3.create(6, 3, 9)
  mouseShown = true
  mouseY = 0
  mAnim = 'none'
  betweenAt = -1
  setMouseVisible(mouse, true)
  setDizzy(mouse, false)
  setRage(mouse, 0.25)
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
  state.guideDone = false
  state.wave = 0
  play('startup')
  musicOn(true)
  if (me) startRun(me.address, me.name)
  state.phase = 'bossIntro'
  cinematic(true, Vector3.create(HOME.x, 2.6, HOME.z), Vector3.create(32, 4.5, 38))
  setRage(mouse, 0.6)
  popup('Mouse.exe', `Delete ${state.playerName}.exe?\n\n[ Yes ]      [ Yes ]`, 3.4)
  later(0.8, () => pressButton(mouse, 'left'))
  later(1.4, () => whipCable(mouse))
  later(3.4, () => {
    cinematic(false)
    showCard('HOW TO PLAY', [
      'The giant MOUSE wants to delete you. Take it down.',
      'E (or left click): STRIKE whatever is next to you.',
      'First it sends 2 waves of creatures. Kill them all.',
      'After each wave, walk into the glowing cube to claim a power.',
      'Then you fight the Mouse itself. You have 5 hearts.'
    ], () => startWave(0))
  })
}

// ================================================================ rules cards (nothing moves until you press E)
let afterCard: (() => void) | null = null
function showCard(title: string, lines: string[], next: () => void) {
  state.phase = 'card'
  state.cardTitle = title
  state.cardLines = lines
  state.cardFoot = 'Press E to start   |   F to quit'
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
  Transform.create(throneBlock, { position: Vector3.create(HOME.x, 1.5, HOME.z), scale: Vector3.create(6, 3, 9) })
  MeshCollider.setBox(throneBlock)
  placeMouse(mouse, HOME, 180)
  setRage(mouse, 0.25)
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
    if (invuln > 0) invuln -= dt
    if (strikeCool > 0) strikeCool -= dt
    if (state.phase !== 'intro' && state.phase !== 'shutdown') state.elapsed = (clock - state.t0) * 1000

    mouseTick(mouse, dt)
    for (const f of foes) if (f.kind === 'mini') mouseTick(f.e, dt)
    tickShock(dt)
    if (pressed(InputAction.IA_SECONDARY)) quitGame()
    if (pressed(InputAction.IA_PRIMARY) || pressed(InputAction.IA_POINTER)) strike()
    if (pressed(InputAction.IA_ACTION_3)) usePower('cut')
    if (pressed(InputAction.IA_ACTION_4)) usePower('del')

    // the Mouse sinks into the desktop for the waves and drops in for the boss fight
    if (mAnim === 'sink') {
      mAnimT += dt
      mouseY = -6 * Math.min(1, mAnimT / 0.9)
      if (mAnimT >= 0.9) {
        mAnim = 'none'
        mouseShown = false
        mouseY = 0
        setMouseVisible(mouse, false)
        Transform.getMutable(throneBlock).scale = Vector3.Zero()
      }
    } else if (mAnim === 'drop') {
      mAnimT += dt
      const k = Math.min(1, mAnimT / 0.9)
      mouseY = 26 * (1 - k * k)
      if (k >= 1) {
        mAnim = 'none'
        mouseY = 0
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
            ? foes.some((f) => f.mode === 'rest')
              ? 'Hit the DIZZY Mini Mouse! Run to it and press E'
              : foes.some((f) => f.mode === 'lock')
                ? 'Red circle! Step out of it'
                : `Mini Mice: ${state.left} left. Dodge their jump, then hit them`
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
          betweenAt = clock + 3
          banner(next < WAVES.length ? 'Next wave in 3 seconds. Get ready!' : 'The Mouse is coming. Get ready!', 2.6)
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
        state.hint = 'Lead the spinning wheel onto the POWER button'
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
          state.flash = 0.4
          invuln = 1.2
          play('hurt')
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
