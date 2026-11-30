import { executeTask } from '@dcl/sdk/ecs'
import { CROWN_URL } from './config'
import { state } from './state'

// Daily board: today's fastest clears. Shown as named icons on the desktop.
export function loadBoard(onDone: () => void) {
  executeTask(async () => {
    try {
      const res = await fetch(`${CROWN_URL}/champion`)
      const j: any = await res.json()
      state.serverOk = true
      state.board = Array.isArray(j.board) ? j.board.slice(0, 5) : []
    } catch (e) {
      state.serverOk = false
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
      console.log('board: start failed')
    }
  })
}

export function finishRun(address: string, name: string, hits: number, onDone: () => void) {
  executeTask(async () => {
    if (!state.runId) {
      state.result = 'The scoreboard could not be reached, so this time was not saved.'
      onDone()
      return
    }
    try {
      const res = await fetch(`${CROWN_URL}/run/finish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId: state.runId, address, name, beams: hits, avatar: {} })
      })
      const j: any = await res.json()
      if (j && j.ok) {
        state.result = j.rank === 1 ? 'Fastest today. Your icon now sits first on the desktop.' : `Number ${j.rank} today. Your icon is on the desktop.`
      } else {
        state.result = 'This run was not saved to the board.'
      }
    } catch (e) {
      state.result = 'The scoreboard could not be reached, so this time was not saved.'
    }
    onDone()
  })
}
