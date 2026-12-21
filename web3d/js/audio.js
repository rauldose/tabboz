// Tabboz 3D - plays the original 1990s WAV files (resources/wavs/tabsNNNN.wav).
// The C code also calls sounds 401, 601 and 1400, which never shipped: those stay silent.
const AVAILABLE = new Set([0, 101, 102, 201, 202, 203, 204, 205, 302, 303, 304, 305, 402, 501, 502, 503, 504, 602, 603, 604, 701, 801, 900, 1100, 1200, 1300, 1500, 1501]);
const cache = new Map();
const playing = new Set();
let muted = localStorage.getItem('tabboz3d-mute') === '1';

const file = n => `../resources/wavs/tabs${String(n).padStart(4, '0')}.wav`;

export function play(n, { volume = 0.8 } = {}) {
  if (muted || !AVAILABLE.has(n)) return;
  let a = cache.get(n);
  if (!a) { a = new Audio(file(n)); a.preload = 'auto'; cache.set(n, a); }
  try {
    a.currentTime = 0;
    a.volume = volume;
    playing.add(a);
    a.onended = () => playing.delete(a);
    a.play().catch(() => {}); // autoplay may be blocked until the first click
  } catch (e) { /* ignore */ }
}

export function stopAll() { for (const a of playing) { a.pause(); } playing.clear(); }
export function isMuted() { return muted; }
export function setMuted(m) {
  muted = m;
  localStorage.setItem('tabboz3d-mute', m ? '1' : '0');
  if (m) stopAll();
}
// warm the cache for short effects so the first play isn't delayed
export function preload() { for (const n of [302, 303, 304, 305, 602, 603, 801, 504]) if (!cache.has(n)) { const a = new Audio(file(n)); a.preload = 'auto'; cache.set(n, a); } }

// countdown beeps (the original had none, so these are synthesized)
let ctx = null;
export function beep(freq = 440, dur = 0.15) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.08, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + dur);
  } catch (e) { /* no audio */ }
}

// punch sound for the street brawl (no original wav exists): a short filtered noise burst
export function thud(heavy = false) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const len = Math.floor(ctx.sampleRate * (heavy ? 0.35 : 0.18));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = heavy ? 500 : 900;
    const g = ctx.createGain(); g.gain.value = heavy ? 0.9 : 0.6;
    src.connect(f).connect(g).connect(ctx.destination); src.start();
  } catch (e) { /* no audio */ }
}

// shared WebAudio context (the disco synthesizes its own music on it)
export function audioCtx() {
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// a tired Fiat horn, for the traffic
export function horn() {
  if (muted) return;
  const ac = audioCtx(); if (!ac) return;
  const t = ac.currentTime, g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.02); g.gain.setValueAtTime(0.06, t + 0.32); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
  g.connect(ac.destination);
  for (const f of [415, 523]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + 0.42); }
}
