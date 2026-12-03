// The screenshot scenes behind ?shot=start|race|finish. Each one plays the real
// rules forward from a fresh grid for a fixed number of steps, steered by a simple
// autopilot (follow the racing line, brake for corners, take the boost pads), so
// the frame is what a short race really looks like and the same seed always gives
// the same frame.
import { PHASE_FINISHED, PHASE_RACING, PHASE_TITLE, stepRace } from './race.js';
import { driveAi } from './ai.js';
import { STEP } from './config.js';

const START_SECONDS = 4;
const RACE_SECONDS = 34;
const FINISH_LIMIT_SECONDS = 600;

/**
 * Set `race` to the named scene (start, race or finish; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, race) {
  if (name !== 'race' && name !== 'finish') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) stepRace(race, { steer: 0, throttle: 0, brake: 0 }, STEP);
    return PHASE_TITLE;
  }
  race.phase = 'countdown';
  race.countdown = 0;
  race.phase = PHASE_RACING;
  const limit = name === 'finish' ? FINISH_LIMIT_SECONDS : RACE_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const player = race.cars[0];
    const control = driveAi(race.ais[0] ?? { driver: player.driver, laneOffset: 0 }, player, race.track, STEP, 1.0, race.cars);
    stepRace(race, control, STEP);
    if (race.phase === PHASE_FINISHED) break;
  }
  return race.phase === PHASE_FINISHED ? PHASE_FINISHED : PHASE_RACING;
}
