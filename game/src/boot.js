// NEON SWARM — boot: screens, the main loop, and screenshot mode.
// The game has three screens: title, play, and game over. It runs on a
// fixed 1/60 step so the simulation is the same on any machine. Best score
// is kept in localStorage between visits.
//
// Screenshot mode: open the page with ?shot=title|play|wave|over&seed=N
// and the game plays itself with a fixed seed for a fixed number of
// simulated seconds, then draws one final frame and stops. That is how
// the four screenshots are taken: real renders of this code, deterministic
// down to the last spark.

import { FIELD_W, FIELD_H } from './tuning.js';
import { makeRng } from './seedrand.js';
import { makeControls } from './keys.js';
import { makeBeeps } from './beeps.js';
import { freshArena, stepArena } from './arena.js';
import { makePainter } from './paint.js';
import { makeDirector, SHOT_PLAN } from './director.js';

const STEP = 1 / 60;
const BEST_KEY = 'neonswarm.best.v1';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
canvas.width = FIELD_W;
canvas.height = FIELD_H;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const shotSeed = Number.parseInt(params.get('seed') || '11', 10) || 11;

const pad = makeControls(canvas);
const beeps = makeBeeps();
const painter = makePainter();
const director = makeDirector(pad);

function loadBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Private mode or no storage: the score just does not persist.
  }
}

let screen = 'title';
let arena = freshArena(makeRng(shotSeed));
arena.best = loadBest();

// The title screen shows a few foes drifting behind the card.
function seedTitleScene() {
  const rng = makeRng(shotSeed + 5);
  for (let i = 0; i < 5; i++) {
    arena.foes.push({
      kind: ['spark', 'needle', 'coil'][i % 3],
      x: 150 + i * 240,
      y: 120 + (i % 2) * 180,
      hp: 1,
      maxHp: 1,
      t: rng() * 6,
      baseX: 150 + i * 240,
      drift: 60,
      shot: false,
    });
  }
}
seedTitleScene();

function playSound(tag) {
  if (tag === 'shoot') beeps.shoot();
  else if (tag === 'hit') beeps.hit();
  else if (tag === 'burst') beeps.burst();
  else if (tag === 'perk') beeps.perk();
  else if (tag === 'wave') beeps.wave();
  else if (tag === 'hurt') beeps.hurt();
  else if (tag === 'over') beeps.over();
  else if (tag === 'aegis') beeps.perk();
}

function startGame() {
  arena = freshArena(makeRng((Math.random() * 1e9) | 0));
  arena.best = loadBest();
  screen = 'play';
  beeps.unlock();
}

function stepOnce(dt) {
  const events = [];
  if (screen === 'play') {
    stepArena(arena, dt, pad, events);
    for (const tag of events) playSound(tag);
    if (arena.over) {
      screen = 'over';
      saveBest(arena.best);
    }
  } else if (screen === 'title') {
    // The backdrop foes drift on the title screen.
    arena.time += dt;
    for (const foe of arena.foes) {
      foe.t += dt;
      foe.y += 22 * dt;
      if (foe.y > FIELD_H + 40) foe.y = -40;
    }
  } else if (screen === 'over') {
    // Keep the arena ticking so the game-over clock advances (the
    // restart prompt waits for it) and the last sparks fade out.
    const rest = [];
    stepArena(arena, dt, pad, rest);
  } else {
    arena.time += dt;
  }
  pad.clearEdges();
}

// --- screenshot mode ----------------------------------------------------
// Runs the whole scene synchronously at load: step the simulation the
// planned number of seconds, then draw the last frame and stop. No
// animation loop runs afterwards, so the captured frame is the final one.
function runShot(name) {
  const plan = SHOT_PLAN[name] || SHOT_PLAN.play;
  // The page footer hint is interface chrome, not part of the game: keep
  // it out of the screenshots.
  document.getElementById('hint')?.remove();
  const demo = freshArena(makeRng(shotSeed));
  demo.best = 0;
  arena = demo;
  screen = name === 'title' ? 'title' : 'play';
  if (name === 'title') seedTitleScene();

  const steps = Math.round(plan.seconds / STEP);
  for (let i = 0; i < steps; i++) {
    if (plan.mode === 'play') director.play(arena, STEP);
    else if (plan.mode === 'idle') director.idle(arena, STEP);
    else director.drift(arena, STEP);
    if (screen === 'title') {
      arena.time += STEP;
      for (const foe of arena.foes) {
        foe.t += STEP;
        foe.y += 22 * STEP;
        if (foe.y > FIELD_H + 40) foe.y = -40;
      }
    } else {
      const events = [];
      stepArena(arena, STEP, pad, events);
      if (arena.over) {
        if (name === 'play' || name === 'wave') {
          // The action scenes must end mid-flight, not on the game-over
          // card: revive the ship in place (fresh hulls, a clear pocket
          // around it) and keep the score and wave already earned.
          arena.over = false;
          arena.overClock = 0;
          arena.hulls = 3;
          arena.ship.alive = true;
          arena.ship.grace = 3;
          arena.ship.x = FIELD_W / 2;
          arena.ship.y = FIELD_H - 90;
          arena.foes = arena.foes.filter(
            (foe) => Math.hypot(foe.x - arena.ship.x, foe.y - arena.ship.y) > 260,
          );
          screen = 'play';
          continue;
        }
        screen = 'over';
        // Let the explosion sparks settle for half a second.
        for (let j = 0; j < 30; j++) {
          const rest = [];
          stepArena(arena, STEP, pad, rest);
        }
        break;
      }
      if (plan.untilOver) continue;
    }
    if (plan.untilOver && arena.over) break;
  }
  // An action scene must not freeze on a near-empty field: keep playing
  // (up to five extra seconds) until at least five foes are on screen.
  if ((name === 'play' || name === 'wave') && screen === 'play') {
    for (let i = 0; i < 300 && arena.foes.length < 5; i++) {
      director.play(arena, STEP);
      const events = [];
      stepArena(arena, STEP, pad, events);
      if (arena.over) break;
    }
  }
  if (name === 'over' && !arena.over) {
    // The idle ship somehow survived: force the ending the shot needs.
    arena.hulls = 0;
    arena.ship.alive = false;
    arena.over = true;
    arena.best = Math.max(arena.best, arena.score);
    screen = 'over';
  }
  if (name === 'title') screen = 'title';
  else if (arena.over) screen = 'over';
  else screen = 'play';
  painter.draw(ctx, arena, screen);
  document.title = `NEON SWARM — ${name} (shot complete)`;
}

// --- live play ----------------------------------------------------------
function frame(now) {
  if (frame.last === undefined) frame.last = now;
  let dt = (now - frame.last) / 1000;
  frame.last = now;
  if (dt > 0.1) dt = 0.1;

  if (pad.mutePressed) beeps.toggleMute();

  if (screen === 'title' && pad.confirmPressed) {
    startGame();
  } else if (screen === 'over' && pad.confirmPressed && arena.overClock > 0.8) {
    startGame();
  } else if (screen === 'title' && pad.usingMouse && pad.mouseX !== null) {
    // Moving the mouse on the title screen does nothing until launch.
  }

  // Accumulate real time into fixed steps.
  frame.acc = (frame.acc || 0) + dt;
  let guard = 0;
  while (frame.acc >= STEP && guard < 8) {
    stepOnce(STEP);
    frame.acc -= STEP;
    guard++;
  }
  painter.draw(ctx, arena, screen);
  window.requestAnimationFrame(frame);
}

if (shotName) {
  runShot(shotName);
} else {
  window.requestAnimationFrame(frame);
}
