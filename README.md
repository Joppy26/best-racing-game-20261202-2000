# Ember Ridge Grand Prix

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Joppy26/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Joppy26/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down 2D racing game for the [Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000) bounty on make.fun.

Three laps around the Ember Ridge circuit against three rivals. Brake late into the hairpin, drift the S-curves, ride the boost pads, and keep it on the asphalt: the grass is slow. First across the line after three laps wins the ridge.

## How to play

- **Drive:** W / Up to accelerate, S / Down to brake and reverse, A D / Left Right to steer. Or hold the mouse button: the car steers toward the pointer.
- **P** pauses, **R** restarts, **M** mutes.
- The HUD shows your lap, place, race time, a big speed readout, current / last / best lap times, and a live minimap of the whole circuit.
- The start / finish line is the checkered strip on the main straight. Boost pads glow cyan on the track.

## Play it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. No build step, no network requests: every file the game loads lives under `game/`.

## Files

- `game/` — the game itself: `index.html` plus ES modules under `game/src/` (track, car physics, rival AI, race rules, input, synthesised audio, renderer, screenshot scenes).
- `screenshots/` — three screenshots taken from the game running in a browser.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `shots.json` — the `?shot=` scenes behind the screenshots.

## The circuit

Ember Ridge is one closed loop with a long main straight, a fast kink, a hairpin, an S-curve section and a downhill run back to the line, drawn from a Catmull-Rom spline. The four cars are told apart by colour and roof number: you are #7 in ember red, against Mira #12, Kobo #23 and Sable #88.
