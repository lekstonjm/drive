// Contrôles : inclinaison du téléphone (volant), tactile, clavier.
//
// Le téléphone est tenu en paysage comme un volant :
//  - rotation autour de l'axe perpendiculaire à l'écran  => direction
//    (et l'image est contre-tournée pour que l'horizon reste horizontal)
//  - écran penché vers l'avant (haut de l'écran qui s'éloigne) => accélérer
//  - écran penché vers l'arrière => freiner
// On utilise le vecteur gravité (devicemotion), ce qui rend les deux axes
// indépendants : on peut freiner en plein virage.
import { clamp, DEG } from './util.js';

const STEER_MAX_DEG = 32; // angle pour braquer à fond
const STEER_DEAD_DEG = 2;
const PITCH_DEAD_DEG = 4;

function screenAngle() {
  if (typeof window.orientation === 'number') return window.orientation;
  if (screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle;
  return 0;
}

export class Input {
  constructor() {
    this.mode = 'keys'; // 'tilt' | 'touch' | 'keys'
    this.steer = 0;
    this.throttle = 0;
    this.brake = 0;
    this.keys = {};
    this.settings = { invertSteer: false, invertPedals: false, sensitivity: 1, autoGas: false };

    // capteurs
    this.g = null; // gravité filtrée dans le repère écran
    this.motionCount = 0;
    this.fix = 1; // 1 normal, -1 vecteur inversé (certains navigateurs)
    this.flipXY = false;
    this.base = 0; // orientation de base (0 / ±90) si l'OS ne pivote pas l'écran
    this.neutralPitch = 25;
    this.calibrated = false;
    this.phi = 0; // angle total de l'écran par rapport à la verticale (deg)
    this.roll = 0; // angle de volant (deg)
    this.pitch = 0;
    this.samples = [];

    // tactile
    this.touches = new Map();
    this.touchSteer = 0;
    this.touchGas = false;
    this.touchBrake = false;

    this._onMotion = this._onMotion.bind(this);
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => (this.keys[e.code] = false));
  }

  // À appeler depuis un geste utilisateur (iOS demande la permission)
  async enableMotion() {
    // on écoute dans tous les cas : c'est l'arrivée d'événements qui décide
    window.removeEventListener('devicemotion', this._onMotion);
    window.addEventListener('devicemotion', this._onMotion);
    try {
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        return (await DeviceMotionEvent.requestPermission()) === 'granted';
      }
    } catch (e) {
      return false;
    }
    return true;
  }

  waitForMotion(ms = 1200) {
    const start = this.motionCount;
    return new Promise((resolve) => setTimeout(() => resolve(this.motionCount > start + 2), ms));
  }

  _onMotion(e) {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null || a.y == null || a.z == null) return;
    this.motionCount++;
    const r = screenAngle() * DEG;
    const c = Math.cos(r), s = Math.sin(r);
    let sx = (a.x * c - a.y * s) * this.fix;
    let sy = (a.x * s + a.y * c) * this.fix;
    const sz = a.z * this.fix;
    if (this.flipXY) { sx = -sx; sy = -sy; }
    if (!this.g) this.g = [sx, sy, sz];
    const k = 0.22;
    this.g[0] += (sx - this.g[0]) * k;
    this.g[1] += (sy - this.g[1]) * k;
    this.g[2] += (sz - this.g[2]) * k;
    this._computeAngles();
    this.samples.push([this.phi, this.pitch, sx, sy, sz]);
    if (this.samples.length > 40) this.samples.shift();
  }

  _computeAngles() {
    const [x, y, z] = this.g;
    this.phi = Math.atan2(-x, y) / DEG; // + = téléphone tourné dans le sens horaire
    this.pitch = Math.atan2(z, Math.hypot(x, y)) / DEG; // + = écran tourné vers le ciel
    // orientation de base avec hystérésis (gère l'écran verrouillé en portrait)
    let rel = this.phi - this.base;
    rel = ((rel + 540) % 360) - 180;
    if (Math.abs(rel) > 65) {
      const cand = Math.round(this.phi / 90) * 90;
      this.base = clamp(cand, -90, 90);
      rel = ((this.phi - this.base + 540) % 360) - 180;
    }
    this.roll = rel;
  }

  onScreenRotated() {
    // l'OS a pivoté l'écran : on réévalue la base au prochain échantillon
    this.g = null;
    this.base = 0;
  }

  // Calibrage : on mémorise la position "neutre" du joueur
  calibrate() {
    if (!this.samples.length) return false;
    const n = this.samples.length;
    let sy = 0, sz = 0;
    for (const s of this.samples) { sy += s[3]; sz += s[4]; }
    sy /= n; sz /= n;
    // si la verticale semble inversée, c'est une convention capteur différente
    const phi = this.phi;
    if (Math.abs(phi) > 135) {
      if (sz < 0) this.fix = -this.fix;
      else this.flipXY = !this.flipXY;
      this.g = null;
      this.samples = [];
      return false; // il faut recommencer avec les nouvelles conventions
    }
    this.base = clamp(Math.round(phi / 90) * 90, -90, 90);
    this._computeAngles();
    this.neutralPitch = this.pitch;
    this.calibrated = true;
    return true;
  }

  // Angle (deg) dont il faut tourner l'image pour qu'elle reste horizontale
  viewAngle() {
    if (this.mode !== 'tilt' || !this.g) return 0;
    return -(this.base + clamp(this.roll, -70, 70));
  }

  // ------------------------------------------------------------ tactile
  attachTouch(el, isButton) {
    const handle = (e) => {
      if (this.mode !== 'touch') return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      for (const t of e.changedTouches) {
        const x = (t.clientX - rect.left) / rect.width;
        const y = (t.clientY - rect.top) / rect.height;
        if (e.type === 'touchstart') {
          // un appui sur un bouton du tableau de bord n'est pas une pédale
          if (isButton && isButton(t.clientX, t.clientY)) continue;
          this.touches.set(t.identifier, { x0: x, x, y });
        }
        else if (e.type === 'touchmove') {
          const o = this.touches.get(t.identifier);
          if (o) { o.x = x; o.y = y; }
        } else this.touches.delete(t.identifier);
      }
      this.touchSteer = 0; this.touchGas = false; this.touchBrake = false;
      for (const o of this.touches.values()) {
        if (o.x0 < 0.5) this.touchSteer = clamp((o.x - o.x0) * 6, -1, 1);
        else if (o.y < 0.62) this.touchGas = true;
        else this.touchBrake = true;
      }
    };
    for (const ev of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) el.addEventListener(ev, handle, { passive: false });
  }

  // ------------------------------------------------------------ mise à jour
  update(dt) {
    const set = this.settings;
    let steer = 0, gas = 0, brake = 0;
    if (this.mode === 'tilt' && this.g) {
      const max = STEER_MAX_DEG / set.sensitivity;
      let r = this.roll;
      r = Math.sign(r) * Math.max(0, Math.abs(r) - STEER_DEAD_DEG);
      steer = clamp(r / max, -1, 1);
      steer = Math.sign(steer) * Math.pow(Math.abs(steer), 1.25);
      let rel = this.pitch - this.neutralPitch;
      if (set.invertPedals) rel = -rel;
      gas = clamp((rel - PITCH_DEAD_DEG) / 16, 0, 1);
      brake = clamp((-rel - PITCH_DEAD_DEG) / 14, 0, 1);
      this.steer = steer;
    } else if (this.mode === 'touch') {
      this.steer += (this.touchSteer - this.steer) * Math.min(1, dt * 12);
      steer = this.steer;
      gas = this.touchGas ? 1 : 0;
      brake = this.touchBrake ? 1 : 0;
    }
    // le clavier marche toujours (pratique sur ordinateur)
    const k = this.keys;
    const kl = k.ArrowLeft || k.KeyA || k.KeyQ;
    const kr = k.ArrowRight || k.KeyD;
    const ku = k.ArrowUp || k.KeyW || k.KeyZ;
    const kd = k.ArrowDown || k.KeyS || k.Space;
    if (kl || kr || this.mode === 'keys') {
      const target = (kr ? 1 : 0) - (kl ? 1 : 0);
      this.kSteer = (this.kSteer || 0) + (target - (this.kSteer || 0)) * Math.min(1, dt * (target ? 5 : 8));
      if (kl || kr || this.mode === 'keys') steer = this.kSteer;
    }
    if (ku) gas = 1;
    if (kd) brake = 1;
    if (set.autoGas && !brake) gas = Math.max(gas, 0.65);
    if (set.invertSteer) steer = -steer;
    this.steerOut = steer;
    this.throttle = gas;
    this.brake = brake;
  }
}
