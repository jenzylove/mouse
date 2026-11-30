import { executeTask } from '@dcl/sdk/ecs'
import { Color3 } from '@dcl/sdk/math'
import { CROWN_URL } from './config'
import { state, Look } from './state'

function toColor(c: any): Color3 | undefined {
  if (!c || typeof c.r !== 'number') return undefined
  return Color3.create(c.r, c.g, c.b)
}

export function loadChampion(onDone: () => void) {
  executeTask(async () => {
    try {
      const res = await fetch(`${CROWN_URL}/champion`)
      const j: any = await res.json()
      state.serverOk = true
      state.board = Array.isArray(j.board) ? j.board.slice(0, 5) : []
      const c = j.champion !== undefined ? j.champion : (j.bodyShape ? j : null)
      if (c && c.bodyShape) {
        state.champion = {
          name: String(c.name || 'Champion'),
          address: String(c.address || ''),
          bodyShape: c.bodyShape,
          wearables: Array.isArray(c.wearables) ? c.wearables : [],
          emotes: Array.isArray(c.emotes) ? c.emotes : [],
          skinColor: toColor(c.skinColor),
          hairColor: toColor(c.hairColor),
          eyeColor: toColor(c.eyeColor),
          timeMs: Number(c.timeMs) || 0
        }
      } else {
        state.champion = null
      }
    } catch (e) {
      state.serverOk = false
      console.log('crown: champion fetch failed', e)
    }
    onDone()
  })
}

export function startRun(address: string, name: string) {
  state.runId = ''
  executeTask(async () => {
    try {
      const res = await fetch(`${CROWN_URL}/run/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address, name })
      })
      const j: any = await res.json()
      if (j && j.runId) state.runId = j.runId
    } catch (e) {
      console.log('crown: start failed', e)
    }
  })
}

export function finishRun(address: string, look: Look, beams: number, localMs: number, onDone: () => void) {
  executeTask(async () => {
    if (!state.runId) {
      state.result = 'Cleared, but the crown server could not be reached, so this time was not recorded.'
      onDone()
      return
    }
    try {
      const res = await fetch(`${CROWN_URL}/run/finish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: state.runId,
          address,
          name: look.name,
          beams,
          avatar: {
            bodyShape: look.bodyShape,
            wearables: look.wearables,
            emotes: look.emotes,
            skinColor: look.skinColor,
            hairColor: look.hairColor,
            eyeColor: look.eyeColor
          }
        })
      })
      const j: any = await res.json()
      if (j && j.ok) {
        state.result = j.crowned
          ? 'You are the champion. Every visitor now fights a giant you.'
          : `Rank ${j.rank} today. Beat the champion's time to take the crown.`
      } else {
        state.result = 'Cleared, but this run was not accepted for the crown.'
      }
    } catch (e) {
      state.result = 'Cleared, but the crown server could not be reached, so this time was not recorded.'
    }
    onDone()
  })
}
