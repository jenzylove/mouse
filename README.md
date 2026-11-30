# EFFIGY

The final boss is a forty foot version of today's champion. Beat it fastest and it becomes you.

A boss fight game for Decentraland, built with SDK 7. Made for GAME OVER 2026.

## Play it

World: **jdollar.dcl.eth**

- Open it directly: `decentraland://?realm=jdollar.dcl.eth`
- Or type `/goto jdollar.dcl.eth` in the Decentraland chat.

### Judge fast path

1. Arrive at the edge of the round arena. The giant stands in the middle.
2. Stand on the gold circle. The fight starts.
3. Dodge the red circles. Each one shows where the giant will stomp, 1.2 seconds before it lands. Leave the circle or jump.
4. Walk into the gold piece that each stomp knocks loose. You carry it.
5. Walk to the lit blue pylon. It fires a beam and the giant loses a wearable.
6. At 3 damage, a red bar sweeps the arena. Jump over it.
7. At 6 damage, the giant grows and stomps twice. Keep going.
8. Land 8 beams. The giant kneels and bursts into gold pieces.
9. Read your time and rank on screen. If you are fastest today, you are the champion and the next visitor fights a giant that looks like you.

## Controls

| Key | Action |
|---|---|
| W A S D | Move |
| Space | Jump |
| Mouse | Camera |

Walking into a gold piece picks it up. Walking near the lit pylon fires it. No clicking is needed.

## How the fight works

You have 3 lives. Eight beams win. A hit gives you 1.6 seconds of safety.

| Phase | Starts at | What happens |
|---|---|---|
| 1 | 0 damage | The giant stomps where you stand. A red circle shows the spot 1.2 seconds early. The first stomp gives you 2.2 seconds. |
| 2 | 3 damage | Stomps come faster. A red bar sweeps the arena and you jump it. The lit pylon moves if you take too long. |
| 3 | 6 damage | The giant grows. It stomps twice. It taunts with the champion's emotes. The sweep gets faster. |

Each beam takes one wearable off the giant. If another player fires a beam within 3 seconds of yours, the shot is a crossbeam and deals triple damage.

If you lose all 3 lives, the giant celebrates and you are back at the gate in 10 seconds.

## The crown

The server stores one champion per day and a board of the day's best times. The day ends at 00:00 UTC.

How a run is checked:

1. When the fight starts, the scene asks the server to start a run. The server keeps its own start time.
2. When you land the 8th beam, the scene sends the finish with your avatar data.
3. The server takes the time itself (finish minus start). It rejects the run if it is unknown, finished already, from a different address, faster than 45 seconds, or has fewer than 8 beams.
4. If the time beats today's champion, you become the champion. The server saves your name, body shape, wearables, colors and emotes.

Endpoints on `https://effigy-crown-production.up.railway.app`:

| Method and path | What it does |
|---|---|
| GET `/health` | Check that the server is up |
| GET `/champion` | Today's champion and the top 10 board |
| POST `/run/start` | Start a run. Returns a run id |
| POST `/run/finish` | Finish a run. Returns your time, rank and whether you were crowned |

## What is real

| Part | Status |
|---|---|
| The fight (stomps, gold pieces, pylons, phases, lives) | Live. Runs in the scene on your machine. |
| The giant | Each player fights their own copy. Players see each other in the World, but boss health is not shared. |
| The giant's look | Uses the real avatar data of the champion. If nobody has won today, it wears your own look. |
| Crossbeams | Shared. A beam from another player within 3 seconds gives you triple damage. |
| The crown and the board | Shared. Stored on the server and read by every visitor. |
| Run checks | The server times the run and rejects impossible ones. It does not watch the fight, so a determined cheater could script inputs. |
| Player address | Sent by the scene. The server does not verify the signature yet. |
| Weekly seasons, teams, trophies | Not built. Ideas only. See `design/gdd.md`. |

## Tech

- Decentraland SDK 7.35
- `src/index.ts` starts the scene
- `src/config.ts` numbers and the server URL
- `src/state.ts` shared game state
- `src/arena.ts` builds the arena, pylons and gate
- `src/game.ts` the fight
- `src/crown.ts` talks to the crown server
- `src/ui.tsx` the screen UI
- `server/server.js` the crown server (Node, no dependencies), hosted on Railway at `https://effigy-crown-production.up.railway.app`
- `docs/PRD.md` the plan, `design/gdd.md` the game design document

## Build and run locally

```
npm install
npm run start
```

To deploy the scene to the World:

```
npm run deploy
```

To run the crown server locally: `node server/server.js` (port from `PORT`, data in `DATA_DIR`).

## Credits

All art is built from simple shapes in code. The avatars, wearables and emotes are Decentraland's own.

Made for GAME OVER 2026.

## License

MIT. See `LICENSE`.
