# EFFIGY (Game Design Document)

**Decentraland Creator Success Program**

| | |
|---|---|
| Public experience title | EFFIGY |
| Deployment target | World jdollar.dcl.eth |
| Studio / team name | JDollar |
| Date | 2026-11-30 |
| Contact (Discord + email) | TBD: |
| Repository | This repo. Scene in `src/`, crown server in `server/` |

---

## 0. TL;DR

| | |
|---|---|
| **Player promise** | You are the next challenger. You strip a forty foot giant that wears today's champion, and if you are fastest, it becomes you. |
| **Primary player** | A Decentraland visitor who wants a short, clear fight and a name to beat. |
| **Current status** | Playable core loop in a World. Open `decentraland://?realm=jdollar.dcl.eth` or type `/goto jdollar.dcl.eth` in chat. |
| **Requested round** | V0 |
| **Live at end of the round** | A visitor can fight the giant, win in about three to four minutes, post a time to a shared daily crown, and see the next visitor fight a giant that wears them. |

---

## 1. Player Promise

**One line promise**

> You are the challenger. You dodge a giant's stomps and bring its fallen pieces to a pylon, while the giant wears the face of the best player today.

**Why this game.** I wanted a boss fight where the boss is a person, not a monster. Decentraland already knows what every avatar looks like. That makes the champion the final boss for free, and it gives a reason to come back and take the crown.

---

## 2. First Minutes and How to Play

| Time | Player experience |
|---|---|
| **0 to 5 seconds after control** | You arrive at the edge of a round arena. A giant stands in the middle. A gold circle glows near you. The screen says: stand on the gold circle to start. |
| **5 to 10 seconds** | You step on the circle. The fight starts. A boss bar shows the champion's name, or your own name if nobody has won today. You have 3 lives. |
| **10 to 60 seconds** | The giant aims at where you stand. A red circle grows on the floor for 1.2 seconds. You walk out or jump. After each stomp a gold piece drops. You walk into it to carry it. One blue pylon is lit. You walk near it and it fires a beam. |
| **1 to 3 minutes** | You repeat this. At 3 damage a red bar sweeps the arena and you jump it. At 6 damage the giant grows, stomps twice and taunts with the champion's emotes. |
| **3 to 10 minutes** | The 8th beam ends the fight. The giant kneels and bursts into gold pieces. Your time posts to the crown server. You see your rank, or you are crowned. |
| **Natural stopping point** | The result line tells you if you took the crown, or what rank you got and that you must beat the champion's time. After a win you go back to the gate. That line is the reason to return. |

**How to Play**

- Dodge red circles. Grab gold pieces.
- Carry them to the lit pylon. Eight beams win.
- A second player firing close behind you deals triple damage.

---

## 3. Core Loop

| # | Step (verb) | What the player does | Why do it again? |
|---|---|---|---|
| 1 | Dodge | Walk out of the red circle, or be in the air when it lands. A hit costs one life and gives 1.6 seconds of safety. | Staying alive keeps the run going. |
| 2 | Grab | Walk into the gold piece that the stomp knocked loose. | It is the only way to deal damage. |
| 3 | Strike | Walk near the lit pylon. A beam hits the giant and one wearable comes off it. | You see the giant lose a piece of its outfit. |
| 4 | Repeat | Eight beams in total. At 3 and 6 damage the fight changes. | Each phase adds a new thing to read. |

| | |
|---|---|
| **One complete loop takes** | About 15 to 25 seconds for one dodge, grab and strike. The full fight is about 3 to 4 minutes. Every beam is a visible payoff. |
| **Decision, challenge, or expression** | Where to stand, when to jump, which route to the lit pylon, and whether to wait for a friend so the beams land together. |
| **Shortest satisfying visit / typical session** | About 4 minutes for one fight. A lost fight sends you back to the gate in 10 seconds. |
| **Why repetition 10 remains appealing** | The goal is a faster time, not just a win. The giant also looks different each day because it wears a different champion. |

**Pillars**

1. The boss is a real person.
2. One clear verb at a time.
3. The crown is public.

---

## 4. Why Players Come Back

### 4.1 The next day (D1) sentence

> "A player who enjoyed their first session returns the next day (D1) because the champion resets at 00:00 UTC and the giant will wear someone new, which they know from the result line and the boss bar."

### 4.2 The progression chain

> **Fight the giant, post a time, hold the crown, be seen as the giant, get challenged**

| Moment | What persists or has been built? | What becomes possible next? | How can another player tell? |
|---|---|---|---|
| **End of first session** | Your time is on today's board. If you were fastest, you are the champion. | Beat the champion's time, or defend yours. | The boss bar shows the champion's name and time. Top times show on the board. |
| **End of first week** | Planned, not built. Today, only the current day is kept as the champion. | V1 idea: a weekly crown season. | Planned. |
| **Week 3 and later** | Planned, not built. | V1 idea: team crowns and wearable drops as trophies. | Planned. |

What is live today: one fight, one daily crown, one daily board. A week of history, seasons, teams and trophies are plans for V0 and V1 and do not exist yet.

### 4.3 Two return hooks

| Selected hook | Exact trigger or timing | What the player anticipates | Reminder channel + no reminder fallback |
|---|---|---|---|
| **1. Named rival (the crown changes hands)** | Anyone who posts a faster time takes the crown. The giant everyone fights then wears them. | "Someone took my crown, so I go back and take it back." | None built. Fallback: the player sees the new champion on the boss bar the moment they arrive. |
| **2. Daily appointment (champion resets)** | The champion resets at 00:00 UTC each day. | A fresh day means an empty crown that anyone can take. | None built. Fallback: the arena itself shows today's state when you arrive. |

---

## 5. Social by Design

| | |
|---|---|
| **The repeatable social loop** | Player A fires a beam at the pylon. Player B in the World fires a beam within 3 seconds. Both deal triple damage that shot. The fight ends sooner and both feel the shot. |
| **The disappearance test** | If every other player vanished, the fight still works and the crown still holds the last champion. What breaks is the crossbeam, and the giant would no longer be a new person each day. |
| **From strangers to a group** | Players see each other in the World. There is no chat prompt or role system yet. They can see the other player's avatar near the pylons. |
| **Recognition and continuity** | The first name a player sees is the champion on the boss bar. The champion, the board and their times persist on the server for the day. |
| **Quiet hours and player counts** | Alone, you fight the giant for the crown. With nobody else online the crossbeam never fires. The social threshold is 2 players. Tested player counts: TBD: not tested with a group yet. |
| **Drop in / drop out** | Each player fights their own copy of the giant, so nobody can spoil another player's fight. A late arrival starts at the gate. |
| **Visible play (the bystander test)** | Someone watching sees a player dance around red circles and carry a gold piece to a glowing pylon. |
| **Shareable play (the memorable moment)** | A crossbeam for triple damage, or the giant bursting into gold pieces while wearing your friend's avatar. |
| **Bring a friend** | At the moment the beam is ready. A friend next to you can turn one beam into three. |

**Crossbeams.** The scene sends a small message to other players in the World when you fire. If someone else fires within 3 seconds, the shot is a crossbeam.

**The crown is public.** The champion is stored on the server and every visitor reads it. Everyone in the World sees the same champion name and look.

**The giant wears the champion.** The giant is dressed with the champion's real avatar data: body shape, wearables, colors and emotes.

---

## 6. Mobile First

Tested on mobile: no. TBD: confirm on a named phone and client.

| Core loop verb | How it works with touch controls |
|---|---|
| Dodge | Walk with the on screen stick, or jump with the jump button. |
| Grab | Walk into the gold piece. No tap needed. |
| Strike | Walk near the lit pylon. No tap needed. |

**UI plan.** The fight uses walking and jumping only. There are no pointer clicks in the loop, so it should map to touch. This is expected, not tested.

**Performance.** TBD: no frame rate target is measured yet.

**Desktop only dependencies.** None known. TBD: confirm.

---

## 7. World, Look and Story

**Story / world.** An arena holds a giant that is the best player of the day. If you beat it fastest, it becomes you.

**Visual direction.** Everything is built from simple shapes in code: gold for what you can pick up, red for danger, blue for where to go. The giant is the only detailed thing in the scene, because it is a real avatar at forty feet.

---

## 8. Audience

**Primary player.** A visitor who has a minute to look around and four minutes to play, and who likes to beat a number.

**Comparables.** TBD: to be added.

---

## 9. V0 Test Plan and V1 Plans

### What V0 tests with players

1. Do strangers understand the goal from the first screen and start the fight without help?
2. Does a clear win in about four minutes feel good enough to go again?
3. Do players come back the next day to retake the crown?
4. Do two players ever land a crossbeam on purpose?

### How we would measure it

| Measure | What it tells us | Where it comes from |
|---|---|---|
| D1 return | Share of players who come back the next day. | Wallet addresses on the board across two days. Needs a small count job, not built. |
| Clears per visitor | How many fights a visitor finishes. | Run starts and accepted finishes on the server. Needs counting, not built. |
| Crown changes per day | How often the crown changes hands. | Accepted runs that took the crown. The server knows this at finish time. A counter is not built. |
| Crossbeams per fight | Whether players coordinate. | The scene counts them on the client. Not sent to the server yet. |

### Plans (not built)

- **V0:** add the counters above and run a small group test.
- **V1 ideas:** a weekly crown season, team crowns, new boss attacks on different days of the week, and wearable drops as trophies for champions.

---

## 10. Risks

- **Each player fights their own copy of the giant.** Players see each other, but boss health is not shared. Only crossbeams and the crown are shared. This is a design choice that makes drop in play safe, and it is also a limit on how social the fight feels.
- **A determined cheater could script inputs.** The server checks run start and finish times, and rejects anything faster than 45 seconds or with fewer than 8 beams. It does not watch the fight itself.
- **The player address is sent by the scene.** The server does not verify it yet. It only logs that a signed fetch header was present. TBD: verify the signature.
- **The crown depends on one server.** If it is down, the fight still plays and the result says the time was not recorded.
- **Quiet hours.** With few players, the crossbeam rarely happens.
- **Mobile is untested.**

---

## 11. Scope of What Exists Today

Live and working:

- One boss fight with 3 phases, at 3 and 6 damage. 8 beams win. You have 3 lives.
- Stomps telegraphed 1.2 seconds early (the first one gives 2.2 seconds).
- Gold pieces, 4 pylons, a sweep bar from phase 2, a growing giant and emote taunts in phase 3.
- Crossbeam: another player's beam within 3 seconds gives triple damage.
- A crown server that stores the champion and a daily board, resets at 00:00 UTC, and rejects runs under 45 seconds, runs with fewer than 8 beams, unknown runs, repeat finishes and wrong addresses.
- The giant wears the champion's avatar data. If nobody has won today, it wears the visiting player's own look.

Not built: weekly seasons, team crowns, day of week attacks, wearable trophies, analytics counters, signature checks, mobile testing.
