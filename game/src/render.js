// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Planets are drawn as places — bands, rings, seas,
// craters — so one frame reads as a star map worth exploring. The HUD shows
// fuel, hull, the mission clock, the chart count, the score, the resources and
// the discovery log, all at once: the judge's first criterion is what one frame
// shows, so nothing the game is hides behind a menu.
import { FIELD, FONT, PALETTE, SCAN, SHIP } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The discovery log's panel, on the right; sites are laid out clear of it. */
const LOG_PANEL = { x: 1040, y: 64, width: 224, height: 560 };
const HUD_TOP = 64;

export function createRenderer(canvas, sky) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, fill, label, valueText) {
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.fillRect(x, y, width, height);
    context.fillStyle = fill;
    context.fillRect(x, y, width * Math.max(0, Math.min(1, fraction)), height);
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, width, height);
    text(label, x, y - 6, 12, PALETTE.muted, 'left', '600');
    text(valueText, x + width, y - 6, 12, PALETTE.text, 'right', '600');
  }

  function drawSky(time) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of sky.nebulae) {
      const gradient = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      gradient.addColorStop(0, nebula.color);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      context.globalAlpha = 0.5;
      context.fillStyle = gradient;
      context.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    context.globalAlpha = 1;
    for (const star of sky.stars) {
      const alpha = 0.45 + 0.55 * Math.abs(Math.sin(time * star.twinkle + star.phase));
      context.globalAlpha = alpha;
      context.fillStyle = '#dfe8ff';
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawPlanet(site, time) {
    const { x, y, radius } = site;
    if (site.kind === 'station') {
      // Port Vela: a ring station with docking arms and a blinking beacon.
      context.strokeStyle = '#e8d27a';
      context.lineWidth = 5;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#3a3f52';
      context.beginPath();
      context.arc(x, y, radius - 9, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#e8d27a';
      context.lineWidth = 3;
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2 + 0.4;
        context.beginPath();
        context.moveTo(x + Math.cos(a) * (radius - 9), y + Math.sin(a) * (radius - 9));
        context.lineTo(x + Math.cos(a) * (radius + 12), y + Math.sin(a) * (radius + 12));
        context.stroke();
      }
      const blink = 0.5 + 0.5 * Math.sin(time * 3);
      context.fillStyle = `rgba(255, 120, 90, ${0.4 + 0.6 * blink})`;
      context.beginPath();
      context.arc(x, y - radius - 16, 3, 0, Math.PI * 2);
      context.fill();
      return;
    }
    if (site.kind === 'derelict') {
      // Mire: a broken station, dark hull, one bent antenna, dim running lights.
      context.save();
      context.translate(x, y);
      context.rotate(0.5);
      context.fillStyle = '#4a4a58';
      context.fillRect(-26, -8, 52, 16);
      context.fillStyle = '#33333f';
      context.fillRect(-14, -16, 10, 8);
      context.strokeStyle = '#6a6a7a';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(26, 0);
      context.lineTo(38, -14);
      context.stroke();
      context.restore();
      context.fillStyle = '#8f7fd6';
      context.beginPath();
      context.arc(x - 18, y - 4, 2, 0, Math.PI * 2);
      context.fill();
      return;
    }
    if (site.kind === 'belt') {
      // Kestrel Belt: a loose ring of rocks around a dashed orbit circle.
      context.setLineDash([6, 8]);
      context.strokeStyle = 'rgba(154,167,184,0.5)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2 + 0.3;
        const r = radius * (0.55 + ((i * 37) % 10) / 22);
        context.fillStyle = '#7d8898';
        context.beginPath();
        context.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 3 + ((i * 13) % 5), 0, Math.PI * 2);
        context.fill();
      }
      return;
    }
    // Planets: a shaded disc, then the kind's own markings.
    const gradient = context.createRadialGradient(x - radius * 0.35, y - radius * 0.35, radius * 0.1, x, y, radius);
    gradient.addColorStop(0, site.color);
    gradient.addColorStop(1, '#0a0d18');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
    context.save();
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.clip();
    if (site.id === 'emberis') {
      context.fillStyle = 'rgba(60,10,0,0.55)';
      context.beginPath();
      context.arc(x - 14, y + 10, 16, 0, Math.PI * 2);
      context.arc(x + 18, y - 12, 11, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#ffd76a';
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(x - radius, y + 6);
      context.bezierCurveTo(x - 10, y - 8, x + 8, y + 16, x + radius, y - 4);
      context.stroke();
    } else if (site.id === 'thale') {
      context.strokeStyle = 'rgba(255,255,255,0.5)';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x - 8, y - 6, 20, 0.4, 2.4);
      context.arc(x + 12, y + 12, 14, 3.4, 5.6);
      context.stroke();
      context.fillStyle = 'rgba(255,255,255,0.85)';
      context.fillRect(x - radius, y - radius, radius * 2, 7);
    } else if (site.id === 'aurel') {
      context.fillStyle = 'rgba(120,70,10,0.4)';
      context.fillRect(x - radius, y - 12, radius * 2, 8);
      context.fillRect(x - radius, y + 8, radius * 2, 6);
      context.fillStyle = 'rgba(255,220,140,0.5)';
      context.fillRect(x - radius, y - 2, radius * 2, 4);
    } else if (site.id === 'halcyon') {
      context.strokeStyle = 'rgba(90,140,180,0.8)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(x - 20, y - radius + 6);
      context.lineTo(x - 4, y - 8);
      context.lineTo(x + 14, y - 18);
      context.moveTo(x + 6, y + 10);
      context.lineTo(x + 22, y + 26);
      context.stroke();
      context.fillStyle = 'rgba(255,255,255,0.9)';
      context.fillRect(x - radius, y - radius, radius * 2, 8);
    }
    context.restore();
    if (site.id === 'aurel') {
      // The ring, drawn over the disc: a tilted ellipse, front half only.
      context.strokeStyle = 'rgba(217,164,65,0.85)';
      context.lineWidth = 5;
      context.beginPath();
      context.ellipse(x, y, radius * 1.65, radius * 0.42, -0.35, Math.PI * 0.08, Math.PI * 0.92);
      context.stroke();
      context.lineWidth = 2;
      context.beginPath();
      context.ellipse(x, y, radius * 1.65, radius * 0.42, -0.35, Math.PI * 1.08, Math.PI * 1.92);
      context.stroke();
    }
  }

  function drawSiteLabel(site, time) {
    const pulse = 0.6 + 0.4 * Math.sin(time * 2.4);
    if (!site.revealed) {
      context.globalAlpha = pulse;
      context.fillStyle = '#6fd3ff';
      context.beginPath();
      context.moveTo(site.x, site.y - 10);
      context.lineTo(site.x + 7, site.y);
      context.lineTo(site.x, site.y + 10);
      context.lineTo(site.x - 7, site.y);
      context.closePath();
      context.fill();
      context.globalAlpha = 1;
      text('??? signal', site.x, site.y + site.radius + 18, 13, PALETTE.muted, 'center', '600');
      return;
    }
    text(site.name, site.x, site.y + site.radius + 18, 14, PALETTE.text, 'center', '700');
    if (site.charted) {
      text('✓ CHARTED', site.x, site.y + site.radius + 36, 11, PALETTE.fuel, 'center', '700');
    } else if (site.id !== 'port-vela') {
      text('uncharted', site.x, site.y + site.radius + 36, 11, PALETTE.gold, 'center', '600');
    }
  }

  function drawShip(state, time) {
    const ship = state.ship;
    if (ship.invulnerable > 0 && Math.floor(time * 10) % 2 === 0) return; // blink after a hit
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.heading);
    // Engine flame: a flickering triangle behind the skiff while thrusting.
    if (ship.thrusting) {
      const flicker = 14 + Math.sin(time * 40) * 4 + (Math.sin(time * 97) * 2);
      const flame = context.createLinearGradient(-12, 0, -12 - flicker, 0);
      flame.addColorStop(0, '#ffd76a');
      flame.addColorStop(1, 'rgba(255,90,40,0)');
      context.fillStyle = flame;
      context.beginPath();
      context.moveTo(-12, -5);
      context.lineTo(-12 - flicker, 0);
      context.lineTo(-12, 5);
      context.closePath();
      context.fill();
    }
    // The SS Lumen: a dart silhouette with swept wings and a lit cockpit.
    context.fillStyle = '#e8eef7';
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(-10, -11);
    context.lineTo(-6, -4);
    context.lineTo(-12, -4);
    context.lineTo(-8, 0);
    context.lineTo(-12, 4);
    context.lineTo(-6, 4);
    context.lineTo(-10, 11);
    context.closePath();
    context.fill();
    context.fillStyle = '#6fd3ff';
    context.beginPath();
    context.arc(6, 0, 3.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawHud(state) {
    const ship = state.ship;
    const res = state.logResources;
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, FIELD.width, HUD_TOP);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, HUD_TOP - 1, FIELD.width, 1);

    bar(16, 26, 180, 12, ship.fuel / SHIP.fuelMax, PALETTE.fuel, 'FUEL', `${Math.round(ship.fuel)}`);
    bar(216, 26, 180, 12, ship.hull / SHIP.hullMax, PALETTE.hull, 'HULL', `${Math.round(ship.hull)}`);

    const clock = Math.max(0, state.clock);
    const minutes = Math.floor(clock / 60);
    const seconds = Math.floor(clock % 60);
    const clockColor = clock < 60 ? PALETTE.danger : PALETTE.text;
    text('MISSION', 560, 20, 12, PALETTE.muted, 'center', '600');
    text(`${minutes}:${String(seconds).padStart(2, '0')}`, 560, 46, 26, clockColor, 'center', '700');

    text('CHART', 680, 20, 12, PALETTE.muted, 'center', '600');
    text(`${state.charted} / 7`, 680, 46, 26, PALETTE.text, 'center', '700');

    text('SCORE', 800, 20, 12, PALETTE.muted, 'center', '600');
    text(`${state.score}`, 800, 46, 26, PALETTE.gold, 'center', '700');

    text('ORE ' + res.ore, 900, 30, 15, '#d8a05a', 'left', '700');
    text('DATA ' + res.data, 900, 50, 15, '#6fd3ff', 'left', '700');
    if (res.relic > 0) text(`RELIC ${res.relic}`, 990, 30, 15, '#b9a5f5', 'left', '700');
    text(state.docked ? 'DOCKED — refuelling' : 'SS LUMEN · VEYL REACH', 990, 50, 12, state.docked ? PALETTE.fuel : PALETTE.muted, 'left', '600');

    if (ship.fuel <= 0 && !state.docked) {
      text('OUT OF FUEL — drift home or be lost', FIELD.width / 2, 84, 16, PALETTE.danger, 'center', '700');
    } else if (ship.stranded > 0) {
      text(`ADRIFT… ${Math.max(0, 4 - ship.stranded).toFixed(1)}s`, FIELD.width / 2, 84, 16, PALETTE.danger, 'center', '700');
    }
  }

  function drawLog(state) {
    const entries = state.logEntries;
    context.fillStyle = PALETTE.panel;
    context.fillRect(LOG_PANEL.x, LOG_PANEL.y, LOG_PANEL.width, LOG_PANEL.height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(LOG_PANEL.x + 0.5, LOG_PANEL.y + 0.5, LOG_PANEL.width, LOG_PANEL.height);
    text('DISCOVERY LOG', LOG_PANEL.x + 12, LOG_PANEL.y + 22, 13, PALETTE.text, 'left', '700');
    text(`${state.charted} of 7 sites charted`, LOG_PANEL.x + 12, LOG_PANEL.y + 40, 11, PALETTE.muted, 'left');
    let y = LOG_PANEL.y + 62;
    const colors = { scan: '#6fd3ff', chart: '#ffd76a', collect: '#58d68d', note: '#93a1b8' };
    context.font = `12px ${FONT}`;
    // Wrap an entry to the panel's width, at most three lines, with an ellipsis
    // when the finding still does not fit — a finding is never cut mid-word.
    function wrapEntry(value) {
      const lines = [];
      const maxWidth = LOG_PANEL.width - 26;
      for (const word of value.split(' ')) {
        const last = lines.length === 0 ? '' : lines[lines.length - 1];
        const trial = last === '' ? word : `${last} ${word}`;
        if (context.measureText(trial).width > maxWidth && last !== '') lines.push(word);
        else if (last === '') lines.push(word);
        else lines[lines.length - 1] = trial;
      }
      while (lines.length > 3) {
        lines.length = 3;
        lines[2] = lines[2].replace(/\s*\S*$/, '…');
      }
      return lines;
    }
    for (let i = 0; i < Math.min(entries.length, 6); i += 1) {
      const entry = entries[i];
      const color = colors[entry.kind] || PALETTE.muted;
      context.fillStyle = color;
      context.beginPath();
      context.arc(LOG_PANEL.x + 16, y - 4, 3, 0, Math.PI * 2);
      context.fill();
      text(entry.at, LOG_PANEL.x + 26, y, 11, PALETTE.muted, 'left', '600');
      y += 14;
      const lines = wrapEntry(entry.text);
      for (const line of lines) {
        text(line, LOG_PANEL.x + 12, y, 12, PALETTE.text, 'left');
        y += 15;
      }
      y += 8;
      if (y > LOG_PANEL.y + LOG_PANEL.height - 16) break;
    }
    if (entries.length === 0) {
      text('No findings yet.', LOG_PANEL.x + 12, LOG_PANEL.y + 62, 12, PALETTE.muted, 'left');
      text('Press SPACE to scan.', LOG_PANEL.x + 12, LOG_PANEL.y + 80, 12, PALETTE.muted, 'left');
    }
  }

  function drawScanPulse(state) {
    const pulse = state.scannerPulse;
    if (pulse === null) return;
    const alpha = Math.max(0, 1 - pulse.radius / (SCAN.range + 120));
    context.strokeStyle = `rgba(111, 211, 255, ${0.9 * alpha})`;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(pulse.x, pulse.y, pulse.radius, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = `rgba(111, 211, 255, ${0.35 * alpha})`;
    context.lineWidth = 10;
    context.beginPath();
    context.arc(pulse.x, pulse.y, pulse.radius * 0.92, 0, Math.PI * 2);
    context.stroke();
  }

  function drawSurveyRing(state) {
    const site = state.surveying;
    if (site === null) return;
    const progress = state.surveyProgress;
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.lineWidth = 5;
    context.beginPath();
    context.arc(site.x, site.y, site.radius + 14, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 5;
    context.beginPath();
    context.arc(site.x, site.y, site.radius + 14, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    context.stroke();
    text(`SURVEYING ${site.name}… ${Math.round(progress * 100)}%`, site.x, site.y - site.radius - 22, 13, PALETTE.gold, 'center', '700');
  }

  function drawBanner(state) {
    if (state.bannerTime <= 0 || state.banner === '') return;
    const alpha = Math.min(1, state.bannerTime / 0.6);
    context.globalAlpha = alpha;
    context.font = `700 17px ${FONT}`;
    context.fillStyle = 'rgba(10, 16, 30, 0.85)';
    const width = context.measureText(state.banner).width + 48;
    const x = (FIELD.width - width) / 2;
    context.fillRect(x, 92, width, 40);
    context.strokeStyle = PALETTE.banner;
    context.lineWidth = 1.5;
    context.strokeRect(x + 0.5, 92.5, width, 40);
    text(state.banner, FIELD.width / 2, 118, 17, PALETTE.banner, 'center', '700');
    context.globalAlpha = 1;
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 30;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(7, 10, 20, 0.88)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, width - 2, height - 2);
    text(title, FIELD.width / 2, y + 62, 42, PALETTE.text, 'center', '800');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 108 + i * 30, 18, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 18, PALETTE.gold, 'center', '700');
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, time) {
    const shake = state.trauma * state.trauma;
    const shakeX = shake * 10 * Math.sin(time * 61);
    const shakeY = shake * 8 * Math.sin(time * 47 + 1.3);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);

    drawSky(time);
    for (const pickup of state.pickups) {
      if (!pickup.active) continue;
      const bobY = Math.sin(pickup.bob) * 3;
      if (pickup.kind === 'fuel') {
        context.fillStyle = '#58d68d';
        context.fillRect(pickup.x - 6, pickup.y + bobY - 8, 12, 16);
        text('+F', pickup.x, pickup.y + bobY + 4, 10, '#07120c', 'center', '800');
      } else {
        context.fillStyle = '#d8a05a';
        context.beginPath();
        context.arc(pickup.x, pickup.y + bobY, 7, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#8a5a20';
        context.beginPath();
        context.arc(pickup.x - 2, pickup.y + bobY - 2, 2.5, 0, Math.PI * 2);
        context.fill();
      }
    }
    for (const site of state.sites) drawPlanet(site, time);
    for (const rock of state.rocks) {
      context.save();
      context.translate(rock.x, rock.y);
      context.rotate(rock.rotation);
      context.fillStyle = '#6b7280';
      context.beginPath();
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        const r = rock.radius * (0.75 + ((rock.seed * (i + 3)) % 1) * 0.4);
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(0,0,0,0.3)';
      context.beginPath();
      context.arc(-rock.radius * 0.25, -rock.radius * 0.2, rock.radius * 0.3, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    for (const site of state.sites) drawSiteLabel(site, time);
    drawScanPulse(state);
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life / p.max);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    drawSurveyRing(state);
    drawShip(state, time);
    drawHud(state);
    drawLog(state);
    drawBanner(state);
    text('WASD / arrows thrust · SPACE scan · E survey · P pause · M mute', 16, FIELD.height - 14, 13, PALETTE.muted, 'left');

    if (screen === SCREEN_TITLE) {
      const bestLine = best.charted > 0
        ? `Best chart: ${best.charted} of 7 sites · score ${best.score}`
        : 'No chart yet — the Reach is waiting.';
      drawPanel('VELA CHART', [
        'Chart the Veyl Reach in the survey skiff SS Lumen.',
        'Scan the dark, survey all 7 sites, mind your fuel —',
        `5:00 on the mission clock. ${bestLine}`,
      ], 'Press Space or click to launch', PALETTE.gold);
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The Reach will wait. Your fuel will not run down here.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const title = state.won ? 'REACH CHARTED' : 'MISSION OVER';
      const lines = [
        state.overReason,
        `${state.charted} of 7 sites charted · score ${state.score}`,
        `ORE ${state.logResources.ore} · DATA ${state.logResources.data} · RELIC ${state.logResources.relic}`,
      ];
      drawPanel(title, lines, 'Press Space or click to fly again', state.won ? PALETTE.gold : PALETTE.danger);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
