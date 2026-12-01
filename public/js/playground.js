import { unlockSfx, playFor, hit, thud, crack, pop, tick } from './sfx.js';
import { CLICK_ANIM } from './toys.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);

/* ---------- Settings you can tweak ---------- */
const BOUNCE = 0.82;        // 1 = very bouncy, 0 = no bounce
const DRAG = 0.3;           // how quickly they slow down after a throw
const MAX_SPEED = 1800;     // px per second
const BREAK_SPEED = 900;    // hit harder than this and the lighter emoji breaks
const RESPAWN_MS = 1500;    // how long a broken emoji stays gone
const GAP = 10;             // free space when placing an emoji

const KEY_USED = 'ym-play-used';
const store = {
    get: k => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
};
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const TOYS = [
    { glyph: '🧆', name: 'falafel', m: 0.8 },
    { glyph: '🐪', name: 'camel',   m: 1.5 },
    { glyph: '🫖', name: 'teapot',  m: 1 },
    { glyph: '🚕', name: 'taxi',    m: 1.3 },
    { glyph: '🌵', name: 'cactus',  m: 1.1 },
    { glyph: '🏺', name: 'amphora', m: 1.2 },
    { glyph: '🐈', name: 'cat',     m: 0.9 }
];

let arena = null;
let bodies = [];
let isOpen = false;
let raf = 0, last = 0;
let W = 0, H = 0;
let gen = 0;            // changes every open/close, so old timers can't touch a new game
let smashed = 0;

/* =============== Open / close =============== */
function measure() {
    W = arena.clientWidth;
    H = arena.clientHeight;
}

// where the arena's inside starts on the screen (to convert finger positions)
function origin() {
    const r = arena.getBoundingClientRect();
    return { x: r.left + arena.clientLeft, y: r.top + arena.clientTop };
}

function setInert(on) {
    ['header', 'main'].forEach(sel => {
        const n = document.querySelector(sel);
        if (n) n.inert = on;
    });
}

const updateScore = () => { $('pgScore').textContent = '💥 Smashed: ' + smashed; };
const hideHint = () => $('pgHint').classList.add('gone');

function openGame() {
    if (isOpen) return;
    isOpen = true;
    gen++;
    smashed = 0;
    updateScore();
    $('pgHint').classList.remove('gone');

    unlockSfx();                        // this click allows sounds
    $('playground').hidden = false;
    document.documentElement.classList.add('playing');
    setInert(true);

    measure();
    buildToys();
    last = performance.now();
    raf = requestAnimationFrame(loop);

    $('pgClose').focus({ preventScroll: true });
    store.set(KEY_USED, '1');
    $('playToggle').classList.remove('show-tip', 'nudge');
    pop();
}

function closeGame() {
    if (!isOpen) return;
    isOpen = false;
    gen++;
    cancelAnimationFrame(raf);
    arena.querySelectorAll('.pg-toy, .pg-fx').forEach(n => n.remove());
    bodies = [];
    $('playground').hidden = true;
    document.documentElement.classList.remove('playing');
    setInert(false);
    $('playToggle').focus({ preventScroll: true });
}

/* =============== Building the emojis =============== */
function buildToys() {
    arena.querySelectorAll('.pg-toy, .pg-fx').forEach(n => n.remove());
    const fs = clamp(Math.min(W, H) * 0.13, 38, 66);
    const box = fs * 1.3;

    bodies = TOYS.map((t, i) => {
        const el = document.createElement('div');
        el.className = 'pg-toy';
        el.style.cssText = `width:${box}px;height:${box}px;font-size:${fs}px`;
        const face = document.createElement('span');
        face.className = 'face';
        face.textContent = t.glyph;
        face.style.animationDelay = (-Math.random() * 3) + 's';
        el.appendChild(face);
        arena.appendChild(el);

        const b = {
            el, face, name: t.name, id: i, m: t.m, box, r: fs * 0.5,
            x: 0, y: 0, vx: rand(-60, 60), vy: rand(-60, 60), a: 0, va: 0,
            phase: Math.random() * 6.28,
            dragging: false, broken: false, placed: false, cool: 0,
            pid: null, downT: 0, moved: 0, sx: 0, sy: 0, gx: 0, gy: 0, tx: 0, ty: 0
        };
        attach(b);
        return b;
    });

    bodies.forEach(b => {
        const p = freeSpot(b);
        b.x = p.x; b.y = p.y;
        b.placed = true;
        draw(b);
    });
}

function freeSpot(b) {
    let x = W / 2, y = H / 2;
    for (let i = 0; i < 80; i++) {
        x = rand(b.r + 8, Math.max(b.r + 9, W - b.r - 8));
        y = rand(b.r + 8, Math.max(b.r + 9, H - b.r - 8));
        const clash = bodies.some(o => o !== b && o.placed && !o.broken &&
            Math.hypot(x - o.x, y - o.y) < b.r + o.r + GAP);
        if (!clash) break;
    }
    return { x, y };
}

const draw = b => {
    b.el.style.transform =
        `translate3d(${(b.x - b.box / 2).toFixed(1)}px,${(b.y - b.box / 2).toFixed(1)}px,0) rotate(${b.a.toFixed(3)}rad)`;
};

/* =============== Touch / mouse =============== */
function attach(b) {
    const el = b.el;

    el.addEventListener('pointerdown', e => {
        if (!isOpen || b.broken) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        unlockSfx();
        el.setPointerCapture(e.pointerId);

        const o = origin();
        const px = e.clientX - o.x, py = e.clientY - o.y;
        b.dragging = true;
        b.pid = e.pointerId;
        b.downT = performance.now();
        b.moved = 0;
        b.sx = e.clientX; b.sy = e.clientY;
        b.gx = b.x - px; b.gy = b.y - py;
        b.tx = b.x; b.ty = b.y;
        el.classList.add('grabbed');
        hideHint();
        tick();
    });

    el.addEventListener('pointermove', e => {
        if (!b.dragging || e.pointerId !== b.pid) return;
        const o = origin();
        b.tx = e.clientX - o.x + b.gx;
        b.ty = e.clientY - o.y + b.gy;
        b.moved = Math.max(b.moved, Math.hypot(e.clientX - b.sx, e.clientY - b.sy));
    });

    const end = e => release(b, e);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
}

function release(b, e) {
    if (!b.dragging || e.pointerId !== b.pid) return;
    b.dragging = false;
    b.el.classList.remove('grabbed');

    const quick = performance.now() - b.downT < 400;
    if (b.moved < 6 && quick && e.type === 'pointerup') { poke(b); return; }

    const sp = Math.hypot(b.vx, b.vy);
    if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
    b.va = clamp(b.vx * 0.004, -7, 7);
}

// a tap: its own sound + animation + a little hop
function poke(b) {
    playFor(b.name);
    b.face.animate(CLICK_ANIM[b.name], { duration: 560, easing: 'ease-out' });
    b.vx += rand(-220, 220);
    b.vy -= rand(260, 420);
    b.va += rand(-3, 3);
}

/* =============== Physics =============== */
function loop(now) {
    if (!isOpen) return;
    const dt = Math.min(Math.max((now - last) / 1000, 0), 1 / 30);
    last = now;
    if (dt > 0) step(dt, now);
    raf = requestAnimationFrame(loop);
}

function step(dt, now) {
    const t = now / 1000;
    const slow = Math.exp(-DRAG * dt);

    for (const b of bodies) {
        if (b.broken) continue;

        if (b.dragging) {
            const nx = clamp(b.tx, b.r, W - b.r), ny = clamp(b.ty, b.r, H - b.r);
            b.vx += (clamp((nx - b.x) / dt, -MAX_SPEED, MAX_SPEED) - b.vx) * 0.35;
            b.vy += (clamp((ny - b.y) / dt, -MAX_SPEED, MAX_SPEED) - b.vy) * 0.35;
            b.x = nx; b.y = ny;
            b.a *= 0.9; b.va = 0;
            continue;
        }

        if (!reduceMotion) {          // gentle wandering so they keep floating
            b.vx += Math.sin(t * 0.4 + b.phase) * 28 * dt;
            b.vy += Math.cos(t * 0.33 + b.phase * 1.7) * 28 * dt;
        }
        b.vx *= slow; b.vy *= slow;
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        b.va += -Math.sin(b.a) * 5 * dt;      // wobble back upright
        b.va *= Math.exp(-1.6 * dt);
        b.a += b.va * dt;
    }

    for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) collidePair(bodies[i], bodies[j], now);
    }

    for (const b of bodies) {
        if (b.broken) continue;
        if (!b.dragging) {
            const impact = wallBounce(b);
            if (impact > 220) thud(clamp(impact / 900, 0, 1));
        }
        draw(b);
    }
}

function wallBounce(b) {
    let impact = 0;
    if (b.x < b.r)          { b.x = b.r;     if (b.vx < 0) { impact = Math.max(impact, -b.vx); b.vx = -b.vx * BOUNCE; } }
    else if (b.x > W - b.r) { b.x = W - b.r; if (b.vx > 0) { impact = Math.max(impact,  b.vx); b.vx = -b.vx * BOUNCE; } }
    if (b.y < b.r)          { b.y = b.r;     if (b.vy < 0) { impact = Math.max(impact, -b.vy); b.vy = -b.vy * BOUNCE; } }
    else if (b.y > H - b.r) { b.y = H - b.r; if (b.vy > 0) { impact = Math.max(impact,  b.vy); b.vy = -b.vy * BOUNCE; } }
    return impact;
}

function collidePair(a, b, now) {
    if (a.broken || b.broken) return;
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const minD = a.r + b.r;
    if (dist >= minD || dist === 0) return;

    const nx = dx / dist, ny = dy / dist;
    const ia = a.dragging ? 0 : 1 / a.m;       // a held emoji can't be pushed: it works like a hammer
    const ib = b.dragging ? 0 : 1 / b.m;
    const sum = ia + ib;
    if (sum === 0) return;

    const overlap = minD - dist;
    a.x -= nx * overlap * (ia / sum); a.y -= ny * overlap * (ia / sum);
    b.x += nx * overlap * (ib / sum); b.y += ny * overlap * (ib / sum);

    const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rvn >= 0) return;

    const j = -(1 + BOUNCE) * rvn / sum;
    a.vx -= j * ia * nx; a.vy -= j * ia * ny;
    b.vx += j * ib * nx; b.vy += j * ib * ny;

    const impact = -rvn;
    a.va += rand(-1, 1) * impact * 0.004;
    b.va += rand(-1, 1) * impact * 0.004;
    if (impact > 120) hit(clamp(impact / 1000, 0, 1), (a.id + b.id) % 5);

    if (impact > BREAK_SPEED) {
        const options = [a, b].filter(o => !o.dragging && now > o.cool);
        if (!options.length) return;
        let victim = options[0];
        if (options.length === 2) {
            victim = a.m < b.m ? a : b.m < a.m ? b : (Math.random() < 0.5 ? a : b);
        }
        breakBody(victim, a.x + nx * a.r, a.y + ny * a.r);
    }
}

/* =============== Breaking and coming back =============== */
function makeFx(className, text, x, y) {
    const s = document.createElement('span');
    s.className = 'pg-fx ' + className;
    s.textContent = text;
    s.style.transform = `translate(${x}px,${y}px)`;
    arena.appendChild(s);
    return s;
}

function breakBody(b, hx, hy) {
    b.broken = true;
    b.dragging = false;
    b.el.classList.remove('grabbed');
    b.el.classList.add('broken');
    crack();
    smashed++;
    updateScore();
    hideHint();

    const boom = makeFx('boom', '💥', hx, hy);
    boom.animate(
        [{ transform: `translate(${hx}px,${hy}px) scale(.3)`, opacity: 1 },
         { transform: `translate(${hx}px,${hy}px) scale(1.3)`, opacity: 1, offset: 0.4 },
         { transform: `translate(${hx}px,${hy}px) scale(1.6)`, opacity: 0 }],
        { duration: 450, easing: 'ease-out' }
    ).onfinish = () => boom.remove();

    const glyph = b.face.textContent;
    for (let i = 0; i < 7; i++) {
        const s = makeFx('shard', glyph, b.x, b.y);
        const ang = rand(0, Math.PI * 2), dist = rand(40, 110);
        const ex = b.x + Math.cos(ang) * dist, ey = b.y + Math.sin(ang) * dist + 60;
        s.animate(
            [{ transform: `translate(${b.x}px,${b.y}px) rotate(0) scale(1)`, opacity: 1 },
             { transform: `translate(${ex}px,${ey}px) rotate(${rand(-360, 360)}deg) scale(.4)`, opacity: 0 }],
            { duration: rand(600, 900), easing: 'ease-out' }
        ).onfinish = () => s.remove();
    }

    const myGen = gen;
    setTimeout(() => { if (isOpen && gen === myGen) respawn(b); }, RESPAWN_MS);
}

function respawn(b) {
    b.broken = false;
    b.el.classList.remove('broken');
    const p = freeSpot(b);
    b.x = p.x; b.y = p.y;
    b.vx = rand(-40, 40); b.vy = rand(-40, 40);
    b.a = 0; b.va = 0;
    b.cool = performance.now() + 3500;          // can't break again right away
    b.face.animate(
        [{ transform: 'scale(0)' }, { transform: 'scale(1.3)', offset: 0.6 }, { transform: 'scale(1)' }],
        { duration: 450, easing: 'ease-out' }
    );
    pop();
}

/* =============== Go =============== */
export function initPlayground() {
    arena = $('pgArena');
    const toggle = $('playToggle');
    if (!arena || !toggle) return;

    toggle.addEventListener('click', openGame);
    $('pgClose').addEventListener('click', closeGame);
    toggle.addEventListener('animationend', () => toggle.classList.remove('nudge'));

    $('pgShake').addEventListener('click', () => {
        if (!isOpen) return;
        hideHint();
        pop();
        for (const b of bodies) {
            if (b.broken || b.dragging) continue;
            b.vx += rand(-1100, 1100);
            b.vy += rand(-1100, 1100);
            b.va += rand(-6, 6);
        }
    });

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && isOpen) closeGame();
    });

    addEventListener('resize', () => { if (isOpen) measure(); });

    // if the window becomes big enough for the real floating emojis, step aside
    const wide = matchMedia('(min-width: 1100px)');
    wide.addEventListener('change', () => { if (wide.matches && !reduceMotion) closeGame(); });

    // gentle one-time hint (first visit only), after the sun's hint is done
    if (!store.get(KEY_USED)) {
        setTimeout(() => {
            if (store.get(KEY_USED) || isOpen) return;
            if (getComputedStyle(toggle).display === 'none') return;
            toggle.classList.add('show-tip');
            if (!reduceMotion) toggle.classList.add('nudge');
            setTimeout(() => toggle.classList.remove('show-tip'), 4500);
        }, 10000);
    }
}

// ==========================================================
// MOBILE SHAKE DETECTION VIA GYROSCOPE (IN-GAME ONLY)
// ==========================================================
let lastShakeTime = 0;
let lastX = null, lastY = null, lastZ = null;
const SHAKE_THRESHOLD = 18; // Sensitivity threshold

function handleDeviceMotion(event) {
  // Only trigger if game is currently active / visible
  const gameSection = document.getElementById('play-section') || document.querySelector('.play-card');
  const isGameVisible = gameSection && !gameSection.classList.contains('hidden') && gameSection.style.display !== 'none';
  if (!isGameVisible) return;

  const current = event.accelerationIncludingGravity;
  if (!current || current.x === null) return;

  const currentTime = Date.now();
  if ((currentTime - lastShakeTime) < 700) return; // Cooldown between shakes

  if (lastX !== null) {
    const deltaX = Math.abs(current.x - lastX);
    const deltaY = Math.abs(current.y - lastY);
    const deltaZ = Math.abs(current.z - lastZ);

    if ((deltaX + deltaY + deltaZ) > SHAKE_THRESHOLD) {
      lastShakeTime = currentTime;
      
      // Trigger the existing shake/clash button
      const shakeBtn = document.getElementById('shake-btn') || 
                       document.querySelector('[onclick*="shake"]') || 
                       document.querySelector('.shake-btn');
      if (shakeBtn) {
        shakeBtn.click();
      } else if (typeof triggerShakePhysics === 'function') {
        triggerShakePhysics();
      }
    }
  }

  lastX = current.x;
  lastY = current.y;
  lastZ = current.z;
}

// Request permission on iOS 13+ devices when user opens the game
function enableShakeOnMobile() {
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    DeviceMotionEvent.requestPermission()
      .then(response => {
        if (response === 'granted') {
          window.addEventListener('devicemotion', handleDeviceMotion, false);
        }
      })
      .catch(console.error);
  } else {
    // Non-iOS or older devices
    window.addEventListener('devicemotion', handleDeviceMotion, false);
  }
}

// Hook to game button click
document.addEventListener('DOMContentLoaded', () => {
  const gameToggleBtn = document.querySelector('.play-toggle') || 
                        document.querySelector('[onclick*="play"]') ||
                        document.getElementById('play-toggle');
  if (gameToggleBtn) {
    gameToggleBtn.addEventListener('click', enableShakeOnMobile, { once: true });
  }
});