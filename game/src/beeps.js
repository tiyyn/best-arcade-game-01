// NEON SWARM — synthesized sound effects.
// No audio files: every sound is a short WebAudio oscillator phrase built
// on the fly. The synth is created lazily on the first user gesture (a
// browser will not let audio start before one), and M toggles mute. In a
// screenshot run no gesture ever happens, so the game simply stays silent.

export function makeBeeps() {
  let ctx = null;
  let muted = false;
  let humNodes = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  // One blip: an oscillator that slides from `from` Hz to `to` Hz over
  // `seconds`, through a gain envelope that fades out.
  function blip(from, to, seconds, kind, loudness) {
    if (muted) return;
    const ac = ensure();
    if (!ac || ac.state === 'suspended') return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = kind;
      osc.frequency.setValueAtTime(from, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), now + seconds);
      gain.gain.setValueAtTime(loudness, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
      osc.connect(gain).connect(ac.destination);
      osc.start(now);
      osc.stop(now + seconds + 0.02);
    } catch {
      // Sound is garnish; a failure here must never break the game.
    }
  }

  // A low looping hum under the action, started on the first shot.
  function startHum() {
    const ac = ensure();
    if (!ac || humNodes) return;
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 48;
      gain.gain.value = 0.018;
      osc.connect(gain).connect(ac.destination);
      osc.start();
      humNodes = { osc, gain };
    } catch {
      humNodes = null;
    }
  }

  return {
    // Call from a user gesture so the browser unlocks audio.
    unlock() {
      const ac = ensure();
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
      startHum();
    },
    toggleMute() {
      muted = !muted;
      if (humNodes) humNodes.gain.gain.value = muted ? 0 : 0.018;
      return muted;
    },
    shoot() {
      startHum();
      blip(880, 320, 0.07, 'square', 0.045);
    },
    hit() {
      blip(340, 170, 0.06, 'triangle', 0.08);
    },
    burst() {
      blip(520, 60, 0.22, 'sawtooth', 0.12);
      blip(180, 40, 0.28, 'square', 0.07);
    },
    perk() {
      blip(660, 660, 0.07, 'sine', 0.09);
      setTimeout(() => blip(990, 990, 0.1, 'sine', 0.09), 70);
    },
    wave() {
      blip(440, 880, 0.18, 'triangle', 0.08);
    },
    hurt() {
      blip(220, 55, 0.35, 'sawtooth', 0.14);
    },
    over() {
      blip(392, 392, 0.16, 'triangle', 0.1);
      setTimeout(() => blip(311, 311, 0.16, 'triangle', 0.1), 170);
      setTimeout(() => blip(233, 110, 0.4, 'triangle', 0.11), 340);
    },
  };
}
