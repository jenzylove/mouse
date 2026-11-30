import { engine, SkyboxTime } from '@dcl/sdk/ecs'
import { buildDesktop } from './world'
import { setupGame } from './game'
import { setupUi } from './ui'
import { setupSfx } from './sfx'

export function main() {
  SkyboxTime.createOrReplace(engine.RootEntity, { fixedTime: 79200 })
  buildDesktop()
  setupSfx()
  setupGame()
  setupUi()
}
