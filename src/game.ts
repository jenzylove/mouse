import {
  engine, Entity, Transform, MeshRenderer, AvatarShape, Tween, EasingFunction, inputSystem, InputAction,
  PointerEventType, InputModifier, Material, TextShape, Billboard, BillboardMode, LightSource
} from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4, Color3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/src/players'
import { triggerEmote, movePlayerTo } from '~system/RestrictedActions'
import { state, PROGRAMS, Move, PowerId, POWER_LABEL, POWER_HELP } from './state'
import { play, musicOn } from './sfx'
import { loadBoard, startRun, finishRun } from './crown'
import {
  CENTER, DUEL_PLAYER, DUEL_ENEMY, BIN_POS, createCursor, setCursorPose, createWheel, showWheel,
  createUninstallButton, createPowerButton, raisePowerButton, setMood, setWinnerIcons, createTarget, createDragBox
} from './world'

// ---------------------------------------------------------------- helpers
let clock = 0
const timers: { at: number; fn: () => void }[] = []
function later(secs: number, fn: () => void) {
  timers.push({ at: clock + secs, fn })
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

// ---------------------------------------------------------------- name tag over the player
let tag: Entity
function setupTag() {
  tag = engine.addEntity()
  Transform.create(tag, { position: Vector3.create(32, 2.6, 4) })
  TextShape.create(tag, { text: '', fontSize: 2, textColor: Color4.create(0.6, 0.95, 1, 1), outlineWidth: 0.2, outlineColor: Color4.Black() })
  Billboard.create(tag, { billboardMode: BillboardMode.BM_Y })
}

// ---------------------------------------------------------------- the cursor (boss)
let cursor: Entity
let target: Entity
let dragBox: Entity
let wheel: Entity
let uninstall: Entity
let powerBtn: Entity
let uninstallPos = Vector3.create(32, 0, 44)
let powerPos = Vector3.create(32, 0, 46)
let invuln = 0

const cur = {
  tip: Vector3.create(32, 0, 46),
  height: 14,
  mode: 'idle' as 'idle' | 'hover' | 'lock' | 'slam' | 'rise',
  t: 0,
  aim: Vector3.create(32, 0, 40),
  nextClick: 0,
  double: false,
  nextDrag: 0
}

function poseCursor() {
  setCursorPose(cursor, cur.tip, cur.height)
}
function moveTipToward(goal: Vector3, speed: number, dt: number) {
  const d = flat(cur.tip, goal)
  if (d < 0.01) return
  const k = Math.min(1, (speed * dt) / d)
  cur.tip = Vector3.create(cur.tip.x + (goal.x - cur.tip.x) * k, 0, cur.tip.z + (goal.z - cur.tip.z) * k)
}
function showTarget(at: Vector3, on: boolean) {
  const t = Transform.getMutable(target)
  t.position = Vector3.create(at.x, 0.08, at.z)
  t.scale = on ? Vector3.One() : Vector3.Zero()
}

// ---------------------------------------------------------------- program fighters (duels)
let enemy: Entity | null = null
let enemyAura: Entity | null = null
let emoteN = 0
const BASE = 'urn:decentraland:off-chain:base-avatars:'
const PROGRAM_LOOK = [`${BASE}eyebrows_00`, `${BASE}mouth_00`, `${BASE}eyes_00`, `${BASE}casual_hair_01`, `${BASE}green_hoodie`, `${BASE}brown_pants`, `${BASE}sneakers`]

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
    name: p.name,
    bodyShape: `${BASE}BaseMale`,
    wearables: PROGRAM_LOOK,
    skinColor: Color3.create(p.color.r, p.color.g, p.color.b),
    hairColor: Color3.create(p.color.r * 0.3, p.color.g * 0.3, p.color.b * 0.3),
    eyeColor: Color3.create(1, 0.1, 0.1),
    emotes: []
  })
  Tween.create(enemy, {
    mode: Tween.Mode.Scale({ start: Vector3.create(0.01, 0.01, 0.01), end: Vector3.create(1.35, 1.35, 1.35) }),
    duration: 600,
    easingFunction: EasingFunction.EF_EASEOUTBACK
  })
  enemyAura = engine.addEntity()
  Transform.create(enemyAura, { position: Vector3.create(DUEL_ENEMY.x, 1.6, DUEL_ENEMY.z + 0.8) })
  LightSource.create(enemyAura, { type: LightSource.Type.Point({}), color: Color3.create(p.color.r, p.color.g, p.color.b), intensity: 6000, range: 9, active: true })
}

function removeEnemy() {
  if (enemy) {
    const e = enemy
    Tween.createOrReplace(e, {
      mode: Tween.Mode.Scale({ start: Transform.get(e).scale, end: Vector3.create(0.01, 2.5, 0.01) }),
      duration: 500,
      easingFunction: EasingFunction.EF_EASEINQUAD
    })
    later(0.6, () => engine.removeEntity(e))
  }
  if (enemyAura) {
    const a = enemyAura
    later(0.6, () => engine.removeEntity(a))
  }
  enemy = null
  enemyAura = null
}

// ---------------------------------------------------------------- power icon pickup
let icon: Entity | null = null
let iconLabel: Entity | null = null
let iconPos = Vector3.create(32, 0, 40)
let iconPower: PowerId = 'copy'
let lastTick = 0

function spawnIcon(power: PowerId) {
  iconPower = power
  const pp = playerPos()
  // six to nine metres away: reachable in five seconds if you go now
  const a = rand(0, Math.PI * 2)
  const r = rand(6, 9)
  iconPos = Vector3.create(Math.max(10, Math.min(54, pp.x + Math.cos(a) * r)), 0, Math.max(16, Math.min(52, pp.z + Math.sin(a) * r)))
  icon = engine.addEntity()
  Transform.create(icon, { position: Vector3.create(iconPos.x, 1.4, iconPos.z), scale: Vector3.create(1.4, 1.4, 0.3) })
  MeshRenderer.setBox(icon)
  Material.setPbrMaterial(icon, { albedoColor: Color4.create(0.3, 0.9, 1, 1), emissiveColor: Color3.create(0.3, 0.9, 1), emissiveIntensity: 4 })
  iconLabel = engine.addEntity()
  Transform.create(iconLabel, { position: Vector3.create(iconPos.x, 3.1, iconPos.z) })
  TextShape.create(iconLabel, { text: '', fontSize: 2.4, textColor: Color4.White(), outlineWidth: 0.2, outlineColor: Color4.Black() })
  Billboard.create(iconLabel, { billboardMode: BillboardMode.BM_Y })
  state.grabLeft = 5
  lastTick = 6
}

function clearIcon() {
  if (icon) engine.removeEntity(icon)
  if (iconLabel) engine.removeEntity(iconLabel)
  icon = null
  iconLabel = null
}

// ---------------------------------------------------------------- copy decoy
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

// ---------------------------------------------------------------- flow
const DUEL_LOOK = Vector3.create(DUEL_ENEMY.x, 1.2, DUEL_ENEMY.z)

function startGame() {
  me = readMe() ?? me
  state.playerName = me?.name ?? 'You'
  state.t0 = clock
  state.owned = { copy: false, cut: false, undo: false }
  state.used = { copy: false, cut: false, undo: false }
  state.program = 0
  state.phase = 'grab' // waiting, nothing to grab yet
  play('startup')
  musicOn(true)
  popup('Cursor.exe', `Cursor.exe is running.\nIt wants to delete ${state.playerName}.exe.\nFirst it sends its programs.`, 3.6)
  if (me) startRun(me.address, me.name)
  later(3.4, () => startDuel(0))
}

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
  state.log = 'Pick a move: 1 Strike, 2 Guard'
  teleport(DUEL_PLAYER, DUEL_LOOK)
  later(0.3, () => lockMovement(true))
  spawnEnemy(i)
  play('error')
  banner(`Running ${p.name}`)
  state.roundLeft = state.roundMax + 1.4
}

function aiMove(): Move {
  const p = PROGRAMS[state.program]
  if (state.enemyPow >= 1) return 'power'
  return Math.random() < p.aggro ? 'strike' : 'guard'
}

function resolveRound() {
  const mine: Move = state.picked === '' ? 'guard' : state.picked
  const theirs = aiMove()
  const dmg = (m: Move) => (m === 'power' ? 32 : m === 'strike' ? 16 : 0)
  let toEnemy = dmg(mine)
  let toMe = dmg(theirs)
  if (theirs === 'guard') toEnemy = Math.round(toEnemy / 2)
  if (mine === 'guard') toMe = Math.round(toMe / 2)

  if (mine === 'power') state.playerPow = 0
  else state.playerPow = Math.min(1, state.playerPow + (mine === 'guard' ? 0.5 : 0.25))
  if (theirs === 'power') state.enemyPow = 0
  else state.enemyPow = Math.min(1, state.enemyPow + (theirs === 'guard' ? 0.5 : 0.25))

  emote(mine === 'strike' ? 'punch' : mine === 'power' ? 'swingWeaponTwoHands' : 'dontsee')
  enemyEmote(theirs === 'strike' ? 'punch' : theirs === 'power' ? 'swingWeaponTwoHands' : 'dontsee')
  play(mine === 'power' || theirs === 'power' ? 'power' : mine === 'guard' && theirs === 'guard' ? 'guard' : 'punch')
  if (toMe > 0 && mine === 'guard') later(0.15, () => play('guard'))

  state.enemyHp = Math.max(0, state.enemyHp - toEnemy)
  state.playerHp = Math.max(0, state.playerHp - toMe)
  const name = PROGRAMS[state.program].name
  const word = (m: Move) => (m === 'power' ? 'POWER' : m === 'strike' ? 'STRIKE' : 'GUARD')
  state.log = `You ${word(mine)}${state.picked === '' ? ' (too slow)' : ''}  vs  ${word(theirs)}${toEnemy ? `   you hit ${toEnemy}` : ''}${toMe ? `   it hits ${toMe}` : ''}`
  if (toMe > 0) {
    state.flash = 0.35
    later(0.35, () => emote('getHit'))
  }
  if (toEnemy > 0) later(0.35, () => enemyEmote('getHit'))
  state.picked = ''

  if (state.enemyHp <= 0) {
    state.phase = 'grab'
    state.roundLeft = 1e9
    later(0.5, () => {
      enemyEmote('knockOut')
      play('delete')
    })
    later(1.8, () => {
      removeEnemy()
      lockMovement(false)
      const pw = PROGRAMS[state.program].power
      spawnIcon(pw)
      popup(`${name} deleted`, `It dropped ${POWER_LABEL[pw]}.\nRun and grab it before the countdown ends!`, 3)
    })
    return
  }
  if (state.playerHp <= 0) {
    state.phase = 'grab'
    state.roundLeft = 1e9
    play('error')
    later(0.4, () => emote('knockOut'))
    enemyEmote('Victory')
    popup('Crash report', `${name} crashed you. Its power is lost.\nThe next program is loading.`, 3)
    later(2.8, () => {
      removeEnemy()
      nextAfterDuel()
    })
    return
  }
  state.roundLeft = state.roundMax
}

function nextAfterDuel() {
  clearIcon()
  if (state.program < PROGRAMS.length - 1) later(1.2, () => startDuel(state.program + 1))
  else later(1.2, () => startBossIntro())
}

function startBossIntro() {
  state.phase = 'bossIntro'
  lockMovement(false)
  play('error')
  popup('Cursor.exe', `Delete ${state.playerName}.exe?\n\n[ Yes ]      [ Yes ]`, 3.4)
  banner('THE CURSOR IS COMING')
  later(3.4, () => startBoss())
}

function startBoss() {
  state.phase = 'boss'
  state.progress = 0
  state.lives = 3
  cur.mode = 'hover'
  cur.double = false
  cur.nextClick = clock + 2.4
  cur.nextDrag = clock + 14
  uninstallPos = floorSpot(playerPos(), 7)
  Transform.getMutable(uninstall).position = uninstallPos
  Transform.getMutable(uninstall).scale = Vector3.One()
  banner('Make it click UNINSTALL')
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
  state.phase = 'lost'
  state.retryIn = 6
  play('lose')
  cur.mode = 'idle'
  showTarget(cur.aim, false)
  hideDrag()
  clearDecoy()
  showWheel(wheel, false)
  Transform.getMutable(powerBtn).scale = Vector3.Zero()
  Transform.getMutable(cursor).scale = Vector3.One()
  setMood('normal')
  state.tint = ''
  musicOn(true)
  popup('Recycle Bin', `${state.playerName}.exe was deleted.\nRestarting the Cursor fight.`, 5)
}

function retryBoss() {
  state.used = { copy: false, cut: false, undo: false }
  startBossIntro()
}

// drag box
let dragOn = false
let dragT = 0
let dragCorner = Vector3.create(0, 0, 0)
let dragSize = Vector3.create(1, 1, 1)
const DRAG_TIME = 2.6
function startDrag() {
  const p = playerPos()
  const sx = Math.random() < 0.5 ? -1 : 1
  const sz = Math.random() < 0.5 ? -1 : 1
  // a 14 m square that grows from one corner across where you stand
  const ox = sx > 0 ? p.x - 4 : p.x - 10
  const oz = sz > 0 ? p.z - 4 : p.z - 10
  dragCorner = Vector3.create(ox, 0.06, oz)
  dragSize = Vector3.create(14, 1, 14)
  dragOn = true
  dragT = 0
  play('drag')
  banner('DRAG BOX! Get out of the blue square', 1.8)
}
function hideDrag() {
  dragOn = false
  Transform.getMutable(dragBox).scale = Vector3.Zero()
}
function insideDrag(p: Vector3) {
  const x0 = Math.min(dragCorner.x, dragCorner.x + dragSize.x)
  const x1 = Math.max(dragCorner.x, dragCorner.x + dragSize.x)
  const z0 = Math.min(dragCorner.z, dragCorner.z + dragSize.z)
  const z1 = Math.max(dragCorner.z, dragCorner.z + dragSize.z)
  return p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1
}

function slamAt(at: Vector3) {
  play('click')
  const p = playerPos()
  if (flat(at, uninstallPos) < 2.6) {
    state.progress = Math.min(99, state.progress + (state.progress >= 79 ? 19 : 20))
    play('progress')
    banner(`Uninstalling Cursor... ${state.progress}%`, 2)
    if (state.progress >= 99) {
      later(0.8, () => startFreeze())
      return
    }
    uninstallPos = floorSpot(p, 7)
    Transform.getMutable(uninstall).position = uninstallPos
  }
  if (flat(at, p) < 2.3) hurt('CLICKED! You lost a life')
  if (decoy && flat(at, Transform.get(decoy).position) < 2.3) {
    clearDecoy()
    play('delete')
  }
}

// finale
let wheelPos = Vector3.create(32, 0, 40)
function startFreeze() {
  if (state.phase !== 'boss') return
  state.phase = 'frozen'
  cur.mode = 'idle'
  showTarget(cur.aim, false)
  hideDrag()
  clearDecoy()
  play('freeze')
  musicOn(false)
  setMood('blue')
  state.tint = 'blue'
  popup('Cursor.exe (Not Responding)', 'The program is not responding.\nLead the loading wheel onto the POWER button.', 4.5)
  Transform.getMutable(cursor).scale = Vector3.Zero()
  wheelPos = Vector3.create(cur.tip.x, 0, cur.tip.z)
  showWheel(wheel, true)
  powerPos = floorSpot(playerPos(), 10)
  raisePowerButton(powerBtn, powerPos)
  Transform.getMutable(uninstall).scale = Vector3.Zero()
}

function shutdown() {
  state.phase = 'shutdown'
  showWheel(wheel, false)
  play('shutdown')
  setMood('black')
  state.tint = 'black'
  state.elapsed = (clock - state.t0) * 1000
  const full = ['Shutting down...', '', 'Cursor.exe uninstalled.', `Winner: ${state.playerName}`].join('\n')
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
  later(18, () => resetToIntro())
}

function resetToIntro() {
  teleport(Vector3.create(32, 0, 4), Vector3.create(32, 1, 30))
  state.phase = 'intro'
  state.tint = ''
  state.typed = ''
  state.result = ''
  setMood('normal')
  musicOn(false)
  Transform.getMutable(cursor).scale = Vector3.One()
  cur.mode = 'idle'
  cur.height = 14
  Transform.getMutable(powerBtn).scale = Vector3.Zero()
  Transform.getMutable(uninstall).scale = Vector3.Zero()
  lockMovement(false)
}

// ---------------------------------------------------------------- input
function pressed(a: InputAction) {
  return inputSystem.isTriggered(a, PointerEventType.PET_DOWN)
}
export function pickMove(m: Move) {
  if (state.phase !== 'duel' || state.picked !== '') return
  if (m === 'power' && state.playerPow < 1) return
  state.picked = m
  state.roundLeft = Math.min(state.roundLeft, 0.3)
}
export function usePower(p: PowerId) {
  if (state.phase !== 'boss' && state.phase !== 'frozen') return
  if (!state.owned[p] || state.used[p]) return
  state.used[p] = true
  play('pickup')
  if (p === 'copy') {
    spawnDecoy()
    banner('Copied! It wants your copy now', 2)
  } else if (p === 'cut') {
    const t = Transform.get(engine.PlayerEntity)
    const fwd = Vector3.rotate(Vector3.Forward(), t.rotation)
    let to = Vector3.create(t.position.x + fwd.x * 8, 0, t.position.z + fwd.z * 8)
    to = Vector3.create(Math.max(8, Math.min(56, to.x)), 0, Math.max(14, Math.min(56, to.z)))
    teleport(to, Vector3.create(to.x + fwd.x * 4, 1, to.z + fwd.z * 4))
    invuln = 0.8
    banner('Cut! Out of there', 1.4)
  } else {
    state.lives = Math.min(3, state.lives + 1)
    banner('Undo! One life back', 1.6)
  }
}

// ---------------------------------------------------------------- setup and main loop
export function setupGame() {
  cursor = createCursor()
  target = createTarget()
  dragBox = createDragBox()
  wheel = createWheel()
  uninstall = createUninstallButton()
  powerBtn = createPowerButton()
  Transform.getMutable(uninstall).scale = Vector3.Zero()
  poseCursor()
  setupTag()
  loadBoard(() => setWinnerIcons(state.board))

  engine.addSystem((dt: number) => {
    clock += dt
    for (let i = timers.length - 1; i >= 0; i--) {
      if (clock >= timers[i].at) {
        const t = timers[i]
        timers.splice(i, 1)
        t.fn()
      }
    }
    if (!me) me = readMe()
    if (me) state.playerName = me.name
    const p = playerPos()
    Transform.getMutable(tag).position = Vector3.create(p.x, p.y + 1.5, p.z)
    const tagText = `${state.playerName}.exe`
    if (TextShape.get(tag).text !== tagText) TextShape.getMutable(tag).text = tagText

    if (state.bannerT > 0) state.bannerT -= dt
    if (state.popupT > 0) state.popupT -= dt
    if (state.flash > 0) state.flash -= dt
    if (invuln > 0) invuln -= dt
    if (state.phase !== 'intro' && state.phase !== 'shutdown' && state.phase !== 'lost') state.elapsed = (clock - state.t0) * 1000

    switch (state.phase) {
      case 'intro': {
        state.hint = 'Walk onto the cyan square to start'
        cur.tip = Vector3.create(32 + Math.sin(clock * 0.4) * 8, 0, 44 + Math.cos(clock * 0.3) * 4)
        cur.height = 12 + Math.sin(clock) * 0.6
        poseCursor()
        if (flat(p, DUEL_PLAYER) < 2 && me) startGame()
        return
      }
      case 'duel': {
        state.hint = state.playerPow >= 1 ? 'POWER is ready! Press 3' : 'Press 1 to Strike  ·  2 to Guard  ·  3 Power when the bar is full'
        moveTipToward(Vector3.create(DUEL_ENEMY.x, 0, DUEL_ENEMY.z + 6), 6, dt)
        cur.height = 9 + Math.sin(clock * 1.3) * 0.5
        poseCursor()
        if (pressed(InputAction.IA_ACTION_3)) pickMove('strike')
        if (pressed(InputAction.IA_ACTION_4)) pickMove('guard')
        if (pressed(InputAction.IA_ACTION_5)) pickMove('power')
        state.roundLeft -= dt
        if (state.roundLeft <= 0) resolveRound()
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
          state.hint = `Grab ${POWER_LABEL[iconPower]}!  ${Math.max(0, n)}`
          if (iconLabel) TextShape.getMutable(iconLabel).text = `${POWER_LABEL[iconPower]}\n${Math.max(0, n)}`
          Transform.getMutable(icon).rotation = Quaternion.fromEulerDegrees(0, clock * 120, 0)
          if (flat(p, iconPos) < 1.8) {
            const got = iconPower
            state.owned[got] = true
            play('pickup')
            popup('Power unlocked', `${POWER_LABEL[got]}: ${POWER_HELP[got]}\nUse it in the Cursor fight with key ${got === 'copy' ? 1 : got === 'cut' ? 2 : 3}.`, 3.6)
            nextAfterDuel()
          } else if (state.grabLeft <= 0) {
            play('error')
            popup('Too slow', `${POWER_LABEL[iconPower]} was deleted.`, 2.4)
            nextAfterDuel()
          }
        } else {
          state.hint = ''
        }
        return
      }
      case 'bossIntro': {
        state.hint = 'Here it comes'
        moveTipToward(Vector3.create(p.x, 0, p.z + 5), 10, dt)
        cur.height = Math.max(6, cur.height - dt * 3)
        poseCursor()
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
        state.hint = `Restarting in ${Math.ceil(Math.max(0, state.retryIn))}`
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
      ? 'On the button. When the red target locks on, RUN!'
      : 'Stand on the red UNINSTALL button to bait a click'

  switch (cur.mode) {
    case 'hover': {
      moveTipToward(prey, ph === 3 ? 11 : 8, dt)
      cur.height = Math.max(5, cur.height - dt * 4)
      if (clock >= cur.nextClick) {
        cur.mode = 'lock'
        cur.t = 0
        cur.aim = Vector3.create(prey.x, 0, prey.z)
        showTarget(cur.aim, true)
        play('lock')
      }
      break
    }
    case 'lock': {
      cur.t += dt
      moveTipToward(cur.aim, 30, dt)
      if (cur.t >= (ph === 3 ? 0.75 : 0.95)) {
        cur.mode = 'slam'
        cur.t = 0
      }
      break
    }
    case 'slam': {
      cur.t += dt
      cur.height = Math.max(0, 5 * (1 - cur.t / 0.12))
      if (cur.t >= 0.12) {
        showTarget(cur.aim, false)
        slamAt(cur.aim)
        if (state.phase !== 'boss') return
        cur.mode = 'rise'
        cur.t = 0
      }
      break
    }
    case 'rise': {
      cur.t += dt
      cur.height = Math.min(5, cur.t * 10)
      if (cur.t >= 0.5) {
        if (ph === 3 && !cur.double) {
          cur.double = true
          cur.mode = 'lock'
          cur.t = 0
          const q = decoy ? Transform.get(decoy).position : playerPos()
          cur.aim = Vector3.create(q.x, 0, q.z)
          showTarget(cur.aim, true)
          play('lock')
        } else {
          cur.double = false
          cur.mode = 'hover'
          cur.nextClick = clock + (ph === 1 ? 2.6 : 2.1)
        }
      }
      break
    }
    default:
      break
  }
  poseCursor()

  if (ph >= 2 && !dragOn && clock >= cur.nextDrag && cur.mode === 'hover') startDrag()
  if (dragOn) {
    dragT += dt
    const k = Math.min(1, dragT / DRAG_TIME)
    const t = Transform.getMutable(dragBox)
    t.position = dragCorner
    t.scale = Vector3.create(dragSize.x * k, 1, dragSize.z * k)
    if (dragT >= DRAG_TIME) {
      const caught = insideDrag(playerPos()) && invuln <= 0
      hideDrag()
      cur.nextDrag = clock + (ph === 3 ? 9 : 12)
      if (caught) {
        teleport(Vector3.create(BIN_POS.x + 3, 0, BIN_POS.z - 3), Vector3.create(CENTER.x, 1, CENTER.z))
        hurt('DRAGGED into the Recycle Bin')
      }
    }
  }
}
