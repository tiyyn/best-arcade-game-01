// NEON SWARM — painting: everything the player sees.
// A deep-space backdrop with a parallax starfield and nebula blobs, the
// ship and enemies as glowing vector shapes, drifting sparks, and a HUD
// that always shows score at the top, hulls in the top-left corner, and
// the wave and best score at the top right. Title and game-over screens
// are drawn here too, so a screenshot is one draw call away.

import { FIELD_W, FIELD_H, SHIP, FOES, PERKS, INK } from './tuning.js';

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// A fixed starfield, generated once per page load from a plain seed so
// the backdrop is identical in every screenshot run.
function buildStars(count, seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: next() * FIELD_W,
      y: next() * FIELD_H,
      r: 0.6 + next() * 1.6,
      depth: 0.25 + next() * 0.75,
      twinkle: next() * Math.PI * 2,
    });
  }
  return stars;
}

function paintBackdrop(ctx, time, stars) {
  const grad = ctx.createLinearGradient(0, 0, 0, FIELD_H);
  grad.addColorStop(0, INK.spaceTop);
  grad.addColorStop(1, INK.spaceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);

  // Two soft nebula blobs, drawn once per frame from radial gradients.
  const nebulae = [
    { x: 260, y: 210, r: 320, colour: 'rgba(80, 40, 160, 0.20)' },
    { x: 1020, y: 580, r: 360, colour: 'rgba(20, 90, 120, 0.18)' },
    { x: 640, y: 90, r: 240, colour: 'rgba(160, 40, 90, 0.12)' },
  ];
  for (const n of nebulae) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, n.colour);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
  }

  // Parallax stars drift slowly downward; each twinkles on its own phase.
  for (const st of stars) {
    const y = (st.y + time * 12 * st.depth) % FIELD_H;
    const alpha = 0.35 + 0.45 * Math.abs(Math.sin(time * 1.5 + st.twinkle));
    ctx.globalAlpha = alpha * st.depth;
    ctx.fillStyle = '#cfe8ff';
    ctx.beginPath();
    ctx.arc(st.x, y, st.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintShip(ctx, arena) {
  const ship = arena.ship;
  if (!ship.alive) return;
  // Blink while grace (invulnerability) is running.
  if (ship.grace > 0 && Math.floor(arena.time * 12) % 2 === 0) return;

  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.shadowColor = '#37e6ff';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#dff6ff';
  ctx.strokeStyle = '#37e6ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -SHIP.radius - 6);
  ctx.lineTo(SHIP.radius * 0.8, SHIP.radius * 0.7);
  ctx.lineTo(0, SHIP.radius * 0.35);
  ctx.lineTo(-SHIP.radius * 0.8, SHIP.radius * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Engine flame, flickering with time.
  const flame = 10 + Math.sin(arena.time * 30) * 4;
  ctx.shadowBlur = 12;
  ctx.shadowColor = '#ffb02e';
  ctx.fillStyle = '#ffb02e';
  ctx.beginPath();
  ctx.moveTo(-6, SHIP.radius * 0.7);
  ctx.lineTo(0, SHIP.radius * 0.7 + flame);
  ctx.lineTo(6, SHIP.radius * 0.7);
  ctx.closePath();
  ctx.fill();

  // Aegis shield ring.
  if (arena.aegis) {
    ctx.shadowBlur = 14;
    ctx.shadowColor = '#7dff8a';
    ctx.strokeStyle = '#7dff8a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, SHIP.radius + 10, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function paintFoe(ctx, foe) {
  const spec = FOES[foe.kind];
  ctx.save();
  ctx.translate(foe.x, foe.y);
  ctx.shadowColor = spec.colour;
  ctx.shadowBlur = 14;
  ctx.fillStyle = spec.colour;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;

  if (foe.kind === 'spark') {
    ctx.rotate(Math.sin(foe.t * 2.2) * 0.4);
    ctx.beginPath();
    ctx.moveTo(0, -spec.radius);
    ctx.lineTo(spec.radius * 0.9, spec.radius * 0.8);
    ctx.lineTo(-spec.radius * 0.9, spec.radius * 0.8);
    ctx.closePath();
    ctx.fill();
  } else if (foe.kind === 'needle') {
    ctx.rotate(Math.PI / 2 + Math.sin(foe.t * 5) * 0.5);
    ctx.beginPath();
    ctx.moveTo(0, -spec.radius - 6);
    ctx.lineTo(spec.radius * 0.55, spec.radius);
    ctx.lineTo(0, spec.radius * 0.4);
    ctx.lineTo(-spec.radius * 0.55, spec.radius);
    ctx.closePath();
    ctx.fill();
  } else if (foe.kind === 'coil') {
    ctx.rotate(foe.t * 1.2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = spec.colour;
    ctx.beginPath();
    ctx.arc(0, 0, spec.radius * 0.7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, spec.radius * 0.28, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // anvil: heavy hexagon with a bright core.
    ctx.rotate(foe.t * 0.4);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * spec.radius;
      const py = Math.sin(a) * spec.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, spec.radius * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Health pips for the tough kinds.
  if (spec.hp > 1) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < foe.hp; i++) {
      ctx.fillRect(-spec.radius + 4 + i * 8, -spec.radius - 12, 6, 3);
    }
  }
  ctx.restore();
}

function paintBullets(ctx, arena) {
  ctx.save();
  ctx.shadowColor = '#ffe9a8';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#ffe9a8';
  for (const b of arena.bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function paintPerks(ctx, arena) {
  for (const perk of arena.perks) {
    const def = PERKS[perk.key];
    ctx.save();
    ctx.translate(perk.x, perk.y);
    ctx.shadowColor = def.colour;
    ctx.shadowBlur = 12;
    ctx.fillStyle = 'rgba(6, 8, 24, 0.85)';
    ctx.strokeStyle = def.colour;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = def.colour;
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.key, 0, 1);
    ctx.restore();
  }
}

function paintSparks(ctx, arena) {
  for (const p of arena.sparks) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function paintHullIcons(ctx, hulls) {
  ctx.save();
  ctx.translate(28, 34);
  for (let i = 0; i < hulls; i++) {
    ctx.fillStyle = '#dff6ff';
    ctx.strokeStyle = '#37e6ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.translate(26, 0);
  }
  ctx.restore();
}

function paintHud(ctx, arena) {
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Score, big and centred at the top.
  ctx.fillStyle = INK.hud;
  ctx.font = 'bold 30px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`SCORE ${String(arena.score).padStart(6, '0')}`, FIELD_W / 2, 40);

  // Hulls (lives) in the top-left corner, as little ships.
  ctx.textAlign = 'left';
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = INK.dim;
  ctx.fillText('HULLS', 28, 16);
  paintHullIcons(ctx, arena.hulls);

  // Wave and best score, top right.
  ctx.textAlign = 'right';
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = INK.hud;
  ctx.fillText(`WAVE ${arena.wave}`, FIELD_W - 28, 34);
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = INK.dim;
  ctx.fillText(`BEST ${String(arena.best).padStart(6, '0')}`, FIELD_W - 28, 56);

  // Combo multiplier under the score while a chain is alive.
  if (arena.multiplier > 1) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px monospace';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(`COMBO x${arena.multiplier}`, FIELD_W / 2, 68);
  }

  // Active perk timers along the bottom-left edge.
  let barY = FIELD_H - 26;
  ctx.textAlign = 'left';
  for (const key of ['triple', 'swift']) {
    const left = arena[key];
    if (left > 0) {
      const def = PERKS[key];
      const total = def.seconds;
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(28, barY - 8, 130, 6);
      ctx.fillStyle = def.colour;
      ctx.fillRect(28, barY - 8, 130 * Math.max(0, left / total), 6);
      ctx.fillStyle = INK.hud;
      ctx.font = 'bold 12px monospace';
      ctx.fillText(def.label, 166, barY);
      barY -= 20;
    }
  }
  if (arena.aegis) {
    ctx.fillStyle = PERKS.aegis.colour;
    ctx.font = 'bold 12px monospace';
    ctx.fillText('AEGIS READY', 28, barY);
  }
  ctx.restore();
}

function paintBanner(ctx, arena) {
  if (arena.bannerClock <= 0 || arena.over) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, arena.bannerClock);
  ctx.textAlign = 'center';
  ctx.fillStyle = INK.banner;
  ctx.font = 'bold 54px monospace';
  ctx.shadowColor = INK.banner;
  ctx.shadowBlur = 24;
  ctx.fillText(arena.banner, FIELD_W / 2, FIELD_H / 2 - 40);
  ctx.font = 'bold 18px monospace';
  ctx.shadowBlur = 0;
  ctx.fillStyle = INK.hud;
  ctx.fillText('DESTROY THE WAVE — CHAIN KILLS TO RAISE YOUR COMBO', FIELD_W / 2, FIELD_H / 2 + 4);
  ctx.restore();
}

function paintTitle(ctx, arena) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 2, 14, 0.55)';
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  ctx.textAlign = 'center';

  ctx.fillStyle = '#37e6ff';
  ctx.font = 'bold 92px monospace';
  ctx.shadowColor = '#37e6ff';
  ctx.shadowBlur = 30;
  ctx.fillText('NEON SWARM', FIELD_W / 2, 250);
  ctx.shadowBlur = 0;

  ctx.fillStyle = INK.hud;
  ctx.font = 'bold 22px monospace';
  ctx.fillText('A NEON WAVE SHOOTER — ONE RULE: DO NOT STOP SHOOTING', FIELD_W / 2, 300);

  ctx.fillStyle = INK.dim;
  ctx.font = '18px monospace';
  const lines = [
    'ARROWS / WASD or MOUSE — steer the Vanguard',
    'SPACE or CLICK — fire (hold it down)',
    'T — TRIPLE SHOT   F — SWIFT FIRE   A — AEGIS SHIELD',
    'Chain kills within 3 seconds to raise the combo up to x4',
    'Anvils split into sparks when they break — watch the debris',
  ];
  lines.forEach((line, i) => ctx.fillText(line, FIELD_W / 2, 360 + i * 32));

  // The prompt blinks on a one-second cycle with a phase offset, so a
  // screenshot taken at an exact whole second still catches it lit.
  if ((arena.time + 0.25) % 1 < 0.6) {
    ctx.fillStyle = INK.banner;
    ctx.font = 'bold 24px monospace';
    ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', FIELD_W / 2, 580);
  }
  ctx.fillStyle = INK.dim;
  ctx.font = '15px monospace';
  ctx.fillText('M — mute sound', FIELD_W / 2, 640);
  ctx.restore();
}

function paintOver(ctx, arena) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 2, 8, 0.72)';
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  ctx.textAlign = 'center';

  ctx.fillStyle = INK.danger;
  ctx.font = 'bold 76px monospace';
  ctx.shadowColor = INK.danger;
  ctx.shadowBlur = 26;
  ctx.fillText('GAME OVER', FIELD_W / 2, 280);
  ctx.shadowBlur = 0;

  ctx.fillStyle = INK.hud;
  ctx.font = 'bold 34px monospace';
  ctx.fillText(`FINAL SCORE  ${String(arena.score).padStart(6, '0')}`, FIELD_W / 2, 360);

  ctx.font = '22px monospace';
  ctx.fillStyle = INK.dim;
  ctx.fillText(`WAVE REACHED  ${arena.wave}`, FIELD_W / 2, 410);
  ctx.fillText(`BEST  ${String(arena.best).padStart(6, '0')}`, FIELD_W / 2, 446);
  ctx.fillText(`ENEMIES DOWN  ${arena.kills}`, FIELD_W / 2, 482);

  if ((arena.time + 0.25) % 1 < 0.6) {
    ctx.fillStyle = INK.banner;
    ctx.font = 'bold 22px monospace';
    ctx.fillText('PRESS ENTER TO FLY AGAIN', FIELD_W / 2, 560);
  }
  ctx.restore();
}

// Draw one frame. `screen` is 'title', 'play' or 'over'.
export function makePainter() {
  const stars = buildStars(150, 20261201);
  return {
    draw(ctx, arena, screen) {
      ctx.clearRect(0, 0, FIELD_W, FIELD_H);
      paintBackdrop(ctx, arena.time, stars);
      paintSparks(ctx, arena);
      if (screen !== 'title') {
        paintPerks(ctx, arena);
        for (const foe of arena.foes) paintFoe(ctx, foe);
        paintBullets(ctx, arena);
        paintShip(ctx, arena);
        paintHud(ctx, arena);
        paintBanner(ctx, arena);
      }
      if (screen === 'title') {
        // A few drifting foes behind the title for atmosphere.
        for (const foe of arena.foes) paintFoe(ctx, foe);
        paintTitle(ctx, arena);
      }
      if (screen === 'over') paintOver(ctx, arena);
    },
  };
}
