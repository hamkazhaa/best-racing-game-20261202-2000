// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and results.
//
// ?seed=N fixes the race. ?shot=menu|race|finish|results (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, RACE, RESULTS_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createRace, EVENT_BOOST, EVENT_CORNER, EVENT_FINISH, EVENT_LAP, EVENT_TOUCH, kmh } from './physics.js';
import { createAi } from './ai.js';
import { createParticles } from './particles.js';
import { createWeather } from './weather.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { PLAYER, RIVALS, headlineFor } from './data.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
/** Countdown seconds before the lights go out. */
const COUNTDOWN = 3.2;
/** Seconds the FINISH banner stays up before the results table. */
const FINISH_HOLD = 2.5;
/** Seconds after the player finishes before results show regardless. */
const RESULTS_TIMEOUT = 14;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const track = createTrack();
const race = createRace(track, random);
const ai = createAi(track, random);
const particles = createParticles(random);
const weather = createWeather(random);
const audio = createAudio();
const drivers = [PLAYER, ...RIVALS];

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
const assets = { ground: null, sky: null };
const assetsReady = Promise.all([
  loadImage('./assets/ground.png'),
  loadImage('./assets/sky.png'),
]).then(([ground, sky]) => {
  assets.ground = ground;
  assets.sky = sky;
});

const renderer = createRenderer(canvas, track, random, assets);

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}
function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best lap then lasts this visit only.
  }
}
function readLastResults() {
  try {
    return JSON.parse(window.localStorage.getItem(RESULTS_KEY) ?? 'null');
  } catch {
    return null;
  }
}
function saveLastResults(value) {
  try {
    window.localStorage.setItem(RESULTS_KEY, JSON.stringify(value));
  } catch {
    // Storage can be off: the last result then lasts this visit only.
  }
}

function fmtTime(t) {
  if (!t || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}

const game = {
  track,
  race,
  ai,
  particles,
  weather,
  buildResults,
};

let screen = SCREEN_TITLE;
let best = readBest();
let countdownT = 0;
let countdownShown = '';
let message = null;
let messageUntil = 0;
let cornerName = null;
let cornerUntil = 0;
let results = null;
let finishHoldT = 0;
let resultsAt = 0;
let goShownUntil = 0;
let lastStorm = false;
let wasScraping = false;
let now = 0;

function showMessage(text, seconds) {
  message = text;
  messageUntil = now + seconds;
}

function startCountdown() {
  race.reset();
  particles.parts.forEach((p) => { p.active = false; });
  particles.marks.forEach((m) => { m.active = false; });
  countdownT = COUNTDOWN;
  countdownShown = '';
  results = null;
  finishHoldT = 0;
  screen = SCREEN_PLAY;
  announce('Lights out in 3, 2, 1.');
}

function buildResults() {
  const order = [...race.cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.progress - a.progress;
  });
  const player = race.cars[0];
  const rows = order.map((car) => ({
    position: car.position,
    name: car.driver.name,
    color: car.driver.color,
    bestLap: car.bestLap,
    isPlayer: car === player,
    gap: car.finished
      ? car === order[0]
        ? fmtTime(car.finishTime)
        : `+${(car.finishTime - order[0].finishTime).toFixed(2)}s`
      : `LAP ${Math.min(3, car.lap + 1)}/3`,
  }));
  const out = {
    headline: headlineFor(player.position),
    position: player.position,
    totalTime: player.finishTime,
    bestLap: player.bestLap,
    topSpeed: player.topSpeed,
    rows,
  };
  if (player.bestLap > 0 && (best === 0 || player.bestLap < best)) {
    best = player.bestLap;
    saveBest(best);
  }
  saveLastResults({ position: player.position, bestLap: player.bestLap, totalTime: player.finishTime });
  return out;
}

function announce(text) {
  status.textContent = text;
}

function gaps() {
  const player = race.cars[0];
  const ahead = race.cars.find((c) => c.position === player.position - 1) || null;
  const behind = race.cars.find((c) => c.position === player.position + 1) || null;
  const speed = Math.max(60, Math.abs(player.speed));
  return {
    ahead: ahead ? (ahead.progress - player.progress) / speed : null,
    behind: behind ? (player.progress - behind.progress) / speed : null,
  };
}

function handleEvents(events) {
  const player = race.cars[0];
  if (events & EVENT_LAP) {
    const lap = Math.min(3, player.lap + 1);
    if (player.lap >= 3) return;
    showMessage(lap === 3 ? 'FINAL LAP — MAKE IT COUNT' : `LAP ${lap} / 3`, 2.5);
    announce(`Lap ${lap} of 3.`);
  }
  if (events & EVENT_BOOST && race.state.lastBoostCar === player) {
    audio.boost();
  }
  if (events & EVENT_CORNER && race.state.lastCorner) {
    cornerName = race.state.lastCorner.name.toUpperCase();
    cornerUntil = now + 3;
  }
  if (events & EVENT_TOUCH && race.state.lastTouch === player) audio.thud();
  if (events & EVENT_FINISH) {
    audio.fanfare();
    showMessage(`FINISH! — P${player.position}`, FINISH_HOLD);
    finishHoldT = FINISH_HOLD;
    resultsAt = now + RESULTS_TIMEOUT;
    announce(`Finished P${player.position} of 6.`);
  }
}

function stepWorld(dt, playerInput) {
  const inputs = [];
  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    if (car.finished) inputs.push({ throttle: 0, steer: 0 });
    else if (i === 0) inputs.push(playerInput);
    else inputs.push(ai.drive(car, race.cars, dt));
  }
  const events = race.step(dt, inputs);
  handleEvents(events);
  particles.step(dt);
  weather.step(dt, race.state.storm);
  // Exhaust, dust, flames, sparks and skid marks.
  for (const car of race.cars) {
    if (car.finished) continue;
    const speed = Math.abs(car.speed);
    if (speed > 60) {
      particles.dust(car, car.offTrack ? 2 : 1, race.state.storm);
      if (car.offTrack || Math.abs(car.slide) > 60) {
        const bx = car.x - Math.cos(car.angle) * 20;
        const by = car.y - Math.sin(car.angle) * 20;
        particles.skid(car, bx, by);
      }
    }
    if (car.boost > 0) particles.boostFlame(car);
    if (car.wallScrape > 0) particles.sparks(car);
  }
  if (race.state.stormActive && !lastStorm) {
    announce('Dust storm. Follow the glowing racing line.');
  }
  lastStorm = race.state.stormActive;
  const scraping = race.cars[0].wallScrape > 0;
  if (scraping && !wasScraping) audio.thud();
  wasScraping = scraping;
  audio.engine(Math.min(1, Math.abs(race.cars[0].speed) / RACE.topSpeed), screen === SCREEN_PLAY);
  audio.skid(race.cars[0].offTrack && Math.abs(race.cars[0].speed) > 200 ? 0.1 : 0);
}

function countdownText() {
  if (countdownT > 2.2) return '3';
  if (countdownT > 1.2) return '2';
  if (countdownT > 0.2) return '1';
  if (countdownT > -0.6) return 'GO!';
  return null;
}

function runShot(name) {
  assetsReady.then(() => {
    const scene = stageShot(name, game);
    const player = race.cars[0];
    const g = gaps();
    const ui = {
      screen: scene.screen,
      race,
      particles,
      motes: weather.motes,
      focusCar: player,
      player,
      storm: race.state.storm,
      time: race.state.time,
      gapAhead: g.ahead,
      gapBehind: g.behind,
      countdownText: scene.countdownText,
      message: scene.message,
      cornerName: race.state.lastCorner ? race.state.lastCorner.name.toUpperCase() : null,
      results: scene.results,
      drivers,
      bestLap: best,
      now: 0,
    };
    let painted = 0;
    function paint() {
      renderer.draw(ui);
      painted += 1;
      if (painted < 2) requestAnimationFrame(paint);
      else window.__shotReady = true;
    }
    requestAnimationFrame(paint);
  }).catch((err) => {
    window.__shotError = String(err && err.message ? err.message : err);
  });
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let lastTick = '';

  function frame(time) {
    requestAnimationFrame(frame);
    const dtMs = time - last;
    last = time;
    now = time / 1000;
    accumulator += Math.min(dtMs / 1000, MAX_FRAME);

    const actions = input.takeActions();
    const pointer = input.takePointer();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        audio.unlock();
        startCountdown();
      }
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & ACTION_RESTART) {
        startCountdown();
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      } else if (actions & ACTION_RESTART) {
        startCountdown();
      } else if (actions & ACTION_CONFIRM) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_RESTART) {
        audio.unlock();
        startCountdown();
      } else if (actions & ACTION_CONFIRM) {
        screen = SCREEN_TITLE;
        announce('Copperspine GP. Press Space or click to start.');
      }
    }
    void pointer;

    if (screen === SCREEN_PLAY) {
      if (countdownT > 0) {
        accumulator = 0;
        countdownT -= Math.min(dtMs / 1000, MAX_FRAME);
        const label = countdownText();
        if (label && label !== lastTick) {
          lastTick = label;
          audio.countdown(label === 'GO!');
          if (label === 'GO!') {
            race.state.running = true;
            goShownUntil = now + 0.6;
            announce('Go!');
          }
        }
        if (countdownT <= -0.6) countdownT = 0;
      } else {
        while (accumulator >= STEP) {
          stepWorld(STEP, input.drive());
          accumulator -= STEP;
          if (race.state.playerFinished) {
            if (finishHoldT > 0) {
              finishHoldT -= STEP;
              if (finishHoldT <= 0 || race.state.allFinished) {
                results = buildResults();
                screen = SCREEN_OVER;
                break;
              }
            }
            if (now > resultsAt && !results) {
              results = buildResults();
              screen = SCREEN_OVER;
              break;
            }
          }
        }
      }
    }

    const player = race.cars[0];
    const g = gaps();
    const ui = {
      screen,
      race,
      particles,
      motes: weather.motes,
      focusCar: player,
      player,
      storm: race.state.storm,
      time: race.state.time,
      gapAhead: g.ahead,
      gapBehind: g.behind,
      countdownText: now < goShownUntil ? 'GO!' : countdownT > 0 ? countdownText() : null,
      message: message && now < messageUntil ? message : null,
      cornerName: cornerName && now < cornerUntil ? cornerName : null,
      results,
      drivers,
      bestLap: best,
      now,
    };
    renderer.draw(ui);
  }

  announce('Copperspine GP. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
