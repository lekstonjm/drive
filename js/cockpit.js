// Habitacle : montants de pare-brise, rétroviseurs, tableau de bord, volant, compteurs.
import { canvas, clamp, css, mix, hex, lerp } from './util.js';
import { drawText } from './font.js';
import { renderMirror } from './render.js';

const C = {
  frame: '#170d26',
  frameHi: '#3d2463',
  dash: '#24143a',
  dashDark: '#100818',
  neonPink: '#ff3fa4',
  neonCyan: '#2de2e6',
};

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Calcule la géométrie en fonction de la résolution interne
export function layoutCockpit(W, H) {
  const L = {};
  L.dashTop = Math.round(H * 0.66);
  L.mirror = { x: Math.round(W / 2 - 50), y: 12, w: 100, h: 24 };
  const smW = 54, smH = 30, smY = Math.round(H * 0.47);
  L.mirrorL = { x: 6, y: smY, w: smW, h: smH };
  L.mirrorR = { x: W - 6 - smW, y: smY, w: smW, h: smH };
  L.wheel = { x: W / 2, y: Math.round(H * 0.99), r: Math.round(H * 0.36) };
  L.speedo = { x: Math.round(W / 2 - 33), y: Math.round(H * 0.815), r: 21 };
  L.tacho = { x: Math.round(W / 2 + 33), y: Math.round(H * 0.815), r: 21 };
  L.radio = { x: Math.round(W / 2 + 96), y: Math.round(H * 0.73), w: 76, h: 30 };
  L.clock = { x: Math.round(W / 2 - 96 - 76), y: Math.round(H * 0.73), w: 76, h: 30 };
  return L;
}

// Partie statique pré-rendue (avec trous transparents pour les miroirs)
export function buildCockpitLayer(W, H, L) {
  const [c, g] = canvas(W, H);
  const dt = L.dashTop;

  // haut du pare-brise
  g.fillStyle = C.frame;
  g.fillRect(0, 0, W, 7);
  g.fillStyle = C.frameHi;
  g.fillRect(0, 7, W, 1);

  // montants (A-pillars)
  const pillar = (flip) => {
    const X = (x) => (flip ? W - x : x);
    g.fillStyle = C.frame;
    g.beginPath();
    g.moveTo(X(0), 0); g.lineTo(X(40), 0); g.lineTo(X(40), 8); g.lineTo(X(12), dt - 4); g.lineTo(X(0), dt);
    g.closePath(); g.fill();
    g.strokeStyle = C.frameHi; g.lineWidth = 1;
    g.beginPath(); g.moveTo(X(40.5), 8); g.lineTo(X(12.5), dt - 4); g.stroke();
  };
  pillar(false); pillar(true);

  // rétroviseur central
  const m = L.mirror;
  g.fillStyle = C.frame;
  g.fillRect(W / 2 - 2, 7, 4, 4);
  rr(g, m.x - 4, m.y - 3, m.w + 8, m.h + 6, 5); g.fill();
  g.strokeStyle = C.frameHi; rr(g, m.x - 3.5, m.y - 2.5, m.w + 7, m.h + 5, 5); g.stroke();

  // rétros latéraux
  for (const [mm, side] of [[L.mirrorL, -1], [L.mirrorR, 1]]) {
    g.fillStyle = C.frame;
    const armX = side < 0 ? mm.x + mm.w : mm.x - 8;
    g.fillRect(armX, mm.y + mm.h - 8, 8, 5);
    rr(g, mm.x - 3, mm.y - 3, mm.w + 6, mm.h + 6, 7); g.fill();
    g.strokeStyle = C.frameHi; rr(g, mm.x - 2.5, mm.y - 2.5, mm.w + 5, mm.h + 5, 7); g.stroke();
  }

  // tableau de bord
  const grad = g.createLinearGradient(0, dt - 10, 0, H);
  grad.addColorStop(0, '#2f1a4a');
  grad.addColorStop(0.3, C.dash);
  grad.addColorStop(1, C.dashDark);
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(0, dt + 2);
  g.quadraticCurveTo(W * 0.15, dt - 2, W / 2 - 80, dt);
  g.quadraticCurveTo(W / 2 - 72, dt - 14, W / 2 - 50, dt - 14);
  g.lineTo(W / 2 + 50, dt - 14);
  g.quadraticCurveTo(W / 2 + 72, dt - 14, W / 2 + 80, dt);
  g.quadraticCurveTo(W * 0.85, dt - 2, W, dt + 2);
  g.lineTo(W, H); g.lineTo(0, H);
  g.closePath(); g.fill();
  // liseré néon
  g.strokeStyle = C.neonPink; g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, dt + 2.5);
  g.quadraticCurveTo(W * 0.15, dt - 1.5, W / 2 - 80, dt + 0.5);
  g.moveTo(W / 2 + 80, dt + 0.5);
  g.quadraticCurveTo(W * 0.85, dt - 1.5, W, dt + 2.5);
  g.stroke();
  g.strokeStyle = C.neonCyan;
  g.beginPath();
  g.moveTo(W / 2 - 78, dt);
  g.quadraticCurveTo(W / 2 - 71, dt - 13.5, W / 2 - 50, dt - 13.5);
  g.lineTo(W / 2 + 50, dt - 13.5);
  g.quadraticCurveTo(W / 2 + 71, dt - 13.5, W / 2 + 78, dt);
  g.stroke();

  // creux du bloc compteurs
  g.fillStyle = '#07040d';
  rr(g, W / 2 - 64, dt - 9, 128, H - dt + 12, 10); g.fill();

  // aérateurs
  for (const vx of [W / 2 - 112, W / 2 + 84]) {
    if (vx < 50 || vx > W - 60) continue;
    g.fillStyle = '#0d0716';
    rr(g, vx, dt + 40, 28, 12, 3); g.fill();
    g.fillStyle = '#3a2457';
    for (let i = 0; i < 4; i++) g.fillRect(vx + 3, dt + 42 + i * 3, 22, 1);
  }

  // cadres radio / horloge
  for (const b of [L.radio, L.clock]) {
    if (b.x < 46 || b.x + b.w > W - 46) { b.hidden = true; continue; }
    g.fillStyle = '#0a0612';
    rr(g, b.x - 2, b.y - 2, b.w + 4, b.h + 4, 4); g.fill();
    g.fillStyle = '#05121a';
    g.fillRect(b.x, b.y, b.w, b.h);
  }

  // trous transparents des miroirs
  g.globalCompositeOperation = 'destination-out';
  for (const mm of [L.mirror, L.mirrorL, L.mirrorR]) {
    rr(g, mm.x, mm.y, mm.w, mm.h, mm === L.mirror ? 3 : 5); g.fill();
  }
  g.globalCompositeOperation = 'source-over';

  // version "ombre" pour assombrir la nuit
  const [sc, sg] = canvas(W, H);
  sg.drawImage(c, 0, 0);
  sg.globalCompositeOperation = 'source-in';
  sg.fillStyle = '#05020c';
  sg.fillRect(0, 0, W, H);
  return { layer: c, shadow: sc };
}

// ------------------------------------------------------------------ Dynamique
function gauge(g, G, value, max, color, red, label, night) {
  const { x, y, r } = G;
  g.fillStyle = '#0b0616';
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = css(mix(hex(color), [60, 30, 90], 0.3 - night * 0.3));
  g.lineWidth = 1;
  g.beginPath(); g.arc(x, y, r - 0.5, 0, Math.PI * 2); g.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  for (let i = 0; i <= 12; i++) {
    const a = a0 + ((a1 - a0) * i) / 12;
    const inner = i % 2 ? r - 4 : r - 6;
    const isRed = red && i >= 10;
    g.strokeStyle = isRed ? '#ff2a4f' : '#e6dcff';
    g.beginPath();
    g.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    g.lineTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2));
    g.stroke();
  }
  const a = a0 + (a1 - a0) * clamp(value / max, 0, 1);
  g.strokeStyle = color;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4));
  g.stroke();
  g.lineWidth = 1;
  g.fillStyle = '#2a1840';
  g.fillRect(x - 2, y - 2, 4, 4);
  drawText(g, label, x, y + 8, '#8a7fb0', 1, 0.5);
}

function drawWheel(g, L, angle, night) {
  const { x, y, r } = L.wheel;
  const k = 1 - night * 0.55;
  const col = (h) => css(mix([0, 0, 0], hex(h), k));
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  // branches
  g.fillStyle = col('#1d1229');
  for (const a of [0, Math.PI, Math.PI / 2]) {
    g.save();
    g.rotate(a);
    g.fillRect(14, -6, r - 16, 12);
    g.fillStyle = col('#2c1c40');
    g.fillRect(14, -6, r - 16, 2);
    g.fillStyle = col('#1d1229');
    g.restore();
  }
  // jante
  g.strokeStyle = col('#ff3fa4');
  g.lineWidth = 13;
  g.beginPath(); g.arc(0, 0, r - 5, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = col('#2e1d45');
  g.lineWidth = 11;
  g.beginPath(); g.arc(0, 0, r - 5, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = col('#6a4a96');
  g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, r - 8, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
  // grip
  g.strokeStyle = col('#1a0f2b');
  g.lineWidth = 1;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * (r - 10), Math.sin(a) * (r - 10));
    g.lineTo(Math.cos(a) * (r - 1), Math.sin(a) * (r - 1));
    g.stroke();
  }
  // gants à 10h10
  for (const s of [-1, 1]) {
    const a = -Math.PI / 2 + s * 1.05;
    const hx = Math.cos(a) * (r - 5), hy = Math.sin(a) * (r - 5);
    g.save();
    g.translate(hx, hy);
    g.rotate(a + Math.PI / 2);
    g.fillStyle = col('#3b2457');
    g.fillRect(-9, -7, 18, 14);
    g.fillStyle = col('#56347d');
    g.fillRect(-9, -7, 18, 3);
    g.fillStyle = col('#ff3fa4');
    g.fillRect(-9, 5, 18, 2);
    g.restore();
  }
  // moyeu
  g.fillStyle = col('#241634');
  g.beginPath(); g.arc(0, 0, 17, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ff3fa4';
  g.beginPath(); g.moveTo(0, -8); g.lineTo(7, 4); g.lineTo(-7, 4); g.closePath(); g.fill();
  g.fillStyle = '#2de2e6';
  g.fillRect(-5, 1, 10, 1);
  g.restore();
}

export function renderCockpit(g, S, CK) {
  const { W, H } = S.view;
  const L = CK.L;
  const night = S.pal.night;

  // miroirs (avec leur propre petit rendu)
  renderMirror(g, S, L.mirror, 0);
  renderMirror(g, S, L.mirrorL, -1400);
  renderMirror(g, S, L.mirrorR, 1400);

  g.drawImage(CK.layer, 0, 0);
  if (night > 0.01) {
    g.globalAlpha = clamp(night * 0.9, 0, 0.6);
    g.drawImage(CK.shadow, 0, 0);
    g.globalAlpha = 1;
  }

  // compteurs (rétro-éclairés)
  const kmh = S.kmh;
  gauge(g, L.speedo, kmh, 240, '#ff3fa4', false, 'KM/H', night);
  gauge(g, L.tacho, S.rpm, 8, '#2de2e6', true, 'RPM', night);
  const sp = String(Math.round(kmh)).padStart(3, ' ');
  drawText(g, sp, W / 2, L.speedo.y - 12, '#fff36b', 2, 0.5);
  drawText(g, 'D' + S.gear, W / 2, L.speedo.y + 2, '#2de2e6', 1, 0.5);
  drawText(g, S.odo.toFixed(1).padStart(6, '0'), W / 2, L.speedo.y + 10, '#8a7fb0', 1, 0.5);

  // indicateurs gaz / frein
  const bx = W / 2 - 60, by = L.speedo.y - 18;
  g.fillStyle = '#1a0f2b'; g.fillRect(bx, by, 3, 30); g.fillRect(bx + 117, by, 3, 30);
  g.fillStyle = '#06d6a0'; const th = Math.round(30 * S.input.throttle); g.fillRect(bx, by + 30 - th, 3, th);
  g.fillStyle = '#ff2a4f'; const bh = Math.round(30 * S.input.brake); g.fillRect(bx + 117, by + 30 - bh, 3, bh);

  // radio
  if (!L.radio.hidden) {
    const R = L.radio;
    const sampler = S.audio && S.audio.samplers && S.audio.samplers[S.radio.prog];
    const tuning = S.radioTune > 0 || (sampler && !sampler.ready);
    const vapor = S.radio.prog === 'chill' || S.radio.prog === 'mall';
    if (!S.musicOn) {
      drawText(g, 'RADIO OFF', R.x + R.w / 2, R.y + 6, '#5a4d70', 1, 0.5);
      drawText(g, 'TOUCHE ICI', R.x + R.w / 2, R.y + 16, '#3a2f4a', 1, 0.5);
    } else if (tuning) {
      drawText(g, '~ TUNING ~', R.x + 3, R.y + 3, '#fff36b');
      for (let i = 0; i < 30; i++) {
        g.fillStyle = Math.random() < 0.5 ? '#2de2e6' : '#ff71ce';
        g.fillRect(R.x + 3 + Math.random() * (R.w - 6), R.y + 11 + Math.random() * (R.h - 13), 1, 1);
      }
    } else {
      drawText(g, S.radio.freq, R.x + 3, R.y + 3, '#2de2e6');
      // le nom de la station vaporwave flotte doucement
      const wob = vapor ? Math.round(Math.sin(S.time * 1.3)) : 0;
      drawText(g, S.radio.name, R.x + 3, R.y + 10 + wob, vapor ? '#b9a3ff' : '#ff71ce');
      if (S.radio.prog !== 'synth') drawText(g, 'ST', R.x + R.w - 10, R.y + 3, '#ff71ce');
    }
    if (S.musicOn && !tuning) {
      const bands = S.audio ? S.audio.spectrum(12) : null;
      for (let i = 0; i < 12; i++) {
        const v = bands ? bands[i] : 0.15 + 0.1 * Math.sin(S.time * 4 + i);
        const h = Math.max(1, Math.round(v * 11));
        g.fillStyle = i < 4 ? '#ff71ce' : i < 8 ? '#b967ff' : '#2de2e6';
        g.fillRect(R.x + 3 + i * 6, R.y + R.h - 2 - h, 4, h);
      }
    }
  }
  // horloge + météo de la ville
  if (!L.clock.hidden) {
    const K = L.clock;
    const hh = Math.floor(S.hour) % 24, mm = Math.floor((S.hour % 1) * 60);
    const colon = Math.floor(S.time * 2) % 2 ? ':' : ' ';
    drawText(g, String(hh).padStart(2, '0') + colon + String(mm).padStart(2, '0'), K.x + K.w / 2, K.y + 4, '#fff36b', 2, 0.5);
    drawText(g, 'L.A. 24C', K.x + K.w / 2, K.y + 19, '#ff9ab8', 1, 0.5);
  }

  drawWheel(g, L, S.wheelAngle, night);
}
