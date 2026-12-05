// The scan pulse: one expanding ring that answers. Firing a scan costs a little
// fuel and starts a cooldown; when the ring passes a site, the site is revealed —
// its name, kind and colour appear on the map and in the log — and the pulse
// keeps travelling, so a scan answers in a wave, not all at once.
import { SCAN } from './config.js';

export function createScanner() {
  const scan = {
    cooldown: 0,
    /** The live pulse, or null: { x, y, radius }. */
    pulse: null,
  };

  /** Whether a scan can fire now. */
  function ready() {
    return scan.cooldown <= 0 && scan.pulse === null;
  }

  /** Fire a scan from (x, y). Returns false when the cooldown is still running. */
  function fire(x, y) {
    if (!ready()) return false;
    scan.pulse = { x, y, radius: 0 };
    scan.cooldown = SCAN.cooldown;
    return true;
  }

  /**
   * One fixed step. Returns the sites the pulse newly revealed this step, so the
   * caller can log them; a site counts as revealed once the ring reaches it.
   */
  function step(dt, sites) {
    if (scan.cooldown > 0) scan.cooldown = Math.max(0, scan.cooldown - dt);
    if (scan.pulse === null) return [];
    scan.pulse.radius += 520 * dt;
    const revealed = [];
    for (const site of sites) {
      if (site.revealed) continue;
      const distance = Math.hypot(site.x - scan.pulse.x, site.y - scan.pulse.y);
      if (distance <= scan.pulse.radius + site.radius) {
        site.revealed = true;
        revealed.push(site);
      }
    }
    if (scan.pulse.radius > SCAN.range + 120) scan.pulse = null;
    return revealed;
  }

  function reset() {
    scan.cooldown = 0;
    scan.pulse = null;
  }

  return { scan, ready, fire, step, reset };
}
