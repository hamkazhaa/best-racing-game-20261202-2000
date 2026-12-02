# COPPERSPINE GP — Desert Canyon Grand Prix

A top-down 2D canvas racing game for the make.fun bounty
**best-racing-game-20261202-2000** ("Make the best racing game").

**The hook, in one sentence:** *The dust storm hides the track — the
glowing racing line is the fast line.*

## The race

- **Copperspine Circuit** — one loop through a desert canyon at dusk,
  12 named corners (Copper Gate, Anvil Hairpin, Rattler Esses, Coyote
  Kink, Mesquite Bowl, Redwall Dive, Dust Devil, Canyon Thread,
  Buzzard's Perch, Ironwood Sweep, Sunstrike Bend, Foundry Turn).
- **3 laps, 6 cars** — you against five named rivals with real driving
  styles: Vexa Korra (late braker), Dune Marlowe (metronome), Sable
  Okonkwo (blocker), Rue Callan (weaver), Tamsin Wren (rookie charger).
- **4 boost pads** and **3 slick patches** (oil on corner exits).
- **Dust storms** roll in every half minute: visibility drops everywhere
  except on the glowing racing line.
- **Broadcast HUD** — live position (P1–P6) with gaps, lap counter,
  race clock, speedometer in km/h, best/last lap, top speed, corner
  callouts and a minimap.
- **Finish gantry** — a checkered strip and banner at Copper Gate; the
  lap only counts when you cross it.
- **Sound** — a synthesised WebAudio engine, skid, boost whoosh,
  countdown beeps and a finish fanfare. No audio files ship.
- **Controls** — ↑/W throttle, ↓/S brake/reverse, ←→/A/D steer,
  P pause, R restart, M mute, mouse or Space for the menus.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `/output/dossier.json`. The
screenshots are real renders of the game's own code, staged
deterministically with `?shot=menu|race|finish|results&seed=1`
(see `shots.json`).

## Layout

```
game/
  index.html            the page
  src/
    main.js             boot, loop, screens, countdown, results
    config.js           tuning numbers, palette, corner names
    random.js           seeded RNG (mulberry32)
    track.js            Catmull-Rom loop, corners, boost pads, slicks
    data.js             the five rivals, corner notes, ticker lines
    physics.js          cars, laps, positions, walls, contact
    ai.js               rival brains + the screenshot autopilot
    particles.js        dust, flames, sparks, skid marks
    weather.js          the dust-storm cycle and drifting motes
    audio.js            synthesised WebAudio sound
    input.js            keyboard + pointer
    render.js           camera, track, cars, HUD, minimap, panels
    shots.js            the four staged screenshot scenes
  assets/
    ground.png          procedural canyon-floor texture (generated)
    sky.png             procedural dusk sky (generated)
tools/
  gen-assets.mjs        regenerates game/assets/* (Node stdlib only)
```

## License

MIT — see `LICENSE`.
