// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled into a
// centreline with a distance table. Everything about laps, racing lines and the
// minimap reads off this table, so the track has one source of truth.
import { BOOST_PADS, TRACK, TRACK_POINTS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleCentreline() {
  const points = [];
  const n = TRACK_POINTS.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let s = 0; s < TRACK.samplesPerSegment; s += 1) {
      points.push(catmullRom(p0, p1, p2, p3, s / TRACK.samplesPerSegment));
    }
  }
  return points;
}

export function createTrack() {
  const points = sampleCentreline();
  const count = points.length;
  const distance = new Float64Array(count + 1);
  for (let i = 1; i <= count; i += 1) {
    const a = points[i - 1];
    const b = points[i % count];
    distance[i] = distance[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = distance[count];
  // Curvature at each point, from the heading change to the next point: the AI
  // brakes for it, and the renderer can paint braking hints from it.
  const curve = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % count];
    const c = points[(i + 2) % count];
    const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const h2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let turn = h2 - h1;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    curve[i] = Math.abs(turn);
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p[0]);
    minY = Math.min(minY, p[1]);
    maxX = Math.max(maxX, p[0]);
    maxY = Math.max(maxY, p[1]);
  }
  const pads = BOOST_PADS.map((fraction) => {
    const at = pointAtDistance(distance, points, count, fraction * length);
    return { x: at.x, y: at.y, angle: at.angle };
  });
  return {
    points,
    count,
    distance,
    length,
    curve,
    pads,
    bounds: { minX, minY, maxX, maxY },
  };
}

/** Centreline point, heading and index at a distance along the lap (wraps). */
export function pointAtDistance(distance, points, count, d) {
  const total = distance[count];
  let wrapped = d % total;
  if (wrapped < 0) wrapped += total;
  let low = 0;
  let high = count;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (distance[mid + 1] < wrapped) low = mid + 1;
    else high = mid;
  }
  const i = Math.min(low, count - 1);
  const segStart = distance[i];
  const segEnd = distance[i + 1];
  const t = segEnd > segStart ? (wrapped - segStart) / (segEnd - segStart) : 0;
  const a = points[i];
  const b = points[(i + 1) % count];
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
    index: i,
    distance: wrapped,
  };
}

/**
 * The centreline sample nearest to (x, y), searching a window around `hint` (the
 * last known index, so a car moving continuously never scans the whole lap).
 * Returns the index, the distance along the lap, and how far off the line it is.
 */
export function nearestOnTrack(track, x, y, hint) {
  const window = 28;
  let best = hint;
  let bestD2 = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hint + k) % track.count) + track.count) % track.count;
    const p = track.points[i];
    const d2 = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  // If the hint was stale (a reset, a teleport), fall back to a full scan.
  if (bestD2 > 220 * 220) {
    for (let i = 0; i < track.count; i += 1) {
      const p = track.points[i];
      const d2 = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  }
  const p = track.points[best];
  const q = track.points[(best + 1) % track.count];
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const segLen = Math.hypot(dx, dy) || 1;
  const along = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (segLen * segLen)));
  const px = p[0] + dx * along;
  const py = p[1] + dy * along;
  return {
    index: best,
    distance: track.distance[best] + segLen * along,
    off: Math.hypot(x - px, y - py),
    side: (x - px) * -dy + (y - py) * dx > 0 ? 1 : -1,
  };
}
