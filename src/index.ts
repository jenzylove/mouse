import { buildArena } from './arena'
import { setupGame } from './game'
import { setupUi } from './ui'
import { setupSfx } from './sfx'

export function main() {
  buildArena()
  setupGame()
  setupUi()
  setupSfx()
}
