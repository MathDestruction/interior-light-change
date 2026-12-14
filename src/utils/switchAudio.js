/**
 * Zero-latency mechanical light switch audio engine using the Web Audio API.
 * If a fixture defines a custom `soundUrl`, it plays that audio file; otherwise
 * it synthesizes a crisp, subtle architectural rocker-switch click.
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
 * Play a crisp mechanical switch click.
 * @param {object} options
 * @param {boolean} [options.turningOn=true] - Slight pitch nuance between click-on and click-off
 * @param {string|null} [options.soundUrl=null] - Optional per-fixture custom audio file URL
 * @param {boolean} [options.muted=false]
 */
export function playSwitchClick({ turningOn = true, soundUrl = null, muted = false } = {}) {
  if (muted) return;

  if (soundUrl) {
    const existing = audioBufferCache.get(soundUrl);
    if (existing) {
      const clone = existing.cloneNode();
      clone.volume = 0.45;
      clone.play().catch(() => {});
      return;
    }
    const audio = new Audio(soundUrl);
    audio.volume = 0.45;
    audioBufferCache.set(soundUrl, audio);
    audio.play().catch(() => {});
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // 1. Short crisp transient click (bandpass-filtered noise burst)
  const bufferSize = Math.floor(ctx.sampleRate * 0.018);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const env = Math.pow(1 - i / bufferSize, 3.2);
    data[i] = (Math.random() * 2 - 1) * env;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(turningOn ? 2350 : 1850, now);
  bandpass.Q.setValueAtTime(2.4, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.28, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);

  noise.connect(bandpass);
  bandpass.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(now);

  // 2. Subtle tactile switch body thump
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(turningOn ? 210 : 165, now);
  osc.frequency.exponentialRampToValueAtTime(62, now + 0.024);

  const oscGain = ctx.createGain();
  oscGain.gain.setValueAtTime(0.16, now);
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

  osc.connect(oscGain);
  oscGain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.028);
}
