// Keyboard and mouse, read as one input state: a thrust vector, a scan request,
// a survey hold, and the one-shot actions (confirm, pause, mute). The game reads
// this every fixed step and never touches the DOM events itself.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MUTE = 8;

/** Keys that steer the skiff. */
const THRUST_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  const actions = { queue: 0 };
  const pointer = { x: FIELD.width / 2, y: FIELD.height / 2, down: false };

  function enqueue(action) {
    actions.queue |= action;
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') {
      enqueue(ACTION_CONFIRM | ACTION_SCAN);
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') enqueue(ACTION_PAUSE);
    else if (event.code === 'KeyM') enqueue(ACTION_MUTE);
    if (event.code.startsWith('Arrow')) event.preventDefault();
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = FIELD.width / rect.width;
    const scaleY = FIELD.height / rect.height;
    pointer.x = (event.clientX - rect.left) * scaleX;
    pointer.y = (event.clientY - rect.top) * scaleY;
  }

  function onPointerDown(event) {
    pointerPosition(event);
    pointer.down = true;
    // A click is a scan, unless it lands on a site close enough to survey.
    enqueue(ACTION_SCAN);
  }

  function onPointerUp() {
    pointer.down = false;
  }

  function onPointerMove(event) {
    pointerPosition(event);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointermove', onPointerMove);

  /** The thrust vector this step: -1..1 on each axis, from the keys held. */
  function thrust() {
    let x = 0;
    let y = 0;
    for (const code of keys) {
      const vector = THRUST_KEYS[code];
      if (vector) {
        x += vector[0];
        y += vector[1];
      }
    }
    if (x === 0 && y === 0) return { x: 0, y: 0 };
    const length = Math.hypot(x, y);
    return { x: x / length, y: y / length };
  }

  /** Whether the survey key (E) is held, or the pointer is held down on a site. */
  function surveyHeld() {
    return keys.has('KeyE') || pointer.down;
  }

  /** One-shot actions since the last call; reading them clears them. */
  function takeActions() {
    const taken = actions.queue;
    actions.queue = 0;
    return taken;
  }

  return { thrust, surveyHeld, takeActions, pointer };
}
