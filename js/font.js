// Police bitmap 3x5 maison, pour un rendu 100% pixel.
const GLYPHS = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110',
  E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
  I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100',
  Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
  4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010',
  8: '111101111101111', 9: '111101111001110',
  ' ': '000000000000000', '.': '000000000000010', ',': '000000000010100', ':': '000010000010000',
  '-': '000000111000000', '!': '010010010000010', '?': '110001010000010', '/': '001001010100100',
  "'": '010010000000000', '%': '101001010100101', '+': '000010111010000', '*': '000101010101000',
  '>': '100010001010100', '<': '001010100010001', '#': '101111101111101', '(': '010100100100010',
  ')': '010001001001010', '=': '000111000111000', '_': '000000000000111', '~': '000011110000000',
};

function norm(str) {
  return String(str).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
}

export function textWidth(str, scale = 1) {
  const s = norm(str);
  return s.length ? (s.length * 4 - 1) * scale : 0;
}

// align: 0 = gauche, 0.5 = centré, 1 = droite
export function drawText(g, str, x, y, color, scale = 1, align = 0) {
  const s = norm(str);
  let cx = Math.round(x - textWidth(s, scale) * align);
  y = Math.round(y);
  g.fillStyle = color;
  for (const ch of s) {
    const bits = GLYPHS[ch] || GLYPHS['?'];
    for (let i = 0; i < 15; i++) {
      if (bits.charCodeAt(i) === 49) {
        g.fillRect(cx + (i % 3) * scale, y + ((i / 3) | 0) * scale, scale, scale);
      }
    }
    cx += 4 * scale;
  }
}

// Texte avec contour sombre (lisible sur tous les fonds)
export function drawTextOutlined(g, str, x, y, color, outline, scale = 1, align = 0) {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) {
    drawText(g, str, x + dx * scale, y + dy * scale, outline, scale, align);
  }
  drawText(g, str, x, y, color, scale, align);
}
