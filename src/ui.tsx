import ReactEcs, { ReactEcsRenderer, UiEntity, Label } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { state, fmtTime, PowerId, POWER, WAVES } from './state'
import { usePower, quitGame } from './game'

const WHITE = Color4.White()
const DIM = Color4.create(1, 1, 1, 0.6)
const INK = Color4.create(0.02, 0.03, 0.08, 0.84)
const BAR_BG = Color4.create(0.1, 0.12, 0.2, 0.9)
const TITLE = Color4.create(0.05, 0.3, 0.85, 1)
const GREEN = Color4.create(0.25, 0.95, 0.45, 1)
const RED = Color4.create(1, 0.25, 0.2, 1)
const GOLD = Color4.create(1, 0.82, 0.3, 1)
const CYAN = Color4.create(0.35, 0.9, 1, 1)

const playing = () => state.phase !== 'intro' && state.phase !== 'shutdown'
const bossOn = () => state.phase === 'boss' || state.phase === 'frozen' || ((state.phase === 'bossIntro' || state.phase === 'card') && state.bossStage)

function Bar(props: { value: number; color: Color4; width: number; height?: number }) {
  const v = Math.max(0, Math.min(1, props.value))
  return (
    <UiEntity uiTransform={{ width: props.width, height: props.height ?? 16, padding: 2 }} uiBackground={{ color: BAR_BG }}>
      <UiEntity uiTransform={{ width: `${v * 100}%`, height: '100%' }} uiBackground={{ color: props.color }} />
    </UiEntity>
  )
}

function Hearts() {
  if (!playing()) return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 100 }, width: '100%', flexDirection: 'column', alignItems: 'center' }}>
      <Label value={`${state.playerName}.exe   HEARTS ${state.hearts}/${state.maxHearts}`} fontSize={17} color={state.hearts <= 2 ? RED : CYAN} uiTransform={{ height: 22 }} />
      <UiEntity uiTransform={{ flexDirection: 'row', margin: { top: 4 } }}>
        {Array.from({ length: state.maxHearts }).map((_, i) => (
          <UiEntity key={`h${i}`} uiTransform={{ width: 30, height: 30, margin: { right: 6 }, alignItems: 'center', justifyContent: 'center' }} uiBackground={{ color: i < state.hearts ? RED : Color4.create(0.3, 0.3, 0.35, 0.6) }}>
            <Label value="♥" fontSize={18} color={WHITE} />
          </UiEntity>
        ))}
      </UiEntity>
    </UiEntity>
  )
}

function BossBar() {
  if (!playing()) return null
  const fighting = bossOn()
  const title = state.phase === 'frozen' ? 'MOUSE.EXE (Not Responding)' : 'MOUSE.EXE'
  const sub = state.phase === 'frozen'
    ? 'Follow the green light to the POWER button'
    : fighting
    ? state.dizzy
      ? 'DIZZY! Hit its eyes with E'
      : `UNINSTALL ${state.uninstalls}/4  ·  stand on the red button, run when the circle shows`
    : state.phase === 'wave'
      ? `${WAVES[state.wave].name}  ·  ${state.left} left`
      : 'Guarded by its creatures'
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 20 }, width: '100%', flexDirection: 'column', alignItems: 'center' }}>
      <Label value={title} fontSize={26} color={WHITE} uiTransform={{ height: 32 }} />
      <Bar value={state.bossHp / 100} color={fighting ? RED : Color4.create(0.5, 0.15, 0.15, 1)} width={560} height={18} />
      <Label value={sub} fontSize={15} color={state.dizzy ? GOLD : DIM} uiTransform={{ height: 22, margin: { top: 4 } }} />
    </UiEntity>
  )
}

function Slot(props: { id: PowerId }) {
  const p = POWER[props.id]
  const owned = state.owned[props.id]
  const used = state.used[props.id]
  const ready = owned && !used && state.phase === 'boss'
  return (
    <UiEntity
      uiTransform={{ width: 190, height: 60, margin: { left: 6, right: 6 }, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
      uiBackground={{ color: ready && state.dizzy ? Color4.create(0.85, 0.6, 0.1, 1) : ready ? Color4.create(0.05, 0.45, 0.6, 0.95) : owned && !used ? Color4.create(0.05, 0.3, 0.4, 0.85) : Color4.create(0.15, 0.15, 0.2, 0.6) }}
      onMouseDown={() => usePower(props.id)}
    >
      <Label value={`${p.key}  ${p.name}`} fontSize={18} color={owned && !used ? WHITE : DIM} uiTransform={{ height: 24 }} />
      <Label value={!owned ? 'not claimed yet' : used ? 'used' : state.phase === 'boss' ? 'ready: press ' + p.key : 'claimed'} fontSize={12} color={ready ? GOLD : DIM} uiTransform={{ height: 16 }} />
    </UiEntity>
  )
}

function Powers() {
  if (!playing()) return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: 80 }, width: '100%', flexDirection: 'row', justifyContent: 'center' }}>
      <Slot id="cut" />
      <Slot id="del" />
    </UiEntity>
  )
}

function ClaimCard() {
  if (!state.claimCard) return null
  const p = POWER[state.claimCard]
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '24%' }, width: '100%', flexDirection: 'row', justifyContent: 'center' }}>
      <UiEntity uiTransform={{ width: 520, flexDirection: 'column', alignItems: 'center', padding: 20 }} uiBackground={{ color: Color4.create(0.02, 0.1, 0.2, 0.94) }}>
        <Label value="YOU CLAIMED" fontSize={14} color={CYAN} uiTransform={{ height: 20 }} />
        <Label value={p.name} fontSize={52} color={GOLD} uiTransform={{ height: 64 }} />
        <Label value={p.what} fontSize={17} color={WHITE} uiTransform={{ height: 52, width: 480 }} />
        <Label value={`In the Mouse fight, press ${p.key} to use it.`} fontSize={15} color={GREEN} uiTransform={{ height: 22, margin: { top: 6 } }} />
      </UiEntity>
    </UiEntity>
  )
}

// the opening threat: a Windows style dialog that is busy deleting YOU
function ThreatCard() {
  if (state.phase !== 'card' || state.cardKind !== 'threat') return null
  const pct = Math.floor(state.threatPct * 100)
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', width: '100%', height: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }} uiBackground={{ color: Color4.create(0.1, 0, 0, 0.6) }}>
      <UiEntity uiTransform={{ width: 680, flexDirection: 'column' }} uiBackground={{ color: Color4.create(0.93, 0.94, 0.97, 0.98) }}>
        <UiEntity uiTransform={{ height: 38, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: { left: 14, right: 6 } }} uiBackground={{ color: Color4.create(0.75, 0.05, 0.05, 1) }}>
          <Label value="MOUSE.EXE" fontSize={18} color={WHITE} textAlign="middle-left" />
          <UiEntity uiTransform={{ width: 30, height: 28, alignItems: 'center', justifyContent: 'center' }} uiBackground={{ color: Color4.create(0.4, 0.02, 0.02, 1) }}>
            <Label value="X" fontSize={15} color={WHITE} />
          </UiEntity>
        </UiEntity>
        <UiEntity uiTransform={{ flexDirection: 'column', padding: 26 }}>
          <Label value="The Mouse runs this computer." fontSize={22} color={Color4.create(0.1, 0.1, 0.15, 1)} textAlign="middle-left" uiTransform={{ height: 32 }} />
          <Label value={`It has decided to DELETE ${state.playerName}.exe`} fontSize={30} color={Color4.create(0.75, 0.05, 0.05, 1)} textAlign="middle-left" uiTransform={{ height: 44 }} />
          <Label value={`Deleting ${state.playerName}.exe ...  ${pct}%`} fontSize={17} color={Color4.create(0.2, 0.2, 0.28, 1)} textAlign="middle-left" uiTransform={{ height: 28, margin: { top: 14 } }} />
          <Bar value={state.threatPct} color={Color4.create(0.85, 0.1, 0.1, 1)} width={620} height={22} />
          <Label value="Stop it. Beat its creatures, take their powers, then take the Mouse down." fontSize={17} color={Color4.create(0.1, 0.1, 0.15, 1)} textAlign="middle-left" uiTransform={{ height: 30, margin: { top: 16 } }} />
        </UiEntity>
        <UiEntity uiTransform={{ height: 56, alignItems: 'center', justifyContent: 'center', margin: { left: 26, right: 26, bottom: 22 } }} uiBackground={{ color: Color4.create(0.85, 0.6, 0.1, 1) }}>
          <Label value="Press E to continue" fontSize={22} color={Color4.create(0.05, 0.05, 0.1, 1)} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

// fighting game style face off before the Mouse fight
function Versus() {
  if (state.vsT <= 0) return null
  const fight = state.vsT < 0.9
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', width: '100%', height: '100%', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }} uiBackground={{ color: Color4.create(0, 0, 0, 0.45) }}>
      {fight ? (
        <Label value="FIGHT!" fontSize={120} color={GOLD} uiTransform={{ height: 150 }} />
      ) : (
        <UiEntity uiTransform={{ flexDirection: 'row', alignItems: 'center' }}>
          <Label value={`${state.playerName}.exe`} fontSize={56} color={CYAN} uiTransform={{ width: 520, height: 80 }} textAlign="middle-right" />
          <Label value="VS" fontSize={90} color={GOLD} uiTransform={{ width: 180, height: 110 }} />
          <Label value="MOUSE.EXE" fontSize={56} color={RED} uiTransform={{ width: 520, height: 80 }} textAlign="middle-left" />
        </UiEntity>
      )}
    </UiEntity>
  )
}

// losing: a blue crash screen, nobody can miss it
function CrashScreen() {
  if (state.phase !== 'lost') return null
  const BLUE = Color4.create(0.0, 0.36, 0.75, 1)
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', width: '100%', height: '100%', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', padding: { left: '14%' } }} uiBackground={{ color: BLUE }}>
      <Label value=":(" fontSize={140} color={WHITE} uiTransform={{ height: 170 }} textAlign="middle-left" />
      <Label value={`${state.playerName}.exe was deleted.`} fontSize={44} color={WHITE} uiTransform={{ height: 64 }} textAlign="middle-left" />
      <Label value="The Mouse won this round. You lost all your hearts." fontSize={24} color={WHITE} uiTransform={{ height: 40 }} textAlign="middle-left" />
      <UiEntity uiTransform={{ flexDirection: 'row', margin: { top: 40 } }}>
        <UiEntity uiTransform={{ width: 300, height: 60, alignItems: 'center', justifyContent: 'center', margin: { right: 20 } }} uiBackground={{ color: WHITE }}>
          <Label value="E   TRY AGAIN" fontSize={24} color={BLUE} />
        </UiEntity>
        <UiEntity uiTransform={{ width: 220, height: 60, alignItems: 'center', justifyContent: 'center' }} uiBackground={{ color: Color4.create(1, 1, 1, 0.25) }} onMouseDown={() => quitGame()}>
          <Label value="F   QUIT" fontSize={24} color={WHITE} />
        </UiEntity>
      </UiEntity>
      <Label value="Try again starts this part over with full hearts." fontSize={16} color={Color4.create(1, 1, 1, 0.75)} uiTransform={{ height: 30, margin: { top: 18 } }} textAlign="middle-left" />
    </UiEntity>
  )
}

function RulesCard() {
  if (state.phase !== 'card' || !state.cardTitle || state.cardKind !== 'rules') return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', width: '100%', height: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }} uiBackground={{ color: Color4.create(0, 0, 0, 0.55) }}>
      <UiEntity uiTransform={{ width: 780, flexDirection: 'column', alignItems: 'flex-start', padding: 28 }} uiBackground={{ color: Color4.create(0.02, 0.06, 0.16, 0.97) }}>
        <Label value={state.cardTitle} fontSize={40} color={GOLD} uiTransform={{ height: 52 }} textAlign="middle-left" />
        {state.cardLines.map((l, i) => (
          <UiEntity key={`c${i}`} uiTransform={{ flexDirection: 'row', alignItems: 'center', margin: { top: 10 } }}>
            <UiEntity uiTransform={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center', margin: { right: 14 } }} uiBackground={{ color: CYAN }}>
              <Label value={`${i + 1}`} fontSize={16} color={Color4.create(0.02, 0.06, 0.16, 1)} />
            </UiEntity>
            <Label value={l} fontSize={20} color={WHITE} textAlign="middle-left" uiTransform={{ width: 680 }} />
          </UiEntity>
        ))}
        <UiEntity uiTransform={{ width: '100%', height: 54, margin: { top: 22 }, alignItems: 'center', justifyContent: 'center' }} uiBackground={{ color: Color4.create(0.85, 0.6, 0.1, 1) }}>
          <Label value={state.cardFoot} fontSize={22} color={Color4.create(0.05, 0.05, 0.1, 1)} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

function Guide() {
  if (!state.guide) return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '30%' }, width: '100%', flexDirection: 'row', justifyContent: 'center' }}>
      <UiEntity uiTransform={{ flexDirection: 'column', alignItems: 'center', padding: { left: 30, right: 30, top: 14, bottom: 14 } }} uiBackground={{ color: Color4.create(0.02, 0.05, 0.15, 0.88) }}>
        <Label value="HOW TO FIGHT" fontSize={13} color={CYAN} uiTransform={{ height: 18 }} />
        <Label value={state.guide} fontSize={40} color={GOLD} uiTransform={{ height: 52 }} />
        <Label value={state.guideSub} fontSize={18} color={WHITE} uiTransform={{ height: 26 }} />
      </UiEntity>
    </UiEntity>
  )
}

function Popup() {
  if (state.popupT <= 0 || state.phase === 'shutdown' || state.claimCard) return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '20%' }, width: '100%', flexDirection: 'row', justifyContent: 'center' }}>
      <UiEntity uiTransform={{ width: 500, flexDirection: 'column' }} uiBackground={{ color: Color4.create(0.93, 0.94, 0.97, 0.97) }}>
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
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '52%' }, width: '100%', flexDirection: 'row', justifyContent: 'center' }}>
      <Label value={state.banner} fontSize={36} color={GOLD} />
    </UiEntity>
  )
}

function Hint() {
  if (!state.hint || state.phase === 'shutdown') return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: playing() ? 160 : 130 }, width: '100%', flexDirection: 'row', justifyContent: 'center' }}>
      <UiEntity uiTransform={{ padding: { left: 20, right: 20, top: 8, bottom: 8 } }} uiBackground={{ color: INK }}>
        <Label value={state.hint} fontSize={19} color={WHITE} />
      </UiEntity>
    </UiEntity>
  )
}

function Clock() {
  if (!playing()) return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 24, right: 24 }, flexDirection: 'column', alignItems: 'flex-end' }}>
      <Label value="TIME" fontSize={12} color={DIM} uiTransform={{ height: 16 }} />
      <Label value={fmtTime(state.elapsed)} fontSize={24} color={WHITE} uiTransform={{ height: 30 }} />
    </UiEntity>
  )
}

function QuitButton() {
  if (!playing()) return null
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: 24, right: 24 }, width: 150, height: 40, alignItems: 'center', justifyContent: 'center' }} uiBackground={{ color: Color4.create(0.4, 0.05, 0.08, 0.85) }} onMouseDown={() => quitGame()}>
      <Label value="F  Quit game" fontSize={15} color={WHITE} />
    </UiEntity>
  )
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

function Flash() {
  if (state.flash <= 0) return null
  return <UiEntity uiTransform={{ positionType: 'absolute', width: '100%', height: '100%' }} uiBackground={{ color: Color4.create(1, 0, 0, Math.min(0.3, state.flash)) }} />
}

function Root() {
  return (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute' }}>
      <Flash />
      <BossBar />
      <Hearts />
      <Clock />
      <Board />
      <Powers />
      <Guide />
      <ClaimCard />
      <RulesCard />
      <Banner />
      <Hint />
      <Popup />
      <QuitButton />
      <Tint />
      <Versus />
      <ThreatCard />
      <CrashScreen />
    </UiEntity>
  )
}

export function setupUi() {
  ReactEcsRenderer.setUiRenderer(Root)
}
