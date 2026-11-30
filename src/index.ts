import { buildArena } from './arena'
import { setupGame } from './game'
import { setupUi } from './ui'

export function main() {
  buildArena()
  setupGame()
  setupUi()
}
