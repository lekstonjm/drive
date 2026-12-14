// Génère les icônes PNG de la PWA (node tools/make-icons.mjs)
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const draw = (size, maskable) => {
  const c = document.createElement('canvas');
  const P = 64; // dessin en 64x64 puis agrandi : rendu pixel
  c.width = P; c.height = P;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 40);
  sky.addColorStop(0, '#1d0f4a'); sky.addColorStop(0.6, '#a8308a'); sky.addColorStop(1, '#ff7a59');
  g.fillStyle = sky; g.fillRect(0, 0, P, 40);
  // soleil rayé
  for (let y = 0; y < 22; y++) {
    if (y > 11 && y % 3 === 0) continue;
    const dy = y - 11;
    const hw = Math.sqrt(Math.max(0, 121 - dy * dy));
    g.fillStyle = y < 11 ? '#fff36b' : '#ff5f9e';
    g.fillRect(Math.round(32 - hw), 18 + y, Math.round(hw * 2), 1);
  }
  g.fillStyle = '#1a0b2e'; g.fillRect(0, 40, P, 24);
  // route
  g.fillStyle = '#2e2540';
  g.beginPath(); g.moveTo(30, 40); g.lineTo(34, 40); g.lineTo(58, 64); g.lineTo(6, 64); g.fill();
  g.fillStyle = '#ff3fa4';
  for (const [a, b] of [[30, 6], [34, 58]]) { g.beginPath(); g.moveTo(a, 40); g.lineTo(a + (a < 32 ? -0.5 : 0.5), 40); g.lineTo(b + (a < 32 ? -3 : 3), 64); g.lineTo(b, 64); g.fill(); }
  g.fillStyle = '#f2f2ff';
  g.fillRect(31, 46, 2, 3); g.fillRect(31, 53, 2, 5);
  // grille
  g.fillStyle = '#2de2e6';
  for (const y of [42, 46, 52, 60]) { g.fillRect(0, y, 10 - (y - 40) * 0.2, 1); g.fillRect(54 + (y - 40) * 0.2, y, 10, 1); }
  // palmier
  g.fillStyle = '#120626';
  for (let y = 18; y < 64; y++) g.fillRect(Math.round(10 + ((64 - y) / 46) ** 2 * 4), y, 2, 1);
  for (const [dx, dy] of [[-9, 3], [-7, -2], [0, -4], [6, -2], [9, 3], [4, 5], [-4, 5]]) {
    g.strokeStyle = '#120626'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(14, 18); g.quadraticCurveTo(14 + dx * 0.6, 18 + dy - 3, 14 + dx, 18 + dy + 2); g.stroke();
  }
  const out = document.createElement('canvas');
  out.width = size; out.height = size;
  const o = out.getContext('2d');
  o.imageSmoothingEnabled = false;
  o.fillStyle = '#1a0b2e'; o.fillRect(0, 0, size, size);
  const m = maskable ? size * 0.1 : 0;
  o.drawImage(c, m, m, size - 2 * m, size - 2 * m);
  return out.toDataURL('image/png');
};

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, mask] of [['icon-192', 192, false], ['icon-512', 512, false], ['icon-maskable-512', 512, true]]) {
  const url = await page.evaluate(`(${draw})(${size}, ${mask})`);
  writeFileSync(new URL(`../icons/${name}.png`, import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();
console.log('icônes générées');
