// The game's rules and state, with no drawing and no browser in it: the skiff,
// the seven sites, the drifting rocks and pickups, the mission clock, the survey
// channel, collisions and the win/lose conditions. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react — sounds,
// banners, announcements — without the world knowing about screens.
import {
  FIELD, MISSION_SECONDS, POD, ROCK, SCORE, SHARD, SHIP, SITES, SURVEY, SCAN,
} from './config.js';
import { createShip } from './ship.js';
import { createScanner } from './scan.js';
import { createDiscoveryLog } from './log.js';

export const EVENT_SCAN = 1;
export const EVENT_REVEAL = 2;
export const EVENT_CHART = 4;
export const EVENT_HIT = 8;
export const EVENT_PICKUP = 16;
export const EVENT_WIN = 32;
export const EVENT_LOSE = 64;

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function createWorld(random) {
  const home = SITES[0];
  const shipApi = createShip(home.x + home.radius + 40, home.y);
  const scanner = createScanner();
  const log = createDiscoveryLog();

  // The sites, each with its own chart state. Port Vela is charted from the start:
  // home is known, the Reach beyond it is not.
  const sites = SITES.map((site) => ({
    ...site,
    revealed: site.id === 'port-vela',
    charted: site.id === 'port-vela',
    survey: 0,
  }));

  // Drifting rocks: most crowd the Kestrel Belt, a few wander the open Reach.
  const rocks = [];
  const belt = SITES[3];
  for (let i = 0; i < ROCK.count; i += 1) {
    const inBelt = i < 8;
    const cx = inBelt ? belt.x + (random() - 0.5) * 260 : random() * FIELD.width;
    const cy = inBelt ? belt.y + (random() - 0.5) * 220 : random() * FIELD.height;
    const angle = random() * Math.PI * 2;
    rocks.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * random() * ROCK.maxSpeed,
      vy: Math.sin(angle) * random() * ROCK.maxSpeed,
      radius: ROCK.minRadius + random() * (ROCK.maxRadius - ROCK.minRadius),
      spin: (random() - 0.5) * 1.2,
      rotation: random() * Math.PI * 2,
      seed: random(),
    });
  }

  // Pickups: fuel pods near the belt and the far edge, ore shards scattered wide.
  const pickups = [];
  for (let i = 0; i < POD.count; i += 1) {
    pickups.push({
      kind: 'fuel', active: true,
      x: 560 + random() * 440, y: 90 + random() * 540,
      bob: random() * Math.PI * 2,
    });
  }
  for (let i = 0; i < SHARD.count; i += 1) {
    pickups.push({
      kind: 'ore', active: true,
      x: 240 + random() * 760, y: 90 + random() * 540,
      bob: random() * Math.PI * 2,
    });
  }

  // Juice the renderer reads: exhaust particles, impact sparks, trauma shake,
  // and the discovery banner text with its remaining seconds.
  const particles = [];
  const state = {
    ship: shipApi.ship,
    sites,
    rocks,
    pickups,
    particles,
    score: 0,
    charted: 1,
    clock: MISSION_SECONDS,
    elapsed: 0,
    over: false,
    won: false,
    overReason: '',
    banner: '',
    bannerTime: 0,
    trauma: 0,
    docked: false,
    /** The site currently being surveyed, or null. */
    surveying: null,
    surveyProgress: 0,
  };

  function addParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const v = (0.3 + random() * 0.7) * speed;
      particles.push({
        x, y,
        vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
        life: 0.5 + random() * 0.5, max: 1,
        size: 1.5 + random() * 2.5, color,
      });
    }
    if (particles.length > 240) particles.splice(0, particles.length - 240);
  }

  function stepParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }
  }

  function reset() {
    shipApi.reset();
    scanner.reset();
    log.reset();
    for (const site of sites) {
      site.revealed = site.id === 'port-vela';
      site.charted = site.id === 'port-vela';
      site.survey = 0;
    }
    for (const pickup of pickups) pickup.active = true;
    particles.length = 0;
    state.score = 0;
    state.charted = 1;
    state.clock = MISSION_SECONDS;
    state.elapsed = 0;
    state.over = false;
    state.won = false;
    state.overReason = '';
    state.banner = '';
    state.bannerTime = 0;
    state.trauma = 0;
    state.docked = false;
    state.surveying = null;
    state.surveyProgress = 0;
    log.add('note', 'SS Lumen departs Port Vela. Chart all 7 sites before the window closes.', 0);
  }

  /**
   * One fixed step. `input` carries the thrust vector, whether a scan was asked
   * for and whether the survey key is held. Returns the events of this step.
   */
  function step(dt, input) {
    let events = 0;
    if (state.over) return events;
    state.elapsed += dt;
    state.clock -= dt;
    if (state.bannerTime > 0) state.bannerTime = Math.max(0, state.bannerTime - dt);
    if (state.trauma > 0) state.trauma = Math.max(0, state.trauma - dt * 1.4);

    const ship = shipApi.ship;
    const wasThrusting = shipApi.step(dt, input.thrust);
    if (wasThrusting && random() < 0.6) {
      // Exhaust: a couple of sparks behind the engine, drifting with the ship.
      const back = ship.heading + Math.PI;
      addParticles(
        ship.x + Math.cos(back) * 16, ship.y + Math.sin(back) * 16,
        '#ffb347', 1, 40,
      );
    }

    // Docked at Port Vela: the tank fills, fast, and the ship rests.
    const port = sites[0];
    const portDistance = distance(ship, port);
    state.docked = portDistance < port.radius + 26;
    if (state.docked) shipApi.refuel(dt);

    // Scan: a pulse out, a cost in fuel, and the revealed sites logged.
    if (input.scan && scanner.ready() && ship.fuel >= SCAN.fuelCost) {
      ship.fuel -= SCAN.fuelCost;
      scanner.fire(ship.x, ship.y);
      events |= EVENT_SCAN;
    }
    const revealed = scanner.step(dt, sites);
    for (const site of revealed) {
      log.add('scan', `Signal resolved: ${site.name} — ${site.kind}.`, state.elapsed);
      events |= EVENT_REVEAL;
    }

    // Survey: hold E (or the pointer) near a revealed site, slow enough, and
    // the channel fills; drifting out of range or too fast pauses it.
    let surveying = null;
    if (input.survey) {
      let bestSite = null;
      let bestDistance = Infinity;
      for (const site of sites) {
        if (!site.revealed || site.charted) continue;
        const d = distance(ship, site) - site.radius;
        if (d < SURVEY.radius && d < bestDistance) {
          bestDistance = d;
          bestSite = site;
        }
      }
      if (bestSite !== null && shipApi.speed() <= SURVEY.maxSpeed) surveying = bestSite;
    }
    if (surveying !== null) {
      surveying.survey += dt / SURVEY.seconds;
      state.surveying = surveying;
      state.surveyProgress = surveying.survey;
      if (surveying.survey >= 1) {
        surveying.charted = true;
        surveying.survey = 0;
        state.charted += 1;
        state.score += SCORE.chart;
        log.bank(surveying.yield);
        state.score += surveying.yield.ore + surveying.yield.data * 2 + surveying.yield.relic * SCORE.relic;
        state.clock += SURVEY.timeBonus;
        const gains = [];
        if (surveying.yield.ore) gains.push(`+${surveying.yield.ore} ORE`);
        if (surveying.yield.data) gains.push(`+${surveying.yield.data} DATA`);
        if (surveying.yield.relic) gains.push('+1 RELIC');
        state.banner = `DISCOVERY — ${surveying.name} charted${gains.length ? ` · ${gains.join(' · ')}` : ''}`;
        state.bannerTime = 3.2;
        log.add('chart', `${surveying.name} charted. ${surveying.blurb}`, state.elapsed);
        state.surveying = null;
        state.surveyProgress = 0;
        events |= EVENT_CHART;
        if (state.charted >= SITES.length) {
          state.score += Math.round(state.clock) * SCORE.timePerSecond + Math.round(ship.fuel) * SCORE.fuelPerUnit;
          state.won = true;
          state.over = true;
          state.overReason = 'All 7 sites charted — the Veyl Reach is mapped.';
          events |= EVENT_WIN;
        }
      }
    } else {
      state.surveying = null;
      state.surveyProgress = 0;
    }

    // Rocks drift; a hit costs hull, throws sparks and shakes the view.
    for (const rock of rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rotation += rock.spin * dt;
      if (rock.x < -40) rock.x = FIELD.width + 40;
      if (rock.x > FIELD.width + 40) rock.x = -40;
      if (rock.y < -40) rock.y = FIELD.height + 40;
      if (rock.y > FIELD.height + 40) rock.y = -40;
      const d = distance(ship, rock);
      if (d < rock.radius + SHIP.radius - 2 && ship.invulnerable === 0) {
        if (shipApi.damage(ROCK.damage)) {
          addParticles(ship.x, ship.y, '#ff6b5e', 22, 180);
          state.trauma = Math.min(1, state.trauma + 0.7);
          // Bounce off the rock, hard.
          const nx = (ship.x - rock.x) / (d || 1);
          const ny = (ship.y - rock.y) / (d || 1);
          ship.vx = nx * 220;
          ship.vy = ny * 220;
          events |= EVENT_HIT;
          if (ship.hull <= 0) {
            state.over = true;
            state.won = false;
            state.overReason = 'Hull breached in the rocks — SS Lumen is lost.';
            events |= EVENT_LOSE;
          }
        }
      }
    }

    // Pickups: fly through one to take it.
    for (const pickup of pickups) {
      if (!pickup.active) continue;
      pickup.bob += dt * 2;
      if (distance(ship, pickup) < SHIP.radius + 16) {
        pickup.active = false;
        if (pickup.kind === 'fuel') {
          ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + POD.fuel);
          log.add('collect', `Fuel pod recovered: +${POD.fuel} fuel.`, state.elapsed);
        } else {
          log.resources.ore += SHARD.ore;
          state.score += SHARD.ore;
          log.add('collect', `Ore shard recovered: +${SHARD.ore} ore.`, state.elapsed);
        }
        addParticles(pickup.x, pickup.y, '#58d68d', 10, 90);
        events |= EVENT_PICKUP;
      }
    }

    stepParticles(dt);

    // Out of fuel and adrift: a few seconds to drift home, then the run ends.
    if (ship.fuel <= 0 && !state.docked && shipApi.speed() < 12) {
      ship.stranded += dt;
      if (ship.stranded > 4) {
        state.over = true;
        state.won = false;
        state.overReason = 'Out of fuel, adrift in the Reach — the skiff never came home.';
        events |= EVENT_LOSE;
      }
    } else {
      ship.stranded = 0;
    }

    // The window closes: whatever is charted is the run.
    if (state.clock <= 0 && !state.over) {
      state.clock = 0;
      state.over = true;
      state.won = false;
      state.overReason = `Window closed — ${state.charted} of 7 sites charted.`;
      events |= EVENT_LOSE;
    }

    return events;
  }

  reset();
  return { state, sites, rocks, pickups, scanner, log, shipApi, reset, step };
}
