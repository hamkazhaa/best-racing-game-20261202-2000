// The race itself: six cars on Copperspine Circuit, arcade physics with a
// drift feel, boost pads, slick patches, canyon walls, car-to-car contact,
// lap counting and live positions. No drawing and no browser in here —
// step() advances one fixed step and returns what happened as bit flags.
import { CAR, RACE, TRACK } from './config.js';
import { PLAYER, RIVALS } from './data.js';

export const EVENT_BOOST = 1;
export const EVENT_SLICK = 2;
export const EVENT_WALL = 4;
export const EVENT_TOUCH = 8;
export const EVENT_LAP = 16;
export const EVENT_FINISH = 32;
export const EVENT_CORNER = 64;

const HALF_W = TRACK.width / 2;
const WALL_AT = HALF_W + TRACK.shoulder;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function makeCar(driver, slot, track) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const back = track.length - 70 - row * 62;
  const idx = Math.floor((back / track.length) * track.samples) % track.samples;
  const p = track.pointAt(idx);
  const h = track.headingAt(idx);
  const nx = Math.cos(h + Math.PI / 2);
  const ny = Math.sin(h + Math.PI / 2);
  return {
    driver,
    slot,
    x: p[0] + nx * side * 46,
    y: p[1] + ny * side * 46,
    angle: h,
    speed: 0,
    slide: 0,
    index: idx,
    s: back,
    progress: back - track.length,
    lap: 0,
    finished: false,
    finishTime: 0,
    boost: 0,
    slick: 0,
    offTrack: false,
    wallScrape: 0,
    bestLap: 0,
    lapStart: 0,
    lastLap: 0,
    topSpeed: 0,
    position: slot + 1,
    corner: null,
    rescue: 0,
  };
}

export function createRace(track, random) {
  const drivers = [PLAYER, ...RIVALS];
  const cars = drivers.map((d, i) => makeCar(d, i, track));
  const state = {
    cars,
    time: 0,
    running: false,
    countdown: 0,
    storm: 0,
    stormActive: false,
    playerFinished: false,
    allFinished: false,
    laps: RACE.laps,
  };

  function onBoostPad(car) {
    for (const b of track.boosts) {
      const dx = car.x - b.x;
      const dy = car.y - b.y;
      if (dx * dx + dy * dy < 62 * 62) return true;
    }
    return false;
  }

  function onSlick(car) {
    for (const z of track.slicks) {
      const dx = car.x - z.x;
      const dy = car.y - z.y;
      if (dx * dx + dy * dy < 78 * 78) return true;
    }
    return false;
  }

  function stepCar(car, input, dt) {
    const style = car.driver;
    const top = RACE.topSpeed * style.topSpeed * (car.boost > 0 ? CAR.boostTop / RACE.topSpeed : 1);
    const grip = car.slick > 0 ? CAR.grip * CAR.slickGrip : car.offTrack ? CAR.offTrackGrip : CAR.grip;
    // Steering bites less at very low speed and washes out at the top end.
    const steerAuthority = Math.min(1, Math.abs(car.speed) / 140) * (1 - Math.min(0.45, Math.abs(car.speed) / top) * 0.45);
    car.angle += input.steer * grip * 0.62 * steerAuthority * dt * Math.sign(car.speed || 1);
    // Slide: the car's heading and its velocity separate on slicks and dust.
    const slideTarget = car.slick > 0 ? -input.steer * 130 : 0;
    car.slide += (slideTarget - car.slide) * Math.min(1, dt * (car.slick > 0 ? 2.2 : 5));

    if (input.throttle > 0) {
      car.speed += (car.boost > 0 ? CAR.boostAccel : CAR.accel) * input.throttle * dt;
    } else if (input.throttle < 0) {
      if (car.speed > 12) car.speed += CAR.brake * input.throttle * dt;
      else car.speed += CAR.reverseAccel * input.throttle * dt;
    }
    // Drag toward the top speed; sand drags much harder.
    const drag = car.offTrack ? CAR.offTrackDrag : 0.14;
    car.speed -= car.speed * drag * dt;
    if (car.speed > top) car.speed = Math.max(top, car.speed - 700 * dt);
    if (car.speed < -CAR.reverseTop) car.speed = -CAR.reverseTop;

    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const px = -fy;
    const py = fx;
    car.x += (fx * car.speed + px * car.slide) * dt;
    car.y += (fy * car.speed + py * car.slide) * dt;
    if (car.speed > car.topSpeed) car.topSpeed = car.speed;

    // Track position, walls and surfaces.
    car.index = track.nearest(car.x, car.y, car.index);
    const lat = track.lateral(car.x, car.y, car.index);
    car.offTrack = Math.abs(lat) > HALF_W;
    if (Math.abs(lat) > WALL_AT) {
      const push = Math.abs(lat) - WALL_AT;
      const nx = Math.cos(track.headingAt(car.index) + Math.PI / 2);
      const ny = Math.sin(track.headingAt(car.index) + Math.PI / 2);
      const dir = lat > 0 ? -1 : 1;
      car.x += nx * dir * push;
      car.y += ny * dir * push;
      car.speed *= 1 - Math.min(0.5, push * 0.012);
      car.wallScrape = 0.4;
    }
    if (car.wallScrape > 0) car.wallScrape -= dt;

    // Progress along the loop (unwrapped, so lap math is exact).
    const sNow = track.s[car.index];
    let ds = sNow - car.s;
    if (ds > track.length / 2) ds -= track.length;
    if (ds < -track.length / 2) ds += track.length;
    car.s = sNow;
    car.progress += ds;

    if (onBoostPad(car) && car.boost <= 0) {
      car.boost = CAR.boostTime;
      state.events |= EVENT_BOOST;
      state.lastBoostCar = car;
    }
    if (car.boost > 0) car.boost -= dt;
    const wasSlick = car.slick > 0;
    car.slick = onSlick(car) ? 0.5 : Math.max(0, car.slick - dt);
    if (car.slick > 0 && !wasSlick) {
      state.events |= EVENT_SLICK;
      state.lastSlickCar = car;
    }

    // Lap counting: crossing the start line forward.
    const lapNow = Math.floor(car.progress / track.length);
    if (lapNow > car.lap) {
      car.lastLap = state.time - car.lapStart;
      if (car.lastLap > 0 && (car.bestLap === 0 || car.lastLap < car.bestLap)) car.bestLap = car.lastLap;
      car.lap = lapNow;
      car.lapStart = state.time;
      if (car === cars[0]) {
        state.events |= EVENT_LAP;
        state.lastLapTime = car.lastLap;
      }
      if (car.lap >= RACE.laps && !car.finished) {
        car.finished = true;
        car.finishTime = state.time;
        if (car === cars[0]) {
          state.events |= EVENT_FINISH;
          state.playerFinished = true;
        }
      }
    }
    // Corner callout for the player.
    if (car === cars[0]) {
      const c = track.cornerNear(car.index);
      if (c && c !== car.corner) {
        car.corner = c;
        state.events |= EVENT_CORNER;
        state.lastCorner = c;
      } else if (!c) car.corner = null;
    }
    // Rescue: a car that somehow leaves the world is towed to the line.
    if (Math.abs(lat) > WALL_AT + 260) {
      car.rescue += dt;
      if (car.rescue > 1) {
        const p = track.pointAt(car.index);
        car.x = p[0];
        car.y = p[1];
        car.angle = track.headingAt(car.index);
        car.speed = 0;
        car.slide = 0;
        car.rescue = 0;
      }
    } else car.rescue = 0;
  }

  function touchCars() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = 44;
        if (d2 < min * min && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
          const avg = (a.speed + b.speed) / 2;
          a.speed = avg * 0.985;
          b.speed = avg * 0.985;
          state.events |= EVENT_TOUCH;
          state.lastTouch = a === cars[0] || b === cars[0] ? cars[0] : null;
        }
      }
    }
  }

  function sortPositions() {
    const order = [...cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.progress - a.progress;
    });
    order.forEach((car, i) => { car.position = i + 1; });
    state.allFinished = cars.every((c) => c.finished);
  }

  function reset() {
    for (let i = 0; i < cars.length; i += 1) {
      const fresh = makeCar(drivers[i], i, track);
      Object.assign(cars[i], fresh);
    }
    state.time = 0;
    state.running = false;
    state.countdown = 0;
    state.storm = 0;
    state.stormActive = false;
    state.playerFinished = false;
    state.allFinished = false;
  }

  /** One fixed step. `inputs` is one {throttle, steer} per car. */
  function step(dt, inputs) {
    state.events = 0;
    state.lastBoostCar = null;
    state.lastSlickCar = null;
    state.lastTouch = null;
    if (!state.running) return 0;
    state.time += dt;
    // Dust storm cycle.
    const cycle = RACE.stormCalm + RACE.stormLength;
    const phase = state.time % cycle;
    state.stormActive = phase >= RACE.stormCalm;
    const raw = state.stormActive
      ? Math.min(1, (phase - RACE.stormCalm) / RACE.stormRamp, (cycle - phase) / RACE.stormRamp)
      : 0;
    state.storm = raw;
    for (let i = 0; i < cars.length; i += 1) {
      if (!cars[i].finished) stepCar(cars[i], inputs[i], dt);
    }
    touchCars();
    sortPositions();
    return state.events;
  }

  return { state, cars, reset, step };
}

/** km/h shown on the speedometer for a car's world speed. */
export function kmh(speed) {
  return Math.round((Math.abs(speed) / RACE.topSpeed) * RACE.kmhAtTopSpeed);
}
