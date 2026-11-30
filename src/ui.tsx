import ReactEcs, { ReactEcsRenderer, UiEntity, Label } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { state, fmtTime } from './state'
import { BEAMS_TO_WIN, LIVES } from './config'

const GOLD = Color4.create(1, 0.78, 0.32, 1)
const DIM = Color4.create(1, 1, 1, 0.55)
const INK = Color4.create(0.03, 0.02, 0.05, 0.78)
const RED = Color4.create(1, 0.2, 0.15, 1)

function BossBar() {
  const left = BEAMS_TO_WIN - state.damage
  const title = state.bossIsChampion ? `${state.bossName.toUpperCase()}` : 'YOU'
  const sub = state.bossIsChampion
    ? `Champion of the day${state.champion ? `  ·  ${fmtTime(state.champion.timeMs)}` : ''}`
    : 'Nobody holds the crown today. The final boss is you.'
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 18 }, width: '100%', flexDirection: 'column', alignItems: 'center' }}>
      <Label value={title} fontSize={30} color={GOLD} font="serif" uiTransform={{ height: 38 }} />
      <Label value={sub} fontSize={14} color={DIM} uiTransform={{ height: 20 }} />
      <UiEntity uiTransform={{ width: 520, height: 18, margin: { top: 6 }, flexDirection: 'row', padding: 2 }} uiBackground={{ color: INK }}>
        {Array.from({ length: BEAMS_TO_WIN }).map((_, i) => (
          <UiEntity
            key={`seg${i}`}
            uiTransform={{ width: `${100 / BEAMS_TO_WIN}%`, height: '100%', margin: { right: 2 } }}
            uiBackground={{ color: i < left ? GOLD : Color4.create(0.2, 0.15, 0.1, 0.6) }}
          />
        ))}
      </UiEntity>
    </UiEntity>
  )
}

function Lives() {
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 24, left: 24 }, flexDirection: 'column' }}>
      <Label value="LIVES" fontSize={12} color={DIM} uiTransform={{ height: 16 }} textAlign="top-left" />
      <UiEntity uiTransform={{ flexDirection: 'row', margin: { top: 4 } }}>
        {Array.from({ length: LIVES }).map((_, i) => (
          <UiEntity
            key={`life${i}`}
            uiTransform={{ width: 22, height: 22, margin: { right: 6 } }}
            uiBackground={{ color: i < state.lives ? RED : Color4.create(0.3, 0.3, 0.3, 0.5) }}
          />
        ))}
      </UiEntity>
    </UiEntity>
  )
}

function Clock() {
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 24, right: 24 }, flexDirection: 'column', alignItems: 'flex-end' }}>
      <Label value="TIME" fontSize={12} color={DIM} uiTransform={{ height: 16 }} />
      <Label value={fmtTime(state.elapsed)} fontSize={26} color={Color4.White()} uiTransform={{ height: 32 }} />
    </UiEntity>
  )
}

function Hint() {
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: 120 }, width: '100%', justifyContent: 'center' }}>
      <UiEntity uiTransform={{ padding: { left: 22, right: 22, top: 10, bottom: 10 } }} uiBackground={{ color: INK }}>
        <Label value={state.hint} fontSize={20} color={Color4.White()} />
      </UiEntity>
    </UiEntity>
  )
}

function Banner() {
  if (state.bannerT <= 0 || !state.banner) return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '38%' }, width: '100%', justifyContent: 'center' }}>
      <Label value={state.banner} fontSize={44} color={GOLD} font="serif" />
    </UiEntity>
  )
}

function Flash() {
  if (state.flash <= 0) return null
  return <UiEntity uiTransform={{ positionType: 'absolute', width: '100%', height: '100%' }} uiBackground={{ color: Color4.create(1, 0, 0, Math.min(0.35, state.flash)) }} />
}

function Board() {
  const rows = state.board
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 120, left: 24 }, width: 300, flexDirection: 'column', padding: 14 }} uiBackground={{ color: INK }}>
      <Label value="TODAY'S CROWN" fontSize={14} color={GOLD} uiTransform={{ height: 20 }} textAlign="top-left" />
      <Label value="Fastest clear becomes the giant for everyone" fontSize={11} color={DIM} uiTransform={{ height: 18 }} textAlign="top-left" />
      {!state.serverOk ? (
        <Label value="Crown is offline right now" fontSize={13} color={DIM} uiTransform={{ height: 22 }} textAlign="top-left" />
      ) : rows.length === 0 ? (
        <Label value="Empty. Win and the crown is yours." fontSize={13} color={Color4.White()} uiTransform={{ height: 22 }} textAlign="top-left" />
      ) : (
        rows.map((r, i) => (
          <UiEntity key={`row${i}`} uiTransform={{ flexDirection: 'row', justifyContent: 'space-between', height: 22 }}>
            <Label value={`${i + 1}. ${r.name}`} fontSize={13} color={i === 0 ? GOLD : Color4.White()} textAlign="middle-left" />
            <Label value={fmtTime(r.timeMs)} fontSize={13} color={DIM} textAlign="middle-right" />
          </UiEntity>
        ))
      )}
    </UiEntity>
  )
}

function Result() {
  if (state.phase !== 'won') return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '52%' }, width: '100%', alignItems: 'center', flexDirection: 'column' }}>
      <Label value={`Cleared in ${fmtTime(state.elapsed)}${state.crossbeams ? `  ·  ${state.crossbeams} crossbeam` : ''}`} fontSize={24} color={Color4.White()} uiTransform={{ height: 34 }} />
      <Label value={state.result} fontSize={16} color={GOLD} uiTransform={{ height: 26 }} />
    </UiEntity>
  )
}

function Root() {
  const fighting = state.phase === 'fight' || state.phase === 'won' || state.phase === 'lost'
  return (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute' }}>
      <Flash />
      <BossBar />
      {fighting ? <Lives /> : null}
      {fighting ? <Clock /> : null}
      {state.phase === 'intro' ? <Board /> : null}
      <Banner />
      <Result />
      <Hint />
    </UiEntity>
  )
}

export function setupUi() {
  ReactEcsRenderer.setUiRenderer(Root)
}
