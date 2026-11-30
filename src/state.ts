export type Phase = 'intro' | 'card' | 'wave' | 'claim' | 'between' | 'bossIntro' | 'boss' | 'frozen' | 'shutdown' | 'lost'
export type PowerId = 'copy' | 'cut' | 'del'
export type BoardRow = { name: string; address: string; timeMs: number }

export const WAVES = [
  { name: 'Wave 1: Bugs', reward: 'cut' as PowerId },
  { name: 'Wave 2: Pop-up Ads', reward: 'del' as PowerId }
]

export const POWER: Record<PowerId, { key: number; name: string; what: string }> = {
  copy: { key: 1, name: 'COPY', what: 'Makes a copy of you. The Mouse pounces on the copy instead and gets dizzy.' },
  cut: { key: 1, name: 'CUT', what: 'Cuts the Mouse cable. It is stunned for 6 seconds: hit its eyes again and again.' },
  del: { key: 2, name: 'DELETE', what: 'One huge strike: a third of the Mouse health in one hit. Get close first.' }
}

export const state = {
  phase: 'intro' as Phase,
  playerName: 'You',
  t0: 0,
  elapsed: 0,
  hearts: 5,
  maxHearts: 5,
  wave: 0,
  left: 0,
  total: 0,
  owned: { copy: false, cut: false, del: false } as Record<PowerId, boolean>,
  used: { copy: false, cut: false, del: false } as Record<PowerId, boolean>,
  claimCard: '' as '' | PowerId,
  cardTitle: '',
  cardKind: 'rules' as 'threat' | 'rules',
  threatPct: 0,
  vsT: 0,
  uninstalls: 0,
  bossStage: false,
  cardLines: [] as string[],
  cardFoot: '',
  claimT: 0,
  bossHp: 100,
  dizzy: false,
  guideDone: false,
  hint: '',
  guide: '',
  guideSub: '',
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
