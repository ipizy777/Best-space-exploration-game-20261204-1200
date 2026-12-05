// The survey skiff SS Lumen: position, velocity, thrust and drift. No drawing
// and no rules here — just the flight model: thrust accelerates, drag bleeds
// speed, the field's edges bounce the ship softly back in.
import { FIELD, SHIP } from './config.js';

export function createShip(startX, startY) {
  const ship = {
    x: startX,
    y: startY,
    vx: 0,
    vy: 0,
    /** Heading in radians, for the silhouette: follows the last thrust, or the drift. */
    heading: -Math.PI / 2,
    fuel: SHIP.fuelMax,
    hull: SHIP.hullMax,
    /** Seconds of impact protection left after a rock hit. */
    invulnerable: 0,
    /** Whether the thruster fired this step (the renderer draws the flame). */
    thrusting: false,
    /** Seconds until a stranded ship is declared lost. */
    stranded: 0,
  };

  function speed() {
    return Math.hypot(ship.vx, ship.vy);
  }

  /**
   * One fixed step. `thrust` is a unit vector (or zero); `dt` the step length.
   * Returns the fuel burned this step, so the world can bill it.
   */
  function step(dt, thrust) {
    const firing = (thrust.x !== 0 || thrust.y !== 0) && ship.fuel > 0;
    ship.thrusting = firing;
    if (firing) {
      ship.vx += thrust.x * SHIP.accel * dt;
      ship.vy += thrust.y * SHIP.accel * dt;
      ship.heading = Math.atan2(thrust.y, thrust.x);
      ship.fuel = Math.max(0, ship.fuel - SHIP.burnRate * dt);
    } else if (speed() > 1) {
      // No thrust: drift on, heading follows the drift.
      ship.heading = Math.atan2(ship.vy, ship.vx);
    }
    // Drag, then the speed cap.
    const drag = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const current = speed();
    if (current > SHIP.maxSpeed) {
      ship.vx = (ship.vx / current) * SHIP.maxSpeed;
      ship.vy = (ship.vy / current) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // The field's edges: a soft bounce, never a trap.
    if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > FIELD.width - SHIP.radius) { ship.x = FIELD.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > FIELD.height - SHIP.radius) { ship.y = FIELD.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.5; }
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);
    return firing;
  }

  function refuel(dt) {
    ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + SHIP.refuelRate * dt);
  }

  function damage(amount) {
    if (ship.invulnerable > 0) return false;
    ship.hull = Math.max(0, ship.hull - amount);
    ship.invulnerable = 1.0;
    return true;
  }

  function reset() {
    ship.x = startX;
    ship.y = startY;
    ship.vx = 0;
    ship.vy = 0;
    ship.heading = -Math.PI / 2;
    ship.fuel = SHIP.fuelMax;
    ship.hull = SHIP.hullMax;
    ship.invulnerable = 0;
    ship.thrusting = false;
    ship.stranded = 0;
  }

  return { ship, speed, step, refuel, damage, reset };
}
