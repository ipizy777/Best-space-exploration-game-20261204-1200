// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and game over. Sounds fire on the world's events, and the status line announces
// screen changes and discoveries for screen readers.
//
// ?seed=N fixes the sky, the rocks and the pickups. ?shot=cover|scan|survey|end
// (with &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, buildSky, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CHART, EVENT_HIT, EVENT_LOSE, EVENT_PICKUP, EVENT_REVEAL, EVENT_SCAN, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const sky = buildSky(seed);
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, sky);
const audio = createAudio();

/** The current screen, kept at module scope so the playtest handle can read it. */
let screen = SCREEN_TITLE;

/** The renderer reads the log and the live scan pulse off the world state. */
function viewState() {
  const state = world.state;
  state.logEntries = world.log.entries;
  state.logResources = world.log.resources;
  state.scannerPulse = world.scanner.scan.pulse;
  return state;
}

function readBest() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? 'null');
    if (stored && typeof stored.charted === 'number') return stored;
    return { charted: 0, score: 0 };
  } catch {
    return { charted: 0, score: 0 };
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(value));
  } catch {
    // Storage can be off (private windows): the best chart then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(viewState(), scene.screen, scene.best, world.state.elapsed);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each discovery.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Chart all 7 sites before the mission window closes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.charted > best.charted
      || (world.state.charted === best.charted && world.state.score > best.score)) {
      best = { charted: world.state.charted, score: world.state.score };
      saveBest(best);
    }
    announce(world.state.won
      ? `Reach charted. Score ${world.state.score}.`
      : `Mission over. ${world.state.charted} of 7 sites charted. Score ${world.state.score}.`);
  }

  /** Turn the world's event flags into sound and announcements. */
  function handleEvents(events) {
    if (events & EVENT_SCAN) audio.scanPing();
    if (events & EVENT_REVEAL) announce('Signal resolved — a new site shows on the chart.');
    if (events & EVENT_CHART) {
      audio.discovery();
      announce(world.state.banner);
    }
    if (events & EVENT_HIT) {
      audio.hit();
      announce(`Hull hit. ${Math.round(world.state.ship.hull)} hull left.`);
    }
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & (EVENT_WIN | EVENT_LOSE)) endGame();
  }

  /** The one-shot actions of this frame: confirm, pause and mute. */
  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Read the queue once per frame: confirm/pause/mute act now, and a scan
    // request fires on the first fixed step of this frame only.
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_PLAY) {
      let scan = Boolean(actions & ACTION_SCAN);
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        const events = world.step(STEP, {
          thrust: input.thrust(),
          scan,
          survey: input.surveyHeld(),
        });
        scan = false;
        handleEvents(events);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(viewState(), screen, best, world.state.elapsed + performance.now() / 1000);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Clicking the canvas starts the game from the title or the end screen.
  canvas.addEventListener('pointerdown', () => {
    audio.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
  });

  announce('Vela Chart. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

// A handle for playtests and automation: the live world and the current screen,
// so a test can drive the real game and read its real state.
window.__game = {
  world,
  get screen() {
    return screen;
  },
};

if (shot) runShot(shot);
else runGame();
