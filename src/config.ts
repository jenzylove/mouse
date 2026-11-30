import { Vector3 } from '@dcl/sdk/math'

// Crown server (daily champion + board). Set after deploy.
export const CROWN_URL = 'https://effigy-crown-production.up.railway.app'

export const CENTER = Vector3.create(32, 0, 32)
export const ARENA_RADIUS = 21
export const PYLON_RADIUS = 16
export const GATE_POS = Vector3.create(32, 0, 6.5)

export const BOSS_SCALE = 6.5
export const BOSS_SCALE_RAGE = 8

export const BEAMS_TO_WIN = 8
export const LIVES = 3

export const TELEGRAPH_S = 1.2
export const INVULN_S = 1.6
