/**
 * Restrained, premium architectural switch audio engine (Web Audio API).
 * Avoids pitched synth sweeps ("gamey" beeps) in favor of ultra-short, dry,
 * damped mechanical micro-transients modeled after luxury architectural hardware.
 * Still supports per-fixture `soundUrl` for custom .mp3/.wav recordings later.
 */

let audioCtx = null;
const audioBufferCache = new Map();

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Generates an ultra-short dry mechanical impulse (zero musical pitch).
 */
function playDryImpulse(
  ctx,
  { start, durationMs = 7, freq = 1400, q = 0.9, gain = 0.14, decay = 4.5, filterType = 'bandpass' }
) {
  const dur = durationMs / 1000;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < len; i++) {
    const t = i / len;
    // Sharp physical contact attack with fast damped decay
    const env = Math.pow(1 - t, decay);
    data[i] = (Math.random() * 2 - 1) * env;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, start);
  filter.Q.setValueAtTime(q, start);

  // Subtle high-shelf rolloff so clicks never sound harsh or digital
  const softener = ctx.createBiquadFilter();
  softener.type = 'lowpass';
  softener.frequency.setValueAtTime(4200, start);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0005, start + dur);

  src.connect(filter);
  filter.connect(softener);
  softener.connect(amp);
  amp.connect(ctx.destination);
  src.start(start);
}

/**
 * Very subtle, non-tonal damped housing thud (filtered low impulse, no synth sweep).
 */
function playDampedBody(ctx, { start, durationMs = 14, freq = 140, gain = 0.08 }) {
  playDryImpulse(ctx, {
    start,
    durationMs,
    freq,
    q: 0.7,
    gain,
    decay: 3.6,
    filterType: 'lowpass',
  });
}

function playCandleBreath(ctx, now, turningOn) {
  const dur = turningOn ? 0.095 : 0.11;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const env = Math.sin(Math.PI * Math.pow(t, turningOn ? 0.65 : 0.8));
    data[i] = (Math.random() * 2 - 1) * env;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(turningOn ? 620 : 480, now);
  filter.frequency.exponentialRampToValueAtTime(190, now + dur);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0008, now);
  amp.gain.linearRampToValueAtTime(turningOn ? 0.075 : 0.06, now + 0.022);
  amp.gain.exponentialRampToValueAtTime(0.0005, now + dur);

  src.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  src.start(now);
}

/**
 * Play a subtle, premium architectural switch click per fixture.
 */
export function playSwitchClick({
  fixtureId = 'pendant',
  turningOn = true,
  soundUrl = null,
  muted = false,
} = {}) {
  if (muted) return;

  if (soundUrl) {
    const existing = audioBufferCache.get(soundUrl);
    if (existing) {
      const clone = existing.cloneNode();
      clone.volume = 0.35;
      clone.play().catch(() => {});
      return;
    }
    const audio = new Audio(soundUrl);
    audio.volume = 0.35;
    audioBufferCache.set(soundUrl, audio);
    audio.play().catch(() => {});
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const pitchShift = turningOn ? 1.08 : 0.92;

  switch (fixtureId) {
    case 'sconces':
      // Solid matte wall rocker: subtle damped wooden-wall thud + tight dry double contact
      playDampedBody(ctx, { start: now, durationMs: 18, freq: 130 * pitchShift, gain: 0.11 });
      playDryImpulse(ctx, { start: now, durationMs: 6, freq: 1050 * pitchShift, q: 0.85, gain: 0.13 });
      playDryImpulse(ctx, { start: now + 0.006, durationMs: 7, freq: 1550 * pitchShift, q: 1.0, gain: 0.1 });
      break;

    case 'floor':
      // Crisp, dry inline reading-lamp micro-click
      playDampedBody(ctx, { start: now, durationMs: 11, freq: 190 * pitchShift, gain: 0.065 });
      playDryImpulse(ctx, { start: now, durationMs: 5.5, freq: 1850 * pitchShift, q: 1.15, gain: 0.14 });
      break;

    case 'table':
      // Precision watch-crown / miniature brass detent click
      playDryImpulse(ctx, { start: now, durationMs: 4.5, freq: 2350 * pitchShift, q: 1.3, gain: 0.11 });
      playDampedBody(ctx, { start: now, durationMs: 9, freq: 240 * pitchShift, gain: 0.045 });
      break;

    case 'candle':
      // Hushed warm air whisper (ignition vs gentle puff-out)
      playCandleBreath(ctx, now, turningOn);
      break;

    case 'master':
      // Composed, low-key architectural relay click
      playDampedBody(ctx, { start: now, durationMs: 22, freq: 115 * pitchShift, gain: 0.13 });
      playDryImpulse(ctx, { start: now, durationMs: 8, freq: 1250 * pitchShift, q: 0.8, gain: 0.14 });
      break;

    case 'pendant':
    default:
      // Soft-touch modern dimmer push-click
      playDampedBody(ctx, { start: now, durationMs: 14, freq: 155 * pitchShift, gain: 0.08 });
      playDryImpulse(ctx, { start: now, durationMs: 6.5, freq: 1450 * pitchShift, q: 0.95, gain: 0.12 });
      break;
  }
}
