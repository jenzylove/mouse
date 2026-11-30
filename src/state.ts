import { Color3 } from '@dcl/sdk/math'

export type Phase = 'intro' | 'fight' | 'won' | 'lost'

export type Look = {
  name: string
  address: string
  bodyShape: string
  wearables: string[]
  emotes: string[]
  skinColor?: Color3
  hairColor?: Color3
  eyeColor?: Color3
}

export type BoardRow = { name: string; address: string; timeMs: number }

export const state = {
  phase: 'intro' as Phase,
  lives: 3,
  damage: 0,
  fightStart: 0,
  elapsed: 0,
  carrying: false,
  shardsOnFloor: 0,
  hint: 'Step on the glowing gate to start the fight',
  flash: 0, // seconds of red hit flash left
  banner: '', // big centered line (phase changes, win, loss)
  bannerT: 0,
  bossPhase: 1,
  // who the giant is
  bossIsChampion: false,
  bossName: 'You',
  champion: null as (Look & { timeMs: number }) | null,
  board: [] as BoardRow[],
  serverOk: false,
  // result
  result: '' as string,
  runId: '' as string,
  crossbeams: 0,
  retryIn: 0
}

export function fmtTime(ms: number): string {
  const s = Math.max(0, ms) / 1000
  const m = Math.floor(s / 60)
  const r = s - m * 60
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`
}
