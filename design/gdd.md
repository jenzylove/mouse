# MOUSE.EXE (Game Design Document)

**Decentraland Creator Success Program**

| | |
|---|---|
| Public experience title | MOUSE.EXE |
| Deployment target | World jdollar.dcl.eth |
| Studio / team name | JDollar |
| Date | 2026-11-30 |
| Repository | This repo. Scene in `src/`, board server in `server/` |

---

## 0. TL;DR

| | |
|---|---|
| **Player promise** | A giant computer mouse runs this desktop and wants to delete you. Beat its creatures, claim their powers, then use those powers to take it down. |
| **Primary player** | A Decentraland visitor who wants a short, clear fight and a time to beat. |
| **Current status** | Playable in a World. Open https://decentraland.org/jump/?realm=jdollar.dcl.eth or type `/goto jdollar.dcl.eth` in chat. |

---

## 1. Controls

| Key | Action |
|---|---|
| W A S D | Move |
| Space | Jump |
| E or left click | Strike |
| 1 | CUT (after you claim it) |
| 2 | DELETE (after you claim it) |
| F | Quit |

You have 5 hearts. Each wave clear fills them again.

---

## 2. Core Loop

1. **Arrival.** A giant computer mouse lies at the far end of the desktop. Walk toward it: the camera cuts to it as it stands up, roars and whips its cable tail.
2. **The threat.** A dialog starts deleting you by name with a progress bar. Press E. A HOW TO PLAY card shows the keys. Press E to start.
3. **Wave 1: Bugs.** The Mouse whips its tail, an alarm sounds, and Bugs drop from the sky two at a time. Two hits each. Nothing bites until your first hit lands. A glowing pillar marks every creature. Walk into the glowing cube to claim **CUT**.
4. **Wave 2: Popup ads and Bugs**, dropped in small groups. Claim **DELETE**.
5. **The Mouse fight.** The Mouse leaps into the arena, turns dark, and a JDollar.exe VS MOUSE.EXE card says FIGHT.
   * A red UNINSTALL button sits on the floor. Stand on it and the Mouse locks a red circle on you. Run.
   * It slams down on its own Uninstall button: 25 damage, a quarter of its health. Eye hits are capped at 3 per dizzy window, so the slams stay the main way to win.
   * After every landing it is dizzy: hit its eyes with E up close for small damage.
   * CUT stuns it for 6 seconds. DELETE is one big hit up close. On screen prompts say when to use them.
   * It spits one popup ad at a time.
6. **Finale.** At 0 health: Not Responding, the world turns blue, a loading wheel follows you. A green light pillar and a dot trail lead you to the POWER button. Lead the wheel onto it: the camera cuts to the Mouse spinning and shrinking away, then shutdown, black screen, your name typed as the winner, your time saved.
7. **Board.** Your clear time goes on today's board of fastest runs.

If you run out of hearts: a blue crash screen. Press E to retry that part, or F to quit.

---

## 3. Why Players Come Back

The daily board of fastest clears. It shows as icons on the desktop wall and on the start screen. A small server on Railway keeps it. The goal after the first win is a faster time.

What exists today: one fight, one daily board. Nothing else is planned in this document as built.

---

## 4. World, Look and Sound

The world is a desktop. Everything is built from simple shapes in code. The Mouse has two buttons, a scroll wheel, a cable and big eyes, and it always faces you. Bugs and popup ads are built the same way.

The music and the big sound effects were generated for this game with ElevenLabs Music and Mirelo through Higgsfield; the small interface blips are original. Avatars and emotes are Decentraland's own.

---

## 5. Risks

* The board depends on one server. If it is down, the game still plays and the start screen says the scoreboard is offline.
* The server times each run, but it does not watch the fight.
* Mobile is not tested.
