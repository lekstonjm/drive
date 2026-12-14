// Sunset Drive — boucle de jeu, physique, interface.
import { buildSprites } from './sprites.js';
import { buildTrack, buildCars, SEGMENT_LENGTH, ROAD_WIDTH, LANE_OFFSETS, ZONE_NAMES } from './track.js';
import { renderWorld, renderNight, paletteAt } from './render.js';
import { layoutCockpit, buildCockpitLayer, renderCockpit } from './cockpit.js';
import { Input } from './input.js';
import { Audio, STATIONS } from './audio.js';
import { clamp, increase, DEG } from './util.js';
import { drawText, drawTextOutlined } from './font.js';

const MAX_SPEED = SEGMENT_LENGTH * 60; // unités / s  (≈ 220 km/h)
const ACCEL = MAX_SPEED / 6;
const BRAKE = MAX_SPEED / 1.6;
const DECEL = MAX_SPEED / 12;
const OFFROAD_DECEL = MAX_SPEED * 0.7;
const OFFROAD_LIMIT = MAX_SPEED / 3;
const CENTRIFUGAL = 0.3;
const PLAYER_HALF = 0.21; // demi-largeur de notre voiture (en demi-largeurs de route)
const UNITS_PER_METER = 196;
const HOURS_PER_SECOND = 1 / 30; // 1 heure de jeu = 30 s

const $ = (id) => document.getElementById(id);
const cv = $('game');
const g = cv.getContext('2d');

const sprites = buildSprites();
const track = buildTrack(sprites);
const input = new Input();
const audio = new Audio();

const S = {
  view: { W: 0, H: 0, horizon: 0, F: 0 },
  track, sprites, input, audio,
  cars: buildCars(track, sprites, MAX_SPEED, 64),
  position: 0, speed: MAX_SPEED * 0.5, playerX: 0, playerZ: 400,
  cameraHeight: 650, bounce: 0,
  skyOffset: 0, time: 0, hour: 18.4, odo: 0,
  kmh: 0, rpm: 1, gear: 1, cityFactor: 0, wheelAngle: 0,
  radio: STATIONS[0], radioIdx: 0, radioTune: 0, musicOn: true,
  state: 'title', shake: 0, zone: null, banner: null, demo: true,
  demoLane: 1,
};

// ------------------------------------------------------------------ Réglages
const SETTINGS_KEY = 'sunset-drive-settings';
try { Object.assign(input.settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) { /* ignore */ }
let musicOn = input.settings.music !== false;
S.musicOn = musicOn;
S.radioIdx = clamp(input.settings.station | 0, 0, STATIONS.length - 1);
S.radio = STATIONS[S.radioIdx];
audio.station = S.radioIdx;
function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...input.settings, music: musicOn, station: S.radioIdx }));
}

// Changer de station (bouton pause, touche R, ou toucher l'autoradio)
function nextStation() {
  if (!musicOn) { musicOn = true; S.musicOn = true; audio.setMusic(true); updateMusicBtn(); }
  S.radioIdx = (S.radioIdx + 1) % STATIONS.length;
  S.radio = STATIONS[S.radioIdx];
  S.radioTune = 0.8;
  audio.setStation(S.radioIdx);
  saveSettings();
}
function updateMusicBtn() {
  const b = document.getElementById('btnMusic');
  if (b) b.textContent = musicOn ? 'Radio : ON' : 'Radio : OFF';
}

// Convertit un point écran en coordonnées du canvas (qui peut être tourné)
function toCanvas(clientX, clientY) {
  const r = cv.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const a = (-input.viewAngle() * Math.PI) / 180;
  const dx = clientX - cx, dy = clientY - cy;
  const rx = dx * Math.cos(a) - dy * Math.sin(a);
  const ry = dx * Math.sin(a) + dy * Math.cos(a);
  const k = cv.width / (parseFloat(cv.style.width) * (input.mode === 'tilt' ? 1.06 : 1));
  return [S.view.W / 2 + rx * k, S.view.H / 2 + ry * k];
}
function onRadio(clientX, clientY) {
  if (!CK || CK.L.radio.hidden) return false;
  const [x, y] = toCanvas(clientX, clientY);
  const R = CK.L.radio;
  return x >= R.x - 6 && x <= R.x + R.w + 6 && y >= R.y - 6 && y <= R.y + R.h + 6;
}

// ------------------------------------------------------------------ Vue / redimensionnement
let CK = null;
let dispKey = '';
function ensureView() {
  const swap = input.mode === 'tilt' && Math.abs(input.base) === 90;
  const vw = window.innerWidth, vh = window.innerHeight;
  const dispW = swap ? vh : vw, dispH = swap ? vw : vh;
  const key = dispW + 'x' + dispH;
  if (key !== dispKey) {
    dispKey = key;
    const H = 216;
    const W = clamp(Math.round((H * dispW) / dispH), 300, 560);
    cv.width = W; cv.height = H;
    cv.style.width = dispW + 'px';
    cv.style.height = Math.round((dispW * H) / W) + 'px';
    S.view = { W, H, horizon: Math.round(H * 0.37), F: H * 0.89 };
    const L = layoutCockpit(W, H);
    CK = { L, ...buildCockpitLayer(W, H, L) };
    g.imageSmoothingEnabled = false;
  }
  const portrait = dispW < dispH;
  $('rotate').hidden = !(portrait && S.state !== 'title');
  const ang = input.viewAngle();
  const sc = input.mode === 'tilt' ? 1.06 : 1;
  cv.style.transform = `translate(-50%,-50%) rotate(${ang.toFixed(2)}deg) scale(${sc})`;
}
window.addEventListener('orientationchange', () => input.onScreenRotated());
if (screen.orientation) screen.orientation.addEventListener?.('change', () => input.onScreenRotated());

// ------------------------------------------------------------------ Physique
function overlap(a, aw, b, bw) { return Math.abs(a - b) < aw + bw; }

function hit(strength) {
  S.shake = Math.max(S.shake, strength);
  audio.crash();
  if (navigator.vibrate) navigator.vibrate(strength > 0.6 ? [60, 30, 90] : 40);
}

function autopilot(seg, speedPct) {
  // conduite automatique pour l'écran titre
  for (const car of S.cars) {
    let d = car.z - (S.position + S.playerZ);
    if (d < 0) d += track.length;
    if (d < 3500 && Math.abs(car.offset - LANE_OFFSETS[S.demoLane]) < 0.4 && car.speed < S.speed) {
      S.demoLane = S.demoLane === 1 ? (Math.random() < 0.5 ? 0 : 2) : 1;
      break;
    }
  }
  const target = LANE_OFFSETS[S.demoLane];
  return {
    steer: clamp(speedPct * seg.curve * CENTRIFUGAL + (target - S.playerX) * 3, -1, 1),
    gas: speedPct < 0.62 ? 0.8 : 0,
    brake: 0,
  };
}

function updateCars(dt) {
  const len = track.length;
  for (const car of S.cars) {
    let desired = car.baseSpeed;
    // voiture devant dans la même voie ?
    let blocked = false;
    for (const o of S.cars) {
      if (o === car) continue;
      let d = o.z - car.z;
      if (d < 0) d += len;
      if (d < 1600 && Math.abs(o.offset - car.offset) < 0.4) {
        blocked = true;
        desired = Math.min(desired, o.speed * (d < 700 ? 0.9 : 1));
      }
    }
    // le joueur devant ?
    let dp = S.position + S.playerZ - car.z;
    if (dp < 0) dp += len;
    if (dp < 1400 && Math.abs(S.playerX - car.offset) < 0.5) {
      blocked = true;
      desired = Math.min(desired, S.speed * 0.95);
    }
    // changement de voie
    if (blocked && Math.abs(car.offset - car.targetOffset) < 0.02 && Math.random() < dt * 0.8) {
      const opts = [car.lane - 1, car.lane + 1].filter((l) => l >= 0 && l <= 2);
      const l = opts[Math.floor(Math.random() * opts.length)];
      const free = S.cars.every((o) => {
        if (o === car) return true;
        let d = o.z - car.z;
        if (d > len / 2) d -= len;
        if (d < -len / 2) d += len;
        return !(Math.abs(d) < 1500 && Math.abs(o.targetOffset - LANE_OFFSETS[l]) < 0.3);
      });
      if (free) { car.lane = l; car.targetOffset = LANE_OFFSETS[l]; }
    }
    car.offset += (car.targetOffset - car.offset) * Math.min(1, dt * 1.2);
    car.speed += (desired - car.speed) * Math.min(1, dt * 2);
    car.z = increase(car.z, dt * car.speed, len);
    const seg = track.find(car.z);
    if (seg !== car.seg) {
      const arr = car.seg.cars;
      arr.splice(arr.indexOf(car), 1);
      seg.cars.push(car);
      car.seg = seg;
    }
  }
}

function update(dt) {
  S.time += dt;
  S.hour = (S.hour + dt * HOURS_PER_SECOND) % 24;
  input.update(dt);

  const seg = track.find(S.position + S.playerZ);
  const speedPct = S.speed / MAX_SPEED;
  let steer = input.steerOut, gas = input.throttle, brake = input.brake;
  if (S.state === 'title') ({ steer, gas, brake } = autopilot(seg, speedPct));

  const dx = dt * 2 * speedPct;
  S.position = increase(S.position, dt * S.speed, track.length);
  S.playerX += dx * steer;
  S.playerX -= dx * speedPct * seg.curve * CENTRIFUGAL;

  if (gas > 0) S.speed += ACCEL * gas * (1 - speedPct * 0.55) * dt;
  if (brake > 0) S.speed -= BRAKE * brake * dt;
  S.speed -= DECEL * (1 - gas) * dt;

  // hors-piste
  const ax = Math.abs(S.playerX);
  const offroad = ax > 1.05;
  S.bounce = 0;
  if (offroad) {
    if (S.speed > OFFROAD_LIMIT) S.speed -= OFFROAD_DECEL * dt;
    S.bounce = (Math.random() - 0.5) * 40 * speedPct;
    S.shake = Math.max(S.shake, 0.15 * speedPct);
    if (navigator.vibrate && S.state === 'play' && Math.random() < dt * 4) navigator.vibrate(20);
    for (const sp of seg.sprites) {
      if (sp.hitW > 0 && overlap(S.playerX, PLAYER_HALF, sp.hitC, sp.hitW)) {
        S.speed = Math.min(S.speed, MAX_SPEED / 6);
        S.position = increase(seg.p1.world.z, -S.playerZ - 20, track.length);
        hit(0.8);
        break;
      }
    }
  } else if (ax > 0.97) {
    S.bounce = (Math.random() - 0.5) * 12 * speedPct; // bandes rugueuses
  }

  // voitures
  for (const car of [...seg.cars, ...track.segments[(seg.index + 1) % track.segments.length].cars]) {
    let d = car.z - (S.position + S.playerZ);
    if (d < -track.length / 2) d += track.length;
    if (d > -60 && d < 120 && S.speed > car.speed && overlap(S.playerX, PLAYER_HALF, car.offset, (car.sprite.w / ROAD_WIDTH) * 0.45)) {
      S.speed = car.speed * 0.75;
      S.position = increase(car.z, -S.playerZ - 80, track.length);
      S.playerX += S.playerX < car.offset ? -0.08 : 0.08;
      hit(1);
      break;
    }
  }

  const maxX = seg.zone === 'coast' ? 2.9 : 3.4;
  S.playerX = clamp(S.playerX, -3.4, maxX);
  S.speed = clamp(S.speed, 0, MAX_SPEED);

  S.skyOffset += seg.curve * dt * S.speed / SEGMENT_LENGTH * 0.0011;
  S.cityFactor += ((seg.zone === 'city' || seg.zone === 'blvd' || seg.zone === 'freeway' ? 1 : 0) - S.cityFactor) * Math.min(1, dt * 0.6);
  S.shake = Math.max(0, S.shake - dt * 2.5);

  updateCars(dt);

  // compteurs
  const sp = S.speed / MAX_SPEED;
  S.kmh = sp * 220;
  const gears = [0, 0.16, 0.34, 0.54, 0.76, 1.01];
  let gear = 1;
  while (gear < 5 && sp > gears[gear]) gear++;
  const lo = gears[gear - 1], hi = gears[gear];
  S.gear = gear;
  const targetRpm = 1.1 + 5.6 * clamp((sp - lo) / (hi - lo), 0, 1) + gas * 0.6;
  S.rpm += (targetRpm - S.rpm) * Math.min(1, dt * 6);
  if (S.state === 'play') S.odo += (S.speed * dt) / UNITS_PER_METER / 1000;

  // volant
  if (input.mode === 'tilt' && S.state === 'play') S.wheelAngle = clamp(input.roll, -120, 120) * DEG;
  else S.wheelAngle = steer * 100 * DEG;

  // changement de zone
  if (seg.zone !== S.zone) {
    S.zone = seg.zone;
    if (S.state === 'play') S.banner = { text: ZONE_NAMES[seg.zone], t: 0 };
  }
  if (S.radioTune > 0) S.radioTune -= dt;
  if (S.banner) { S.banner.t += dt; if (S.banner.t > 4.5) S.banner = null; }

  audio.update(sp, S.rpm, gas, offroad);
}

// ------------------------------------------------------------------ Rendu
function render() {
  ensureView();
  const { W, H } = S.view;
  S.pal = paletteAt(S.hour);
  g.save();
  if (S.shake > 0) g.translate(Math.round((Math.random() - 0.5) * S.shake * 6), Math.round((Math.random() - 0.5) * S.shake * 4));
  renderWorld(g, S);
  renderNight(g, S);
  renderCockpit(g, S, CK);
  g.restore();

  if (S.banner) {
    const t = S.banner.t;
    const a = t < 0.4 ? t / 0.4 : t > 3.8 ? Math.max(0, (4.5 - t) / 0.7) : 1;
    g.globalAlpha = a;
    const y = Math.round(S.view.H * 0.2);
    g.fillStyle = 'rgba(20,8,40,0.55)';
    g.fillRect(0, y - 5, W, 22);
    drawTextOutlined(g, S.banner.text, W / 2, y, '#ff71ce', '#1a0b2e', 2, 0.5);
    g.globalAlpha = 1;
  }
  if (S.state === 'play' && input.mode === 'touch' && S.time - startTime < 8) {
    g.globalAlpha = 0.7;
    drawTextOutlined(g, '< GLISSER POUR TOURNER >', W * 0.25, H * 0.45, '#2de2e6', '#1a0b2e', 1, 0.5);
    drawTextOutlined(g, 'GAZ', W * 0.75, H * 0.3, '#06d6a0', '#1a0b2e', 2, 0.5);
    drawTextOutlined(g, 'FREIN', W * 0.75, H * 0.55, '#ff2a4f', '#1a0b2e', 2, 0.5);
    g.globalAlpha = 1;
  }
  if (S.state === 'calib') {
    g.fillStyle = 'rgba(10,4,24,0.55)';
    g.fillRect(0, H * 0.22, W, 46);
    drawTextOutlined(g, 'TIENS LE TELEPHONE COMME UN VOLANT', W / 2, H * 0.22 + 6, '#2de2e6', '#1a0b2e', 1, 0.5);
    drawTextOutlined(g, 'POSITION CONFORTABLE ... ' + Math.ceil(calibLeft), W / 2, H * 0.22 + 16, '#fff36b', '#1a0b2e', 1, 0.5);
    drawTextOutlined(g, 'PENCHE EN AVANT = GAZ  /  EN ARRIERE = FREIN', W / 2, H * 0.22 + 28, '#ff71ce', '#1a0b2e', 1, 0.5);
  }
}

// ------------------------------------------------------------------ Boucle
let last = performance.now();
let acc = 0;
let startTime = 0;
let calibLeft = 0;
const STEP = 1 / 60;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (S.state === 'calib') {
    calibLeft -= dt;
    // l'image tourne déjà avec le téléphone pendant le calibrage
    input.update(dt);
    S.wheelAngle = clamp(input.roll, -120, 120) * DEG;
    S.time += dt;
    if (calibLeft <= 0) {
      if (input.calibrate()) beginPlay();
      else calibLeft = 1.5;
    }
  } else if (S.state === 'play' || S.state === 'title') {
    acc += dt;
    while (acc >= STEP) { update(STEP); acc -= STEP; }
  }
  render();
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ Interface
function show(id, on) { $(id).hidden = !on; }
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast.tm);
  toast.tm = setTimeout(() => t.classList.remove('on'), 3500);
}

let wakeLock = null;
async function goFullscreen() {
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
  } catch (e) { /* ignore */ }
  try { await screen.orientation.lock('landscape'); } catch (e) { /* ignore */ }
  try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* ignore */ }
}

function resetRun() {
  S.position = 0;
  S.speed = 0;
  S.playerX = LANE_OFFSETS[1];
  S.hour = 17.6;
  S.odo = 0;
  S.zone = null;
  S.shake = 0;
}

function beginPlay() {
  S.state = 'play';
  startTime = S.time;
  show('pauseBtn', true);
  if (input.mode === 'tilt') toast('Penche en avant pour accélérer, en arrière pour freiner');
}

async function start(mode) {
  audio.start();
  audio.setMusic(musicOn);
  const motionP = mode === 'tilt' ? input.enableMotion() : null;
  goFullscreen();
  show('title', false);
  resetRun();
  if (mode === 'tilt') {
    await motionP;
    const ok = await input.waitForMotion(1000);
    if (!ok) {
      toast('Capteurs indisponibles : passage en mode tactile');
      mode = 'ontouchstart' in window ? 'touch' : 'keys';
    }
  }
  input.mode = mode;
  if (mode === 'tilt') {
    S.state = 'calib';
    calibLeft = 3;
  } else {
    beginPlay();
  }
}

function pause() {
  if (S.state !== 'play') return;
  S.state = 'pause';
  audio.suspend();
  show('pause', true);
  show('pauseBtn', false);
  $('btnRecal').hidden = input.mode !== 'tilt';
}
function resume() {
  show('pause', false);
  audio.resume();
  last = performance.now();
  if (input.mode === 'tilt') { S.state = 'calib'; calibLeft = 2; }
  else beginPlay();
}

$('btnTilt').onclick = () => start('tilt');
$('btnTouch').onclick = () => start('touch');
$('btnKeys').onclick = () => start('keys');
$('pauseBtn').onclick = pause;
$('btnResume').onclick = resume;
$('btnRecal').onclick = () => { show('pause', false); audio.resume(); S.state = 'calib'; calibLeft = 3; };
$('btnMusic').onclick = () => {
  musicOn = !musicOn;
  S.musicOn = musicOn;
  audio.setMusic(musicOn);
  updateMusicBtn();
  saveSettings();
};
$('btnStation').onclick = () => {
  nextStation();
  toast(S.radio.freq + ' · ' + S.radio.name);
};
$('btnQuit').onclick = () => {
  show('pause', false);
  audio.resume();
  input.mode = 'keys';
  S.state = 'title';
  show('title', true);
};
$('btnMusic').textContent = musicOn ? 'Radio : ON' : 'Radio : OFF';

// réglages
const bindCheck = (id, key) => {
  const el = $(id);
  el.checked = !!input.settings[key];
  el.onchange = () => { input.settings[key] = el.checked; saveSettings(); };
};
bindCheck('optInvSteer', 'invertSteer');
bindCheck('optInvPedals', 'invertPedals');
bindCheck('optAutoGas', 'autoGas');
const sens = $('optSens');
sens.value = input.settings.sensitivity;
sens.oninput = () => { input.settings.sensitivity = parseFloat(sens.value); saveSettings(); };

document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (S.state === 'play') pause(); else if (S.state === 'pause') resume(); }
  if (e.code === 'Enter' && S.state === 'title') start('keys');
  if (e.code === 'KeyR' && S.state === 'play') nextStation();
});
input.attachTouch(cv, (x, y) => S.state === 'play' && onRadio(x, y));
// toucher l'autoradio change de station (souris, ou doigt hors mode tactile)
cv.addEventListener('pointerdown', (e) => {
  if (S.state === 'play' && onRadio(e.clientX, e.clientY)) nextStation();
});
document.addEventListener('touchmove', (e) => { if (S.state === 'play') e.preventDefault(); }, { passive: false });

// le mode tactile/inclinaison est mis en avant sur mobile
if (!('ontouchstart' in window)) $('btnKeys').classList.add('primary');

// service worker (PWA hors-ligne)
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// exposé pour le débogage / les tests
window.__game = { S, input };

requestAnimationFrame(frame);
