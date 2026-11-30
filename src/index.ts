import { buildDesktop } from './world'
import { setupGame } from './game'
import { setupUi } from './ui'
import { setupSfx } from './sfx'

export function main() {
  buildDesktop()
  setupSfx()
  setupGame()
  setupUi()
}
