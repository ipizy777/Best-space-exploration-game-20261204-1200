// VELA CHART — every tuning number, colour and site in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to fit
// the window, so no rule below depends on the screen size. All names, places and
// art in this game are original: the Veyl Reach, Port Vela and the survey skiff
// SS Lumen belong to this game alone.
import { createRandom } from './random.js';

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Mission window, in seconds: chart every site before the window closes. */
export const MISSION_SECONDS = 300;

/** The survey skiff SS Lumen: thrust, drift and fuel. */
export const SHIP = {
  radius: 13,
  accel: 300,
  maxSpeed: 330,
  drag: 0.22,
  fuelMax: 100,
  /** Fuel burned per second at full thrust. */
  burnRate: 2.6,
  /** Docked refuel rate at Port Vela, fuel per second. */
  refuelRate: 34,
  hullMax: 100,
};

/** Scan pulse: range, cooldown and what a scan costs. */
export const SCAN = { range: 470, cooldown: 5, fuelCost: 2 };

/** Survey channel: how close and how slow the ship must be, and how long it takes. */
export const SURVEY = { radius: 78, maxSpeed: 130, seconds: 2.2, timeBonus: 12 };

/** Asteroids: drifting rocks that damage the hull on impact. */
export const ROCK = { count: 12, minRadius: 10, maxRadius: 24, maxSpeed: 26, damage: 20 };

/** Drifting supply pods and ore shards the ship flies through to collect. */
export const POD = { fuel: 16, count: 5 };
export const SHARD = { ore: 5, count: 6 };

/** Points: each charted site, each resource unit, and the win bonuses. */
export const SCORE = { chart: 100, relic: 150, timePerSecond: 2, fuelPerUnit: 1 };

/**
 * The seven sites of the Veyl Reach. `yield` is what charting the site banks:
 * ore, data or a relic. `blurb` is the line the discovery log records.
 */
export const SITES = [
  {
    id: 'port-vela', name: 'Port Vela', kind: 'station', x: 132, y: 360, radius: 34,
    color: '#e8d27a', yield: { ore: 0, data: 0, relic: 0 },
    blurb: 'Home port. Dock here to refuel — the Reach is charted from this berth.',
  },
  {
    id: 'emberis', name: 'Emberis', kind: 'planet', x: 430, y: 172, radius: 42,
    color: '#e2603a', yield: { ore: 25, data: 0, relic: 0 },
    blurb: 'Molten world, rivers of glass. Ore survey: rich veins under the crust.',
  },
  {
    id: 'thale', name: 'Thale', kind: 'planet', x: 516, y: 548, radius: 46,
    color: '#3fa7d6', yield: { ore: 0, data: 30, relic: 0 },
    blurb: 'Ocean world, one endless sea. Data survey: migration songs in the deep.',
  },
  {
    id: 'kestrel-belt', name: "Kestrel Belt", kind: 'belt', x: 762, y: 300, radius: 58,
    color: '#9aa7b8', yield: { ore: 20, data: 0, relic: 0 },
    blurb: 'Asteroid belt, old collision field. Ore survey: nickel-iron in plenty.',
  },
  {
    id: 'aurel', name: 'Aurel', kind: 'planet', x: 930, y: 140, radius: 54,
    color: '#d9a441', yield: { ore: 0, data: 25, relic: 0 },
    blurb: 'Ringed giant, bands of gold cloud. Data survey: storms that sing in radio.',
  },
  {
    id: 'mire', name: 'Mire', kind: 'derelict', x: 960, y: 540, radius: 30,
    color: '#8f7fd6', yield: { ore: 0, data: 0, relic: 1 },
    blurb: 'Derelict station, cold and quiet. Relic recovered: a star chart, older than Port Vela.',
  },
  {
    id: 'halcyon', name: 'Halcyon', kind: 'planet', x: 990, y: 330, radius: 40,
    color: '#bfe3ea', yield: { ore: 0, data: 35, relic: 0 },
    blurb: 'Ice world at the far edge. Data survey: a signal under the ice, still warm.',
  },
];

/** Starfield and nebula dressing, drawn from the seed so every visit matches. */
export function buildSky(seed) {
  const random = createRandom(seed);
  const stars = [];
  for (let i = 0; i < 210; i += 1) {
    stars.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      r: 0.5 + random() * 1.4,
      twinkle: 0.4 + random() * 2.4,
      phase: random() * Math.PI * 2,
    });
  }
  const nebulae = [];
  const nebulaColors = ['#1d2f57', '#3a2350', '#173a34'];
  for (let i = 0; i < 5; i += 1) {
    nebulae.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      r: 150 + random() * 180,
      color: nebulaColors[i % nebulaColors.length],
    });
  }
  return { stars, nebulae };
}

export const PALETTE = {
  backdrop: '#070a14',
  panel: 'rgba(10, 16, 30, 0.82)',
  panelEdge: '#2c3a55',
  text: '#e8eef7',
  muted: '#93a1b8',
  gold: '#f2c94c',
  fuel: '#58d68d',
  hull: '#e2603a',
  scan: '#6fd3ff',
  banner: '#ffd76a',
  danger: '#ff6b5e',
  trail: '#ffb347',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best chart (sites charted, then score) is kept between visits. */
export const BEST_KEY = 'vela-chart.best';
