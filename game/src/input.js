// Keyboard and mouse input. Held keys steer and drive; one-shot presses (start,
// restart, pause) are queued as flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. The mouse steers too:
// hold the pointer down and the car follows it left or right of screen centre,
// and the title and results screens are clickable buttons.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let actions = 0;
  let pointerDown = false;
  let pointerX = 0;
  let pointerY = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
    pointerDown = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    pointerDown = true;
    pointerX = event.clientX;
    pointerY = event.clientY;
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointermove', (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;
  });
  window.addEventListener('pointerup', () => {
    pointerDown = false;
  });

  return {
    /** The driving control for this frame: steer -1..1, throttle 0..1, brake 0..1. */
    control() {
      let steer = (right ? 1 : 0) - (left ? 1 : 0);
      let throttle = up ? 1 : 0;
      let brake = down ? 1 : 0;
      if (pointerDown) {
        // Mouse steering: the car turns toward where the pointer sits relative
        // to the middle of the screen, and holding the pointer is the throttle.
        const rect = canvas.getBoundingClientRect();
        const centre = rect.left + rect.width / 2;
        steer = Math.max(-1, Math.min(1, (pointerX - centre) / (rect.width * 0.22)));
        throttle = 1;
        if (pointerY > rect.top + rect.height * 0.82) brake = 1;
      }
      return { steer, throttle, brake };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The pointer's last position, in client pixels (for clickable buttons). */
    pointer() {
      return { x: pointerX, y: pointerY, down: pointerDown };
    },
  };
}
