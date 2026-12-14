// Tous les graphismes sont générés procéduralement en pixel art au démarrage.
// Chaque sprite = { img, emi (calque lumineux pour la nuit ou null), w (largeur monde) }
import { canvas, rng } from './util.js';
import { drawText, textWidth } from './font.js';

// Crée un sprite avec un calque "émissif" (fenêtres, néons, phares...)
function make(w, h, worldW, draw) {
  const [c, g] = canvas(w, h);
  const [e, ge] = canvas(w, h);
  let hasEmi = false;
  const lit = (x, y, ww, hh, col) => {
    g.fillStyle = col; g.fillRect(x, y, ww, hh);
    ge.fillStyle = col; ge.fillRect(x, y, ww, hh);
    hasEmi = true;
  };
  const litText = (str, x, y, col, scale = 1, align = 0) => {
    drawText(g, str, x, y, col, scale, align);
    drawText(ge, str, x, y, col, scale, align);
    hasEmi = true;
  };
  draw(g, { lit, litText, ge });
  return { img: c, emi: hasEmi ? e : null, w: worldW };
}

function px(g, x, y, w, h, col) { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

// ---------------------------------------------------------------- Palmier
function palm(seed) {
  const r = rng(seed);
  const W = 64, H = 112;
  return make(W, H, 1500, (g) => {
    const lean = (r() - 0.5) * 26;
    const topY = 24;
    const baseX = W / 2;
    let topX = baseX;
    for (let y = H - 1; y >= topY; y--) {
      const t = (H - 1 - y) / (H - 1 - topY);
      const x = baseX + lean * t * t;
      const tw = Math.round(6 - 3 * t);
      const band = Math.floor(y / 3) % 2;
      px(g, x - tw / 2, y, tw, 1, band ? '#6e3a5e' : '#874c70');
      px(g, x - tw / 2, y, 1, 1, '#4a2140');
      if (band) px(g, x + tw / 2 - 1, y, 1, 1, '#a7678a');
      topX = x;
    }
    // palmes
    const n = 9;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI + (i / (n - 1)) * Math.PI + (r() - 0.5) * 0.3;
        const L = 20 + r() * 9;
        const droop = 0.6 + r() * 0.5;
        for (let s = 0; s < L; s++) {
          const t = s / L;
          const x = topX + Math.cos(a) * s;
          const y = topY + Math.sin(a) * s * 0.55 + droop * t * t * L;
          if (pass === 0) {
            px(g, x - 1, y - 1, 3, 3, '#0b4f4a');
          } else {
            px(g, x, y, 2, 1, t < 0.5 ? '#2fc79b' : '#1f9c80');
            if (s % 3 === 0 && s > 2) {
              px(g, x, y + 1, 1, 2 + (t * 3) | 0, '#17806c');
              px(g, x + 1, y - 1, 1, 1, '#7af5c8');
            }
          }
        }
      }
    }
    // noix de coco
    px(g, topX - 3, topY, 3, 3, '#4a2418');
    px(g, topX + 1, topY + 1, 3, 3, '#5a2d1c');
    px(g, topX - 1, topY + 3, 3, 3, '#4a2418');
  });
}

// ---------------------------------------------------------------- Immeubles
const BUILD_PAL = [
  ['#ff71ce', '#c74fa1', '#ffd1ef'],
  ['#01cdfe', '#0893b8', '#b8f3ff'],
  ['#b967ff', '#8442c2', '#e6cbff'],
  ['#05d6a0', '#03977a', '#c0ffe9'],
  ['#ffb86b', '#d98a3f', '#ffe6c7'],
  ['#5b4b8a', '#3d3163', '#9c8ad1'],
  ['#e85d75', '#a8394f', '#ffc2cd'],
];
const SIGNS = ['HOTEL', 'MOTEL', 'DINER', '24H', 'VIDEO', 'ARCADE', 'DISCO', 'PIZZA', 'NEON', 'CLUB', 'RADIO', 'TACOS'];

function building(seed) {
  const r = rng(seed);
  const bw = 36 + Math.floor(r() * 30);
  const bh = 60 + Math.floor(r() * 90);
  const deco = Math.floor(r() * 3);
  const topH = deco === 0 ? 0 : 10 + Math.floor(r() * 10);
  const W = bw, H = bh + topH;
  const pal = BUILD_PAL[Math.floor(r() * BUILD_PAL.length)];
  const hasSign = r() < 0.55;
  const sign = SIGNS[Math.floor(r() * SIGNS.length)];
  const neon = ['#ff3fa4', '#2de2e6', '#fff36b', '#9dff6b'][Math.floor(r() * 4)];
  return make(W, H, bw * 55, (g, { lit, litText }) => {
    const y0 = topH;
    px(g, 0, y0, bw, bh, pal[0]);
    px(g, bw - 5, y0, 5, bh, pal[1]);
    px(g, 0, y0, bw, 2, pal[2]);
    // étages
    for (let y = y0 + 6; y < H - 10; y += 8) {
      px(g, 0, y + 6, bw, 1, pal[1]);
      for (let x = 3; x < bw - 6; x += 6) {
        const on = r() < 0.42;
        if (on) lit(x, y, 3, 4, r() < 0.7 ? '#ffe9a8' : '#8af6ff');
        else px(g, x, y, 3, 4, '#2a1f3d');
      }
    }
    // porte + auvent
    px(g, bw / 2 - 4, H - 9, 8, 9, '#1b1228');
    lit(bw / 2 - 3, H - 8, 6, 1, '#ffd36b');
    px(g, bw / 2 - 7, H - 11, 14, 2, pal[1]);
    // sommet art déco
    if (deco === 1) {
      px(g, 4, topH / 2, bw - 8, topH / 2, pal[1]);
      px(g, 10, 0, bw - 20, topH / 2, pal[0]);
      lit(bw / 2 - 1, 0, 2, 2, '#ff2a4f');
    } else if (deco === 2) {
      px(g, bw / 2 - 1, 0, 2, topH, '#5a4d70');
      lit(bw / 2 - 1, 0, 2, 2, '#ff2a4f');
      px(g, 2, topH - 3, bw - 4, 3, pal[1]);
    }
    // enseigne néon
    if (hasSign) {
      const tw = textWidth(sign);
      if (tw + 6 <= bw) {
        const sy = y0 + 4 + Math.floor(r() * Math.max(1, bh * 0.3));
        px(g, bw / 2 - tw / 2 - 3, sy - 2, tw + 6, 9, '#140b22');
        litText(sign, bw / 2, sy, neon, 1, 0.5);
      }
    }
  });
}

// ---------------------------------------------------------------- Lampadaire
function lamp(side) {
  // side = -1 : lampadaire à gauche de la route (bras vers la droite)
  const W = 24, H = 80;
  return make(W, H, 900, (g, { lit }) => {
    const pole = side < 0 ? 4 : W - 6;
    px(g, pole, 6, 2, H - 6, '#3a3150');
    px(g, pole, 6, 1, H - 6, '#5e5280');
    px(g, pole - 1, H - 4, 4, 4, '#2a2238');
    const dir = side < 0 ? 1 : -1;
    for (let i = 0; i < 14; i++) px(g, pole + dir * i, 6 - Math.round(Math.sin((i / 14) * Math.PI) * 3), 2, 1, '#3a3150');
    const hx = side < 0 ? pole + 12 : pole - 15;
    px(g, hx, 5, 6, 2, '#241c33');
    lit(hx + 1, 7, 4, 2, '#fff3c4');
    lit(hx, 9, 6, 1, '#ffd36b');
  });
}

// ---------------------------------------------------------------- Panneaux pub
const BILL = [
  ['SUNSET', 'DRIVE'], ['VAPOR', 'FM 86.4'], ['NEON', 'DREAMS'], ['PALM', 'BEACH'],
  ['1986', 'FOREVER'], ['VHS', 'RENTAL'], ['WAVE', 'RIDER'], ['CHROME', 'CITY'],
];
function billboard(seed) {
  const r = rng(seed);
  const [l1, l2] = BILL[seed % BILL.length];
  const W = 100, H = 66;
  return make(W, H, 3000, (g, { lit, litText }) => {
    px(g, 16, 40, 4, 26, '#2a2238');
    px(g, 80, 40, 4, 26, '#2a2238');
    px(g, 0, 0, W, 44, '#120a1e');
    const grad = g.createLinearGradient(0, 2, 0, 42);
    const style = Math.floor(r() * 3);
    if (style === 0) { grad.addColorStop(0, '#2b0f54'); grad.addColorStop(1, '#ff4fa3'); }
    else if (style === 1) { grad.addColorStop(0, '#0d2b5e'); grad.addColorStop(1, '#2de2e6'); }
    else { grad.addColorStop(0, '#3a0d3f'); grad.addColorStop(1, '#ffb36b'); }
    g.fillStyle = grad; g.fillRect(2, 2, W - 4, 40);
    // soleil rayé
    for (let y = 0; y < 14; y++) {
      if (y > 7 && y % 3 === 0) continue;
      const hw = Math.sqrt(Math.max(0, 14 * 14 - (14 - y) * (14 - y)));
      px(g, 75 - hw / 1.4, 12 + y, (hw / 1.4) * 2, 1, y < 7 ? '#fff36b' : '#ff7aa8');
    }
    // grille au sol
    px(g, 2, 30, W - 4, 12, '#1a0b2e');
    for (let x = 2; x < W - 2; x += 8) px(g, x, 30, 1, 12, '#ff3fa4');
    for (let y = 30; y < 42; y += 4) px(g, 2, y, W - 4, 1, '#ff3fa4');
    litText(l1, 6, 6, '#ffffff', 2);
    litText(l2, 6, 19, '#2de2e6', 1);
    // néon autour
    lit(0, 0, W, 1, '#ff3fa4'); lit(0, 43, W, 1, '#ff3fa4');
    lit(0, 0, 1, 44, '#ff3fa4'); lit(W - 1, 0, 1, 44, '#ff3fa4');
  });
}

// ---------------------------------------------------------------- Panneaux routiers
function roadSign(lines, color = '#1d7a4b') {
  const tw = Math.max(...lines.map((l) => textWidth(l)));
  const W = tw + 10, bh = lines.length * 7 + 6, H = bh + 22;
  return make(W, H, W * 26, (g) => {
    px(g, 6, bh, 3, H - bh, '#4b4560');
    px(g, W - 9, bh, 3, H - bh, '#4b4560');
    px(g, 0, 0, W, bh, '#f2f2ff');
    px(g, 1, 1, W - 2, bh - 2, color);
    lines.forEach((l, i) => drawText(g, l, W / 2, 4 + i * 7, '#f2f2ff', 1, 0.5));
  });
}

// ---------------------------------------------------------------- Plage
function umbrella(seed) {
  const r = rng(seed);
  const cols = [['#ff4fa3', '#ffffff'], ['#2de2e6', '#ffffff'], ['#fff36b', '#ff7a59']][seed % 3];
  return make(36, 36, 1000, (g) => {
    px(g, 17, 10, 2, 26, '#e8e0d0');
    for (let y = 0; y < 10; y++) {
      const hw = 3 + y * 1.6;
      for (let x = -hw; x < hw; x++) {
        px(g, 18 + x, 2 + y, 1, 1, cols[(Math.floor((x + 20) / 4)) % 2]);
      }
    }
    px(g, 4 + r() * 4, 32, 14, 3, cols[0]);
  });
}

function lifeguard() {
  return make(48, 56, 1700, (g) => {
    for (const x of [8, 38]) px(g, x, 26, 3, 30, '#e8e0d0');
    px(g, 14, 30, 2, 26, '#d8cfbf');
    for (let i = 0; i < 6; i++) px(g, 16 + i * 3, 56 - i * 5, 8, 1, '#d8cfbf');
    px(g, 2, 22, 44, 4, '#f2f2ff');
    px(g, 4, 6, 40, 16, '#4fd1ff');
    for (let x = 6; x < 42; x += 6) px(g, x, 6, 3, 16, '#3ab3e0');
    px(g, 10, 9, 28, 7, '#1b4b66');
    px(g, 0, 2, 48, 4, '#ff4f6d');
    px(g, 6, 0, 36, 2, '#ff4f6d');
    drawText(g, 'SOS', 24, 23, '#ff4f6d', 1, 0.5);
  });
}

function cactus(seed) {
  const r = rng(seed);
  return make(26, 44, 800, (g) => {
    px(g, 10, 4, 6, 40, '#2f9e6e');
    px(g, 11, 4, 2, 40, '#5fd39a');
    const ah = 10 + r() * 10;
    px(g, 2, ah, 4, 14, '#2f9e6e'); px(g, 2, ah + 12, 9, 4, '#2f9e6e');
    px(g, 20, ah - 6, 4, 12, '#2f9e6e'); px(g, 15, ah + 4, 9, 4, '#2f9e6e');
    px(g, 12, 2, 2, 2, '#ff71ce');
  });
}

function rock(seed) {
  const r = rng(seed);
  return make(34, 18, 1000, (g) => {
    for (let y = 0; y < 18; y++) {
      const hw = Math.sqrt(Math.max(0, 1 - ((17 - y) / 17) ** 2)) * 16 * (0.8 + r() * 0.1);
      px(g, 17 - hw, y, hw * 2, 1, y < 6 ? '#8a6aa8' : y < 12 ? '#6a4e86' : '#4b3563');
    }
  });
}

function bush(seed) {
  const r = rng(seed);
  return make(34, 20, 900, (g) => {
    for (let i = 0; i < 14; i++) {
      const x = 4 + r() * 22, y = 4 + r() * 10, s = 5 + r() * 5;
      px(g, x, y, s, s, i % 3 ? '#1f7f6a' : '#2fb08a');
    }
    for (let i = 0; i < 4; i++) px(g, 6 + r() * 20, 4 + r() * 8, 2, 2, '#ff71ce');
  });
}

// ---------------------------------------------------------------- Voitures
export const CAR_COLORS = ['#ff4d6d', '#4dd2ff', '#ffd166', '#b967ff', '#06d6a0', '#f2f2f2', '#ff8c42', '#3a86ff', '#ff71ce'];

function shade(hexc, k) {
  const n = parseInt(hexc.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function carRear(color, type) {
  const W = 48, H = type === 2 ? 40 : 30;
  const world = type === 2 ? 1000 : 860;
  return make(W, H, world, (g, { lit }) => {
    const dark = shade(color, 0.6), light = shade(color, 1.3);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(1, H - 3, W - 2, 3);
    px(g, 3, H - 7, 8, 6, '#0d0a12'); px(g, W - 11, H - 7, 8, 6, '#0d0a12');
    if (type === 2) {
      px(g, 2, 2, W - 4, H - 8, color);
      px(g, 2, 2, W - 4, 2, light);
      px(g, 2, H - 10, W - 4, 3, dark);
      px(g, 8, 6, W - 16, 10, '#1a2340'); px(g, 9, 7, 8, 1, '#5a6aa0');
    } else {
      const cab = type === 0 ? 10 : 12;
      px(g, 9, 3, W - 18, cab, color);
      px(g, 11, 5, W - 22, cab - 3, '#1a2340');
      px(g, 12, 6, 7, 1, '#5a6aa0');
      px(g, 2, 3 + cab, W - 4, H - cab - 9, color);
      px(g, 2, 3 + cab, W - 4, 1, light);
      px(g, 2, H - 9, W - 4, 2, dark);
      if (type === 0) px(g, 4, 2 + cab, W - 8, 1, '#1b1228'); // aileron
    }
    // feux arrière
    const ty = H - 15;
    lit(3, ty, 9, 3, '#ff2a4f'); lit(W - 12, ty, 9, 3, '#ff2a4f');
    lit(4, ty, 3, 1, '#ffb0c0'); lit(W - 7, ty, 3, 1, '#ffb0c0');
    // plaque
    px(g, W / 2 - 6, H - 13, 12, 5, '#f2e9c9');
    px(g, W / 2 - 4, H - 11, 8, 1, '#3a3150');
    px(g, 2, H - 7, W - 4, 2, '#24202e');
  });
}

function carFront(color, type) {
  const W = 48, H = type === 2 ? 40 : 30;
  return make(W, H, type === 2 ? 1000 : 860, (g, { lit }) => {
    const dark = shade(color, 0.6), light = shade(color, 1.3);
    px(g, 3, H - 7, 8, 6, '#0d0a12'); px(g, W - 11, H - 7, 8, 6, '#0d0a12');
    const cab = type === 2 ? 14 : 11;
    px(g, 8, 2, W - 16, cab, color);
    px(g, 10, 4, W - 20, cab - 3, '#7fd8ff');
    px(g, 10, 4, W - 20, 2, '#c9f2ff');
    px(g, 2, 2 + cab, W - 4, H - cab - 8, color);
    px(g, 2, 2 + cab, W - 4, 1, light);
    px(g, 14, H - 13, W - 28, 4, dark);
    for (let x = 15; x < W - 15; x += 3) px(g, x, H - 12, 1, 2, '#1b1228');
    lit(3, H - 14, 9, 4, '#fffbe0'); lit(W - 12, H - 14, 9, 4, '#fffbe0');
    px(g, 2, H - 7, W - 4, 2, '#24202e');
  });
}

// ---------------------------------------------------------------- Décors de fond (parallaxe)
function periodicNoise(r, W, terms) {
  const ph = terms.map(() => r() * Math.PI * 2);
  return (x) => terms.reduce((s, [f, a], i) => s + Math.sin((x / W) * Math.PI * 2 * f + ph[i]) * a, 0);
}

function mountains(seed, W, H, fill, line, wire) {
  const r = rng(seed);
  const n = periodicNoise(r, W, [[2, 0.35], [3, 0.25], [5, 0.15], [9, 0.08], [17, 0.04]]);
  const [c, g] = canvas(W, H);
  const hs = [];
  for (let x = 0; x < W; x++) hs.push(H * (0.55 - n(x) * 0.6));
  for (let x = 0; x < W; x++) {
    const top = Math.max(2, Math.round(hs[x]));
    px(g, x, top, 1, H - top, fill);
    px(g, x, top, 1, 1, line);
  }
  // fil de fer : lignes verticales et courbes de niveau
  for (let x = 0; x < W; x += 12) {
    const top = Math.max(2, Math.round(hs[x]));
    px(g, x, top + 1, 1, H - top - 1, wire);
  }
  for (let k = 1; k < 5; k++) {
    for (let x = 0; x < W; x++) {
      const top = hs[x];
      const y = Math.round(top + (H - top) * (k / 5) * (k / 5));
      px(g, x, y, 1, 1, wire);
    }
  }
  return c;
}

function skyline(seed, W, H) {
  const r = rng(seed);
  const [c, g] = canvas(W, H);
  let x = 0;
  while (x < W) {
    const bw = 8 + Math.floor(r() * 18);
    const bh = 12 + Math.floor(r() * (H - 16));
    const w = Math.min(bw, W - x);
    px(g, x, H - bh, w, bh, r() < 0.5 ? '#1b0e33' : '#22123f');
    for (let yy = H - bh + 3; yy < H - 2; yy += 3) {
      for (let xx = x + 2; xx < x + w - 1; xx += 3) {
        if (r() < 0.25) px(g, xx, yy, 1, 1, r() < 0.5 ? '#ffcf6b' : '#7af7ff');
      }
    }
    if (r() < 0.2) { px(g, x + w / 2, H - bh - 6, 1, 6, '#3a2457'); px(g, x + w / 2, H - bh - 7, 1, 1, '#ff2a4f'); }
    if (r() < 0.15 && w > 10) px(g, x + 1, H - bh, w - 2, 1, '#ff3fa4');
    x += w + (r() < 0.3 ? Math.floor(r() * 4) : 0);
  }
  return c;
}

// ---------------------------------------------------------------- Construction
export function buildSprites() {
  const S = {};
  S.palms = [1, 2, 3, 4, 5, 6].map((s) => palm(100 + s));
  S.buildings = Array.from({ length: 14 }, (_, i) => building(300 + i * 7));
  S.lampL = lamp(-1);
  S.lampR = lamp(1);
  S.billboards = BILL.map((_, i) => billboard(i));
  S.signs = {
    la: roadSign(['LOS ANGELES', '12 MI']),
    downtown: roadSign(['DOWNTOWN', 'NEXT EXIT']),
    beach: roadSign(['PACIFIC COAST', 'BEACHES ->']),
    hills: roadSign(['SUNSET HILLS', 'SCENIC ROUTE'], '#7a3fa0'),
    canyon: roadSign(['CANYON ROAD', 'CURVES AHEAD'], '#b8781d'),
    speed: roadSign(['SPEED', 'LIMIT 65'], '#f2f2ff'),
  };
  // le panneau de limitation : texte sombre
  {
    const s = S.signs.speed, g = s.img.getContext('2d');
    g.fillStyle = '#f2f2ff'; g.fillRect(1, 1, s.img.width - 2, s.img.height - 24);
    drawText(g, 'SPEED', s.img.width / 2, 4, '#1b1228', 1, 0.5);
    drawText(g, 'LIMIT 65', s.img.width / 2, 11, '#1b1228', 1, 0.5);
  }
  S.umbrellas = [0, 1, 2].map((i) => umbrella(i));
  S.lifeguard = lifeguard();
  S.cacti = [0, 1, 2].map((i) => cactus(50 + i));
  S.rocks = [0, 1].map((i) => rock(70 + i));
  S.bushes = [0, 1, 2].map((i) => bush(80 + i));
  S.cars = [];
  CAR_COLORS.forEach((col, i) => {
    const type = i % 3;
    S.cars.push({ rear: carRear(col, type), front: carFront(col, type), type });
  });
  S.bg = {
    far: mountains(11, 640, 56, '#3b1a63', '#2de2e6', '#4d2680'),
    near: mountains(23, 800, 46, '#24103f', '#ff3fa4', '#3a1a5e'),
    city: skyline(37, 700, 64),
  };
  return S;
}
