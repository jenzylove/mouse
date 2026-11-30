# EFFIGY

The final boss is a forty foot version of the reigning champion. Beat it fastest and it becomes you.

## The fight (3 to 4 minutes)

1. **Gate.** You arrive at the edge of a round arena. A giant stands in the middle, wearing the champion's exact Decentraland avatar, with the champion's name on the boss bar. Step onto the gate plate to begin. One line on screen tells you what to do next.
2. **Dodge.** The giant stomps where you stand. A red ring marks the spot 1.2 seconds early. Leave the ring or be in the air when it lands.
3. **Grab.** Every stomp knocks a glowing piece of the giant's outfit to the floor. Walk into it to carry it.
4. **Strike.** One of four pylons is lit. Bring the piece to it and the pylon fires a beam into the giant. The giant loses that wearable for real: it is stripped piece by piece as its health drops.
5. **Phases.**
   - Phase 1: stomps only.
   - Phase 2: a low sweep bar circles the arena (jump it), and the lit pylon moves if you take longer than 14 seconds.
   - Phase 3: the giant grows, double stomps, and taunts with the champion's emotes.
6. **Win.** The giant kneels and bursts into its wearables. Your time posts. Beat today's best and you are crowned, so the giant everyone fights becomes you.
7. **Lose.** Three hits and you are out. The giant celebrates. Retry in 10 seconds.

Before anyone has won today, the giant wears the visiting player's own look: the final boss is you.

## Social

- Crossbeam: two players firing pylons within 3 seconds of each other deal triple damage.
- The crown is public. Everyone in the World sees the champion's name and look.

## Return

Someone took your crown, so you come back to take it back. The champion resets at 00:00 UTC each day, so every day the giant looks different.

## Jam requirements

- [ ] Deployed to a Decentraland World (jdollar.dcl.eth) before Nov 30 23:59 UTC
- [ ] Recognizable final boss, meaningful interactive gameplay
- [ ] Clear objective, working mechanics, satisfying victory
- [ ] Completable in 5 minutes including onboarding and ending
- [ ] Newly created during the jam
- [ ] Public GitHub repo with an open source license
- [ ] itch submission: title, description, World name, controls, creators, wallets, repo, credits
- [ ] Cover image, screenshots, short trailer

## Claims and proof

| Claim | Proof |
|---|---|
| The giant wears the champion's real avatar | Read from the player's avatar data in the scene; champion stored on the server |
| Fastest clear of the day is crowned | Server stamps start and finish times and rejects impossible runs |
| Each beam strips a real wearable | The wearable list on the giant shrinks with each hit |

## What it does not do

- Each player fights their own copy of the giant. Players see each other in the World, but the boss state is not shared between clients. Crossbeams and the crown are shared.
- Clear times come from the server, but a determined cheater could script inputs. Impossible times are rejected.
