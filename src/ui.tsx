import ReactEcs, { ReactEcsRenderer, UiEntity, Label } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { state, fmtTime, PROGRAMS, PowerId, POWER_LABEL } from './state'
import { pickMove, usePower, quitGame } from './game'

const WHITE = Color4.White()
const DIM = Color4.create(1, 1, 1, 0.6)
const INK = Color4.create(0.02, 0.03, 0.08, 0.82)
const BAR_BG = Color4.create(0.1, 0.12, 0.2, 0.9)
const BLUE = Color4.create(0.1, 0.45, 1, 1)
const TITLE = Color4.create(0.05, 0.3, 0.85, 1)
const GREEN = Color4.create(0.25, 0.95, 0.45, 1)
const RED = Color4.create(1, 0.25, 0.2, 1)
const GOLD = Color4.create(1, 0.82, 0.3, 1)
const CYAN = Color4.create(0.35, 0.9, 1, 1)

function Bar(props: { value: number; color: Color4; width: number; height?: number; key?: string }) {
  const v = Math.max(0, Math.min(1, props.value))
  return (
    <UiEntity uiTransform={{ width: props.width, height: props.height ?? 16, padding: 2 }} uiBackground={{ color: BAR_BG }}>
      <UiEntity uiTransform={{ width: `${v * 100}%`, height: '100%' }} uiBackground={{ color: props.color }} />
    </UiEntity>
  )
}

function Fighter(props: { name: string; hp: number; max: number; pow: number; right?: boolean }) {
  return (
    <UiEntity uiTransform={{ flexDirection: 'column', alignItems: props.right ? 'flex-end' : 'flex-start', width: 340 }}>
      <Label value={props.name} fontSize={20} color={props.right ? RED : CYAN} uiTransform={{ height: 26 }} textAlign={props.right ? 'middle-right' : 'middle-left'} />
      <Bar value={props.hp / props.max} color={props.right ? RED : GREEN} width={340} height={20} />
      <UiEntity uiTransform={{ flexDirection: 'row', alignItems: 'center', margin: { top: 4 } }}>
        <Label value={props.pow >= 1 ? 'POWER READY' : 'power'} fontSize={12} color={props.pow >= 1 ? GOLD : DIM} uiTransform={{ width: 100, height: 14 }} textAlign="middle-left" />
        <Bar value={props.pow} color={GOLD} width={180} height={10} />
      </UiEntity>
    </UiEntity>
  )
}

function MoveButton(props: { k: string; label: string; on: boolean; hot?: boolean; onClick: () => void }) {
  return (
    <UiEntity
      uiTransform={{ width: 170, height: 64, margin: { left: 8, right: 8 }, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
      uiBackground={{ color: props.on ? (props.hot ? Color4.create(0.8, 0.55, 0.05, 0.95) : Color4.create(0.08, 0.3, 0.75, 0.95)) : Color4.create(0.15, 0.15, 0.2, 0.7) }}
      onMouseDown={props.onClick}
    >
      <Label value={props.k} fontSize={13} color={DIM} uiTransform={{ height: 16 }} />
      <Label value={props.label} fontSize={22} color={props.on ? WHITE : DIM} uiTransform={{ height: 28 }} />
    </UiEntity>
  )
}

function Duel() {
  if (state.phase !== 'duel' && state.phase !== 'tutorial') return null
  const p = PROGRAMS[state.program]
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', width: '100%', height: '100%' }}>
      <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 70 }, width: '100%', flexDirection: 'row', justifyContent: 'center' }}>
        <Fighter name={`${state.playerName}.exe`} hp={state.playerHp} max={100} pow={state.playerPow} />
        <UiEntity uiTransform={{ width: 120, flexDirection: 'column', alignItems: 'center' }}>
          <Label value={`PROGRAM ${state.program + 1} / 3`} fontSize={12} color={DIM} uiTransform={{ height: 18 }} />
          <Label value="VS" fontSize={30} color={WHITE} uiTransform={{ height: 36 }} />
        </UiEntity>
        <Fighter name={p.name} hp={state.enemyHp} max={state.enemyMax} pow={state.enemyPow} right />
      </UiEntity>
      <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: 90 }, width: '100%', flexDirection: 'column', alignItems: 'center' }}>
        <Label value={state.log} fontSize={16} color={WHITE} uiTransform={{ height: 24, margin: { bottom: 6 } }} />
        <UiEntity uiTransform={{ flexDirection: 'row', margin: { top: 6 } }}>
          <MoveButton k="1" label="STRIKE" on={!state.busy} hot={state.phase === 'tutorial' && state.tutStep === 0} onClick={() => pickMove('strike')} />
          <MoveButton k="2" label="GUARD" on={!state.busy} hot={state.phase === 'tutorial' && state.tutStep === 1} onClick={() => pickMove('guard')} />
          <MoveButton k="3" label="POWER" on={state.playerPow >= 1} hot={state.playerPow >= 1} onClick={() => pickMove('power')} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

function PowerSlot(props: { id: PowerId; k: string }) {
  const owned = state.owned[props.id]
  const used = state.used[props.id]
  const on = owned && !used
  return (
    <UiEntity
      uiTransform={{ width: 170, height: 56, margin: { left: 6, right: 6 }, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
      uiBackground={{ color: on ? Color4.create(0.05, 0.45, 0.6, 0.95) : Color4.create(0.15, 0.15, 0.2, 0.6) }}
      onMouseDown={() => usePower(props.id)}
    >
      <Label value={`${props.k}  ${POWER_LABEL[props.id]}`} fontSize={16} color={on ? WHITE : DIM} uiTransform={{ height: 22 }} />
      <Label value={!owned ? 'not won' : used ? 'used' : 'ready'} fontSize={12} color={on ? GOLD : DIM} uiTransform={{ height: 16 }} />
    </UiEntity>
  )
}

function Boss() {
  const show = state.phase === 'boss' || state.phase === 'frozen' || state.phase === 'bossIntro' || state.phase === 'lost'
  if (!show) return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', width: '100%', height: '100%' }}>
      <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 60 }, width: '100%', flexDirection: 'column', alignItems: 'center' }}>
        <Label value={state.phase === 'frozen' ? 'Mouse.exe (Not Responding)' : 'MOUSE.EXE'} fontSize={26} color={WHITE} uiTransform={{ height: 34 }} />
        <UiEntity uiTransform={{ width: 600, flexDirection: 'column', padding: 8 }} uiBackground={{ color: INK }}>
          <Label value={`Uninstalling Mouse...  ${state.progress}%`} fontSize={15} color={WHITE} uiTransform={{ height: 20 }} textAlign="middle-left" />
          <Bar value={state.progress / 100} color={GREEN} width={584} height={18} />
        </UiEntity>
      </UiEntity>
      <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 24, left: 380 }, flexDirection: 'column' }}>
        <Label value="LIVES" fontSize={12} color={DIM} uiTransform={{ height: 16 }} textAlign="middle-left" />
        <UiEntity uiTransform={{ flexDirection: 'row', margin: { top: 4 } }}>
          {[0, 1, 2].map((i) => (
            <UiEntity key={`l${i}`} uiTransform={{ width: 24, height: 24, margin: { right: 6 } }} uiBackground={{ color: i < state.lives ? CYAN : Color4.create(0.3, 0.3, 0.35, 0.6) }} />
          ))}
        </UiEntity>
      </UiEntity>
      <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: 80 }, width: '100%', flexDirection: 'row', justifyContent: 'center' }}>
        <PowerSlot id="copy" k="1" />
        <PowerSlot id="cut" k="2" />
        <PowerSlot id="undo" k="3" />
      </UiEntity>
    </UiEntity>
  )
}

function Popup() {
  if (state.popupT <= 0 || state.phase === 'shutdown') return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '26%' }, width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      <UiEntity uiTransform={{ width: 460, flexDirection: 'column' }} uiBackground={{ color: Color4.create(0.93, 0.94, 0.97, 0.97) }}>
        <UiEntity uiTransform={{ height: 30, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: { left: 10, right: 4 } }} uiBackground={{ color: TITLE }}>
          <Label value={state.popupTitle} fontSize={15} color={WHITE} textAlign="middle-left" />
          <UiEntity uiTransform={{ width: 24, height: 22, alignItems: 'center', justifyContent: 'center' }} uiBackground={{ color: Color4.create(0.85, 0.2, 0.2, 1) }}>
            <Label value="X" fontSize={13} color={WHITE} />
          </UiEntity>
        </UiEntity>
        <UiEntity uiTransform={{ padding: 16 }}>
          <Label value={state.popupBody} fontSize={17} color={Color4.create(0.08, 0.1, 0.16, 1)} textAlign="middle-left" />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

function Banner() {
  if (state.bannerT <= 0 || !state.banner || state.phase === 'shutdown') return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '46%' }, width: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>
      <Label value={state.banner} fontSize={40} color={GOLD} />
    </UiEntity>
  )
}

function Hint() {
  if (!state.hint || state.phase === 'shutdown') return null
  const bottom = state.phase === 'duel' || state.phase === 'boss' || state.phase === 'frozen' || state.phase === 'lost' ? 160 : 130
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom }, width: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>
      <UiEntity uiTransform={{ padding: { left: 20, right: 20, top: 8, bottom: 8 } }} uiBackground={{ color: INK }}>
        <Label value={state.hint} fontSize={19} color={WHITE} />
      </UiEntity>
    </UiEntity>
  )
}

function Clock() {
  if (state.phase === 'intro') return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 24, right: 24 }, flexDirection: 'column', alignItems: 'flex-end' }}>
      <Label value="TIME" fontSize={12} color={DIM} uiTransform={{ height: 16 }} />
      <Label value={fmtTime(state.elapsed)} fontSize={24} color={WHITE} uiTransform={{ height: 30 }} />
    </UiEntity>
  )
}

function Tint() {
  if (state.tint === 'blue') return <UiEntity uiTransform={{ positionType: 'absolute', width: '100%', height: '100%' }} uiBackground={{ color: Color4.create(0.05, 0.25, 0.85, 0.22) }} />
  if (state.tint !== 'black') return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', width: '100%', height: '100%', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }} uiBackground={{ color: Color4.create(0, 0, 0, 0.94) }}>
      <Label value={state.typed} fontSize={30} color={Color4.create(0.85, 0.9, 1, 1)} font="monospace" />
      {state.typed.includes('Winner') ? (
        <UiEntity uiTransform={{ flexDirection: 'column', alignItems: 'center', margin: { top: 30 } }}>
          <Label value={`Time ${fmtTime(state.elapsed)}`} fontSize={22} color={GOLD} uiTransform={{ height: 30 }} />
          <Label value={state.result} fontSize={16} color={DIM} uiTransform={{ height: 24 }} />
        </UiEntity>
      ) : null}
    </UiEntity>
  )
}

function Guide() {
  if (!state.guide || state.phase !== 'tutorial') return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '30%' }, width: '100%', flexDirection: 'row', justifyContent: 'center' }}>
      <UiEntity uiTransform={{ flexDirection: 'column', alignItems: 'center', padding: { left: 30, right: 30, top: 14, bottom: 14 } }} uiBackground={{ color: Color4.create(0.02, 0.05, 0.15, 0.85) }}>
        <Label value="TUTORIAL" fontSize={13} color={CYAN} uiTransform={{ height: 18 }} />
        <Label value={state.guide} fontSize={38} color={GOLD} uiTransform={{ height: 50 }} />
        <Label value={state.guideSub} fontSize={18} color={WHITE} uiTransform={{ height: 26 }} />
      </UiEntity>
    </UiEntity>
  )
}

function QuitButton() {
  if (state.phase === 'intro' || state.phase === 'shutdown') return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: 24, right: 24 }, width: 150, height: 40, alignItems: 'center', justifyContent: 'center' }} uiBackground={{ color: Color4.create(0.4, 0.05, 0.08, 0.85) }} onMouseDown={() => quitGame()}>
      <Label value="F  Quit game" fontSize={15} color={WHITE} />
    </UiEntity>
  )
}

function Flash() {
  if (state.flash <= 0) return null
  return <UiEntity uiTransform={{ positionType: 'absolute', width: '100%', height: '100%' }} uiBackground={{ color: Color4.create(1, 0, 0, Math.min(0.3, state.flash)) }} />
}

function Board() {
  if (state.phase !== 'intro') return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 24, right: 24 }, width: 300, flexDirection: 'column', padding: 12 }} uiBackground={{ color: INK }}>
      <Label value="TODAY'S FASTEST" fontSize={14} color={GOLD} uiTransform={{ height: 20 }} textAlign="middle-left" />
      {!state.serverOk ? (
        <Label value="Scoreboard offline" fontSize={13} color={DIM} uiTransform={{ height: 20 }} textAlign="middle-left" />
      ) : state.board.length === 0 ? (
        <Label value="Nobody yet. Be the first." fontSize={13} color={WHITE} uiTransform={{ height: 20 }} textAlign="middle-left" />
      ) : (
        state.board.map((r, i) => (
          <UiEntity key={`b${i}`} uiTransform={{ flexDirection: 'row', justifyContent: 'space-between', height: 20 }}>
            <Label value={`${i + 1}. ${r.name}`} fontSize={13} color={i === 0 ? GOLD : WHITE} textAlign="middle-left" />
            <Label value={fmtTime(r.timeMs)} fontSize={13} color={DIM} textAlign="middle-right" />
          </UiEntity>
        ))
      )}
    </UiEntity>
  )
}

function Root() {
  return (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute' }}>
      <Flash />
      <Duel />
      <Boss />
      <Board />
      <Clock />
      <Guide />
      <Banner />
      <QuitButton />
      <Hint />
      <Popup />
      <Tint />
    </UiEntity>
  )
}

export function setupUi() {
  ReactEcsRenderer.setUiRenderer(Root)
}
