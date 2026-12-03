// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, countdown,
// racing, paused and finished.
//
// ?seed=N fixes the track's random details and the rivals' lanes.
// ?shot=start|race|finish (with &seed=N) stages that scene instead of running
// the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createRace, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_PAUSED, PHASE_RACING, PHASE_TITLE, resetRace, stepRace } from './race.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const track = createTrack();
const race = createRace(track, random);
const renderer = createRenderer(canvas, track, random);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '') || null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const screen = stageShot(name, race);
  // Paint synchronously, twice, so the frame exists even for a screenshot tool
  // that captures right after load, then once more on the next animation frame.
  renderer.draw(race, screen, readBest(), 0);
  renderer.draw(race, screen, readBest(), 0);
  window.__shotReady = true;
  requestAnimationFrame(() => renderer.draw(race, screen, readBest(), 0));
}

function runGame() {
  const input = createInput(canvas);
  let screen = PHASE_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let frame = 0;
  let lastTickSecond = -1;

  function startRace() {
    resetRace(race);
    screen = PHASE_COUNTDOWN;
    lastTickSecond = -1;
    audio.unlock();
    status.textContent = 'Race started. Three laps around Ember Ridge.';
  }

  function togglePause() {
    if (screen === PHASE_RACING) screen = PHASE_PAUSED;
    else if (screen === PHASE_PAUSED) screen = PHASE_RACING;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_PAUSE) togglePause();
    if (actions & ACTION_CONFIRM) {
      if (screen === PHASE_TITLE) startRace();
      else if (screen === PHASE_FINISHED) startRace();
      else if (screen === PHASE_PAUSED) screen = PHASE_RACING;
    }
  }

  function loop(now) {
    requestAnimationFrame(loop);
    frame += 1;
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    // Clickable buttons on the title and results screens.
    const pointer = input.pointer();
    if (pointer.down && screen === PHASE_TITLE && renderer.hitButton('start', pointer.x, pointer.y)) startRace();
    if (pointer.down && screen === PHASE_FINISHED && renderer.hitButton('restart', pointer.x, pointer.y)) startRace();
    if (screen === PHASE_RACING || screen === PHASE_COUNTDOWN) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        if (screen === PHASE_COUNTDOWN) {
          const second = Math.ceil(race.countdown);
          if (second !== lastTickSecond && second > 0) {
            lastTickSecond = second;
            audio.countdownTick(false);
          }
        }
        stepRace(race, input.control(), STEP);
        accumulator -= STEP;
        if (race.phase === PHASE_RACING && screen === PHASE_COUNTDOWN) {
          screen = PHASE_RACING;
          audio.countdownTick(true);
          lastTickSecond = 0;
        }
        if (race.phase === PHASE_FINISHED && screen !== PHASE_FINISHED) {
          screen = PHASE_FINISHED;
          audio.finish();
          if (race.cars[0].bestLap !== null && (best === null || race.cars[0].bestLap < best)) {
            best = race.cars[0].bestLap;
            saveBest(best);
          }
          status.textContent = 'Race finished. Press Enter or click Race Again to go again.';
        }
      }
    }
    const player = race.cars[0];
    audio.update(player.speed, 560, player.drifting, screen === PHASE_RACING);
    renderer.draw(race, screen, best, frame);
    if (frame % 60 === 0) {
      const place = screen === PHASE_TITLE ? '' : ` Lap ${Math.max(1, player.lap + 1)} of 3.`;
      status.textContent = `Ember Ridge Grand Prix.${place} Speed ${Math.round(Math.abs(player.speed) * 0.62)} kilometres per hour.`;
    }
  }
  requestAnimationFrame(loop);
}

if (shot) runShot(shot);
else runGame();
