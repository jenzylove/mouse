import { engine, Entity, Transform, AudioSource } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'

export type Sfx =
  | 'click' | 'lock' | 'error' | 'startup' | 'punch' | 'guard' | 'power' | 'delete' | 'pickup' | 'tick'
  | 'hurt' | 'progress' | 'drag' | 'freeze' | 'shutdown' | 'win' | 'lose'

const NAMES: Sfx[] = ['click', 'lock', 'error', 'startup', 'punch', 'guard', 'power', 'delete', 'pickup', 'tick', 'hurt', 'progress', 'drag', 'freeze', 'shutdown', 'win', 'lose']
const players = new Map<Sfx, Entity>()
let music: Entity

export function setupSfx() {
  for (const n of NAMES) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(32, 2, 30) })
    AudioSource.create(e, { audioClipUrl: `sounds/${n}.wav`, playing: false, loop: false, volume: n === 'click' ? 1 : 0.8, global: true })
    players.set(n, e)
  }
  music = engine.addEntity()
  Transform.create(music, { position: Vector3.create(32, 2, 30) })
  AudioSource.create(music, { audioClipUrl: 'sounds/bgm.wav', playing: false, loop: true, volume: 0.32, global: true })
}

export function play(n: Sfx) {
  const e = players.get(n)
  if (e) AudioSource.playSound(e, `sounds/${n}.wav`, true)
}

export function musicOn(on: boolean) {
  const a = AudioSource.getMutableOrNull(music)
  if (a) a.playing = on
}
