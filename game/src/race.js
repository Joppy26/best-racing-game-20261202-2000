// The race itself: the grid, the countdown, laps, positions, lap times, boost
// pads, skid marks and dust. It owns no drawing and no input, only the rules.
import { CAR, DRIVERS, RACE, TRACK } from './config.js';
import { collideCars, createCar, stepCar } from './car.js';
import { createAi, driveAi } from './ai.js';
import { nearestOnTrack, pointAtDistance } from './track.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_PAUSED = 'paused';
export const PHASE_FINISHED = 'finished';

const GRID_GAP = 64;
const GRID_LANE = 34;

export function createRace(track, random) {
  const cars = [];
  const ais = [];
  // The grid forms two-by-two behind the start line, player at the back: the
  // first corner is a chance to gain, not a gift.
  for (let i = 0; i < DRIVERS.length; i += 1) {
    const driver = DRIVERS[i];
    const row = Math.floor(i / 2);
    const col = i % 2 === 0 ? -1 : 1;
    const back = (row + 1) * GRID_GAP;
    const behind = pointAtDistance(track.distance, track.points, track.count, -back);
    const sideX = -Math.sin(behind.angle);
    const sideY = Math.cos(behind.angle);
    const x = behind.x + sideX * col * GRID_LANE;
    const y = behind.y + sideY * col * GRID_LANE;
    const car = createCar(driver, x, y, behind.angle);
    car.trackIndex = behind.index;
    car.trackDistance = behind.distance;
    car.progress = -back;
    cars.push(car);
    // Rivals spread across the width of the track (wide lanes, small jitter),
    // so the field does not stack on one line and grind speed away.
    const lanes = [-40, 40, -14];
    ais.push(driver.human ? null : createAi(driver, lanes[i - 1] + (random() - 0.5) * 10));
  }
  return {
    track,
    cars,
    ais,
    phase: PHASE_TITLE,
    countdown: RACE.countdownSeconds,
    time: 0,
    skids: [],
    particles: [],
    flashes: [],
    message: null,
    messageUntil: 0,
    bestLapEver: null,
    shuffle: random,
  };
}

/** Put every car back on the grid and the clock back to zero. */
export function resetRace(race) {
  const fresh = createRace(race.track, race.shuffle);
  Object.assign(race, fresh, { phase: PHASE_COUNTDOWN, countdown: RACE.countdownSeconds, time: 0 });
  race.bestLapEver = fresh.bestLapEver;
}

/** Surface under a car: asphalt grip and top speed, or grass, which is slower. */
function surfaceAt(race, car) {
  const onTrack = car.trackOff <= TRACK.halfWidth;
  return {
    onTrack,
    maxSpeed: onTrack ? CAR.maxSpeed : CAR.offTrackMax,
  };
}

/** The lap a car is on, from its continuous progress around the circuit. */
function updateLap(race, car, dt) {
  const lap = Math.floor(car.progress / race.track.length);
  if (lap > car.lap) {
    // The first crossing only opens lap 1; a lap time is recorded from lap 2 on,
    // when a whole lap has actually been driven.
    if (car.lap >= 0) {
      const lapTime = race.time - car.lapStart;
      car.lapTimes.push(lapTime);
      car.lastLap = lapTime;
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      if (race.bestLapEver === null || lapTime < race.bestLapEver) race.bestLapEver = lapTime;
    }
    car.lap = lap;
    car.lapStart = race.time;
    if (car.driver.human) {
      race.message = lap >= RACE.laps ? 'FINISH!' : `LAP ${Math.min(lap + 1, RACE.laps)} / ${RACE.laps}`;
      race.messageUntil = race.time + 2.2;
    }
    if (lap >= RACE.laps && !car.finished) {
      car.finished = true;
      car.finishTime = race.time;
    }
  }
  if (lap < car.lap) {
    // Drove backwards across the line: never count a lap that way.
    car.lap = lap;
  }
}

function addSkid(race, car) {
  const backX = car.x - Math.cos(car.angle) * 16;
  const backY = car.y - Math.sin(car.angle) * 16;
  const sideX = -Math.sin(car.angle);
  const sideY = Math.cos(car.angle);
  for (const side of [-1, 1]) {
    race.skids.push({
      x: backX + sideX * side * 9,
      y: backY + sideY * side * 9,
      angle: car.angle,
      life: 1,
    });
  }
  if (race.skids.length > 420) race.skids.splice(0, race.skids.length - 420);
}

function addDust(race, car) {
  race.particles.push({
    x: car.x - Math.cos(car.angle) * 20 + (race.shuffle() - 0.5) * 14,
    y: car.y - Math.sin(car.angle) * 20 + (race.shuffle() - 0.5) * 14,
    vx: -car.vx * 0.12,
    vy: -car.vy * 0.12,
    life: 0.7,
    max: 0.7,
    size: 5 + race.shuffle() * 6,
    colour: car.offTrack ? '#8a7a55' : '#22252a',
  });
  if (race.particles.length > 260) race.particles.splice(0, race.particles.length - 260);
}

/** One fixed step of the race. `playerControl` is the human's input for the frame. */
export function stepRace(race, playerControl, dt) {
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = PHASE_RACING;
      race.countdown = 0;
      race.message = 'GO!';
      race.messageUntil = race.time + 1.2;
      for (const car of race.cars) car.lapStart = 0;
    }
    return;
  }
  if (race.phase !== PHASE_RACING) return;
  race.time += dt;
  const player = race.cars[0];
  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    let control = playerControl;
    if (!car.driver.human) {
      const leader = race.cars[0];
      const behind = leader.progress - car.progress;
      const rubberBand = behind > 600 ? 1.06 : behind < -900 ? 0.95 : 1.0;
      control = driveAi(race.ais[i], car, race.track, dt, rubberBand, race.cars);
    }
    const before = car.progress;
    const events = stepCar(car, control, surfaceAt(race, car), dt);
    const near = nearestOnTrack(race.track, car.x, car.y, car.trackIndex);
    car.trackIndex = near.index;
    car.trackOff = near.off;
    car.offTrack = near.off > TRACK.halfWidth;
    // Progress is continuous: the wrapped index delta keeps wrong-way driving
    // from ever counting as a lap.
    let delta = near.distance - car.trackDistance;
    if (delta > race.track.length / 2) delta -= race.track.length;
    if (delta < -race.track.length / 2) delta += race.track.length;
    car.progress += delta;
    car.trackDistance = near.distance;
    car.wrongWay = car.progress < before - 0.01 && Math.abs(car.speed) > 60;
    if (events.drifting) addSkid(race, car);
    if (car.offTrack && Math.abs(car.speed) > 80) addDust(race, car);
    if (events.boosting && race.shuffle() < 0.6) addDust(race, car);
    // Boost pads: crossing one fires a short burst of top speed.
    for (const pad of race.track.pads) {
      const dx = car.x - pad.x;
      const dy = car.y - pad.y;
      if (dx * dx + dy * dy < 42 * 42 && car.boostLeft <= 0) {
        car.boostLeft = CAR.boostSeconds;
        race.flashes.push({ x: pad.x, y: pad.y, life: 0.5, max: 0.5 });
        if (car.driver.human) {
          race.message = 'BOOST!';
          race.messageUntil = race.time + 0.9;
        }
      }
    }
    updateLap(race, car, dt);
  }
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      collideCars(race.cars[i], race.cars[j]);
    }
  }
  for (const skid of race.skids) skid.life -= dt / 9;
  race.skids = race.skids.filter((s) => s.life > 0);
  for (const p of race.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0);
  for (const f of race.flashes) f.life -= dt;
  race.flashes = race.flashes.filter((f) => f.life > 0);
  if (race.message && race.time > race.messageUntil) race.message = null;
  if (player.finished && race.phase === PHASE_RACING) {
    race.phase = PHASE_FINISHED;
  }
}

/** Standings by progress: laps first, then distance around the lap. */
export function standings(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
    return b.progress - a.progress;
  });
}

/** The player's current place, 1-based. */
export function playerPlace(race) {
  return standings(race).indexOf(race.cars[0]) + 1;
}

/** Format a lap time as M:SS.mmm. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}
