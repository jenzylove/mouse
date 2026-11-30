export type Phase = 'intro' | 'tutorial' | 'duel' | 'grab' | 'bossIntro' | 'boss' | 'frozen' | 'shutdown' | 'lost'
export type Move = 'strike' | 'guard' | 'power'
export type PowerId = 'copy' | 'cut' | 'undo'

export type BoardRow = { name: string; address: string; timeMs: number }

export const PROGRAMS = [
  { name: 'Virus.exe', hp: 64, power: 'copy' as PowerId, aggro: 0.6, color: { r: 0.2, g: 1, b: 0.3 } },
  { name: 'Popup.exe', hp: 80, power: 'cut' as PowerId, aggro: 0.72, color: { r: 1, g: 0.85, b: 0.1 } },
  { name: 'Firewall.exe', hp: 100, power: 'undo' as PowerId, aggro: 0.5, color: { r: 1, g: 0.3, b: 0.1 } }
]

export const POWER_LABEL: Record<PowerId, string> = {
  copy: 'Ctrl+C  COPY',
  cut: 'Ctrl+X  CUT',
  undo: 'Ctrl+Z  UNDO'
}
export const POWER_HELP: Record<PowerId, string> = {
  copy: 'drops a copy of you. The Cursor clicks the copy instead.',
  cut: 'dashes you forward, out of any trap.',
  undo: 'gives back one lost life.'
}

export const state = {
  phase: 'intro' as Phase,
  playerName: 'You',
  t0: 0,
  elapsed: 0,
  // duel
  program: 0,
  playerHp: 100,
  enemyHp: 60,
  enemyMax: 60,
  playerPow: 0,
  enemyPow: 0,
  roundLeft: 0,
  roundMax: 2.6,
  picked: '' as '' | Move,
  busy: false,
  tutStep: 0,
  guide: '',
  guideSub: '',
  log: '',
  // powers
  owned: { copy: false, cut: false, undo: false } as Record<PowerId, boolean>,
  used: { copy: false, cut: false, undo: false } as Record<PowerId, boolean>,
  grabLeft: 0,
  // boss
  progress: 0,
  lives: 3,
  // screen
  hint: '',
  banner: '',
  bannerT: 0,
  popupTitle: '',
  popupBody: '',
  popupT: 0,
  flash: 0,
  tint: '' as '' | 'blue' | 'black',
  typed: '',
  result: '',
  board: [] as BoardRow[],
  serverOk: false,
  runId: '',
  retryIn: 0
}

export function fmtTime(ms: number): string {
  const s = Math.max(0, ms) / 1000
  const m = Math.floor(s / 60)
  const r = s - m * 60
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`
}
