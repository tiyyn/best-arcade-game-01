// NEON SWARM — the arena: pure game state and one step of simulation.
// This module knows nothing about the canvas, the keyboard or sound. It
// takes a state object and a slice of time and moves everything: the ship,
// bullets, enemies, perks and particles, plus score, combo, waves, hulls
// and the end of the game. The renderer only reads the state it returns.
//
// Events come back as a list of small tags (e.g. 'burst', 'hurt',
// 'perk', 'wave', 'over') so the caller can play the matching sound.

import {
  FIELD_W,
  FIELD_H,
  SHIP,
  FOES,
  WAVE_ROSTER,
  waveBudget,
  spawnGap,
  PERKS,
  DROP_CHANCE,
  PERK_FALL_SPEED,
  PERK_RADIUS,
  COMBO_WINDOW,
  COMBO_STEP,
  COMBO_MAX,
  waveClearBonus,
  BETWEEN_WAVES,
} from './tuning.js';
import { rollFloat, rollPick } from './seedrand.js';

export function freshArena(rng) {
  return {
    rng,
    time: 0,
    wave: 1,
    score: 0,
    best: 0,
    hulls: SHIP.hulls,
    combo: 0,
    comboClock: 0,
    multiplier: 1,
    kills: 0,
    ship: {
      x: SHIP.startX,
      y: SHIP.startY,
      vx: 0,
      vy: 0,
      grace: 0,
      cooldown: 0,
      alive: true,
    },
    bullets: [],
    foes: [],
    perks: [],
    sparks: [], // explosion / hit particles
    toSpawn: waveBudget(1),
    spawnClock: 0.4,
    betweenWaves: 0,
    banner: 'WAVE 1',
    bannerClock: 1.8,
    over: false,
    overClock: 0,
    // Perk timers, in seconds left (0 means off).
    triple: 0,
    swift: 0,
    aegis: false,
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function scatterSparks(arena, x, y, colour, count, power) {
  for (let i = 0; i < count; i++) {
    const angle = arena.rng() * Math.PI * 2;
    const speed = rollFloat(arena.rng, power * 0.3, power);
    arena.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: rollFloat(arena.rng, 0.3, 0.7),
      maxLife: 0.7,
      colour,
      size: rollFloat(arena.rng, 2, 5),
    });
  }
}

function spawnFoe(arena) {
  const roster = WAVE_ROSTER[Math.min(arena.wave, WAVE_ROSTER.length) - 1];
  const kind = rollPick(arena.rng, roster);
  const spec = FOES[kind];
  arena.foes.push({
    kind,
    x: rollFloat(arena.rng, 50, FIELD_W - 50),
    y: -30,
    hp: spec.hp,
    maxHp: spec.hp,
    t: rollFloat(arena.rng, 0, Math.PI * 2), // behaviour phase
    baseX: 0,
    drift: rollFloat(arena.rng, 40, 120), // sideways sway amplitude
    shot: false, // anvil split marker, reused below
  });
  const foe = arena.foes[arena.foes.length - 1];
  foe.baseX = foe.x;
}

function fireShip(arena, events) {
  const ship = arena.ship;
  const gaps = arena.triple > 0 ? [-0.16, 0, 0.16] : [0];
  for (const angle of gaps) {
    arena.bullets.push({
      x: ship.x,
      y: ship.y - SHIP.radius - 4,
      vx: Math.sin(angle) * SHIP.bulletSpeed,
      vy: -Math.cos(angle) * SHIP.bulletSpeed,
      radius: SHIP.bulletRadius,
    });
  }
  events.push('shoot');
}

function breakFoe(arena, index, events) {
  const foe = arena.foes[index];
  const spec = FOES[foe.kind];
  arena.foes.splice(index, 1);
  scatterSparks(arena, foe.x, foe.y, spec.colour, foe.kind === 'anvil' ? 26 : 12, 260);
  events.push('burst');

  // The anvil cracks open into two sparks.
  if (foe.kind === 'anvil') {
    for (let i = 0; i < 2; i++) {
      arena.foes.push({
        kind: 'spark',
        x: clamp(foe.x + (i === 0 ? -34 : 34), 30, FIELD_W - 30),
        y: foe.y,
        hp: 1,
        maxHp: 1,
        t: arena.rng() * Math.PI * 2,
        baseX: foe.x,
        drift: 60,
        shot: false,
      });
    }
  }

  // Score, combo and multiplier.
  arena.kills += 1;
  arena.combo += 1;
  arena.comboClock = COMBO_WINDOW;
  arena.multiplier = Math.min(COMBO_MAX, 1 + Math.floor(arena.combo / COMBO_STEP));
  arena.score += spec.points * arena.multiplier;

  // Sometimes a perk falls out of the wreck.
  if (arena.rng() < DROP_CHANCE) {
    const key = rollPick(arena.rng, Object.keys(PERKS));
    arena.perks.push({ key, x: foe.x, y: foe.y, vy: PERK_FALL_SPEED });
  }
}

function loseHull(arena, events) {
  const ship = arena.ship;
  if (arena.aegis) {
    arena.aegis = false;
    scatterSparks(arena, ship.x, ship.y, PERKS.aegis.colour, 18, 220);
    events.push('aegis');
    ship.grace = 1.2;
    return;
  }
  arena.hulls -= 1;
  arena.combo = 0;
  arena.multiplier = 1;
  scatterSparks(arena, ship.x, ship.y, '#ff4d6d', 30, 320);
  events.push('hurt');
  if (arena.hulls <= 0) {
    ship.alive = false;
    arena.over = true;
    arena.overClock = 0;
    arena.best = Math.max(arena.best, arena.score);
    events.push('over');
  } else {
    ship.grace = SHIP.graceAfterHit;
    ship.x = SHIP.startX;
    ship.y = SHIP.startY;
  }
}

// One fixed step (dt seconds) of the whole game. `pad` is the controls
// state; `events` collects the sound tags for this step.
export function stepArena(arena, dt, pad, events) {
  arena.time += dt;
  const ship = arena.ship;

  // Banner and wave-break timers tick on their own.
  if (arena.bannerClock > 0) arena.bannerClock -= dt;
  if (arena.over) {
    arena.overClock += dt;
    stepSparks(arena, dt);
    return;
  }

  // Combo decays when the chain goes quiet.
  if (arena.comboClock > 0) {
    arena.comboClock -= dt;
    if (arena.comboClock <= 0) {
      arena.combo = 0;
      arena.multiplier = 1;
    }
  }
  if (arena.triple > 0) arena.triple -= dt;
  if (arena.swift > 0) arena.swift -= dt;
  if (ship.grace > 0) ship.grace -= dt;
  if (ship.cooldown > 0) ship.cooldown -= dt;

  // --- steering -------------------------------------------------------
  if (ship.alive) {
    let mx = 0;
    let my = 0;
    if (pad.left) mx -= 1;
    if (pad.right) mx += 1;
    if (pad.up) my -= 1;
    if (pad.down) my += 1;
    if (pad.usingMouse && pad.mouseX !== null && pad.mouseY !== null) {
      // The mouse leads: glide toward it, keys override while held.
      const dx = pad.mouseX - ship.x;
      const dy = pad.mouseY - ship.y;
      if (mx === 0 && my === 0) {
        ship.x += clamp(dx * 6 * dt, -SHIP.speed * dt, SHIP.speed * dt);
        ship.y += clamp(dy * 6 * dt, -SHIP.speed * dt, SHIP.speed * dt);
      }
    }
    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my) || 1;
      ship.x += (mx / len) * SHIP.speed * dt;
      ship.y += (my / len) * SHIP.speed * dt;
    }
    ship.x = clamp(ship.x, SHIP.radius, FIELD_W - SHIP.radius);
    ship.y = clamp(ship.y, FIELD_H * 0.35, FIELD_H - SHIP.radius - 8);

    if (pad.firing && ship.cooldown <= 0) {
      fireShip(arena, events);
      ship.cooldown = arena.swift > 0 ? SHIP.swiftGap : SHIP.fireGap;
    }
  }

  // --- spawning -------------------------------------------------------
  if (arena.toSpawn > 0) {
    arena.spawnClock -= dt;
    if (arena.spawnClock <= 0) {
      spawnFoe(arena);
      arena.toSpawn -= 1;
      arena.spawnClock = spawnGap(arena.wave);
    }
  } else if (arena.foes.length === 0 && arena.betweenWaves <= 0) {
    // Wave cleared: pay the bonus and count down to the next wave.
    arena.score += waveClearBonus(arena.wave);
    arena.betweenWaves = BETWEEN_WAVES;
    events.push('wave');
  }
  if (arena.betweenWaves > 0) {
    arena.betweenWaves -= dt;
    if (arena.betweenWaves <= 0) {
      arena.wave += 1;
      arena.toSpawn = waveBudget(arena.wave);
      arena.spawnClock = 0.5;
      arena.banner = `WAVE ${arena.wave}`;
      arena.bannerClock = 1.8;
    }
  }

  // --- bullets ---------------------------------------------------------
  for (let i = arena.bullets.length - 1; i >= 0; i--) {
    const b = arena.bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y < -20 || b.x < -20 || b.x > FIELD_W + 20) arena.bullets.splice(i, 1);
  }

  // --- enemies --------------------------------------------------------
  for (const foe of arena.foes) {
    const spec = FOES[foe.kind];
    foe.t += dt;
    if (foe.kind === 'spark') {
      foe.y += spec.speed * dt;
      foe.x = foe.baseX + Math.sin(foe.t * 2.2) * foe.drift;
    } else if (foe.kind === 'needle') {
      foe.y += spec.speed * dt;
      foe.x = foe.baseX + Math.sin(foe.t * 5) * foe.drift;
    } else if (foe.kind === 'coil') {
      foe.y += spec.speed * dt;
      foe.x = foe.baseX + Math.sin(foe.t * 1.4) * foe.drift * 1.6;
      foe.baseX += Math.sin(foe.t * 0.9) * 12 * dt;
    } else {
      // anvil: straight down, slow and heavy.
      foe.y += spec.speed * dt;
    }
    foe.x = clamp(foe.x, spec.radius, FIELD_W - spec.radius);
  }

  // --- bullet vs enemy ------------------------------------------------
  for (let bi = arena.bullets.length - 1; bi >= 0; bi--) {
    const b = arena.bullets[bi];
    let spent = false;
    for (let fi = arena.foes.length - 1; fi >= 0; fi--) {
      const foe = arena.foes[fi];
      const spec = FOES[foe.kind];
      const reach = b.radius + spec.radius;
      if (dist2(b.x, b.y, foe.x, foe.y) < reach * reach) {
        foe.hp -= 1;
        scatterSparks(arena, b.x, b.y, spec.colour, 3, 140);
        events.push('hit');
        arena.bullets.splice(bi, 1);
        spent = true;
        if (foe.hp <= 0) breakFoe(arena, fi, events);
        break;
      }
    }
    if (spent) continue;
  }

  // --- perks ----------------------------------------------------------
  for (let i = arena.perks.length - 1; i >= 0; i--) {
    const perk = arena.perks[i];
    perk.y += perk.vy * dt;
    if (perk.y > FIELD_H + 20) {
      arena.perks.splice(i, 1);
      continue;
    }
    if (
      ship.alive &&
      dist2(perk.x, perk.y, ship.x, ship.y) < (PERK_RADIUS + SHIP.radius) ** 2
    ) {
      const def = PERKS[perk.key];
      if (perk.key === 'triple') arena.triple = def.seconds;
      if (perk.key === 'swift') arena.swift = def.seconds;
      if (perk.key === 'aegis') arena.aegis = true;
      arena.score += 50;
      arena.perks.splice(i, 1);
      events.push('perk');
    }
  }

  // --- enemy vs ship, and enemies slipping past -----------------------
  if (ship.alive && ship.grace <= 0) {
    for (let fi = arena.foes.length - 1; fi >= 0; fi--) {
      const foe = arena.foes[fi];
      const spec = FOES[foe.kind];
      const reach = SHIP.radius + spec.radius - 4;
      if (dist2(foe.x, foe.y, ship.x, ship.y) < reach * reach) {
        arena.foes.splice(fi, 1);
        scatterSparks(arena, foe.x, foe.y, spec.colour, 14, 240);
        loseHull(arena, events);
        break;
      }
    }
  }
  for (let fi = arena.foes.length - 1; fi >= 0; fi--) {
    if (arena.foes[fi].y > FIELD_H + 50) arena.foes.splice(fi, 1);
  }

  stepSparks(arena, dt);
}

function stepSparks(arena, dt) {
  for (let i = arena.sparks.length - 1; i >= 0; i--) {
    const p = arena.sparks[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 2.2 * dt;
    p.vy *= 1 - 2.2 * dt;
    p.life -= dt;
    if (p.life <= 0) arena.sparks.splice(i, 1);
  }
}

// A short line for the title screen: the perks and the scoring idea.
export function perkLegend() {
  return Object.values(PERKS).map((p) => `${p.key} — ${p.label}`);
}

// Deterministic demo helper: how many foes a fresh wave-1 arena fields.
export function firstWaveSize() {
  return waveBudget(1);
}
