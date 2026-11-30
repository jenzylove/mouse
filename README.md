<div align="center">

<img src="docs/media/brand/mark.svg" alt="MOUSE.EXE mark" width="96">

# MOUSE.EXE

**A giant computer mouse wants to delete you.**

Beat the creatures it drops from the sky, claim their powers, then trick it into clicking its own Uninstall button.

[![Play in Decentraland](https://img.shields.io/badge/Play-in%20Decentraland-ff2a2a?style=for-the-badge)](https://decentraland.org/jump/?realm=jdollar.dcl.eth)
[![itch.io page](https://img.shields.io/badge/itch.io-MOUSE.EXE-fa5c5c?style=for-the-badge&logo=itchdotio&logoColor=white)](https://jdollar7.itch.io/mouse-exe)
[![Built for GAME OVER 2026](https://img.shields.io/badge/Built%20for-GAME%20OVER%202026-111114?style=for-the-badge)](https://jdollar7.itch.io/mouse-exe)
[![License MIT](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](LICENSE)
[![X @dollar782](https://img.shields.io/badge/X-%40dollar782-000000?style=for-the-badge&logo=x&logoColor=white)](https://x.com/dollar782)

</div>

![MOUSE.EXE](images/cover.jpg)

## Start here

| | |
|---|---|
| Play it | [Open in Decentraland](https://decentraland.org/jump/?realm=jdollar.dcl.eth) or type `/goto jdollar.dcl.eth` in chat |
| itch page | [jdollar7.itch.io/mouse-exe](https://jdollar7.itch.io/mouse-exe) |
| Demo video | [Watch on YouTube (1:43)](https://youtu.be/A07uf_I0GY0) |
| How to play | [Controls](#how-to-play) and [the fight](#the-fight) |
| Daily board | [Fastest clears today](https://effigy-crown-production.up.railway.app/champion) |
| Source map | [Built with](#built-with) |

## Screenshots

| | |
|---|---|
| ![The Mouse starts deleting you](images/screens/s27.jpg) | ![Press E to strike, Bugs drop from the sky](images/screens/s45.jpg) |
| ![JDollar.exe VS MOUSE.EXE](images/screens/s93.jpg) | ![Lure it onto UNINSTALL](images/screens/s108.jpg) |
| ![The winner screen after shutdown](images/screens/s147.jpg) | |

## How to play

World: **jdollar.dcl.eth**. Open https://decentraland.org/jump/?realm=jdollar.dcl.eth or type `/goto jdollar.dcl.eth` in the Decentraland chat.

| Key | Action |
|---|---|
| W A S D | Move |
| Space | Jump |
| E or left click | Strike |
| 1 | CUT (after you claim it) |
| 2 | DELETE (after you claim it) |
| F | Quit the game |

You have 5 hearts. Walk toward the Mouse to start. Nothing attacks you until you land your first strike, and a box on screen tells you how.

## The fight

1. **Arrival.** A giant computer mouse lies on the desktop. Walk toward it and it stands up, roars and whips its cable tail. A dialog starts deleting you, using your own name.
2. **How to play.** A second card shows the controls. Press E to start.
3. **Wave 1: Bugs.** Bugs drop from the sky, two at a time. Each one takes 2 hits. Clear them and walk into the glowing cube to claim **CUT**.
4. **Wave 2: Popup ads.** Ads and Bugs drop in small groups. Close them all and claim **DELETE**.
5. **The Mouse fight.** The Mouse leaps into the arena and turns dark. A rules card, then JDollar.exe VS MOUSE.EXE. FIGHT!
   * A red **UNINSTALL** button sits on the floor. Stand on it.
   * The Mouse locks a red circle on you and pounces. Run off the button before it lands.
   * If it lands on its own UNINSTALL button it takes 25 damage, a quarter of its health.
   * After every landing it is dizzy. Run in close and press E to hit its eyes.
   * **CUT** stuns it for 6 seconds. **DELETE** is one big hit up close.
6. **The finale.** At 0 health the Mouse shows Not Responding and the world turns blue. A spinning loading wheel follows you, and a green light pillar marks the giant power button. Lead the wheel onto it: the camera cuts to the Mouse spinning away, then the screen goes black and types the winner screen with your name.

Each wave clear fills your hearts again. If you run out of hearts, a blue crash screen says you were deleted. Press E to retry the current part, or F to quit.

## Why come back

Your clear time goes on a daily board of the fastest runs. The board shows up as icons on the desktop wall, and the start screen lists today's fastest. A small server on Railway keeps the board. If it is down, the game still plays. Beat the top time.

## Built with

Decentraland SDK 7.35 and TypeScript.

Files in `src/`:

* `world.ts` the desktop arena
* `mouse.ts` the Mouse boss model
* `enemies.ts` the Bugs and popup ads
* `game.ts` the game flow
* `ui.tsx` the screen
* `sfx.ts` the sound
* `crown.ts` the board client

`server/` holds the small server for the daily board. `design/gdd.md` holds the game design notes.

## Run it locally

```
npm install
npm run start
```

## Credits

Made by JDollar ([@dollar782](https://x.com/dollar782)) for GAME OVER 2026.

All models are built from primitives in code. The music and the big sound effects were generated for this game with AI audio tools (ElevenLabs Music and Mirelo through Higgsfield). The small interface blips are original sounds made for this game. Avatars and emotes are Decentraland's own.

## Security

See [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
