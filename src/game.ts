import {
  engine, Entity, Transform, MeshRenderer, AvatarShape, Tween, EasingFunction, inputSystem, InputAction,
  PointerEventType, InputModifier, Material, TextShape, Billboard, BillboardMode, LightSource, VirtualCamera, MainCamera
} from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4, Color3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/src/players'
import { triggerEmote, movePlayerTo } from '~system/RestrictedActions'
import { state, PROGRAMS, Move, PowerId, POWER_LABEL, POWER_HELP } from './state'
import { play, musicOn } from './sfx'
import { loadBoard, startRun, finishRun } from './crown'
import {
  CENTER, DUEL_PLAYER, DUEL_ENEMY, BIN_POS, createWheel, showWheel, createUninstallButton, createPowerButton,
  raisePowerButton, setMood, setWinnerIcons, createTarget, createDragBox
} from './world'
import { createMouse, placeMouse, mouseTick, pressButton, spinWheel, setRage, whipCable, setMouseVisible } from './mouse'

// ================================================================ helpers
let clock = 0
let timers: { at: number; fn: () => void; tag: number }[] = []
let gen = 0 // bumping this cancels every pending timer from an older run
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
function floorSpot(avoid: Vector3, minDist: number): Vector3 {
  for (let i = 0; i < 40; i++) {
    const p = Vector3.create(rand(14, 50), 0, rand(18, 50))
    if (flat(p, avoid) >= minDist && flat(p, avoid) <= minDist + 10 && flat(p, BIN_POS) > 8) return p
  }
  return Vector3.create(32, 0, 40)
}
function banner(text: string, secs = 2.4) {
  state.banner = text
  state.bannerT = secs
}
function popup(title: string, body: string, secs = 3.2) {
  state.popupTitle = title
  state.popupBody = body
  state.popupT = secs
}
function guide(big: string, sub = '') {
  state.guide = big
  state.guideSub = sub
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

// ================================================================ cameras
// Fights are shown from the side, like a fighting game. The boss fight uses the normal camera.
let duelCam: Entity
let duelLook: Entity
let bossCam: Entity
let bossLook: Entity
function setupCameras() {
  const mid = Vector3.create((DUEL_PLAYER.x + DUEL_ENEMY.x) / 2, 1.3, (DUEL_PLAYER.z + DUEL_ENEMY.z) / 2)
  duelLook = engine.addEntity()
  Transform.create(duelLook, { position: mid })
  duelCam = engine.addEntity()
  Transform.create(duelCam, { position: Vector3.create(mid.x + 7.5, 2.6, mid.z) })
  VirtualCamera.create(duelCam, { lookAtEntity: duelLook, defaultTransition: { transitionMode: VirtualCamera.Transition.Time(0.8) } })

  bossLook = engine.addEntity()
  Transform.create(bossLook, { position: Vector3.create(32, 3, 44) })
  bossCam = engine.addEntity()
  Transform.create(bossCam, { position: Vector3.create(32, 6, 28) })
  VirtualCamera.create(bossCam, { lookAtEntity: bossLook, defaultTransition: { transitionMode: VirtualCamera.Transition.Time(1.2) } })
}
function useCamera(cam: Entity | null) {
  const m = MainCamera.getMutableOrNull(engine.CameraEntity)
  if (m) m.virtualCameraEntity = cam === null ? undefined : (cam as number)
  else MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: cam === null ? undefined : (cam as number) })
}

// ================================================================ name tag over the player
let tag: Entity
function setupTag() {
  tag = engine.addEntity()
  Transform.create(tag, { position: Vector3.create(32, 2.6, 4) })
  TextShape.create(tag, { text: '', fontSize: 2, textColor: Color4.create(0.6, 0.95, 1, 1), outlineWidth: 0.2, outlineColor: Color4.Black() })
  Billboard.create(tag, { billboardMode: BillboardMode.BM_Y })
}

// ================================================================ program fighters
let enemy: Entity | null = null
let enemyLight: Entity | null = null
let enemyIcon: Entity | null = null
let emoteN = 0
const BASE = 'urn:decentraland:off-chain:base-avatars:'
const PROGRAM_LOOK = [`${BASE}eyebrows_00`, `${BASE}mouth_00`, `${BASE}eyes_00`, `${BASE}casual_hair_01`, `${BASE}green_hoodie`, `${BASE}brown_pants`, `${BASE}sneakers`]

function box(parent: Entity, pos: Vector3, scale: Vector3, color: Color3, glow: number, rot?: Quaternion) {
  const e = engine.addEntity()
  Transform.create(e, { parent, position: pos, scale, rotation: rot ?? Quaternion.Identity() })
  MeshRenderer.setBox(e)
  Material.setPbrMaterial(e, { albedoColor: Color4.create(color.r, color.g, color.b, 1), emissiveColor: color, emissiveIntensity: glow })
  return e
}
function ball(parent: Entity, pos: Vector3, scale: Vector3, color: Color3, glow: number) {
  const e = engine.addEntity()
  Transform.create(e, { parent, position: pos, scale })
  MeshRenderer.setSphere(e)
  Material.setPbrMaterial(e, { albedoColor: Color4.create(color.r, color.g, color.b, 1), emissiveColor: color, emissiveIntensity: glow })
  return e
}

// a big glowing sign over each program, so you know what you are fighting
function buildIcon(i: number): Entity {
  const root = engine.addEntity()
  Transform.create(root, { position: Vector3.create(DUEL_ENEMY.x, 4.4, DUEL_ENEMY.z) })
  if (i === 0) {
    // virus: a green spiked ball
    ball(root, Vector3.Zero(), Vector3.create(1.3, 1.3, 1.3), Color3.create(0.2, 1, 0.3), 2.5)
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2
      const b = k % 2 ? 0.5 : -0.5
      const d = Vector3.create(Math.cos(a) * 0.8, b, Math.sin(a) * 0.8)
      box(root, d, Vector3.create(0.18, 0.18, 0.55), Color3.create(0.6, 1, 0.2), 3, Quaternion.fromLookAt(Vector3.Zero(), d))
    }
  } else if (i === 1) {
    // popup: a window with a title bar and a red X
    box(root, Vector3.Zero(), Vector3.create(2.4, 1.6, 0.12), Color3.create(0.92, 0.93, 0.97), 0.6)
    box(root, Vector3.create(0, 0.65, -0.05), Vector3.create(2.4, 0.3, 0.14), Color3.create(0.1, 0.4, 1), 2)
    box(root, Vector3.create(1.02, 0.65, -0.1), Vector3.create(0.26, 0.24, 0.14), Color3.create(1, 0.15, 0.1), 3)
    box(root, Vector3.create(0, 0.1, -0.08), Vector3.create(1.8, 0.12, 0.05), Color3.create(0.3, 0.3, 0.4), 0.3)
    box(root, Vector3.create(-0.2, -0.2, -0.08), Vector3.create(1.4, 0.12, 0.05), Color3.create(0.3, 0.3, 0.4), 0.3)
    box(root, Vector3.create(0.6, -0.55, -0.08), Vector3.create(0.7, 0.26, 0.06), Color3.create(1, 0.8, 0.1), 2)
  } else {
    // firewall: a burning brick wall
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const off = r % 2 ? 0.3 : 0
        box(root, Vector3.create(-0.9 + c * 0.6 + off, -0.5 + r * 0.42, 0), Vector3.create(0.56, 0.38, 0.3), Color3.create(0.85, 0.25, 0.08), 1.5)
      }
    }
    for (let k = 0; k < 5; k++) box(root, Vector3.create(-0.9 + k * 0.45, 0.55 + (k % 2) * 0.2, 0), Vector3.create(0.22, 0.5 + (k % 2) * 0.3, 0.22), Color3.create(1, 0.6, 0.05), 4)
  }
  const label = engine.addEntity()
  Transform.create(label, { parent: root, position: Vector3.create(0, 1.5, 0) })
  TextShape.create(label, { text: PROGRAMS[i].name, fontSize: 3, textColor: Color4.White(), outlineWidth: 0.25, outlineColor: Color4.Black() })
  Billboard.create(label, { billboardMode: BillboardMode.BM_Y })
  return root
}

function enemyEmote(id: string) {
  if (!enemy) return
  const s = AvatarShape.getMutableOrNull(enemy)
  if (!s) return
  emoteN++
  s.expressionTriggerId = id
  s.expressionTriggerTimestamp = emoteN
}

function spawnEnemy(i: number) {
  const p = PROGRAMS[i]
  enemy = engine.addEntity()
  const yaw = (Math.atan2(DUEL_PLAYER.x - DUEL_ENEMY.x, DUEL_PLAYER.z - DUEL_ENEMY.z) * 180) / Math.PI
  Transform.create(enemy, { position: DUEL_ENEMY, rotation: Quaternion.fromEulerDegrees(0, yaw, 0), scale: Vector3.create(0.01, 0.01, 0.01) })
  AvatarShape.create(enemy, {
    id: `program-${i}`,
    name: '',
    bodyShape: `${BASE}BaseMale`,
    wearables: PROGRAM_LOOK,
    skinColor: Color3.create(p.color.r, p.color.g, p.color.b),
    hairColor: Color3.create(p.color.r * 0.3, p.color.g * 0.3, p.color.b * 0.3),
    eyeColor: Color3.create(1, 0.1, 0.1),
    emotes: []
  })
  Tween.create(enemy, {
    mode: Tween.Mode.Scale({ start: Vector3.create(0.01, 0.01, 0.01), end: Vector3.create(1.4, 1.4, 1.4) }),
    duration: 600,
    easingFunction: EasingFunction.EF_EASEOUTBACK
  })
  enemyLight = engine.addEntity()
  Transform.create(enemyLight, { position: Vector3.create(DUEL_ENEMY.x + 2, 2.2, DUEL_ENEMY.z) })
  LightSource.create(enemyLight, { type: LightSource.Type.Point({}), color: Color3.create(p.color.r, p.color.g, p.color.b), intensity: 5000, range: 8, active: true })
  enemyIcon = buildIcon(i)
}

function flashEnemy() {
  if (!enemyLight) return
  const l = LightSource.getMutable(enemyLight)
  l.intensity = 40000
  const e = enemyLight
  later(0.18, () => {
    const m = LightSource.getMutableOrNull(e)
    if (m) m.intensity = 5000
  })
}

function removeEnemy(dramatic: boolean) {
  if (enemy) {
    const e = enemy
    if (dramatic) {
      Tween.createOrReplace(e, {
        mode: Tween.Mode.Scale({ start: Transform.get(e).scale, end: Vector3.create(0.01, 3, 0.01) }),
        duration: 500,
        easingFunction: EasingFunction.EF_EASEINQUAD
      })
      later(0.6, () => engine.removeEntity(e))
    } else engine.removeEntity(e)
  }
  if (enemyLight) engine.removeEntity(enemyLight)
  if (enemyIcon) engine.removeEntityWithChildren(enemyIcon)
  enemy = null
  enemyLight = null
  enemyIcon = null
}

// ================================================================ power icon pickup
let icon: Entity | null = null
let iconLabel: Entity | null = null
let iconPos = Vector3.create(32, 0, 40)
let iconPower: PowerId = 'copy'
let lastTick = 0

function spawnIcon(power: PowerId) {
  iconPower = power
  const pp = playerPos()
  const a = rand(Math.PI * 0.2, Math.PI * 0.8) // ahead of you, not behind
  const r = rand(6, 8)
  iconPos = Vector3.create(Math.max(12, Math.min(52, pp.x + Math.cos(a) * r)), 0, Math.max(18, Math.min(50, pp.z + Math.sin(a) * r)))
  icon = engine.addEntity()
  Transform.create(icon, { position: Vector3.create(iconPos.x, 1.4, iconPos.z), scale: Vector3.create(1.4, 1.4, 0.3) })
  MeshRenderer.setBox(icon)
  Material.setPbrMaterial(icon, { albedoColor: Color4.create(0.3, 0.9, 1, 1), emissiveColor: Color3.create(0.3, 0.9, 1), emissiveIntensity: 5 })
  iconLabel = engine.addEntity()
  Transform.create(iconLabel, { position: Vector3.create(iconPos.x, 3.1, iconPos.z) })
  TextShape.create(iconLabel, { text: '', fontSize: 2.6, textColor: Color4.White(), outlineWidth: 0.2, outlineColor: Color4.Black() })
  Billboard.create(iconLabel, { billboardMode: BillboardMode.BM_Y })
  state.grabLeft = 6
  lastTick = 7
}
function clearIcon() {
  if (icon) engine.removeEntity(icon)
  if (iconLabel) engine.removeEntity(iconLabel)
  icon = null
  iconLabel = null
}

// ================================================================ copy decoy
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
    bodyShape: l?.bodyShape ?? `${BASE}BaseMale`,
    wearables: l?.wearables ?? PROGRAM_LOOK,
    skinColor: l?.skin,
    hairColor: l?.hair,
    eyeColor: l?.eye,
    emotes: [],
    expressionTriggerId: 'wave',
    expressionTriggerTimestamp: 1
  })
  decoyLeft = 7
}
function clearDecoy() {
  if (decoy) engine.removeEntity(decoy)
  decoy = null
  decoyLeft = 0
}

// ================================================================ the mouse (boss) and its gear
let mouse: Entity
let target: Entity
let dragBox: Entity
let wheel: Entity
let uninstall: Entity
let powerBtn: Entity
let wave: Entity
let uninstallPos = Vector3.create(32, 0, 44)
let powerPos = Vector3.create(32, 0, 46)
let invuln = 0
let jumpAt = -10
let lastY = 0
let vy = 0

const M = {
  pos: Vector3.create(32, 0, 48),
  yaw: 180,
  mode: 'idle' as 'idle' | 'stalk' | 'lock' | 'pounce' | 'recover',
  t: 0,
  from: Vector3.create(32, 0, 48),
  aim: Vector3.create(32, 0, 40),
  nextPounce: 0,
  double: false,
  nextDrag: 0,
  nextWave: 0
}

function faceToward(p: Vector3) {
  M.yaw = (Math.atan2(p.x - M.pos.x, p.z - M.pos.z) * 180) / Math.PI
}
function showTarget(at: Vector3, on: boolean) {
  const t = Transform.getMutable(target)
  t.position = Vector3.create(at.x, 0.08, at.z)
  t.scale = on ? Vector3.One() : Vector3.Zero()
}
function airborne(): boolean {
  return clock - jumpAt < 0.8 || Math.abs(vy) > 1.2
}

// ================================================================ flow: intro and tutorial
function startGame() {
  cancelTimers()
  me = readMe() ?? me
  state.playerName = me?.name ?? 'You'
  state.t0 = clock
  state.owned = { copy: false, cut: false, undo: false }
  state.used = { copy: false, cut: false, undo: false }
  state.program = 0
  state.phase = 'tutorial'
  state.tutStep = 0
  play('startup')
  musicOn(true)
  if (me) startRun(me.address, me.name)
  // set up the first fight as a lesson: Virus.exe will not hit back until you know the moves
  state.playerHp = 100
  state.enemyHp = PROGRAMS[0].hp
  state.enemyMax = PROGRAMS[0].hp
  state.playerPow = 0
  state.enemyPow = 0
  state.picked = ''
  state.busy = false
  teleport(DUEL_PLAYER, Vector3.create(DUEL_ENEMY.x, 1.2, DUEL_ENEMY.z))
  later(0.4, () => lockMovement(true))
  later(0.3, () => useCamera(duelCam))
  spawnEnemy(0)
  popup('Mouse.exe', `A giant Mouse runs this computer.\nIt wants to delete ${state.playerName}.exe.\nFirst, beat its three programs.`, 4)
  state.log = ''
  tutorialStep()
}

function tutorialStep() {
  const s = state.tutStep
  if (s === 0) guide('Press 1 to STRIKE', 'Hit Virus.exe. Try it now.')
  else if (s === 1) guide('Press 2 to GUARD', 'Guard blocks half the damage and fills your yellow POWER bar.')
  else if (s === 2) guide('Your POWER is full. Press 3!', 'Power hits twice as hard.')
  else {
    guide('', '')
    banner('The lesson is over. It fights back now!', 2.6)
    state.phase = 'duel'
  }
}

// ================================================================ duels (turn based: nothing happens until you choose)
function startDuel(i: number) {
  state.program = i
  state.phase = 'duel'
  const p = PROGRAMS[i]
  state.playerHp = 100
  state.enemyHp = p.hp
  state.enemyMax = p.hp
  state.playerPow = 0
  state.enemyPow = 0
  state.picked = ''
  state.busy = false
  state.log = ''
  teleport(DUEL_PLAYER, Vector3.create(DUEL_ENEMY.x, 1.2, DUEL_ENEMY.z))
  later(0.4, () => lockMovement(true))
  later(0.3, () => useCamera(duelCam))
  spawnEnemy(i)
  play('error')
  banner(`${p.name} wants a fight`)
}

function aiMove(): Move {
  if (state.phase === 'tutorial') return 'guard'
  const p = PROGRAMS[state.program]
  if (state.enemyPow >= 1) return 'power'
  return Math.random() < p.aggro ? 'strike' : 'guard'
}

export function pickMove(m: Move) {
  if ((state.phase !== 'duel' && state.phase !== 'tutorial') || state.busy) return
  if (m === 'power' && state.playerPow < 1) {
    banner('POWER is not full yet. Guard to fill it.', 1.6)
    return
  }
  if (state.phase === 'tutorial') {
    const want: Move = state.tutStep === 0 ? 'strike' : state.tutStep === 1 ? 'guard' : 'power'
    if (m !== want) {
      banner(`Press ${want === 'strike' ? 1 : want === 'guard' ? 2 : 3} for now`, 1.4)
      return
    }
  }
  state.busy = true
  resolveRound(m)
}

function resolveRound(mine: Move) {
  const theirs = aiMove()
  const dmg = (m: Move) => (m === 'power' ? 30 : m === 'strike' ? 15 : 0)
  let toEnemy = dmg(mine)
  let toMe = state.phase === 'tutorial' ? 0 : dmg(theirs)
  if (theirs === 'guard') toEnemy = Math.round(toEnemy / 2)
  if (mine === 'guard') toMe = Math.round(toMe / 2)

  if (mine === 'power') state.playerPow = 0
  else state.playerPow = Math.min(1, state.playerPow + (mine === 'guard' ? 0.5 : 0.25))
  if (state.phase === 'tutorial' && state.tutStep === 1) state.playerPow = 1 // the lesson fills it so you can try Power
  if (theirs === 'power') state.enemyPow = 0
  else state.enemyPow = Math.min(1, state.enemyPow + (theirs === 'guard' ? 0.5 : 0.25))

  // your move first, then theirs: easy to read who hit who
  emote(mine === 'strike' ? 'punch' : mine === 'power' ? 'swingWeaponTwoHands' : 'dontsee')
  play(mine === 'power' ? 'power' : mine === 'strike' ? 'punch' : 'guard')
  const name = PROGRAMS[state.program].name
  const word = (m: Move) => (m === 'power' ? 'POWER' : m === 'strike' ? 'STRIKE' : 'GUARD')

  later(0.45, () => {
    state.enemyHp = Math.max(0, state.enemyHp - toEnemy)
    if (toEnemy > 0) {
      flashEnemy()
      enemyEmote('getHit')
      banner(`YOU HIT ${toEnemy}`, 0.9)
    }
  })
  later(0.95, () => {
    enemyEmote(theirs === 'strike' ? 'punch' : theirs === 'power' ? 'swingWeaponTwoHands' : 'dontsee')
    if (theirs !== 'guard') play(theirs === 'power' ? 'power' : 'punch')
  })
  later(1.35, () => {
    state.playerHp = Math.max(0, state.playerHp - toMe)
    if (toMe > 0) {
      state.flash = 0.35
      emote('getHit')
      banner(`${name} HITS YOU ${toMe}`, 0.9)
      if (mine === 'guard') play('guard')
    }
    state.log = `You ${word(mine)}  ·  ${name} ${word(theirs)}`
  })
  later(1.7, () => endRound())
}

function endRound() {
  const name = PROGRAMS[state.program].name
  if (state.phase === 'tutorial') {
    state.tutStep++
    tutorialStep()
    state.busy = false
    return
  }
  if (state.enemyHp <= 0) {
    state.phase = 'grab'
    enemyEmote('knockOut')
    play('delete')
    banner(`${name} DELETED`, 2)
    later(1.4, () => {
      removeEnemy(true)
      lockMovement(false)
      useCamera(null)
      const pw = PROGRAMS[state.program].power
      spawnIcon(pw)
      popup(`${name} dropped a power`, `${POWER_LABEL[pw]}\nRun to the glowing icon before the countdown ends!`, 3)
    })
    return
  }
  if (state.playerHp <= 0) {
    state.phase = 'grab'
    play('error')
    emote('knockOut')
    enemyEmote('Victory')
    popup('Crash report', `${name} crashed you, so its power is lost.\nNext program loading...`, 3)
    later(2.8, () => {
      removeEnemy(false)
      nextAfterDuel()
    })
    return
  }
  state.busy = false
}

function nextAfterDuel() {
  clearIcon()
  if (state.program < PROGRAMS.length - 1) later(1.2, () => startDuel(state.program + 1))
  else later(1.2, () => startBossIntro())
}

// ================================================================ the boss fight
function startBossIntro() {
  state.phase = 'bossIntro'
  lockMovement(true)
  useCamera(bossCam)
  play('error')
  M.pos = Vector3.create(32, 0, 50)
  M.yaw = 180
  placeMouse(mouse, M.pos, M.yaw)
  setMouseVisible(mouse, true)
  setRage(mouse, 0.3)
  spinWheel(mouse, true)
  Transform.getMutable(bossLook).position = Vector3.create(32, 2.5, 50)
  popup('Mouse.exe', `Delete ${state.playerName}.exe?\n\n[ Yes ]      [ Yes ]`, 3.6)
  banner('THE MOUSE WAKES UP', 3)
  later(1.2, () => pressButton(mouse, 'left'))
  later(1.6, () => pressButton(mouse, 'right'))
  later(2.2, () => whipCable(mouse))
  later(3.8, () => startBoss())
}

function startBoss() {
  state.phase = 'boss'
  lockMovement(false)
  useCamera(null)
  spinWheel(mouse, false)
  state.progress = 0
  state.lives = 3
  M.mode = 'stalk'
  M.double = false
  M.nextPounce = clock + 3
  M.nextDrag = clock + 16
  M.nextWave = clock + 9
  uninstallPos = floorSpot(playerPos(), 7)
  Transform.getMutable(uninstall).position = uninstallPos
  Transform.getMutable(uninstall).scale = Vector3.One()
  popup('How to beat the Mouse', 'You cannot hit it. Make it click its own UNINSTALL button:\nstand on the red button, wait for the red target, then RUN.\nIt pounces on the button and uninstalls itself.', 6)
}

function bossPhase(): 1 | 2 | 3 {
  return state.progress >= 80 ? 3 : state.progress >= 40 ? 2 : 1
}

function hurt(reason: string) {
  if (invuln > 0) return
  state.lives--
  invuln = 1.4
  state.flash = 0.5
  play('hurt')
  emote('getHit')
  banner(reason, 1.6)
  if (state.lives <= 0) loseBoss()
}

function loseBoss() {
  cancelTimers()
  state.phase = 'lost'
  state.retryIn = 6
  play('lose')
  M.mode = 'idle'
  showTarget(M.aim, false)
  hideDrag()
  hideWave()
  clearDecoy()
  showWheel(wheel, false)
  Transform.getMutable(powerBtn).scale = Vector3.Zero()
  setMood('normal')
  state.tint = ''
  musicOn(true)
  setRage(mouse, 1)
  popup('Recycle Bin', `${state.playerName}.exe was deleted.\nTry the Mouse again.`, 5)
}

function retryBoss() {
  state.used = { copy: false, cut: false, undo: false }
  startBossIntro()
}

// drag: the mouse holds its button and drags a selection box over you
let dragOn = false
let dragT = 0
let dragCorner = Vector3.create(0, 0, 0)
const DRAG_SIZE = 14
const DRAG_TIME = 2.6
function startDrag() {
  const p = playerPos()
  const sx = Math.random() < 0.5 ? -1 : 1
  const sz = Math.random() < 0.5 ? -1 : 1
  dragCorner = Vector3.create(sx > 0 ? p.x - 4 : p.x - 10, 0.06, sz > 0 ? p.z - 4 : p.z - 10)
  dragOn = true
  dragT = 0
  play('drag')
  pressButton(mouse, 'left')
  banner('DRAG! Get out of the blue square', 1.8)
}
function hideDrag() {
  dragOn = false
  Transform.getMutable(dragBox).scale = Vector3.Zero()
}
function insideDrag(p: Vector3) {
  return p.x > dragCorner.x && p.x < dragCorner.x + DRAG_SIZE && p.z > dragCorner.z && p.z < dragCorner.z + DRAG_SIZE
}

// scroll wave: the wheel spins and a ring rolls out across the floor; jump it
const WAVE_SEGS = 28
const waveSegs: Entity[] = []
let waveOn = false
let waveR = 0
let waveFrom = Vector3.create(32, 0, 40)
function startWave() {
  waveOn = true
  waveR = 1
  waveFrom = Vector3.create(M.pos.x, 0, M.pos.z)
  spinWheel(mouse, true)
  play('freeze')
  banner('SCROLL WAVE! Press SPACE to jump it', 1.8)
}
function hideWave() {
  waveOn = false
  Transform.getMutable(wave).scale = Vector3.Zero()
  spinWheel(mouse, false)
}

function pounceLands(at: Vector3) {
  play('click')
  pressButton(mouse, 'left')
  const p = playerPos()
  if (flat(at, uninstallPos) < 2.8) {
    state.progress = Math.min(99, state.progress + (state.progress >= 79 ? 19 : 20))
    play('progress')
    banner(`It clicked UNINSTALL!  ${state.progress}%`, 2)
    setRage(mouse, state.progress / 100)
    if (state.progress >= 99) {
      later(0.8, () => startFreeze())
      return
    }
    uninstallPos = floorSpot(p, 7)
    Transform.getMutable(uninstall).position = uninstallPos
  }
  if (flat(at, p) < 2.6) hurt('CLICKED! You lost a life')
  if (decoy && flat(at, Transform.get(decoy).position) < 2.6) {
    clearDecoy()
    play('delete')
  }
}

// ================================================================ finale
let wheelPos = Vector3.create(32, 0, 40)
function startFreeze() {
  if (state.phase !== 'boss') return
  state.phase = 'frozen'
  M.mode = 'idle'
  showTarget(M.aim, false)
  hideDrag()
  hideWave()
  clearDecoy()
  play('freeze')
  musicOn(false)
  setMood('blue')
  setRage(mouse, 0)
  state.tint = 'blue'
  popup('Mouse.exe (Not Responding)', 'The Mouse froze!\nLead the spinning loading wheel onto the POWER button.', 4.5)
  wheelPos = Vector3.create(M.pos.x, 0, M.pos.z + 3)
  showWheel(wheel, true)
  powerPos = floorSpot(playerPos(), 10)
  raisePowerButton(powerBtn, powerPos)
  Transform.getMutable(uninstall).scale = Vector3.Zero()
}

function shutdown() {
  state.phase = 'shutdown'
  showWheel(wheel, false)
  setMouseVisible(mouse, false)
  play('shutdown')
  setMood('black')
  state.tint = 'black'
  state.elapsed = (clock - state.t0) * 1000
  const full = ['Shutting down...', '', 'Mouse.exe uninstalled.', `Winner: ${state.playerName}`].join('\n')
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

export function quitGame() {
  if (state.phase === 'intro' || state.phase === 'shutdown') return
  resetToIntro()
  popup('Game closed', 'Walk back onto the cyan square to play again.', 3)
}

function resetToIntro() {
  cancelTimers()
  removeEnemy(false)
  clearIcon()
  clearDecoy()
  hideDrag()
  hideWave()
  showTarget(M.aim, false)
  showWheel(wheel, false)
  lockMovement(false)
  useCamera(null)
  teleport(Vector3.create(32, 0, 4), Vector3.create(32, 1, 30))
  state.phase = 'intro'
  state.tint = ''
  state.typed = ''
  state.result = ''
  state.guide = ''
  state.guideSub = ''
  state.busy = false
  setMood('normal')
  musicOn(false)
  M.mode = 'idle'
  M.pos = Vector3.create(32, 0, 50)
  setMouseVisible(mouse, true)
  setRage(mouse, 0.2)
  Transform.getMutable(powerBtn).scale = Vector3.Zero()
  Transform.getMutable(uninstall).scale = Vector3.Zero()
}

// ================================================================ powers
export function usePower(p: PowerId) {
  if (state.phase !== 'boss' && state.phase !== 'frozen') return
  if (!state.owned[p] || state.used[p]) return
  state.used[p] = true
  play('pickup')
  if (p === 'copy') {
    spawnDecoy()
    banner('COPIED! The Mouse hunts your copy now', 2)
  } else if (p === 'cut') {
    const t = Transform.get(engine.PlayerEntity)
    const fwd = Vector3.rotate(Vector3.Forward(), t.rotation)
    let to = Vector3.create(t.position.x + fwd.x * 8, 0, t.position.z + fwd.z * 8)
    to = Vector3.create(Math.max(8, Math.min(56, to.x)), 0, Math.max(14, Math.min(56, to.z)))
    teleport(to, Vector3.create(to.x + fwd.x * 4, 1, to.z + fwd.z * 4))
    invuln = 0.8
    banner('CUT! Out of there', 1.4)
  } else {
    state.lives = Math.min(3, state.lives + 1)
    banner('UNDO! One life back', 1.6)
  }
}

// ================================================================ setup and main loop
export function setupGame() {
  mouse = createMouse()
  M.pos = Vector3.create(32, 0, 50)
  placeMouse(mouse, M.pos, M.yaw)
  setRage(mouse, 0.2)
  target = createTarget()
  dragBox = createDragBox()
  wheel = createWheel()
  uninstall = createUninstallButton()
  powerBtn = createPowerButton()
  Transform.getMutable(uninstall).scale = Vector3.Zero()
  wave = engine.addEntity()
  Transform.create(wave, { position: Vector3.create(32, 0, 40), scale: Vector3.Zero() })
  for (let i = 0; i < WAVE_SEGS; i++) {
    const seg = engine.addEntity()
    Transform.create(seg, { parent: wave, position: Vector3.Zero(), scale: Vector3.Zero() })
    MeshRenderer.setBox(seg)
    Material.setPbrMaterial(seg, { albedoColor: Color4.create(1, 0.25, 0.15, 1), emissiveColor: Color3.create(1, 0.2, 0.1), emissiveIntensity: 5 })
    waveSegs.push(seg)
  }
  setupCameras()
  setupTag()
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
    if (dt > 0) vy = vy * 0.5 + ((p.y - lastY) / dt) * 0.5
    lastY = p.y
    if (pressed(InputAction.IA_JUMP)) jumpAt = clock
    Transform.getMutable(tag).position = Vector3.create(p.x, p.y + 2.35, p.z)
    const tagText = `${state.playerName}.exe`
    if (TextShape.get(tag).text !== tagText) TextShape.getMutable(tag).text = tagText

    if (state.bannerT > 0) state.bannerT -= dt
    if (state.popupT > 0) state.popupT -= dt
    if (state.flash > 0) state.flash -= dt
    if (invuln > 0) invuln -= dt
    if (state.phase !== 'intro' && state.phase !== 'shutdown' && state.phase !== 'lost') state.elapsed = (clock - state.t0) * 1000

    mouseTick(mouse, dt)
    if (pressed(InputAction.IA_SECONDARY)) quitGame()

    switch (state.phase) {
      case 'intro': {
        state.hint = 'Walk onto the cyan square to start'
        // the Mouse waits at the far end, watching you
        faceToward(p)
        placeMouse(mouse, M.pos, M.yaw)
        if (flat(p, DUEL_PLAYER) < 2 && me) startGame()
        return
      }
      case 'tutorial':
      case 'duel': {
        state.hint = state.busy ? '' : state.phase === 'tutorial' ? '' : state.playerPow >= 1 ? 'POWER is full! Press 3' : '1 Strike  ·  2 Guard  ·  3 Power      (F to quit)'
        if (pressed(InputAction.IA_ACTION_3)) pickMove('strike')
        if (pressed(InputAction.IA_ACTION_4)) pickMove('guard')
        if (pressed(InputAction.IA_ACTION_5)) pickMove('power')
        if (enemyIcon) {
          const t = Transform.getMutable(enemyIcon)
          t.rotation = Quaternion.fromEulerDegrees(0, clock * 40, 0)
          t.position = Vector3.create(DUEL_ENEMY.x, 4.4 + Math.sin(clock * 2) * 0.15, DUEL_ENEMY.z)
        }
        return
      }
      case 'grab': {
        if (icon) {
          state.grabLeft -= dt
          const n = Math.ceil(state.grabLeft)
          if (n < lastTick && n > 0) {
            lastTick = n
            play('tick')
          }
          state.hint = `Run to the glowing ${POWER_LABEL[iconPower]} icon!  ${Math.max(0, n)}`
          if (iconLabel) TextShape.getMutable(iconLabel).text = `${POWER_LABEL[iconPower]}\n${Math.max(0, n)}`
          Transform.getMutable(icon).rotation = Quaternion.fromEulerDegrees(0, clock * 120, 0)
          if (flat(p, iconPos) < 1.8) {
            const got = iconPower
            state.owned[got] = true
            play('pickup')
            popup('Power unlocked', `${POWER_LABEL[got]}: ${POWER_HELP[got]}\nUse it against the Mouse with key ${got === 'copy' ? 1 : got === 'cut' ? 2 : 3}.`, 3.6)
            nextAfterDuel()
          } else if (state.grabLeft <= 0) {
            play('error')
            popup('Too slow', `${POWER_LABEL[iconPower]} was deleted.`, 2.4)
            nextAfterDuel()
          }
        } else state.hint = ''
        return
      }
      case 'bossIntro': {
        state.hint = ''
        return
      }
      case 'boss': {
        bossTick(dt, p)
        return
      }
      case 'frozen': {
        state.hint = 'Lead the spinning wheel onto the POWER button'
        if (pressed(InputAction.IA_ACTION_4)) usePower('cut')
        if (pressed(InputAction.IA_ACTION_5)) usePower('undo')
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
          hurt('The wheel hit you')
          wheelPos = Vector3.create(wheelPos.x + (wheelPos.x - p.x) * 3, 0, wheelPos.z + (wheelPos.z - p.z) * 3)
        }
        return
      }
      case 'lost': {
        state.retryIn -= dt
        state.hint = `Trying again in ${Math.ceil(Math.max(0, state.retryIn))}`
        if (state.retryIn <= 0) retryBoss()
        return
      }
      default:
        return
    }
  })
}

function bossTick(dt: number, p: Vector3) {
  if (pressed(InputAction.IA_ACTION_3)) usePower('copy')
  if (pressed(InputAction.IA_ACTION_4)) usePower('cut')
  if (pressed(InputAction.IA_ACTION_5)) usePower('undo')

  if (decoy) {
    decoyLeft -= dt
    if (decoyLeft <= 0) clearDecoy()
  }
  const prey = decoy ? Transform.get(decoy).position : p
  const ph = bossPhase()
  const onButton = flat(p, uninstallPos) < 2.4
  state.hint = decoy
    ? 'It is hunting your copy'
    : onButton
      ? 'On UNINSTALL. When the red target locks on you, RUN!'
      : 'Stand on the red UNINSTALL button to bait the Mouse'

  switch (M.mode) {
    case 'stalk': {
      // keep about 9 m away, circling and staring at you
      const d = flat(M.pos, prey)
      const want = d > 10 ? 1 : d < 8 ? -1 : 0
      if (want !== 0) {
        const k = Math.min(1, ((ph === 3 ? 7 : 5) * dt) / Math.max(0.1, d)) * want
        M.pos = Vector3.create(M.pos.x + (prey.x - M.pos.x) * k, 0, M.pos.z + (prey.z - M.pos.z) * k)
      }
      M.pos = Vector3.create(Math.max(10, Math.min(54, M.pos.x)), 0, Math.max(16, Math.min(54, M.pos.z)))
      faceToward(prey)
      if (clock >= M.nextPounce && !waveOn) {
        M.mode = 'lock'
        M.t = 0
        M.aim = Vector3.create(prey.x, 0, prey.z)
        showTarget(M.aim, true)
        play('lock')
      }
      break
    }
    case 'lock': {
      M.t += dt
      faceToward(M.aim)
      if (M.t >= (ph === 3 ? 0.8 : 1.0)) {
        M.mode = 'pounce'
        M.t = 0
        M.from = M.pos
        whipCable(mouse)
      }
      break
    }
    case 'pounce': {
      // a fast leap onto the target
      M.t += dt
      const k = Math.min(1, M.t / 0.28)
      M.pos = Vector3.create(M.from.x + (M.aim.x - M.from.x) * k, 0, M.from.z + (M.aim.z - M.from.z) * k)
      if (k >= 1) {
        showTarget(M.aim, false)
        pounceLands(M.aim)
        if (state.phase !== 'boss') return
        M.mode = 'recover'
        M.t = 0
      }
      break
    }
    case 'recover': {
      M.t += dt
      if (M.t >= 0.7) {
        if (ph === 3 && !M.double) {
          M.double = true
          M.mode = 'lock'
          M.t = 0
          const q = decoy ? Transform.get(decoy).position : playerPos()
          M.aim = Vector3.create(q.x, 0, q.z)
          showTarget(M.aim, true)
          play('lock')
        } else {
          M.double = false
          M.mode = 'stalk'
          M.nextPounce = clock + (ph === 1 ? 2.8 : 2.2)
        }
      }
      break
    }
    default:
      break
  }
  // a small hop while pouncing
  placeMouse(mouse, M.pos, M.yaw)
  if (M.mode === 'pounce') {
    const t = Transform.getMutable(mouse)
    t.position = Vector3.create(M.pos.x, Math.sin(Math.min(1, M.t / 0.28) * Math.PI) * 2.5, M.pos.z)
  }

  // drag box from phase 2
  if (ph >= 2 && !dragOn && clock >= M.nextDrag && M.mode === 'stalk') startDrag()
  if (dragOn) {
    dragT += dt
    const k = Math.min(1, dragT / DRAG_TIME)
    const t = Transform.getMutable(dragBox)
    t.position = dragCorner
    t.scale = Vector3.create(DRAG_SIZE * k, 1, DRAG_SIZE * k)
    if (dragT >= DRAG_TIME) {
      const caught = insideDrag(playerPos()) && invuln <= 0
      hideDrag()
      M.nextDrag = clock + (ph === 3 ? 10 : 13)
      if (caught) {
        teleport(Vector3.create(BIN_POS.x + 3, 0, BIN_POS.z - 3), Vector3.create(CENTER.x, 1, CENTER.z))
        hurt('DRAGGED into the Recycle Bin')
      }
    }
  }

  // scroll wave from phase 2
  if (ph >= 2 && !waveOn && clock >= M.nextWave && M.mode === 'stalk') startWave()
  if (waveOn) {
    const before = waveR
    waveR += dt * 11
    const t = Transform.getMutable(wave)
    t.position = Vector3.create(waveFrom.x, 0, waveFrom.z)
    t.scale = Vector3.One()
    const len = ((2 * Math.PI * waveR) / WAVE_SEGS) * 0.92
    for (let i = 0; i < WAVE_SEGS; i++) {
      const a = (i / WAVE_SEGS) * Math.PI * 2
      const st = Transform.getMutable(waveSegs[i])
      st.position = Vector3.create(Math.sin(a) * waveR, 0.35, Math.cos(a) * waveR)
      st.rotation = Quaternion.fromEulerDegrees(0, (a * 180) / Math.PI, 0)
      st.scale = Vector3.create(len, 0.7, 0.35)
    }
    const d = flat(p, waveFrom)
    if (before < d && waveR >= d && !airborne() && invuln <= 0) hurt('The scroll wave hit you. JUMP it!')
    if (waveR > 30) {
      hideWave()
      M.nextWave = clock + (ph === 3 ? 8 : 11)
    }
  }
}

export { CENTER }
