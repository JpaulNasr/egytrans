import { SOUND_FILES } from './config.js';

const $ = id => document.getElementById(id);
const root = document.documentElement;
const KEY_USED = 'ym-sky-used';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del: k => { try { localStorage.removeItem(k); } catch { /* private mode */ } }
};

// Check if the screen is currently displaying night
const isNight = () => root.classList.contains('night');

// Clock check: 7:00 PM (19:00) to 6:00 AM = Night. Otherwise = Day.
function isClockNight() {
  const currentHour = new Date().getHours();
  return currentHour >= 19 || currentHour < 6;
}

/* =============== STARS =============== */
function buildStars() {
  const box = $('stars');
  if (!box) return;
  box.innerHTML = ''; // clear any duplicates
  for (let i = 0; i < 90; i++) {
    const s = document.createElement('i');
    s.className = 'star';
    const size = 1 + Math.random() * 2.5;
    s.style.cssText =
      `left:${Math.random() * 100}%;top:${Math.random() * 58}%;` +
      `width:${size}px;height:${size}px;--d:${2 + Math.random() * 4}s;` +
      `animation-delay:${-Math.random() * 5}s`;
    box.appendChild(s);
  }
}

let shootTimer;
function shootingStar() {
  if (!isNight() || document.hidden) return;
  const s = document.createElement('i');
  s.className = 'shooting';
  s.style.left = (45 + Math.random() * 50) + '%';
  s.style.top = (4 + Math.random() * 28) + '%';
  s.addEventListener('animationend', () => s.remove());
  const box = $('stars');
  if (box) box.appendChild(s);
}

function scheduleShooting() {
  clearTimeout(shootTimer);
  if (!isNight() || reduceMotion) return;
  shootTimer = setTimeout(() => { shootingStar(); scheduleShooting(); }, 5000 + Math.random() * 8000);
}

/* =============== SOUNDS (Synthesizer + Audio) =============== */
let ac = null, master = null, bus = null, noiseBuf = null, fileAudio = null;

function audio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.8;
    const comp = ac.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.2), ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

function newBus() {
  const t = ac.currentTime;
  if (bus) {
    const old = bus;
    old.gain.cancelScheduledValues(t);
    old.gain.setValueAtTime(old.gain.value, t);
    old.gain.linearRampToValueAtTime(0, t + 0.08);
    setTimeout(() => old.disconnect(), 250);
  }
  bus = ac.createGain();
  bus.connect(master);
  return bus;
}

function stopFile() {
  if (fileAudio) { fileAudio.pause(); fileAudio = null; }
}

function hoot(dest, t, dur, f0, f1, vol) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.09);
  g.gain.setValueAtTime(vol, t + dur * 0.55);
  g.gain.linearRampToValueAtTime(0, t + dur);
  g.connect(dest);

  const lfo = ac.createOscillator();
  lfo.frequency.value = 5;
  const lfoGain = ac.createGain();
  lfoGain.gain.value = 5;
  lfo.connect(lfoGain);

  [[1, 1], [2, 0.18]].forEach(([mult, amp]) => {
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0 * mult, t);
    o.frequency.linearRampToValueAtTime(f1 * mult, t + dur);
    lfoGain.connect(o.frequency);
    const a = ac.createGain();
    a.gain.value = amp;
    o.connect(a);
    a.connect(g);
    o.start(t);
    o.stop(t + dur + 0.05);
  });
  lfo.start(t);
  lfo.stop(t + dur + 0.05);
}

function playOwl() {
  const out = newBus();
  const t = ac.currentTime + 0.05;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1100;
  const dry = ac.createGain(); dry.gain.value = 0.9;
  const delay = ac.createDelay(1); delay.delayTime.value = 0.34;
  const fb = ac.createGain(); fb.gain.value = 0.33;
  const wet = ac.createGain(); wet.gain.value = 0.38;
  lp.connect(dry); dry.connect(out);
  lp.connect(delay); delay.connect(fb); fb.connect(delay);
  delay.connect(wet); wet.connect(out);

  hoot(lp, t,        0.42, 440, 395, 0.55);
  hoot(lp, t + 1.0,  0.30, 420, 390, 0.50);
  hoot(lp, t + 1.5,  0.30, 420, 385, 0.50);
  hoot(lp, t + 2.05, 0.80, 430, 340, 0.55);
  hoot(lp, t + 3.3,  0.40, 540, 500, 0.22);
}

function dum(dest, t, vol = 0.8) {
  const o = ac.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(190, t);
  o.frequency.exponentialRampToValueAtTime(75, t + 0.12);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + 0.35);
}

function tek(dest, t, vol = 0.35) {
  const n = ac.createBufferSource();
  n.buffer = noiseBuf;
  const hp = ac.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2200;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  n.connect(hp); hp.connect(g); g.connect(dest);
  n.start(t); n.stop(t + 0.1);
}

function pluck(dest, t, freq, dur, vol) {
  const sr = ac.sampleRate;
  const n = Math.floor(sr * dur);
  const buf = ac.createBuffer(1, n, sr);
  const d = buf.getChannelData(0);
  const N = Math.max(2, Math.round(sr / freq));
  const line = new Float32Array(N);
  for (let i = 0; i < N; i++) line[i] = Math.random() * 2 - 1;
  let p = 0;
  for (let i = 0; i < n; i++) {
    const a = line[p], b = line[(p + 1) % N];
    line[p] = (a + b) / 2 * 0.996;
    p = (p + 1) % N;
    d[i] = a;
  }
  const fade = Math.min(n, Math.floor(sr * 0.05));
  for (let i = 0; i < fade; i++) d[n - 1 - i] *= i / fade;

  const src = ac.createBufferSource();
  src.buffer = buf;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2600;
  const g = ac.createGain();
  g.gain.value = vol;
  src.connect(lp); lp.connect(g); g.connect(dest);
  src.start(t);
}

function playEgypt() {
  const out = newBus();
  const t = ac.currentTime + 0.05;
  const step = 0.14;

  [[0,'D'],[1,'T'],[3,'T'],[4,'D'],[6,'T'],[8,'D'],[9,'T'],[11,'T'],[12,'D'],[13,'t'],[14,'T'],[16,'D']]
  .forEach(([s, type]) => {
    if (type === 'D') dum(out, t + s * step);
    else tek(out, t + s * step, type === 'T' ? 0.35 : 0.18);
  });

  const D4 = 293.66, Eb4 = 311.13, Fs4 = 369.99, G4 = 392, A4 = 440, Bb4 = 466.16, C5 = 523.25, D5 = 587.33;
  [[0,D4],[1,Eb4],[2,Fs4],[3,G4],[4,A4],[5,Bb4],[6,C5],[7,D5],
   [8,A4],[10,G4],[12,Fs4],[14,Eb4]]
  .forEach(([s, f]) => pluck(out, t + s * step, f, 1.2, 0.45));
  pluck(out, t + 16 * step, D4, 2.0, 0.6);
}

function playSound(night) {
  stopFile();
  const file = night ? SOUND_FILES.night : SOUND_FILES.day;
  try {
    if (file) {
      if (ac && bus) newBus();
      fileAudio = new Audio(file);
      fileAudio.volume = 0.8;
      fileAudio.play().catch(() => {});
      return;
    }
    if (!audio()) return;
    night ? playOwl() : playEgypt();
  } catch (err) {
    console.warn('Sound failed:', err);
  }
}

/* =============== THE TOGGLE =============== */
let animTimer;

function setNight(night, { animate = true, sound = true } = {}) {
  const btn = $('skyToggle');
  if (!btn) return;

  if (animate) {
    root.classList.add('theme-anim');
    clearTimeout(animTimer);
    animTimer = setTimeout(() => root.classList.remove('theme-anim'), 1300);
  }
  
  // Toggle the visual class
  root.classList.toggle('night', night);
  
  // NOTICE: We deliberately DO NOT save to localStorage here!
  // It will strictly reset to the clock on every page reload.

  btn.setAttribute('aria-pressed', String(night));
  btn.setAttribute('aria-label', night ? 'Switch to day mode' : 'Switch to night mode');
  btn.title = night ? 'Wake the sun up ☀️' : 'Psst… tap the sun 🌙';
  const tip = $('skyTip');
  if (tip) tip.textContent = night ? '☀️ wake up!' : '🌙 tap me!';
  document.querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', night ? '#151B4D' : '#7FD1F5');

  if (animate && !reduceMotion) {
    btn.classList.remove('flip', 'nudge');
    void btn.offsetWidth;
    btn.classList.add('flip');
  }
  if (sound) playSound(night);
  scheduleShooting();
}

export function initTheme() {
  const btn = $('skyToggle');
  if (!btn) return;
  buildStars();

  // 1. Wipe out any old saved themes from phone storage
  store.del('ym-theme');
  store.del('yalla_theme');

  // 2. ALWAYS set theme based on the clock right now!
  const shouldBeNight = isClockNight();
  setNight(shouldBeNight, { animate: false, sound: false });
  
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('boot')));

  // 3. Let user toggle temporarily during their session
  btn.addEventListener('click', () => {
    store.set(KEY_USED, '1');
    btn.classList.remove('show-tip');
    setNight(!isNight());
  });

  btn.addEventListener('animationend', e => {
    if (e.target === btn) btn.classList.remove('flip', 'nudge');
  });

  if (!store.get(KEY_USED)) {
    setTimeout(() => {
      if (store.get(KEY_USED)) return;
      btn.classList.add('show-tip');
      if (!reduceMotion) btn.classList.add('nudge');
      setTimeout(() => btn.classList.remove('show-tip'), 4500);
    }, 4000);
  }
}