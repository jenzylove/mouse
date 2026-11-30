import { engine, Entity, Transform, AudioSource } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'

export type Sfx =
  | 'click' | 'lock' | 'error' | 'startup' | 'punch' | 'guard' | 'power' | 'delete' | 'pickup' | 'tick'
  | 'hurt' | 'progress' | 'drag' | 'freeze' | 'shutdown' | 'win' | 'lose'
  | 'roar' | 'whip' | 'alarm' | 'thud' | 'crowd' | 'slam'

// original script made blips plus generated arena sounds (mp3)
const FILES: Record<Sfx, string> = {
  click: 'click.wav', lock: 'lock.wav', error: 'error.wav', startup: 'startup.wav', punch: 'punch.wav', guard: 'guard.wav',
  power: 'power.wav', delete: 'delete.wav', pickup: 'pickup.wav', tick: 'tick.wav', hurt: 'hurt.wav', progress: 'progress.wav',
  drag: 'drag.wav', freeze: 'freeze.wav', shutdown: 'shutdown.wav', win: 'fanfare.mp3', lose: 'sad.mp3',
  roar: 'roar.mp3', whip: 'whip.mp3', alarm: 'alarm.mp3', thud: 'thud.mp3', crowd: 'crowd.mp3', slam: 'slam.mp3'
}
const LOUD: Partial<Record<Sfx, number>> = { roar: 1, slam: 1, crowd: 0.9, alarm: 0.7, thud: 0.8, whip: 0.9, win: 1, lose: 1 }
const players = new Map<Sfx, Entity>()
let arena: Entity
let boss: Entity

export function setupSfx() {
  for (const n of Object.keys(FILES) as Sfx[]) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(32, 2, 30) })
    AudioSource.create(e, { audioClipUrl: `sounds/${FILES[n]}`, playing: false, loop: false, volume: LOUD[n] ?? 0.8, global: true })
    players.set(n, e)
  }
  arena = engine.addEntity()
  Transform.create(arena, { position: Vector3.create(32, 2, 30) })
  AudioSource.create(arena, { audioClipUrl: 'sounds/arena.mp3', playing: false, loop: true, volume: 0.42, global: true })
  boss = engine.addEntity()
  Transform.create(boss, { position: Vector3.create(32, 2, 30) })
  AudioSource.create(boss, { audioClipUrl: 'sounds/bossbgm.mp3', playing: false, loop: true, volume: 0.45, global: true })
}

export function play(n: Sfx) {
  const e = players.get(n)
  if (e) AudioSource.playSound(e, `sounds/${FILES[n]}`, true)
}

// which track plays: the arena track for the waves, the boss track for the fight, or silence
export function musicOn(on: boolean, track: 'arena' | 'boss' = 'arena') {
  const a = AudioSource.getMutableOrNull(arena)
  const b = AudioSource.getMutableOrNull(boss)
  if (a) a.playing = on && track === 'arena'
  if (b) b.playing = on && track === 'boss'
}
