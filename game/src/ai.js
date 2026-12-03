// The rival drivers: each follows the racing line, brakes for the corner ahead,
// and runs a slightly different pace, so the field stays close for a whole race.
import { CAR } from './config.js';
import { nearestOnTrack, pointAtDistance } from './track.js';

/** How far ahead a driver aims, in world pixels, growing with speed. */
function lookAhead(speed) {
  return 120 + Math.abs(speed) * 0.42;
}

/** The fastest speed the corner ahead allows, from its curvature per pixel. */
function cornerSpeed(track, fromDistance, ahead) {
  let worst = Infinity;
  const steps = 10;
  const segLen = track.length / track.count;
  for (let i = 1; i <= steps; i += 1) {
    const d = fromDistance + (ahead * i) / steps;
    const at = pointAtDistance(track.distance, track.points, track.count, d);
    // curve[] is the heading change per centreline sample, so divide by the
    // sample spacing to get curvature per pixel, then v = sqrt(a / kappa).
    const kappa = track.curve[at.index] / segLen;
    if (kappa > 0.00005) {
      const allowed = Math.sqrt(520 / kappa);
      if (allowed < worst) worst = allowed;
    }
  }
  return worst;
}

export function createAi(driver, laneOffset) {
  return { driver, laneOffset, targetSpeed: CAR.maxSpeed };
}

/**
 * Drive one rival for a step. Returns the control the physics layer applies.
 * `rubberBand` is a small pace bonus when the rival trails the player, so the
 * field never strings out into a procession. `others` is every car on track:
 * a rival steers around a car directly ahead of it instead of grinding
 * against it side by side, which would bleed both cars' speed away.
 */
export function driveAi(ai, car, track, dt, rubberBand, others = []) {
  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  const ahead = lookAhead(car.speed);
  const target = pointAtDistance(track.distance, track.points, track.count, near.distance + ahead);
  // Each rival holds its own lane offset, so they do not stack on one line.
  const sideX = -Math.sin(target.angle);
  const sideY = Math.cos(target.angle);
  let avoid = 0;
  for (const other of others) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const forward = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    const lateral = -dx * Math.sin(car.angle) + dy * Math.cos(car.angle);
    if (forward > 0 && forward < 170 && Math.abs(lateral) < 48) {
      avoid += lateral >= 0 ? -44 : 44;
    }
  }
  const tx = target.x + sideX * (ai.laneOffset + avoid);
  const ty = target.y + sideY * (ai.laneOffset + avoid);
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  const maxSpeed = CAR.maxSpeed * ai.driver.skill * rubberBand;
  const corner = cornerSpeed(track, near.distance, ahead + 260);
  const targetSpeed = Math.min(maxSpeed, corner);
  ai.targetSpeed = targetSpeed;
  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 25 ? 1 : 0;
  return { steer, throttle, brake };
}
