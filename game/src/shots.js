// The screenshot scenes behind ?shot=cover|scan|survey|end. Each one plays the
// real rules forward from a fresh world for a fixed time, steered by a simple
// autopilot — thrust toward the next uncharted site, brake, scan when the dark
// hides a site, survey when close and slow, fly home to refuel when the tank
// runs low — so every frame is what a real game looks like and the same seed
// always gives the same frame.
import { STEP } from './config.js';
import { EVENT_LOSE, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const SHOT_SECONDS = { cover: 46, scan: 30, survey: 62, end: 900 };

/**
 * The autopilot's input for one step: steer the skiff toward `target` at a
 * cruising speed, braking as it closes, and survey when it is in range and
 * slow. Pure pursuit with a speed cap — the same physics the player flies.
 */
function autopilotInput(world, target, survey) {
  const ship = world.state.ship;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 1) return { thrust: { x: 0, y: 0 }, scan: false, survey };
  // Desired velocity: cruise at 230, slowing to a stop inside 90 px.
  const cruise = Math.min(230, 60 + distance * 1.1);
  const wantVx = (dx / distance) * cruise;
  const wantVy = (dy / distance) * cruise;
  // Thrust against the velocity error, as a unit vector (or none when close).
  let tx = wantVx - ship.vx;
  let ty = wantVy - ship.vy;
  const length = Math.hypot(tx, ty);
  if (length < 24) return { thrust: { x: 0, y: 0 }, scan: false, survey };
  return { thrust: { x: tx / length, y: ty / length }, scan: false, survey };
}

/** The nearest site that is revealed but not yet charted, or null. */
function nextSite(world) {
  let best = null;
  let bestDistance = Infinity;
  const ship = world.state.ship;
  for (const site of world.state.sites) {
    if (!site.revealed || site.charted || site.id === 'port-vela') continue;
    const d = Math.hypot(site.x - ship.x, site.y - ship.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = site;
    }
  }
  return best;
}

/**
 * A point to fly to for a site: just outside its edge, on the ship's side, so
 * the skiff stops clear of the planet instead of flying into it.
 */
function standoffPoint(world, site, clearance) {
  const ship = world.state.ship;
  const dx = ship.x - site.x;
  const dy = ship.y - site.y;
  const d = Math.hypot(dx, dy) || 1;
  const r = site.radius + clearance;
  return { x: site.x + (dx / d) * r, y: site.y + (dy / d) * r };
}

/** The nearest site still dark on the chart, or null. */
function nearestDarkSite(world) {
  let best = null;
  let bestDistance = Infinity;
  const ship = world.state.ship;
  for (const site of world.state.sites) {
    if (site.revealed) continue;
    const d = Math.hypot(site.x - ship.x, site.y - ship.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = site;
    }
  }
  return best;
}

/**
 * Play the real game forward until `stop` says enough, steering with the
 * autopilot. Returns the events of the last step (win/lose included).
 */
function playForward(world, seconds, stop) {
  const steps = Math.floor(seconds / STEP);
  let events = 0;
  for (let i = 0; i < steps; i += 1) {
    const ship = world.state.ship;
    const site = nextSite(world);
    let target;
    let survey = false;
    // Fuel low: fly home and dock until the tank is nearly full.
    if (ship.fuel < 28 && !(world.state.docked && ship.fuel < 92)) {
      target = standoffPoint(world, world.state.sites[0], 12);
    } else if (site !== null) {
      target = standoffPoint(world, site, 45);
      const d = Math.hypot(site.x - ship.x, site.y - ship.y) - site.radius;
      survey = d < 60;
    } else {
      // Nothing known: fly toward the nearest dark site so the next scan reaches it.
      const dark = nearestDarkSite(world);
      target = dark !== null ? standoffPoint(world, dark, 150) : { x: ship.x, y: ship.y };
    }
    const input = autopilotInput(world, target, survey);
    // Scan whenever the pulse is ready and a dark site is in range.
    if (world.scanner.ready()) {
      const dark = world.state.sites.some((s) => !s.revealed
        && Math.hypot(s.x - ship.x, s.y - ship.y) < 470);
      if (dark) input.scan = true;
    }
    events = world.step(STEP, input);
    if (events & (EVENT_WIN | EVENT_LOSE)) break;
    if (stop && stop(world, i)) break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best chart to show. The cover is mid-play with a scan answering and the log
 * already telling a story; the survey scene freezes the channel half done; the
 * end scene plays a whole winning run.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'scan') {
    playForward(world, SHOT_SECONDS.scan, (w) => {
      const pulse = w.scanner.scan.pulse;
      return pulse !== null && pulse.radius > 300;
    });
    return { screen: SCREEN_PLAY, best: { charted: 0, score: 0 } };
  }
  if (name === 'survey') {
    playForward(world, SHOT_SECONDS.survey, (w) => w.state.surveying !== null && w.state.surveyProgress > 0.45);
    return { screen: SCREEN_PLAY, best: { charted: 0, score: 0 } };
  }
  if (name === 'end') {
    playForward(world, SHOT_SECONDS.end);
    return {
      screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY,
      best: { charted: world.state.charted, score: world.state.score },
    };
  }
  // Cover (and any unknown name): a lively mid-game frame, caught with a scan
  // pulse visibly answering and the log already telling a story.
  playForward(world, SHOT_SECONDS.cover, (w) => {
    const pulse = w.scanner.scan.pulse;
    return w.state.charted >= 2 && pulse !== null && pulse.radius > 200;
  });
  return { screen: SCREEN_PLAY, best: { charted: 0, score: 0 } };
}
