import { engine, Entity, Transform, AudioSource } from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'

export type Sfx = 'stomp' | 'warn' | 'pickup' | 'beam' | 'hurt' | 'win' | 'lose'

const players = new Map<Sfx, Entity>()

export function setupSfx() {
  const names: Sfx[] = ['stomp', 'warn', 'pickup', 'beam', 'hurt', 'win', 'lose']
  for (const n of names) {
    const e = engine.addEntity()
    Transform.create(e, { position: Vector3.create(32, 2, 32) })
    AudioSource.create(e, { audioClipUrl: `sounds/${n}.wav`, playing: false, loop: false, volume: n === 'stomp' ? 1 : 0.8, global: true })
    players.set(n, e)
  }
  // low ambient drone that fills the arena
  const drone = engine.addEntity()
  Transform.create(drone, { position: Vector3.create(32, 4, 32) })
  AudioSource.create(drone, { audioClipUrl: 'sounds/drone.wav', playing: true, loop: true, volume: 0.35, global: false })
}

export function play(n: Sfx) {
  const e = players.get(n)
  if (!e) return
  AudioSource.playSound(e, `sounds/${n}.wav`, true)
}
