// Everything the player sees: the circuit, the cars, the speed and the screens.
// The world is drawn in a camera that follows the player's car; the HUD and the
// menus are drawn in a fixed 1280x720 logical frame scaled to the window.
import { CAR, FONT, PALETTE, RACE, TRACK } from './config.js';
import { formatTime, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_PAUSED, PHASE_RACING, PHASE_TITLE, playerPlace, standings } from './race.js';

const VIEW_W = 1280;
const VIEW_H = 720;
const ZOOM = 0.85;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const halfL = CAR.length / 2;
  const halfW = CAR.width / 2;
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
  roundRect(ctx, -halfL + 3, -halfW + 4, CAR.length, CAR.width, 7);
  ctx.fill();
  // Wheels: four dark blocks that stick out, so the silhouette reads as a car.
  ctx.fillStyle = '#14161a';
  for (const wx of [-halfL + 7, halfL - 13]) {
    for (const wy of [-halfW - 2, halfW - 4]) {
      roundRect(ctx, wx, wy, 10, 6, 2);
      ctx.fill();
    }
  }
  // Body.
  ctx.fillStyle = car.driver.colour;
  roundRect(ctx, -halfL, -halfW, CAR.length, CAR.width, 7);
  ctx.fill();
  ctx.fillStyle = car.driver.dark;
  roundRect(ctx, -halfL, -halfW, 10, CAR.width, 7);
  ctx.fill();
  // Nose stripe and cockpit.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillRect(halfL - 16, -3, 12, 6);
  ctx.fillStyle = '#1d2733';
  roundRect(ctx, -6, -halfW + 5, 16, CAR.width - 10, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(-2, -halfW + 7, 8, CAR.width - 14);
  // Rear wing.
  ctx.fillStyle = car.driver.dark;
  ctx.fillRect(-halfL - 2, -halfW - 1, 5, CAR.width + 2);
  // Roof number, readable from above.
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(car.driver.number, -halfL + 14, 0);
  ctx.restore();
  // Boost flame behind a boosting car.
  if (car.boostLeft > 0) {
    ctx.save();
    ctx.translate(car.x - Math.cos(car.angle) * (halfL + 8), car.y - Math.sin(car.angle) * (halfL + 8));
    ctx.rotate(car.angle);
    ctx.fillStyle = 'rgba(46, 230, 214, 0.85)';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(-16 - Math.random() * 8, 0);
    ctx.lineTo(0, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

export function createRenderer(canvas, track, random) {
  const ctx = canvas.getContext('2d');
  // Grass speckles, fixed at boot so the ground never shimmers between frames.
  const speckles = [];
  for (let i = 0; i < 700; i += 1) {
    speckles.push({
      x: track.bounds.minX - 120 + random() * (track.bounds.maxX - track.bounds.minX + 240),
      y: track.bounds.minY - 120 + random() * (track.bounds.maxY - track.bounds.minY + 240),
      r: 2 + random() * 7,
      light: random() < 0.5,
    });
  }
  // A few sandy run-off patches outside the corners, for a track that looks used.
  const patches = [];
  for (let i = 0; i < 14; i += 1) {
    const at = track.points[Math.floor(random() * track.count)];
    const a = random() * Math.PI * 2;
    const d = TRACK.halfWidth + 40 + random() * 130;
    patches.push({ x: at[0] + Math.cos(a) * d, y: at[1] + Math.sin(a) * d, r: 16 + random() * 30 });
  }
  let buttons = { start: null, restart: null };
  let view = { scale: 1, ox: 0, oy: 0, w: VIEW_W, h: VIEW_H };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
    view = {
      scale: scale * dpr,
      ox: (canvas.width - VIEW_W * scale * dpr) / 2,
      oy: (canvas.height - VIEW_H * scale * dpr) / 2,
      w: rect.width,
      h: rect.height,
      dpr,
    };
  }

  function traceCentreline() {
    ctx.beginPath();
    ctx.moveTo(track.points[0][0], track.points[0][1]);
    for (let i = 1; i < track.count; i += 1) ctx.lineTo(track.points[i][0], track.points[i][1]);
    ctx.closePath();
  }

  function drawKerb(side) {
    for (let i = 0; i < track.count; i += TRACK.kerbEvery) {
      const a = track.points[i];
      const b = track.points[(i + 1) % track.count];
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const nx = -Math.sin(angle) * side;
      const ny = Math.cos(angle) * side;
      const c = track.points[(i + TRACK.kerbEvery) % track.count];
      const d = track.points[(i + TRACK.kerbEvery + 1) % track.count];
      const angle2 = Math.atan2(d[1] - c[1], d[0] - c[0]);
      const nx2 = -Math.sin(angle2) * side;
      const ny2 = Math.cos(angle2) * side;
      ctx.strokeStyle = Math.floor(i / TRACK.kerbEvery) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(a[0] + nx * (TRACK.halfWidth + 2), a[1] + ny * (TRACK.halfWidth + 2));
      ctx.lineTo(c[0] + nx2 * (TRACK.halfWidth + 2), c[1] + ny2 * (TRACK.halfWidth + 2));
      ctx.stroke();
    }
  }

  function drawStartLine() {
    const p = track.points[0];
    const q = track.points[1];
    const angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(angle);
    const cols = 8;
    const rows = 2;
    const cellW = (TRACK.halfWidth * 2) / cols;
    const cellH = 14;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? PALETTE.startWhite : PALETTE.startDark;
        ctx.fillRect(-cellH * (r + 1) + 14, -TRACK.halfWidth + c * cellW, cellH, cellW);
      }
    }
    ctx.restore();
  }

  function drawBoostPads(time) {
    for (const pad of track.pads) {
      const pulse = 0.55 + 0.35 * Math.sin(time * 5 + pad.x);
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.fillStyle = `rgba(46, 230, 214, ${pulse})`;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-14 + i * 14, -18);
        ctx.lineTo(-4 + i * 14, 0);
        ctx.lineTo(-14 + i * 14, 18);
        ctx.lineTo(-20 + i * 14, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawWorld(race, time) {
    const player = race.cars[0];
    const camX = player.x;
    const camY = player.y;
    ctx.save();
    // Logical frame: centre on the player, zoomed out enough to see the corner ahead.
    ctx.translate(VIEW_W / 2, VIEW_H / 2);
    ctx.scale(ZOOM, ZOOM);
    ctx.translate(-camX, -camY);
    // Grass, speckles and sand.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(camX - 1100, camY - 800, 2200, 1600);
    for (const s of speckles) {
      if (Math.abs(s.x - camX) > 1150 || Math.abs(s.y - camY) > 850) continue;
      ctx.fillStyle = s.light ? PALETTE.grassLight : PALETTE.grassDark;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const patch of patches) {
      if (Math.abs(patch.x - camX) > 1150 || Math.abs(patch.y - camY) > 850) continue;
      ctx.fillStyle = 'rgba(201, 176, 120, 0.35)';
      ctx.beginPath();
      ctx.arc(patch.x, patch.y, patch.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Asphalt, then its pale edge lines, then the kerbs.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK.halfWidth * 2 + 8;
    traceCentreline();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK.halfWidth * 2;
    traceCentreline();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(242, 240, 232, 0.5)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 30]);
    traceCentreline();
    ctx.stroke();
    ctx.setLineDash([]);
    drawKerb(-1);
    drawKerb(1);
    drawStartLine();
    drawBoostPads(time);
    // Skid marks, then dust, then the cars (player last, on top).
    for (const skid of race.skids) {
      ctx.save();
      ctx.translate(skid.x, skid.y);
      ctx.rotate(skid.angle);
      ctx.fillStyle = `rgba(20, 20, 24, ${0.5 * skid.life})`;
      ctx.fillRect(-9, -2.5, 18, 5);
      ctx.restore();
    }
    for (const p of race.particles) {
      ctx.fillStyle = p.colour;
      ctx.globalAlpha = Math.max(0, p.life / p.max) * 0.55;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of race.flashes) {
      ctx.fillStyle = `rgba(46, 230, 214, ${0.6 * (f.life / f.max)})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 46 * (1 - f.life / f.max) + 12, 0, Math.PI * 2);
      ctx.fill();
    }
    const ordered = [...race.cars].sort((a, b) => (a.driver.human ? 1 : 0) - (b.driver.human ? 1 : 0));
    for (const car of ordered) drawCar(ctx, car);
    ctx.restore();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawMinimap(race) {
    const w = 208;
    const h = 138;
    const x = VIEW_W - w - 18;
    const y = 18;
    panel(x, y, w, h);
    const b = track.bounds;
    const pad = 14;
    const sx = (w - pad * 2) / (b.maxX - b.minX);
    const sy = (h - pad * 2) / (b.maxY - b.minY);
    const s = Math.min(sx, sy);
    const ox = x + pad + ((w - pad * 2) - (b.maxX - b.minX) * s) / 2;
    const oy = y + pad + ((h - pad * 2) - (b.maxY - b.minY) * s) / 2;
    const mapX = (wx) => ox + (wx - b.minX) * s;
    const mapY = (wy) => oy + (wy - b.minY) * s;
    ctx.strokeStyle = 'rgba(242, 240, 232, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mapX(track.points[0][0]), mapY(track.points[0][1]));
    for (let i = 1; i < track.count; i += 1) ctx.lineTo(mapX(track.points[i][0]), mapY(track.points[i][1]));
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mapX(track.points[0][0]) - 3, mapY(track.points[0][1]) - 3, 6, 6);
    for (const car of race.cars) {
      ctx.fillStyle = car.driver.colour;
      ctx.beginPath();
      ctx.arc(mapX(car.x), mapY(car.y), car.driver.human ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawHud(race, screen, bestEver) {
    const player = race.cars[0];
    const place = playerPlace(race);
    const lapShown = Math.max(1, Math.min(RACE.laps, player.lap + 1));
    // Top left: lap, place, race time.
    panel(18, 18, 218, 108);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('LAP', 34, 44);
    ctx.fillText('PLACE', 132, 44);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${lapShown}/${RACE.laps}`, 34, 78);
    ctx.fillStyle = place === 1 ? PALETTE.accent : PALETTE.text;
    ctx.fillText(`${place}${place === 1 ? 'st' : place === 2 ? 'nd' : place === 3 ? 'rd' : 'th'}`, 132, 78);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillText(`TIME ${formatTime(race.time)}`, 34, 108);
    drawMinimap(race);
    // Bottom left: speed.
    const kmh = Math.round(Math.abs(player.speed) * 0.62);
    panel(18, VIEW_H - 108, 240, 90);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 52px ${FONT}`;
    const speedWidth = ctx.measureText(String(kmh)).width;
    ctx.fillText(String(kmh), 34, VIEW_H - 48);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText('km/h', 34 + speedWidth + 10, VIEW_H - 48);
    const ratio = Math.min(1, Math.abs(player.speed) / CAR.boostSpeed);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    roundRect(ctx, 34, VIEW_H - 34, 208, 8, 4);
    ctx.fill();
    ctx.fillStyle = player.boostLeft > 0 ? PALETTE.boost : PALETTE.accent;
    roundRect(ctx, 34, VIEW_H - 34, 208 * ratio, 8, 4);
    ctx.fill();
    // Bottom right: lap times.
    panel(VIEW_W - 258, VIEW_H - 108, 240, 90);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('CURRENT', VIEW_W - 242, VIEW_H - 84);
    ctx.fillText('LAST', VIEW_W - 242, VIEW_H - 58);
    ctx.fillText('BEST', VIEW_W - 242, VIEW_H - 32);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 15px ${FONT}`;
    ctx.textAlign = 'right';
    // Once the race is over the current lap is the last one driven, not 0:00.000.
    const currentLap = screen === PHASE_FINISHED ? player.lastLap : race.time - player.lapStart;
    ctx.fillText(formatTime(currentLap), VIEW_W - 34, VIEW_H - 84);
    ctx.fillText(formatTime(player.lastLap), VIEW_W - 34, VIEW_H - 58);
    ctx.fillText(formatTime(player.bestLap ?? bestEver), VIEW_W - 34, VIEW_H - 32);
    ctx.textAlign = 'left';
    // Centre messages and warnings.
    if (race.message && screen === PHASE_RACING) {
      ctx.fillStyle = race.message === 'GO!' || race.message === 'BOOST!' ? PALETTE.accent : PALETTE.text;
      ctx.font = `bold 44px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(race.message, VIEW_W / 2, 150);
      ctx.textAlign = 'left';
    }
    if (player.wrongWay && screen === PHASE_RACING) {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `bold 26px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('WRONG WAY — TURN AROUND', VIEW_W / 2, 196);
      ctx.textAlign = 'left';
    }
    if (player.offTrack && screen === PHASE_RACING) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `600 16px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOWING DOWN', VIEW_W / 2, VIEW_H - 128);
      ctx.textAlign = 'left';
    }
    if (screen === PHASE_COUNTDOWN) {
      const lit = RACE.countdownSeconds - Math.ceil(race.countdown);
      ctx.fillStyle = 'rgba(12, 16, 22, 0.45)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      for (let i = 0; i < 3; i += 1) {
        const cx = VIEW_W / 2 - 72 + i * 72;
        ctx.beginPath();
        ctx.arc(cx, 220, 30, 0, Math.PI * 2);
        ctx.fillStyle = i <= lit ? '#ff3b30' : 'rgba(255, 255, 255, 0.18)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 30px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('GET READY', VIEW_W / 2, 300);
      ctx.textAlign = 'left';
    }
  }

  function button(x, y, w, h, label) {
    panel(x, y, w, h);
    ctx.fillStyle = PALETTE.accent;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.fillStyle = '#191204';
    ctx.font = `bold 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w / 2, y + h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    return { x, y, w, h };
  }

  function drawTitle(race, bestEver) {
    ctx.fillStyle = 'rgba(10, 14, 10, 0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('MAKE.FUN  •  BEST RACING GAME', VIEW_W / 2, 118);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('EMBER RIDGE', VIEW_W / 2, 208);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText('GRAND PRIX', VIEW_W / 2, 262);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('3 laps around the ridge  •  4 cars  •  brake late, drift the hairpin, ride the boost pads', VIEW_W / 2, 312);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText('Drive:  W / ↑  accelerate      S / ↓  brake      A D / ← →  steer      mouse: hold to steer', VIEW_W / 2, 372);
    ctx.fillText('P pause      R restart      M mute', VIEW_W / 2, 404);
    if (bestEver !== null) {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `600 19px ${FONT}`;
      ctx.fillText(`Your best lap here: ${formatTime(bestEver)}`, VIEW_W / 2, 446);
    }
    buttons.start = button(VIEW_W / 2 - 130, 486, 260, 62, 'START RACE');
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 14, 10, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 56px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, 330);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('P or Esc to resume  •  R to restart', VIEW_W / 2, 380);
    ctx.textAlign = 'left';
  }

  function drawFinished(race, bestEver) {
    ctx.fillStyle = 'rgba(10, 14, 10, 0.68)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const order = standings(race);
    const player = race.cars[0];
    const place = order.indexOf(player) + 1;
    ctx.fillStyle = place === 1 ? PALETTE.accent : PALETTE.text;
    ctx.font = `bold 54px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(place === 1 ? 'YOU WIN THE RIDGE!' : `P${place} — RACE OVER`, VIEW_W / 2, 120);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `19px ${FONT}`;
    ctx.fillText(`Your best lap ${formatTime(player.bestLap)}  •  Total ${formatTime(player.finishTime)}`, VIEW_W / 2, 158);
    const tableX = VIEW_W / 2 - 260;
    let y = 210;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText('POS', tableX, y);
    ctx.fillText('DRIVER', tableX + 70, y);
    ctx.fillText('BEST LAP', tableX + 330, y);
    ctx.fillText('RESULT', tableX + 440, y);
    y += 12;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.moveTo(tableX, y);
    ctx.lineTo(tableX + 520, y);
    ctx.stroke();
    y += 34;
    order.forEach((car, index) => {
      ctx.font = `bold 22px ${FONT}`;
      ctx.fillStyle = car.driver.human ? PALETTE.accent : PALETTE.text;
      ctx.fillText(`${index + 1}`, tableX, y);
      ctx.fillStyle = car.driver.colour;
      ctx.fillRect(tableX + 44, y - 16, 14, 14);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`${car.driver.name}  #${car.driver.number}`, tableX + 70, y);
      ctx.fillText(formatTime(car.bestLap), tableX + 330, y);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText(car.finished ? formatTime(car.finishTime) : `LAP ${Math.max(1, car.lap + 1)}/${RACE.laps}`, tableX + 440, y);
      ctx.font = `bold 22px ${FONT}`;
      y += 38;
    });
    buttons.restart = button(VIEW_W / 2 - 130, y + 16, 260, 62, 'RACE AGAIN');
    ctx.textAlign = 'left';
  }

  return {
    resize,
    /** Paint one frame. `screen` is the race phase; `frame` counts frames. */
    draw(race, screen, bestEver, frame) {
      resize();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#10130f';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      buttons = { start: null, restart: null };
      const time = frame / 60;
      ctx.save();
      ctx.translate(view.ox, view.oy);
      ctx.scale(view.scale, view.scale);
      drawWorld(race, time);
      if (screen === PHASE_TITLE) {
        drawHud(race, screen, bestEver);
        drawTitle(race, bestEver);
      } else if (screen === PHASE_PAUSED) {
        drawHud(race, screen, bestEver);
        drawPaused();
      } else if (screen === PHASE_FINISHED) {
        drawHud(race, screen, bestEver);
        drawFinished(race, bestEver);
      } else {
        drawHud(race, screen, bestEver);
      }
      ctx.restore();
      // Speed streaks at the screen edges when the player is flat out.
      const player = race.cars[0];
      const speedRatio = Math.min(1, Math.abs(player.speed) / CAR.maxSpeed);
      if (speedRatio > 0.82 && (screen === PHASE_RACING || screen === PHASE_COUNTDOWN)) {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${(speedRatio - 0.82) * 1.6})`;
        ctx.lineWidth = 2;
        for (let i = 0; i < 10; i += 1) {
          const edge = (frame * 7 + i * 97) % 2 === 0;
          const along = ((frame * 23 + i * 151) % 720) / 720;
          const len = 40 + ((i * 37) % 60);
          ctx.beginPath();
          if (edge) {
            ctx.moveTo(0, along * canvas.height);
            ctx.lineTo(len, along * canvas.height);
          } else {
            ctx.moveTo(canvas.width - len, along * canvas.height);
            ctx.lineTo(canvas.width, along * canvas.height);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    },
    /** Is a client-pixel point inside a named on-screen button? */
    hitButton(name, clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const b = buttons[name];
      if (!b) return false;
      const lx = (clientX - rect.left - (rect.width - VIEW_W * (view.scale / view.dpr)) / 2) / (view.scale / view.dpr);
      const ly = (clientY - rect.top - (rect.height - VIEW_H * (view.scale / view.dpr)) / 2) / (view.scale / view.dpr);
      return lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h;
    },
  };
}
