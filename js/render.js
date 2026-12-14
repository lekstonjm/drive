// Rendu pseudo-3D façon arcade rétro : ciel vaporwave, route segmentée, sprites.
import { SEGMENT_LENGTH, ROAD_WIDTH, LANES } from './track.js';
import { clamp, lerp, hex, mix, css, canvas, rng } from './util.js';

export const FOV = 100;
export const CAMERA_DEPTH = 1 / Math.tan(((FOV / 2) * Math.PI) / 180);
export const DRAW_DISTANCE = 240;
const FOG_DENSITY = 4;

// ------------------------------------------------------------------ Palette / heure
const P = (o) => ({
  top: hex(o.top), mid: hex(o.mid), bot: hex(o.bot), sunA: hex(o.sunA), sunB: hex(o.sunB),
  elev: o.elev, night: o.night,
});
const DAY = P({ top: '#4a62d8', mid: '#a98bf0', bot: '#ffc7e8', sunA: '#fffbe0', sunB: '#ffd1f0', elev: 1.05, night: 0 });
const GOLDEN = P({ top: '#3b1d6e', mid: '#d9479b', bot: '#ffb36b', sunA: '#fff36b', sunB: '#ff7aa8', elev: 0.55, night: 0.04 });
const SUNSET = P({ top: '#1d0f4a', mid: '#a8308a', bot: '#ff7a59', sunA: '#ffe36b', sunB: '#ff3d7f', elev: 0.2, night: 0.14 });
const DUSK = P({ top: '#0b0630', mid: '#3d1670', bot: '#c23c7a', sunA: '#ffb36b', sunB: '#ff2a6f', elev: -0.3, night: 0.36 });
const NIGHT = P({ top: '#04021a', mid: '#120838', bot: '#34125a', sunA: '#ffb36b', sunB: '#ff2a6f', elev: -0.8, night: 0.58 });
const DAWN = P({ top: '#1e1050', mid: '#7a3fa0', bot: '#ff9ab8', sunA: '#fff0a0', sunB: '#ff8fb1', elev: 0.15, night: 0.18 });
const KEYS = [[0, NIGHT], [4.5, NIGHT], [6, DAWN], [8.5, DAY], [16, DAY], [18, GOLDEN], [19.5, SUNSET], [20.6, DUSK], [22, NIGHT], [24, NIGHT]];

export function paletteAt(hour) {
  hour = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= hour) i++;
  const [h0, a] = KEYS[i];
  const [h1, b] = KEYS[i + 1];
  const t = clamp((hour - h0) / (h1 - h0 || 1), 0, 1);
  const o = {};
  for (const k of ['top', 'mid', 'bot', 'sunA', 'sunB']) o[k] = mix(a[k], b[k], t);
  o.elev = lerp(a.elev, b.elev, t);
  o.night = lerp(a.night, b.night, t);
  o.fog = o.bot;
  o.stars = clamp((o.night - 0.2) / 0.3, 0, 1);
  return o;
}

// ------------------------------------------------------------------ Couleurs des zones
export const ZONE = {
  coast: { ground: ['#1f6f6a', '#1b6560'], road: ['#3a2f4a', '#3e3350'], rumble: ['#ff3fa4', '#f2f2ff'], lane: '#f2f2ff', ocean: true },
  canyon: { ground: ['#6a3062', '#5f2a59'], road: ['#2e2540', '#33293f'], rumble: ['#ffb36b', '#f2f2ff'], lane: '#ffd166' },
  hills: { ground: ['#3a2066', '#331c5a'], road: ['#2a2238', '#2e2540'], rumble: ['#ff3fa4', '#f2f2ff'], lane: '#f2f2ff' },
  freeway: { ground: ['#150a2a', '#150a2a'], road: ['#211a30', '#251d35'], rumble: ['#2de2e6', '#150a2a'], lane: '#2de2e6', grid: '#ff3fa4' },
  city: { ground: ['#231a33', '#201730'], side: ['#5a4d70', '#544868'], road: ['#24202e', '#28232f'], rumble: ['#f2f2ff', '#8a7fa0'], lane: '#ffd166' },
  blvd: { ground: ['#1f5a5a', '#1b5050'], side: ['#d9a0b8', '#cf95ae'], road: ['#2e2540', '#33293f'], rumble: ['#ff3fa4', '#f2f2ff'], lane: '#f2f2ff' },
};
const SAND = ['#ffcf9e', '#f5bf8c'];
const OCEAN = ['#2a7fd4', '#2470c2'];
const FOAM = '#e6fbff';

function quad(g, x1, y1, x2, y2, x3, y3, x4, y4, c) {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.lineTo(x4, y4);
  g.closePath();
  g.fill();
}

// bande entre deux décalages latéraux (en demi-largeurs de route)
function band(g, x1, y1, w1, x2, y2, w2, a, b, c) {
  quad(g, x1 + w1 * a, y1, x1 + w1 * b, y1, x2 + w2 * b, y2, x2 + w2 * a, y2, c);
}

// ------------------------------------------------------------------ Étoiles
const STARS = (() => {
  const r = rng(99);
  return Array.from({ length: 90 }, () => [r(), r() * r(), 0.3 + r() * 0.7]);
})();

// ------------------------------------------------------------------ Fond
const sunCache = { c: null, g: null, r: 0 };
function drawSun(g, cx, cy, R, pal) {
  const size = Math.ceil(R * 2) + 2;
  if (!sunCache.c || sunCache.r !== R) {
    [sunCache.c, sunCache.g] = canvas(size, size);
    sunCache.r = R;
  }
  const sg = sunCache.g;
  sg.globalCompositeOperation = 'source-over';
  sg.clearRect(0, 0, size, size);
  const grad = sg.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, css(pal.sunA));
  grad.addColorStop(1, css(pal.sunB));
  sg.fillStyle = grad;
  // disque en pixels
  for (let y = 0; y < size; y++) {
    const dy = y - R;
    const hw = Math.sqrt(Math.max(0, R * R - dy * dy));
    if (hw > 0) sg.fillRect(Math.round(R - hw) + 1, y, Math.round(hw * 2), 1);
  }
  // rayures vaporwave sur la moitié basse
  sg.globalCompositeOperation = 'destination-out';
  let gap = 1, y = Math.round(R * 1.0);
  while (y < size) {
    sg.fillRect(0, y, size, gap);
    y += Math.max(2, Math.round(6 - gap));
    gap += 0.6;
    y += Math.round(gap);
  }
  sg.globalCompositeOperation = 'source-over';
  g.drawImage(sunCache.c, Math.round(cx - R - 1), Math.round(cy - R - 1));
}

function drawLayer(g, img, offset, y, W, alpha = 1) {
  if (alpha <= 0) return;
  const iw = img.width;
  let x = -Math.round((((offset % 1) + 1) % 1) * iw);
  g.globalAlpha = alpha;
  while (x < W) {
    g.drawImage(img, x, Math.round(y));
    x += iw;
  }
  g.globalAlpha = 1;
}

function drawBackground(g, S, pal) {
  const { W, H, horizon } = S.view;
  const grad = g.createLinearGradient(0, 0, 0, horizon);
  grad.addColorStop(0, css(pal.top));
  grad.addColorStop(0.55, css(pal.mid));
  grad.addColorStop(1, css(pal.bot));
  g.fillStyle = grad;
  g.fillRect(0, 0, W, horizon + 1);

  if (pal.stars > 0) {
    for (const [sx, sy, b] of STARS) {
      const x = Math.round((((sx - S.skyOffset * 0.1) % 1) + 1) % 1 * W);
      const tw = 0.6 + 0.4 * Math.sin(S.time * 3 + sx * 50);
      g.fillStyle = `rgba(255,240,255,${pal.stars * b * tw})`;
      g.fillRect(x, Math.round(sy * horizon * 0.9), 1, 1);
    }
  }

  // soleil : panorama de 3 écrans de large
  const pano = W * 3;
  let sx = ((W / 2 - S.skyOffset * W * 0.6) % pano + pano) % pano;
  if (sx > W * 2) sx -= pano;
  const R = Math.round(S.view.H * 0.17);
  const sy = horizon - pal.elev * S.view.H * 0.32 + R * 0.25;
  if (sy - R < horizon) drawSun(g, sx, sy, R, pal);

  const B = S.sprites.bg;
  drawLayer(g, B.far, S.skyOffset * 0.35, horizon - B.far.height + 2, W);
  drawLayer(g, B.near, S.skyOffset * 0.6, horizon - B.near.height + 3, W);
  drawLayer(g, B.city, S.skyOffset * 0.8, horizon - B.city.height + 3, W, S.cityFactor);
  // brume d'horizon
  const hz = g.createLinearGradient(0, horizon - 14, 0, horizon + 2);
  hz.addColorStop(0, css(pal.fog, 0));
  hz.addColorStop(1, css(pal.fog, 0.55));
  g.fillStyle = hz;
  g.fillRect(0, horizon - 14, W, 16);
}

// ------------------------------------------------------------------ Projection
function project(p, camX, camY, camZ, S) {
  const { W, horizon, F } = S.view;
  p.camera.x = -camX;
  p.camera.y = p.world.y - camY;
  p.camera.z = p.world.z - camZ;
  const s = (p.screen.scale = CAMERA_DEPTH / p.camera.z);
  p.screen.x = Math.round(W / 2 + s * p.camera.x * F);
  p.screen.y = Math.round(horizon - s * p.camera.y * F);
  p.screen.w = Math.round(s * ROAD_WIDTH * F);
}

function drawSegment(g, S, seg, x1, y1, w1, x2, y2, w2) {
  const { W } = S.view;
  const alt = Math.floor(seg.index / 3) % 2;
  const Z = ZONE[seg.zone];
  const h = y1 - y2;

  g.fillStyle = Z.ground[alt];
  g.fillRect(0, y2, W, h);

  if (Z.grid) {
    if (seg.index % 6 === 0) {
      g.fillStyle = Z.grid;
      g.fillRect(0, y2, W, Math.max(1, Math.round(h * 0.2)));
    }
    for (const k of [1.6, 2.5, 3.6, 5, 7, 10, 14]) {
      band(g, x1, y1, w1, x2, y2, w2, k, k + 0.06, Z.grid);
      band(g, x1, y1, w1, x2, y2, w2, -k - 0.06, -k, Z.grid);
    }
  }
  if (Z.side) {
    band(g, x1, y1, w1, x2, y2, w2, 1, 1.7, Z.side[alt]);
    band(g, x1, y1, w1, x2, y2, w2, -1.7, -1, Z.side[alt]);
  }
  if (Z.ocean) {
    // sable puis océan à droite
    const wave = Math.floor(seg.index / 2 + S.time * 3) % 2;
    band(g, x1, y1, w1, x2, y2, w2, 1, 3.2, SAND[alt]);
    quad(g, x1 + w1 * 3.2, y1, W + 2, y1, W + 2, y2, x2 + w2 * 3.2, y2, OCEAN[wave]);
    const foam = 3.2 + Math.sin(S.time * 1.5 + seg.index * 0.3) * 0.08;
    band(g, x1, y1, w1, x2, y2, w2, foam - 0.12, foam + 0.05, FOAM);
  }

  // bordures (rumble) + route + lignes
  const r1 = w1 / 6, r2 = w2 / 6;
  quad(g, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, Z.rumble[alt]);
  quad(g, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, Z.rumble[alt]);
  quad(g, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, Z.road[alt]);
  if (alt === 0) {
    const l1 = w1 / 28, l2 = w2 / 28;
    const lw1 = (w1 * 2) / LANES, lw2 = (w2 * 2) / LANES;
    let lx1 = x1 - w1 + lw1, lx2 = x2 - w2 + lw2;
    for (let lane = 1; lane < LANES; lane++, lx1 += lw1, lx2 += lw2) {
      quad(g, lx1 - l1 / 2, y1, lx1 + l1 / 2, y1, lx2 + l2 / 2, y2, lx2 - l2 / 2, y2, Z.lane);
    }
  }
  // liseré néon au bord de la chaussée
  band(g, x1, y1, w1, x2, y2, w2, -1.0, -0.975, '#ff71ce');
  band(g, x1, y1, w1, x2, y2, w2, 0.975, 1.0, '#ff71ce');

  if (seg.fog < 1) {
    g.globalAlpha = 1 - seg.fog;
    g.fillStyle = S.fogColor;
    g.fillRect(0, y2, W, h);
    g.globalAlpha = 1;
  }
}

function drawSprite(g, S, spr, scale, x, y, offX, clipY, alpha, emis) {
  const { W, F } = S.view;
  const img = spr.img;
  const dw = spr.w * scale * F;
  const dh = (dw * img.height) / img.width;
  const dx = x + dw * offX;
  const dy = y - dh;
  if (dx > W || dx + dw < 0 || dw < 0.5 || dw > W * 6) return;
  const clipH = clipY ? Math.max(0, dy + dh - clipY) : 0;
  if (clipH >= dh) return;
  const sh = img.height - (img.height * clipH) / dh;
  if (sh < 1) return;
  g.globalAlpha = alpha;
  g.drawImage(img, 0, 0, img.width, sh, dx, dy, dw, dh - clipH);
  g.globalAlpha = 1;
  if (spr.emi && emis) emis.push([spr.emi, sh, dx, dy, dw, dh - clipH, alpha]);
}

// ------------------------------------------------------------------ Rendu du monde
export function renderWorld(g, S) {
  const { W, H, horizon } = S.view;
  const pal = S.pal;
  const T = S.track;
  const segs = T.segments, N = segs.length;
  const base = T.find(S.position);
  const basePct = (S.position % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const camY = lerp(base.p1.world.y, base.p2.world.y, basePct) + S.cameraHeight + S.bounce;
  S.camWorldY = camY;
  S.fogColor = css(pal.fog);

  drawBackground(g, S, pal);
  g.fillStyle = css(pal.fog);
  g.fillRect(0, horizon, W, H - horizon);

  let maxy = H;
  let x = 0;
  let dx = -(base.curve * basePct);
  const camX = S.playerX * ROAD_WIDTH;

  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const seg = segs[(base.index + n) % N];
    const looped = seg.index < base.index;
    const camZ = S.position - (looped ? T.length : 0);
    seg.fog = 1 / Math.exp(((n / DRAW_DISTANCE) ** 2) * FOG_DENSITY);
    seg.clip = maxy;
    seg.n = n;
    project(seg.p1, camX - x, camY, camZ, S);
    project(seg.p2, camX - x - dx, camY, camZ, S);
    x += dx;
    dx += seg.curve;
    const p1 = seg.p1.screen, p2 = seg.p2.screen;
    if (seg.p1.camera.z <= CAMERA_DEPTH || p2.y >= p1.y || p2.y >= maxy) continue;
    let x1 = p1.x, y1 = p1.y, w1 = p1.w;
    if (y1 > maxy) {
      const t = (maxy - p2.y) / (p1.y - p2.y);
      x1 = p2.x + (p1.x - p2.x) * t;
      w1 = p2.w + (p1.w - p2.w) * t;
      y1 = maxy;
    }
    drawSegment(g, S, seg, x1, y1, w1, p2.x, p2.y, p2.w);
    maxy = p2.y;
  }

  // sprites et voitures, de l'arrière vers l'avant
  const emis = (S.emissive = []);
  const F = S.view.F;
  for (let n = DRAW_DISTANCE - 1; n > 0; n--) {
    const seg = segs[(base.index + n) % N];
    if (seg.p1.camera.z <= CAMERA_DEPTH * 40) continue;
    const alpha = clamp((DRAW_DISTANCE - n) / (DRAW_DISTANCE * 0.18), 0, 1);
    for (const car of seg.cars) {
      const pct = (car.z % SEGMENT_LENGTH) / SEGMENT_LENGTH;
      const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct);
      const cx = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) + scale * car.offset * ROAD_WIDTH * F;
      const cy = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
      drawSprite(g, S, car.sprite, scale, cx, cy, -0.5, seg.clip, alpha, emis);
    }
    for (const sp of seg.sprites) {
      const scale = seg.p1.screen.scale;
      const sx = seg.p1.screen.x + scale * sp.offset * ROAD_WIDTH * F;
      drawSprite(g, S, sp.s, scale, sx, seg.p1.screen.y, sp.offset < 0 ? -1 : 0, seg.clip, alpha, emis);
    }
  }
}

// Après le voile de nuit : on redessine les parties lumineuses
export function renderNight(g, S) {
  const { W, H } = S.view;
  const night = S.pal.night;
  if (night <= 0.01) return;
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = css(mix([255, 255, 255], [70, 50, 140], night / 0.6));
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  const a = clamp(night * 1.8, 0, 1);
  for (const [img, sh, dx, dy, dw, dh, alpha] of S.emissive) {
    g.globalAlpha = a * alpha;
    g.drawImage(img, 0, 0, img.width, sh, dx, dy, dw, dh);
  }
  g.globalAlpha = 1;
}

// ------------------------------------------------------------------ Rétroviseurs
export function renderMirror(g, S, rect, lateral) {
  const { x: rx, y: ry, w: rw, h: rh } = rect;
  const pal = S.pal;
  const T = S.track;
  const segs = T.segments, N = segs.length;
  const base = T.find(S.position);
  const hz = Math.round(ry + rh * 0.42);
  const Fm = rw * 0.55;
  const cx = rx + rw / 2;
  const camX = S.playerX * ROAD_WIDTH + lateral;
  const camY = S.camWorldY;

  g.save();
  g.beginPath();
  g.rect(rx, ry, rw, rh);
  g.clip();
  const grad = g.createLinearGradient(0, ry, 0, hz);
  grad.addColorStop(0, css(pal.top));
  grad.addColorStop(1, css(pal.bot));
  g.fillStyle = grad;
  g.fillRect(rx, ry, rw, hz - ry);
  // montagnes au loin
  const B = S.sprites.bg.near;
  const mo = (((S.skyOffset * 0.6) % 1) + 1) % 1;
  for (let k = -1; k < 2; k++) g.drawImage(B, rx + (k - mo) * B.width * 0.3, hz - B.height * 0.3, B.width * 0.3, B.height * 0.3);
  g.fillStyle = css(pal.fog);
  g.fillRect(rx, hz, rw, ry + rh - hz);

  const M = 60;
  const pts = [];
  let xa = 0, dxa = 0;
  for (let n = 0; n <= M; n++) {
    const seg = segs[(base.index - n + N * 4) % N];
    let d = S.position - seg.p1.world.z;
    if (d < 0) d += T.length;
    if (d < 1) d = 1;
    const s = CAMERA_DEPTH / d;
    pts.push({ seg, s, x: Math.round(cx + s * (-xa - camX) * Fm), y: Math.round(hz - s * (seg.p1.world.y - camY) * Fm), w: s * ROAD_WIDTH * Fm, d });
    xa += dxa;
    dxa += seg.curve * 0.9;
  }
  for (let n = M; n > 0; n--) {
    const far = pts[n], near = pts[n - 1];
    const seg = far.seg;
    if (near.y <= far.y) continue;
    const Z = ZONE[seg.zone];
    const alt = Math.floor(seg.index / 3) % 2;
    g.fillStyle = Z.ground[alt];
    g.fillRect(rx, far.y, rw, near.y - far.y);
    if (Z.ocean) quad(g, near.x + near.w * 3.2, near.y, rx + rw, near.y, rx + rw, far.y, far.x + far.w * 3.2, far.y, OCEAN[0]);
    quad(g, near.x - near.w * 1.15, near.y, near.x + near.w * 1.15, near.y, far.x + far.w * 1.15, far.y, far.x - far.w * 1.15, far.y, Z.rumble[alt]);
    quad(g, near.x - near.w, near.y, near.x + near.w, near.y, far.x + far.w, far.y, far.x - far.w, far.y, Z.road[alt]);
    if (alt === 0) {
      for (const k of [-1 / 3, 1 / 3]) quad(g, near.x + near.w * k - 0.5, near.y, near.x + near.w * k + 0.5, near.y, far.x + far.w * k + 0.3, far.y, far.x + far.w * k - 0.3, far.y, Z.lane);
    }
    const fog = 1 / Math.exp(((n / M) ** 2) * 3);
    if (fog < 1) {
      g.globalAlpha = 1 - fog;
      g.fillStyle = S.fogColor;
      g.fillRect(rx, far.y, rw, near.y - far.y);
      g.globalAlpha = 1;
    }
  }
  // voitures derrière nous
  const behind = [];
  for (const car of S.cars) {
    let d = S.position - car.z;
    if (d < 0) d += T.length;
    if (d > 150 && d < M * SEGMENT_LENGTH) behind.push([d, car]);
  }
  behind.sort((a, b) => b[0] - a[0]);
  const lights = [];
  for (const [d, car] of behind) {
    const n = Math.min(M, Math.floor(d / SEGMENT_LENGTH));
    const p = pts[n];
    const s = CAMERA_DEPTH / d;
    const spr = car.look.front;
    const dw = spr.w * s * Fm;
    const dh = (dw * spr.img.height) / spr.img.width;
    const x = p.x + s * car.offset * ROAD_WIDTH * Fm - dw / 2;
    g.drawImage(spr.img, Math.round(x), Math.round(p.y - dh), Math.max(1, dw), Math.max(1, dh));
    lights.push([spr.emi, Math.round(x), Math.round(p.y - dh), Math.max(1, dw), Math.max(1, dh)]);
  }
  if (pal.night > 0.01) {
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = css(mix([255, 255, 255], [70, 50, 140], pal.night / 0.6));
    g.fillRect(rx, ry, rw, rh);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = clamp(pal.night * 2, 0, 1);
    for (const [img, x, y, w, h] of lights) if (img) g.drawImage(img, x, y, w, h);
    g.globalAlpha = 1;
  }
  // reflet
  quad(g, rx + rw * 0.15, ry, rx + rw * 0.35, ry, rx + rw * 0.2, ry + rh, rx, ry + rh, 'rgba(255,255,255,0.07)');
  g.restore();
}
