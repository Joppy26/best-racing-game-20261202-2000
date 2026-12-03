// One car: position, heading and a velocity split into forward and sideways parts,
// so hard steering at speed makes the tail step out instead of gripping like a train.
import { CAR } from './config.js';

export function createCar(driver, x, y, angle) {
  return {
    driver,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    drifting: false,
    offTrack: false,
    boostLeft: 0,
    trackIndex: 0,
    trackDistance: 0,
    trackOff: 0,
    progress: 0,
    // -1 until the car first crosses the start line: the grid sits behind it,
    // so that crossing opens lap 1 instead of closing a lap that never ran.
    lap: -1,
    lapStart: 0,
    lapTimes: [],
    lastLap: null,
    bestLap: null,
    finished: false,
    finishTime: null,
    wrongWay: false,
  };
}

/**
 * Advance a car one fixed step. `control` is { steer (-1..1), throttle (0..1),
 * brake (0..1) }; `surface` says whether the car is on asphalt and what its
 * top speed is there. Returns events the race layer may want to show.
 */
export function stepCar(car, control, surface, dt) {
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const sideX = -forwardY;
  const sideY = forwardX;
  let forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  let sideSpeed = car.vx * sideX + car.vy * sideY;

  const boosting = car.boostLeft > 0;
  if (boosting) car.boostLeft -= dt;
  const topSpeed = boosting ? CAR.boostSpeed : surface.maxSpeed;

  if (control.throttle > 0 && forwardSpeed < topSpeed) {
    forwardSpeed += CAR.accel * control.throttle * dt * (boosting ? 1.25 : 1);
    if (forwardSpeed > topSpeed) forwardSpeed = topSpeed;
  }
  if (control.brake > 0) {
    if (forwardSpeed > 0) {
      forwardSpeed -= CAR.brake * control.brake * dt;
      if (forwardSpeed < 0) forwardSpeed = 0;
    } else {
      forwardSpeed -= CAR.reverseAccel * control.brake * dt;
      if (forwardSpeed < -CAR.maxReverse) forwardSpeed = -CAR.maxReverse;
    }
  }
  // Rolling drag, stronger off the asphalt.
  const drag = CAR.drag * (surface.onTrack ? 1 : 1.9);
  forwardSpeed -= forwardSpeed * drag * dt;
  if (Math.abs(forwardSpeed) < 2 && control.throttle === 0 && control.brake === 0) forwardSpeed = 0;

  // Steering bites less the faster you go, and the tail only steps out when you
  // ask for a lot of it at speed: that is the drift, and it leaves tyre marks.
  const speedFactor = 1 / (1 + Math.abs(forwardSpeed) / 320);
  const steerAmount = control.steer * CAR.steerRate * speedFactor * Math.sign(forwardSpeed || 1);
  car.angle += steerAmount * dt;
  const hardTurn = Math.abs(control.steer) > 0.72 && Math.abs(forwardSpeed) > 260;
  const grip = hardTurn ? CAR.driftGrip : surface.onTrack ? CAR.grip : CAR.offTrackGrip;
  car.drifting = hardTurn && Math.abs(sideSpeed) > 40;
  sideSpeed *= Math.exp(-grip * dt);

  const newForwardX = Math.cos(car.angle);
  const newForwardY = Math.sin(car.angle);
  const newSideX = -newForwardY;
  const newSideY = newForwardX;
  car.vx = newForwardX * forwardSpeed + newSideX * sideSpeed;
  car.vy = newForwardY * forwardSpeed + newSideY * sideSpeed;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = forwardSpeed;
  car.steer = control.steer;
  car.throttle = control.throttle;
  car.brake = control.brake;
  return { boosting, drifting: car.drifting };
}

/** Push two overlapping cars apart and bleed a little speed: no ghosting through. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 0.01;
  const min = CAR.radius * 2;
  if (dist >= min) return false;
  const push = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const damp = 0.97;
  a.vx *= damp;
  a.vy *= damp;
  b.vx *= damp;
  b.vy *= damp;
  return true;
}
