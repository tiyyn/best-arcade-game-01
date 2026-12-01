// NEON SWARM — the director: an autopilot that plays the game for the
// screenshots. It steers the ship toward the lowest enemy, keeps firing,
// and dodges the nearest threat when one gets close. `reckless` mode does
// the opposite on purpose: it parks the ship and never fires, so the
// game-over screenshot shows a real defeat. The director writes into the
// same controls object the player uses, so the game cannot tell them apart.

import { FIELD_W, FIELD_H } from './tuning.js';

export function makeDirector(pad) {
  return {
    // Steer and shoot like a decent player for `dt` seconds.
    play(arena, dt) {
      const ship = arena.ship;
      if (!ship.alive) return;
      pad.firing = true;
      pad.usingMouse = false;

      // Find the nearest foe and the lowest foe.
      let nearest = null;
      let nearestD = Infinity;
      let lowest = null;
      for (const foe of arena.foes) {
        const dx = foe.x - ship.x;
        const dy = foe.y - ship.y;
        const d = dx * dx + dy * dy;
        if (d < nearestD) {
          nearestD = d;
          nearest = foe;
        }
        if (!lowest || foe.y > lowest.y) lowest = foe;
      }

      // Dodge: if something is close and above us, sidestep away from it.
      let dodge = 0;
      if (nearest && nearestD < 170 * 170 && nearest.y < ship.y) {
        dodge = nearest.x >= ship.x ? -1 : 1;
      }

      // Chase the lowest enemy's column so our shots land.
      let chase = 0;
      if (lowest) {
        const gap = lowest.x - ship.x;
        if (Math.abs(gap) > 14) chase = gap > 0 ? 1 : -1;
      }

      const steer = dodge !== 0 ? dodge : chase;
      pad.left = steer < 0;
      pad.right = steer > 0;
      pad.up = false;
      pad.down = false;

      // Keep the ship near the lower third; drift back down if pushed up.
      if (ship.y < FIELD_H - 220) pad.down = true;
    },

    // Stand still and take it: used for the game-over screenshot.
    idle(arena, dt) {
      pad.firing = false;
      pad.left = false;
      pad.right = false;
      pad.up = false;
      pad.down = false;
      pad.usingMouse = false;
    },

    // Title screen: drift gently side to side, never firing.
    drift(arena, dt) {
      pad.firing = false;
      pad.usingMouse = false;
      const sway = Math.sin(arena.time * 0.7);
      pad.left = sway < -0.25;
      pad.right = sway > 0.25;
      pad.up = false;
      pad.down = false;
    },
  };
}

// How long each screenshot scene runs, in simulated seconds, and which
// autopilot it uses. The title scene only needs the backdrop and the
// title card; the wave scene runs long enough to reach a later wave with
// the full roster on screen.
export const SHOT_PLAN = {
  title: { seconds: 5, mode: 'drift' },
  play: { seconds: 20, mode: 'play' },
  wave: { seconds: 55, mode: 'play' },
  over: { seconds: 300, mode: 'idle', untilOver: true },
};
