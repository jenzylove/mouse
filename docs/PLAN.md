# MOUSE.EXE: build plan (locked Nov 30, 18:55 Lagos)

## The game in one line
A giant computer mouse runs this desktop and wants to delete you. Every time you go for it, it unleashes its creatures. Beat them, claim their powers, then use those powers to take the Mouse down.

## The loop (owner's design)
1. **Arrival.** The Mouse is there from the first second: a huge mouse on its throne at the far end, glowing red eyes, cable twitching. A short camera shot shows it, a popup asks "Delete JDollar.exe?".
2. **Go for the boss.** You walk toward it. It roars and **sends Wave 1: five red Bugs (viruses)** that crawl out of it and swarm you.
3. **Fight the wave.** Press **E** (or click) to strike. Each Bug takes hits, flashes, and bursts into pixels when it dies. Bugs bite you when they touch you (you lose a heart).
4. **Claim.** When the wave is dead, a glowing reward drops. Walk into it and a card shows **what you claimed and what it does to the boss**.
5. **Go for the boss again.** It sends **Wave 2: three Mini Mice**, small copies of the boss that pounce at you. Beat them, claim the second power.
6. **Wave 3: a swarm of Pop-up Ads** that fly at you plus Bugs. Beat them, claim the third power.
7. **The Mouse fight.** The Mouse comes down off its throne.
   - It locks a red target on you and **pounces**: a shockwave, a crash, and you are knocked back if it lands on you.
   - After every pounce it is **dizzy for two seconds**: its eyes are exposed. Run in and press **E** to strike its eyes.
   - It keeps spitting pop-up ads at you.
   - Your claimed powers, one key each, each one shown on screen with what it does:
     - **1 COPY:** a copy of you appears; the Mouse pounces on the copy and gets dizzy for free.
     - **2 CUT:** you cut its cable. The Mouse loses power and is stunned for six seconds.
     - **3 DELETE:** one huge strike on the Mouse, a third of its health.
8. **Finale.** At zero health: "Mouse.exe is not responding", the world turns blue, the spinning loading wheel chases you. Lead it onto the giant power button. Shutdown, black screen, it types your name as the winner.
9. **Second loop.** Your clear time goes on today's board as an icon on the desktop.

## Build steps (each one checked before the next)
1. **Look:** the Mouse redesigned so it reads as a mouse from the front (two buttons, scroll wheel, cable, big eyes), always facing you. A Bug model (red glowing beetle with legs and eyes). Mini Mice reuse the Mouse at small size. Pop-up Ad model. *Check: build passes, one deploy, owner screenshot.*
2. **Combat:** E or click to strike nearby enemies, a punch animation, hit flash, death burst, sounds. Player hearts. *Check: code review of the hit rules.*
3. **Waves and claims:** the three waves start when you walk toward the Mouse; each one drops a reward with a card that says what it does. *Check: every wave can only end by killing every enemy; nothing keeps running after you quit.*
4. **Boss fight:** pounce with a red target, shockwave, knockback, dizzy window, strike the eyes, ad shots, the three powers. *Check: the boss can be beaten with zero powers and is easier with them.*
5. **Finale and board:** reuse what is built (Not Responding, wheel, power button, shutdown, crown server).
6. **Onboarding:** a guide box for the first strike ("Press E to strike the Bug"), quit with F, pause between waves, and nothing attacks until the first guide is done.
7. **Audit before handing over:** a fresh reviewer reads the code for stuck states; I trace the whole run myself; then deploy and the owner plays.
8. **Submit:** README, itch page, screenshots, final deploy before 23:30 Lagos. No deploy after 23:59 UTC.
