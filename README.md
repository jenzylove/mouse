# MOUSE.EXE

![MOUSE.EXE](images/cover.jpg)

A giant computer mouse runs this desktop and wants to delete you.

A boss fight game for Decentraland. Made for GAME OVER 2026.

## Play it

World: **jdollar.dcl.eth**

* Open it directly: https://decentraland.org/jump/?realm=jdollar.dcl.eth
* Or type `/goto jdollar.dcl.eth` in the Decentraland chat.

## Screenshots

| | |
|---|---|
| ![The Mouse starts deleting you](images/screens/s27.jpg) | ![Bugs drop from the sky](images/screens/s45.jpg) |
| ![You vs the Mouse](images/screens/s93.jpg) | ![Lure it onto UNINSTALL](images/screens/s108.jpg) |

## How to play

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

1. **Arrival.** A giant computer mouse lies on the desktop. Walk toward it and it stands up, roars and whips its cable tail. A dialog starts deleting you: "Deleting JDollar.exe" (with your own name).
2. **How to play.** A second card shows the controls. Press E to start.
3. **Wave 1: Bugs.** The Mouse whips its tail and Bugs drop from the sky, two at a time. Each one takes 2 hits. Clear them and walk into the glowing cube to claim **CUT**.
4. **Wave 2: Pop-up ads.** Ads and Bugs drop in small groups. Close them all and claim **DELETE**.
5. **The Mouse fight.** The Mouse leaps into the arena and switches to DARK MODE. JDollar.exe VS MOUSE.EXE. FIGHT!
   * A red **UNINSTALL** button sits on the floor. Stand on it.
   * The Mouse locks a red circle on you and pounces. Run off the button before it lands.
   * It slams its own UNINSTALL button and takes 25 damage. Do it 4 times.
   * After every landing it is dizzy: run in close and press E to hit its eyes.
   * **CUT** stuns it for 6 seconds. **DELETE** is one big hit up close.
6. **The finale.** At 0 health the Mouse shows Not Responding and the world turns blue. A spinning loading wheel chases you. Lead it onto the giant power button. The screen goes black and types the winner screen with your name.

Each wave clear fills your hearts again. If you run out of hearts, a blue crash screen says you were deleted. Press E to retry the current part, or F to quit.

## Why come back

Your clear time goes on a daily board of the fastest runs. The board shows up as icons on the desktop wall, and the start screen lists today's fastest. A small server on Railway keeps the board: https://effigy-crown-production.up.railway.app

Beat the top time.

## Built with

Decentraland SDK 7.35.

Files in `src/`:

* `world.ts` the desktop arena
* `mouse.ts` the Mouse boss model
* `enemies.ts` the Bugs and popup ads
* `game.ts` the game flow
* `ui.tsx` the screen
* `sfx.ts` the sound
* `crown.ts` the board client

`server/` holds the small server for the daily board.

## Run it locally

```
npm install
npm run start
```

## Credits

Made by JDollar for GAME OVER 2026.

All models are built from primitives in code. The music and the big sound effects were generated for this game with AI audio tools (ElevenLabs Music and Mirelo through Higgsfield); the small interface blips are made by a script. Avatars and emotes are Decentraland's own.

## License

MIT. See `LICENSE`.
