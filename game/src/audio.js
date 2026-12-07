// All sound is synthesised with WebAudio — no audio files, no network.
// Everything is guarded: in a headless screenshot run there may be no audio
// device at all, and the game must still render. Sound only starts after the
// first user gesture (unlock), as browsers require.

export function createAudio() {
  let context = null;
  let crowdGain = null;
  let unlocked = false;

  function ensure() {
    if (context) return context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
      // A quiet looped crowd bed: filtered noise, kept low under everything else.
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 480;
      filter.Q.value = 0.6;
      crowdGain = context.createGain();
      crowdGain.gain.value = 0.015;
      noise.connect(filter).connect(crowdGain).connect(context.destination);
      noise.start();
    } catch {
      context = null;
    }
    return context;
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, gainValue, when = 0) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainValue, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Sound is decoration; a failure here must never break the game.
    }
  }

  function noiseBurst(dur, gainValue, freq = 1200) {
    const ctx = ensure();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime;
      const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.value = gainValue;
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t0);
    } catch {
      // See tone(): sound must never break the game.
    }
  }

  return {
    unlock,
    /** A referee whistle: two short blasts for kickoff, three for full time. */
    whistle(blasts = 2) {
      if (!unlocked) return;
      for (let i = 0; i < blasts; i += 1) {
        tone(2350, 0.22, 'square', 0.05, i * 0.3);
        tone(2500, 0.22, 'square', 0.03, i * 0.3);
      }
    },
    /** A boot striking the ball: harder kicks thump lower and louder. */
    kick(power = 0.5) {
      if (!unlocked) return;
      tone(150 + power * 60, 0.09, 'sine', 0.12 + power * 0.18);
      noiseBurst(0.06, 0.05 + power * 0.08, 900);
    },
    /** The crowd erupts after a goal: a rising noise swell. */
    cheer() {
      if (!unlocked) return;
      noiseBurst(1.6, 0.22, 700);
      if (crowdGain) {
        try {
          crowdGain.gain.setValueAtTime(0.05, context.currentTime);
          crowdGain.gain.exponentialRampToValueAtTime(0.015, context.currentTime + 2.5);
        } catch {
          // Ignore: the swell already played.
        }
      }
    },
    /** A soft tick when the ball hits a post or the crossbar line. */
    bounce() {
      if (!unlocked) return;
      tone(320, 0.05, 'triangle', 0.05);
    },
  };
}
