// Construction du circuit : une boucle autour de Los Angeles.
// Côte Pacifique -> canyon -> collines -> freeway -> downtown -> boulevard des palmiers -> côte.
import { easeIn, easeInOut, rng } from './util.js';

export const SEGMENT_LENGTH = 200;
export const ROAD_WIDTH = 2000; // demi-largeur
export const LANES = 3;
export const LANE_OFFSETS = [-2 / 3, 0, 2 / 3];

export const ZONE_NAMES = {
  coast: 'PACIFIC COAST HWY',
  canyon: 'CANYON ROAD',
  hills: 'SUNSET HILLS',
  freeway: 'FREEWAY 10',
  city: 'DOWNTOWN L.A.',
  blvd: 'PALM BOULEVARD',
};

const LEN = { short: 25, medium: 50, long: 100 };
const CURVE = { easy: 2, medium: 4, hard: 6 };
const HILL = { low: 600, medium: 1400, high: 2600 };

export function buildTrack(sprites) {
  const segments = [];
  let zone = 'coast';

  const lastY = () => (segments.length ? segments[segments.length - 1].p2.world.y : 0);

  function addSegment(curve, y) {
    const n = segments.length;
    segments.push({
      index: n,
      p1: { world: { y: lastY(), z: n * SEGMENT_LENGTH }, camera: {}, screen: {} },
      p2: { world: { y, z: (n + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
      curve,
      zone,
      sprites: [],
      cars: [],
      clip: 0,
      fog: 0,
    });
  }

  // hauteur exprimée en unités monde (delta)
  function addRoad(enter, hold, leave, curve, dy = 0) {
    const startY = lastY();
    const endY = startY + dy;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }
  const straight = (n = LEN.medium, dy = 0) => addRoad(n, n, n, 0, dy);
  const curve = (n, c, dy = 0) => addRoad(n, n, n, c, dy);
  function sCurves(c = CURVE.medium, dy = 0) {
    addRoad(LEN.medium, LEN.medium, LEN.medium, -c * 0.5, dy * 0.3);
    addRoad(LEN.medium, LEN.medium, LEN.medium, c, dy * 0.4);
    addRoad(LEN.medium, LEN.medium, LEN.medium, c * 0.5, dy * 0.3);
    addRoad(LEN.medium, LEN.medium, LEN.medium, -c, 0);
  }
  function bumps() {
    for (const dy of [300, -200, 400, -300, 200, -400]) addRoad(10, 10, 10, 0, dy);
  }

  // --- Pacific Coast Highway : longues courbes face au soleil couchant
  zone = 'coast';
  straight(LEN.long);
  curve(LEN.long, -CURVE.easy, HILL.low);
  straight(LEN.medium, -HILL.low);
  curve(LEN.long, CURVE.easy * 0.6, 0);
  sCurves(CURVE.easy, HILL.low);
  curve(LEN.long, -CURVE.easy, -HILL.low);
  straight(LEN.long);

  // --- Canyon : ça monte, désert néon
  zone = 'canyon';
  curve(LEN.medium, CURVE.medium, HILL.medium);
  curve(LEN.medium, -CURVE.medium, HILL.medium);
  bumps();
  curve(LEN.long, CURVE.hard * 0.8, HILL.medium);
  straight(LEN.short, -HILL.low);
  curve(LEN.medium, -CURVE.hard * 0.7, HILL.low);

  // --- Sunset Hills : lacets, montées et descentes
  zone = 'hills';
  curve(LEN.medium, CURVE.medium, HILL.high);
  curve(LEN.medium, -CURVE.hard, -HILL.medium);
  straight(LEN.short, HILL.medium);
  sCurves(CURVE.hard, -HILL.low);
  curve(LEN.long, CURVE.medium, HILL.high);
  addRoad(LEN.short, LEN.short, LEN.short, 0, -HILL.medium);
  addRoad(LEN.short, LEN.short, LEN.short, 0, HILL.low);
  curve(LEN.medium, -CURVE.medium, -HILL.medium);

  // --- Freeway : grande descente vers la ville
  zone = 'freeway';
  addRoad(LEN.long, LEN.long, LEN.long, CURVE.easy * 0.5, -HILL.high * 1.5);
  straight(LEN.medium, -HILL.medium);
  curve(LEN.long, -CURVE.easy, -HILL.low);

  // --- Downtown : plat, virages d'avenues
  zone = 'city';
  const cityTarget = 0;
  straight(LEN.medium, cityTarget - lastY());
  curve(LEN.short, CURVE.hard, 0);
  straight(LEN.long);
  curve(LEN.short, -CURVE.hard, 0);
  straight(LEN.medium, 200);
  addRoad(LEN.short, LEN.short, LEN.short, 0, -200);
  curve(LEN.medium, CURVE.medium, 0);
  straight(LEN.long);
  curve(LEN.short, -CURVE.hard, 0);
  straight(LEN.medium);

  // --- Boulevard des palmiers : on redescend vers l'océan
  zone = 'blvd';
  curve(LEN.medium, CURVE.easy, HILL.low);
  straight(LEN.long, -HILL.low);
  curve(LEN.medium, -CURVE.easy, 0);

  // --- Retour sur la côte, on referme la boucle à l'altitude 0
  zone = 'coast';
  curve(LEN.long, CURVE.easy, 0);
  straight(LEN.long, -lastY());

  placeSprites(segments, sprites);

  return {
    segments,
    length: segments.length * SEGMENT_LENGTH,
    find: (z) => segments[Math.floor(z / SEGMENT_LENGTH) % segments.length],
  };
}

function placeSprites(segments, S) {
  const r = rng(4242);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  // hit = fraction de la largeur du sprite qui est solide (0 = traversable)
  const add = (seg, spr, offset, hit = 1) => {
    const ww = spr.w / 2000;
    const center = offset < 0 ? offset - ww / 2 : offset + ww / 2;
    seg.sprites.push({ s: spr, offset, hitC: center, hitW: (ww * hit) / 2 });
  };

  let prevZone = null;
  segments.forEach((seg, i) => {
    const z = seg.zone;
    if (z !== prevZone) {
      // panneau à l'entrée de chaque zone
      const sign = { coast: S.signs.beach, canyon: S.signs.canyon, hills: S.signs.hills, freeway: S.signs.la, city: S.signs.downtown, blvd: S.signs.speed }[z];
      if (sign && i > 0) add(seg, sign, 1.2);
      prevZone = z;
      return;
    }
    switch (z) {
      case 'coast':
        if (i % 14 === 0) add(seg, pick(S.palms), -1.3 - r() * 1.2, 0.12);
        if (i % 22 === 7) add(seg, pick(S.palms), 1.25 + r() * 0.2, 0.12);
        if (i % 37 === 11) add(seg, pick(S.umbrellas), 1.8 + r() * 0.8, 0);
        if (i % 260 === 130) add(seg, S.lifeguard, 2.0, 0.6);
        if (i % 300 === 50) add(seg, pick(S.billboards), -1.4, 0.9);
        if (i % 9 === 3 && r() < 0.4) add(seg, pick(S.bushes), -1.2 - r() * 2, 0);
        break;
      case 'canyon':
        if (i % 11 === 0) add(seg, pick(S.cacti), (r() < 0.5 ? -1 : 1) * (1.3 + r() * 2.5), 0.4);
        if (i % 17 === 5) add(seg, pick(S.rocks), (r() < 0.5 ? -1 : 1) * (1.2 + r() * 3), 0.9);
        if (i % 140 === 70) add(seg, pick(S.billboards), r() < 0.5 ? -1.3 : 1.3, 0.9);
        break;
      case 'hills':
        if (i % 13 === 0) add(seg, pick(S.palms), (r() < 0.5 ? -1 : 1) * (1.3 + r() * 1.5), 0.12);
        if (i % 7 === 3) add(seg, pick(S.bushes), (r() < 0.5 ? -1 : 1) * (1.15 + r() * 2.5), 0);
        if (i % 29 === 9) add(seg, pick(S.rocks), (r() < 0.5 ? -1 : 1) * (1.4 + r() * 2), 0.9);
        if (i % 160 === 40) add(seg, pick(S.billboards), r() < 0.5 ? -1.3 : 1.3, 0.9);
        break;
      case 'freeway':
        if (i % 20 === 0) { add(seg, S.lampL, -1.15, 0.15); add(seg, S.lampR, 1.15, 0.15); }
        if (i % 70 === 35) add(seg, pick(S.billboards), r() < 0.5 ? -1.4 : 1.4, 0.9);
        if (i % 19 === 9) add(seg, pick(S.palms), (r() < 0.5 ? -1 : 1) * (1.8 + r() * 2), 0.12);
        break;
      case 'city':
        if (i % 7 === 0) add(seg, pick(S.buildings), -(1.75 + r() * 0.5), 1);
        if (i % 7 === 3) add(seg, pick(S.buildings), 1.75 + r() * 0.5, 1);
        if (i % 16 === 8) { add(seg, S.lampL, -1.25, 0.15); add(seg, S.lampR, 1.25, 0.15); }
        if (i % 40 === 20) add(seg, pick(S.palms), r() < 0.5 ? -1.45 : 1.45, 0.12);
        break;
      case 'blvd':
        if (i % 8 === 0) { add(seg, pick(S.palms), -1.3, 0.12); add(seg, pick(S.palms), 1.3, 0.12); }
        if (i % 24 === 12) { add(seg, S.lampL, -1.2, 0.15); add(seg, S.lampR, 1.2, 0.15); }
        if (i % 30 === 15) add(seg, pick(S.buildings), r() < 0.5 ? -2.1 : 2.1, 1);
        break;
    }
  });
}

export function buildCars(track, S, maxSpeed, count = 60) {
  const r = rng(777);
  const cars = [];
  for (let n = 0; n < count; n++) {
    const lane = Math.floor(r() * 3);
    const look = S.cars[Math.floor(r() * S.cars.length)];
    const z = Math.floor(r() * track.segments.length) * 200 + 6000;
    const car = {
      z: z % track.length,
      lane,
      offset: LANE_OFFSETS[lane],
      targetOffset: LANE_OFFSETS[lane],
      baseSpeed: maxSpeed * (0.28 + r() * 0.32),
      speed: 0,
      look,
      sprite: look.rear,
    };
    car.speed = car.baseSpeed;
    const seg = track.find(car.z);
    seg.cars.push(car);
    car.seg = seg;
    cars.push(car);
  }
  return cars;
}
