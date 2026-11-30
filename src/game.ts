import {
  engine, Entity, Transform, MeshRenderer, AvatarShape, Tween, EasingFunction, inputSystem,
  InputAction, PointerEventType, AvatarAttach, AvatarAnchorPointType
} from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4, Color3 } from '@dcl/sdk/math'
import { MessageBus } from '@dcl/sdk/message-bus'
import { getPlayer } from '@dcl/sdk/src/players'
import { triggerEmote } from '~system/RestrictedActions'
import {
  CENTER, ARENA_RADIUS, GATE_POS, BOSS_SCALE, BOSS_SCALE_RAGE, BEAMS_TO_WIN, LIVES, TELEGRAPH_S, INVULN_S
} from './config'
import { state, Look } from './state'
import { pylons, setPylonLit, setGateLit, mat } from './arena'
import { loadChampion, startRun, finishRun } from './crown'

const RED = Color3.create(1, 0.15, 0.1)
const GOLD = Color3.create(1, 0.75, 0.3)
const CYAN = Color3.create(0.2, 0.95, 1)

let boss: Entity
let bossLook: Look | null = null
let bossWearables: string[] = []
let emoteCounter = 0
let playerLook: Look | null = null

type Ring = { e: Entity; pos: Vector3; radius: number; t: number; dur: number; done: boolean }
type Shard = { e: Entity; pos: Vector3; t: number }
const rings: Ring[] = []
const shards: Shard[] = []
let carried: Entity | null = null
let carriedHolder: Entity | null = null
let beam: Entity
let beamT = 0

let sweepPivot: Entity
let sweepBar: Entity
let sweepState: 'off' | 'warn' | 'spin' = 'off'
let sweepT = 0
let sweepAngle = 0

let litPylon = 0
let litT = 0
let nextStomp = 0
let nextSweep = 0
let nextTaunt = 0
let invuln = 0
let groundY = 0
let jumpAt = -10
let clock = 0
let wonT = 0
let firstStomp = true
let lastOtherBeam = -100

const bus = new MessageBus()
const myId = `${Math.random()}`

function lookFromPlayer(): Look | null {
  const p = getPlayer()
  if (!p || !p.avatar) return null
  return {
    name: p.name || 'Player',
    address: p.userId || '',
    bodyShape: p.avatar.bodyShapeUrn,
    wearables: [...(p.wearables || [])],
    emotes: [...(p.emotes || [])],
    skinColor: p.avatar.skinColor as Color3 | undefined,
    hairColor: p.avatar.hairColor as Color3 | undefined,
    eyeColor: p.avatar.eyesColor as Color3 | undefined
  }
}

function dressBoss(look: Look) {
  bossLook = look
  bossWearables = [...look.wearables]
  AvatarShape.createOrReplace(boss, {
    id: 'effigy-giant',
    name: '',
    bodyShape: look.bodyShape,
    wearables: bossWearables,
    emotes: look.emotes,
    skinColor: look.skinColor,
    hairColor: look.hairColor,
    eyeColor: look.eyeColor,
    expressionTriggerId: 'idle',
    expressionTriggerTimestamp: emoteCounter
  })
}

function bossEmote(id: string) {
  const s = AvatarShape.getMutableOrNull(boss)
  if (!s) return
  emoteCounter++
  s.expressionTriggerId = id
  s.expressionTriggerTimestamp = emoteCounter
}

function setBossScale(s: number, ms = 0) {
  const t = Transform.getMutable(boss)
  if (ms <= 0) {
    t.scale = Vector3.create(s, s, s)
    return
  }
  Tween.createOrReplace(boss, {
    mode: Tween.Mode.Scale({ start: t.scale, end: Vector3.create(s, s, s) }),
    duration: ms,
    easingFunction: EasingFunction.EF_EASEOUTBACK
  })
}

function chooseBossLook() {
  if (state.champion) {
    state.bossIsChampion = true
    state.bossName = state.champion.name
    dressBoss(state.champion)
  } else if (playerLook) {
    state.bossIsChampion = false
    state.bossName = playerLook.name
    dressBoss(playerLook)
  }
}

function playerPos(): Vector3 {
  return Transform.getOrNull(engine.PlayerEntity)?.position ?? Vector3.create(32, 0, 4)
}

function flatDist(a: Vector3, b: Vector3) {
  const dx = a.x - b.x
  const dz = a.z - b.z
  return Math.sqrt(dx * dx + dz * dz)
}

function airborne(): boolean {
  const y = playerPos().y
  return y - groundY > 0.45 || clock - jumpAt < 0.75
}

function hide(e: Entity) {
  Transform.getMutable(e).scale = Vector3.Zero()
}

// ---------- rings (stomp telegraphs) ----------
function spawnRing(pos: Vector3, radius: number, dur: number) {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(pos.x, 0.12, pos.z), scale: Vector3.create(0.3, 0.02, 0.3) })
  MeshRenderer.setCylinder(e, 1, 1)
  mat(e, Color4.create(0.6, 0.05, 0.05, 1), RED, 2.5)
  Tween.create(e, {
    mode: Tween.Mode.Scale({ start: Vector3.create(0.3, 0.02, 0.3), end: Vector3.create(radius, 0.02, radius) }),
    duration: dur * 1000,
    easingFunction: EasingFunction.EF_LINEAR
  })
  rings.push({ e, pos: Vector3.create(pos.x, 0, pos.z), radius, t: 0, dur, done: false })
}

function clampToArena(p: Vector3, margin = 2): Vector3 {
  const d = flatDist(p, CENTER)
  const max = ARENA_RADIUS - margin
  if (d <= max) return Vector3.create(p.x, 0, p.z)
  const k = max / d
  return Vector3.create(CENTER.x + (p.x - CENTER.x) * k, 0, CENTER.z + (p.z - CENTER.z) * k)
}

function stomp() {
  const p = playerPos()
  const radius = state.bossPhase === 3 ? 4.2 : 3.4
  const dur = firstStomp ? 2.2 : TELEGRAPH_S
  firstStomp = false
  spawnRing(clampToArena(p, 0), radius, dur)
  if (state.bossPhase === 3) {
    // second ring a step ahead of where you are heading
    const off = Vector3.create((p.x - CENTER.x) * 0.25, 0, (p.z - CENTER.z) * 0.25)
    spawnRing(clampToArena(Vector3.add(p, off), 1), radius, dur + 0.5)
  }
  bossEmote('hammer')
}

function impact(r: Ring) {
  r.done = true
  // flash the ring bright, then remove it
  mat(r.e, Color4.create(1, 0.6, 0.3, 1), GOLD, 8)
  Tween.createOrReplace(r.e, {
    mode: Tween.Mode.Scale({ start: Vector3.create(r.radius, 0.02, r.radius), end: Vector3.create(r.radius * 1.5, 0.02, r.radius * 1.5) }),
    duration: 300,
    easingFunction: EasingFunction.EF_EASEOUTQUAD
  })
  const e = r.e
  setTimeoutSim(0.35, () => engine.removeEntity(e))

  if (state.phase === 'fight' && invuln <= 0 && flatDist(playerPos(), r.pos) < r.radius && !airborne()) {
    hurt()
  }
  // every stomp knocks a piece off the giant
  if (state.phase === 'fight' && shards.length < 2 && !state.carrying) {
    const toward = Vector3.normalize(Vector3.create(CENTER.x - r.pos.x, 0, CENTER.z - r.pos.z))
    const sp = clampToArena(Vector3.add(r.pos, Vector3.scale(toward, -(r.radius + 1.5))), 2)
    spawnShard(sp)
  }
}

// ---------- shards (pieces of the giant's outfit) ----------
function spawnShard(pos: Vector3) {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(pos.x, 0.9, pos.z), scale: Vector3.create(0.7, 0.7, 0.7) })
  MeshRenderer.setBox(e)
  mat(e, Color4.create(1, 0.8, 0.3, 1), GOLD, 5)
  shards.push({ e, pos, t: 0 })
}

function pickUp(i: number) {
  const s = shards[i]
  engine.removeEntity(s.e)
  shards.splice(i, 1)
  state.carrying = true
  carriedHolder = engine.addEntity()
  AvatarAttach.create(carriedHolder, { anchorPointId: AvatarAnchorPointType.AAPT_NAME_TAG })
  carried = engine.addEntity()
  Transform.create(carried, { parent: carriedHolder, position: Vector3.create(0, 0.6, 0), scale: Vector3.create(0.6, 0.6, 0.6) })
  MeshRenderer.setBox(carried)
  mat(carried, Color4.create(1, 0.8, 0.3, 1), GOLD, 6)
}

function dropCarried() {
  if (carried) engine.removeEntity(carried)
  if (carriedHolder) engine.removeEntity(carriedHolder)
  carried = null
  carriedHolder = null
  state.carrying = false
}

// ---------- pylons and the beam ----------
function lightPylon(i: number) {
  for (let k = 0; k < pylons.length; k++) setPylonLit(k, k === i)
  litPylon = i
  litT = 0
}

function nextPylon() {
  let n = Math.floor(Math.random() * pylons.length)
  if (n === litPylon) n = (n + 1 + Math.floor(Math.random() * 3)) % pylons.length
  lightPylon(n)
}

function fireBeam() {
  const p = pylons[litPylon]
  const target = Vector3.create(CENTER.x, Transform.get(boss).scale.y * 1.1, CENTER.z)
  const dir = Vector3.subtract(target, p.top)
  const len = Vector3.length(dir)
  const mid = Vector3.add(p.top, Vector3.scale(dir, 0.5))
  const t = Transform.getMutable(beam)
  t.position = mid
  t.rotation = Quaternion.fromToRotation(Vector3.Up(), Vector3.normalize(dir))
  t.scale = Vector3.create(0.45, len / 2, 0.45)
  beamT = 0.6

  const cross = clock - lastOtherBeam < 3
  const dmg = cross ? 3 : 1
  if (cross) {
    state.crossbeams++
    banner('CROSSBEAM! Triple damage')
  }
  bus.emit('effigy-beam', { from: myId })

  dropCarried()
  for (let k = 0; k < dmg && state.damage < BEAMS_TO_WIN; k++) {
    state.damage++
    if (bossWearables.length > 0) bossWearables.pop()
  }
  const s = AvatarShape.getMutableOrNull(boss)
  if (s) s.wearables = [...bossWearables]
  bossEmote('getHit')

  if (state.damage >= BEAMS_TO_WIN) {
    win()
    return
  }
  updateBossPhase()
  nextPylon()
}

bus.on('effigy-beam', (msg: any) => {
  if (!msg || msg.from === myId) return
  lastOtherBeam = clock
})

// ---------- sweep (phase 2 and 3) ----------
function startSweep() {
  sweepState = 'warn'
  sweepT = 0
  sweepAngle = Math.random() * Math.PI * 2
  Transform.getMutable(sweepPivot).rotation = Quaternion.fromEulerDegrees(0, (sweepAngle * 180) / Math.PI, 0)
  Transform.getMutable(sweepPivot).scale = Vector3.One()
  mat(sweepBar, Color4.create(0.4, 0.05, 0.05, 1), RED, 0.8)
  bossEmote('swingWeaponTwoHands')
}

function sweepHits(): boolean {
  const p = playerPos()
  const d = flatDist(p, CENTER)
  if (d < 2.5 || d > ARENA_RADIUS) return false
  const pa = Math.atan2(p.x - CENTER.x, p.z - CENTER.z)
  let diff = pa - sweepAngle
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  return Math.abs(diff) < 0.5 / d + 0.03
}

// ---------- flow ----------
function banner(text: string, secs = 2.2) {
  state.banner = text
  state.bannerT = secs
}

function updateBossPhase() {
  const ph = state.damage >= 6 ? 3 : state.damage >= 3 ? 2 : 1
  if (ph !== state.bossPhase) {
    state.bossPhase = ph
    if (ph === 2) {
      banner('PHASE 2: jump the sweep')
      nextSweep = clock + 2
    }
    if (ph === 3) {
      banner('FINAL PHASE: it grows')
      setBossScale(BOSS_SCALE_RAGE, 1500)
    }
    bossEmote('handsair')
  }
}

function hurt() {
  state.lives--
  invuln = INVULN_S
  state.flash = 0.5
  triggerEmote({ predefinedEmote: 'getHit' }).catch(() => {})
  if (state.lives <= 0) lose()
}

function resetFight() {
  for (const r of rings) engine.removeEntity(r.e)
  rings.length = 0
  for (const s of shards) engine.removeEntity(s.e)
  shards.length = 0
  dropCarried()
  hide(beam)
  hide(sweepPivot)
  sweepState = 'off'
  state.lives = LIVES
  state.damage = 0
  state.bossPhase = 1
  state.crossbeams = 0
  state.result = ''
  firstStomp = true
  for (let k = 0; k < pylons.length; k++) setPylonLit(k, false)
}

function startFight() {
  resetFight()
  chooseBossLook()
  Transform.getMutable(boss).scale = Vector3.create(BOSS_SCALE, BOSS_SCALE, BOSS_SCALE)
  state.phase = 'fight'
  state.fightStart = clock
  setGateLit(false)
  lightPylon(Math.floor(Math.random() * 4))
  nextStomp = clock + 2
  nextSweep = 1e9
  nextTaunt = clock + 12
  groundY = playerPos().y
  bossEmote('fistpump')
  banner('FIGHT')
  if (playerLook) startRun(playerLook.address, playerLook.name)
}

function win() {
  state.phase = 'won'
  state.elapsed = (clock - state.fightStart) * 1000
  wonT = 0
  for (const r of rings) engine.removeEntity(r.e)
  rings.length = 0
  hide(sweepPivot)
  sweepState = 'off'
  bossEmote('knockOut')
  banner('THE EFFIGY FALLS', 3)
  triggerEmote({ predefinedEmote: 'Victory' }).catch(() => {})
  state.result = 'Sending your time to the crown...'
  const look = lookFromPlayer() ?? playerLook
  if (look) {
    finishRun(look.address, look, state.damage, state.elapsed, () => {
      loadChampion(() => {})
    })
  } else {
    state.result = 'Cleared. Your avatar could not be read, so this time was not recorded.'
  }
}

function lose() {
  state.phase = 'lost'
  state.retryIn = 10
  dropCarried()
  bossEmote('Victory')
  banner('THE EFFIGY WINS', 3)
}

function backToGate() {
  resetFight()
  state.phase = 'intro'
  setGateLit(true)
  setBossScale(BOSS_SCALE)
  loadChampion(() => chooseBossLook())
}

// tiny timer helper driven by the main system
const timers: { at: number; fn: () => void }[] = []
function setTimeoutSim(secs: number, fn: () => void) {
  timers.push({ at: clock + secs, fn })
}

function faceBoss(dt: number) {
  const p = playerPos()
  const want = Math.atan2(p.x - CENTER.x, p.z - CENTER.z)
  const t = Transform.getMutable(boss)
  const cur = Quaternion.toEulerAngles(t.rotation).y * (Math.PI / 180)
  let diff = want - cur
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  const step = Math.max(-dt * 1.6, Math.min(dt * 1.6, diff))
  t.rotation = Quaternion.fromEulerDegrees(0, ((cur + step) * 180) / Math.PI, 0)
}

function hintFor(): string {
  const p = playerPos()
  for (const r of rings) if (!r.done && flatDist(p, r.pos) < r.radius + 0.5) return 'Get out of the red circle, or jump!'
  if (sweepState !== 'off') return 'Jump over the red bar!'
  if (state.carrying) return 'Carry it to the glowing blue pylon'
  if (shards.length > 0) return 'Grab the gold piece the giant dropped'
  return 'Dodge its stomp. Each stomp knocks a gold piece loose'
}

export function setupGame() {
  boss = engine.addEntity()
  Transform.create(boss, {
    position: Vector3.create(CENTER.x, 0.5, CENTER.z),
    scale: Vector3.create(BOSS_SCALE, BOSS_SCALE, BOSS_SCALE),
    rotation: Quaternion.fromEulerDegrees(0, 180, 0)
  })

  beam = engine.addEntity()
  Transform.create(beam, { scale: Vector3.Zero() })
  MeshRenderer.setCylinder(beam, 1, 1)
  mat(beam, Color4.create(0.4, 1, 1, 1), CYAN, 10)

  sweepPivot = engine.addEntity()
  Transform.create(sweepPivot, { position: Vector3.create(CENTER.x, 0, CENTER.z), scale: Vector3.Zero() })
  sweepBar = engine.addEntity()
  Transform.create(sweepBar, { parent: sweepPivot, position: Vector3.create(0, 0.45, (ARENA_RADIUS + 2.5) / 2), scale: Vector3.create(0.5, 0.5, ARENA_RADIUS - 2.5) })
  MeshRenderer.setBox(sweepBar)

  setGateLit(true)
  loadChampion(() => chooseBossLook())

  engine.addSystem((dt: number) => {
    clock += dt
    for (let i = timers.length - 1; i >= 0; i--) {
      if (clock >= timers[i].at) {
        const t = timers[i]
        timers.splice(i, 1)
        t.fn()
      }
    }

    if (!playerLook) {
      playerLook = lookFromPlayer()
      if (playerLook && !bossLook && state.phase === 'intro' && !state.champion) chooseBossLook()
    }

    if (inputSystem.isTriggered(InputAction.IA_JUMP, PointerEventType.PET_DOWN)) jumpAt = clock
    const py = playerPos().y
    if (py < groundY + 0.05) groundY = py
    else groundY += (py - groundY) * Math.min(1, dt * 0.4)

    if (state.bannerT > 0) state.bannerT -= dt
    if (state.flash > 0) state.flash -= dt
    if (invuln > 0) invuln -= dt
    if (beamT > 0) {
      beamT -= dt
      if (beamT <= 0) hide(beam)
    }

    // shards bob and spin
    for (const s of shards) {
      s.t += dt
      const t = Transform.getMutable(s.e)
      t.position = Vector3.create(s.pos.x, 0.9 + Math.sin(s.t * 3) * 0.2, s.pos.z)
      t.rotation = Quaternion.fromEulerDegrees(s.t * 60, s.t * 90, 0)
    }

    if (state.phase === 'intro') {
      state.hint = 'Stand on the gold circle to start the fight'
      if (flatDist(playerPos(), GATE_POS) < 1.6 && playerLook) startFight()
      faceBoss(dt)
      return
    }

    if (state.phase === 'lost') {
      state.retryIn -= dt
      state.hint = `Back to the gate in ${Math.ceil(Math.max(0, state.retryIn))}`
      if (state.retryIn <= 0) backToGate()
      return
    }

    if (state.phase === 'won') {
      wonT += dt
      state.hint = 'You beat the giant'
      if (wonT > 2.2 && wonT - dt <= 2.2) {
        // the giant bursts into its pieces
        setBossScale(0.01, 700)
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2
          const e = engine.addEntity()
          const from = Vector3.create(CENTER.x, 5, CENTER.z)
          const to = Vector3.create(CENTER.x + Math.cos(a) * 12, 0.6, CENTER.z + Math.sin(a) * 12)
          Transform.create(e, { position: from, scale: Vector3.create(0.6, 0.6, 0.6) })
          MeshRenderer.setBox(e)
          mat(e, Color4.create(1, 0.8, 0.3, 1), GOLD, 6)
          Tween.create(e, { mode: Tween.Mode.Move({ start: from, end: to }), duration: 1400, easingFunction: EasingFunction.EF_EASEOUTBOUNCE })
          setTimeoutSim(8, () => engine.removeEntity(e))
        }
      }
      if (wonT > 14) backToGate()
      return
    }

    // ---- fight ----
    state.elapsed = (clock - state.fightStart) * 1000
    state.hint = hintFor()
    faceBoss(dt)

    // stomps
    if (clock >= nextStomp) {
      stomp()
      const gap = state.bossPhase === 1 ? 4.2 : state.bossPhase === 2 ? 3.8 : 3.2
      nextStomp = clock + gap
    }
    for (const r of rings) {
      if (r.done) continue
      r.t += dt
      if (r.t >= r.dur) impact(r)
    }
    for (let i = rings.length - 1; i >= 0; i--) if (rings[i].done) rings.splice(i, 1)

    // shards: pick up
    if (!state.carrying) {
      const p = playerPos()
      for (let i = 0; i < shards.length; i++) {
        if (flatDist(p, shards[i].pos) < 1.7) {
          pickUp(i)
          break
        }
      }
    }

    // pylon: deliver
    if (state.carrying && flatDist(playerPos(), pylons[litPylon].pos) < 3.6) fireBeam()
    if (state.phase !== 'fight') return

    // in phase 2+ the lit pylon moves if you take too long
    litT += dt
    if (state.bossPhase >= 2 && litT > 14 && !state.carrying) nextPylon()

    // sweep
    if (state.bossPhase >= 2) {
      if (sweepState === 'off' && clock >= nextSweep) startSweep()
      if (sweepState === 'warn') {
        sweepT += dt
        if (sweepT > 1.4) {
          sweepState = 'spin'
          sweepT = 0
          mat(sweepBar, Color4.create(1, 0.2, 0.1, 1), RED, 6)
        }
      } else if (sweepState === 'spin') {
        sweepT += dt
        const speed = state.bossPhase === 3 ? 1.6 : 1.25
        sweepAngle += dt * speed
        Transform.getMutable(sweepPivot).rotation = Quaternion.fromEulerDegrees(0, (sweepAngle * 180) / Math.PI, 0)
        if (invuln <= 0 && !airborne() && sweepHits()) hurt()
        if (sweepT * speed > Math.PI * 2) {
          sweepState = 'off'
          hide(sweepPivot)
          nextSweep = clock + (state.bossPhase === 3 ? 6 : 9)
        }
      }
    }

    // champion taunts in the final phase
    if (state.bossPhase === 3 && clock >= nextTaunt && bossLook) {
      const own = bossLook.emotes.filter((e) => e && e.startsWith('urn:'))
      bossEmote(own.length ? own[Math.floor(Math.random() * own.length)] : 'dab')
      nextTaunt = clock + 9
    }
  })
}
