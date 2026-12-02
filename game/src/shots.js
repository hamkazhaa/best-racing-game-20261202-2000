// The screenshot scenes behind ?shot=menu|race|finish|results. Each one
// plays the real rules forward from a fresh race for a fixed amount of
// race time, steered by the autopilot (full throttle, brake for the bend
// ahead, hold the racing line), so the frame is what a real race looks
// like and the same seed always gives the same frame.
//
//   menu    — the title screen: track map, the field, the controls.
//   race    — lap 2 of 3, mid dust-storm, racing line glowing (the hook).
//   finish  — the player crossing the Copper Gate gantry on lap 3.
//   results — the podium table after the whole field has finished.
import { STEP } from './config.js';
import { autopilot } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Race seconds the play scene simulates: lap 2, storm at full strength. */
const RACE_SECONDS = 30;
/** Longest a staged race may run before the scene gives up. */
const RACE_LIMIT_SECONDS = 420;

function driveAll(game, dt) {
  const race = game.race;
  const inputs = [];
  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    if (car.finished) inputs.push({ throttle: 0, steer: 0 });
    else if (i === 0) inputs.push(autopilot(game.track, car, dt));
    else inputs.push(game.ai.drive(car, race.cars, dt));
  }
  race.step(dt, inputs);
  game.particles.step(dt);
  game.weather.step(dt, race.state.storm);
}

function startRace(game) {
  game.race.reset();
  game.race.state.running = true;
  game.race.state.countdown = 0;
}

/**
 * Set `game` to the named scene and return the screen to draw over it plus
 * the HUD values the scene needs (countdown text, messages, results).
 */
export function stageShot(name, game) {
  if (name === 'menu') {
    startRace(game);
    return { screen: SCREEN_TITLE, countdownText: null, message: null, results: null };
  }
  if (name === 'race') {
    startRace(game);
    for (let t = 0; t < RACE_SECONDS / STEP; t += 1) driveAll(game, STEP);
    return {
      screen: SCREEN_PLAY,
      countdownText: null,
      message: null,
      results: null,
    };
  }
  if (name === 'finish') {
    startRace(game);
    let steps = 0;
    while (!game.race.state.playerFinished && steps < RACE_LIMIT_SECONDS / STEP) {
      driveAll(game, STEP);
      steps += 1;
    }
    // Half a second past the line, so the gantry and the banner are both in frame.
    for (let t = 0; t < 0.5 / STEP; t += 1) driveAll(game, STEP);
    return {
      screen: SCREEN_PLAY,
      countdownText: null,
      message: 'FINISH!',
      results: null,
    };
  }
  // results (and any other name): run the whole race out.
  startRace(game);
  let steps = 0;
  while (!game.race.state.allFinished && steps < RACE_LIMIT_SECONDS / STEP) {
    driveAll(game, STEP);
    steps += 1;
  }
  return {
    screen: SCREEN_OVER,
    countdownText: null,
    message: null,
    results: game.buildResults(),
  };
}
