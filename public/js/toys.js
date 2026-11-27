import { unlockSfx, playFor, hit, thud, crack, pop, tick } from './sfx.js';

/* ---------- Settings you can tweak ---------- */
const BOUNCE = 0.82;        // 1 = perfectly bouncy, 0 = no bounce
const DRAG = 0.35;          // how fast they slow down after a throw
const MAX_SPEED = 1800;     // px per second
const BREAK_SPEED = 950;    // hit harder than this and the lighter emoji breaks
const RESPAWN_MS = 1700;    // how long a broken emoji stays gone
const GAP = 12;             // free space needed when placing an emoji

const NAMES = { '🧆': 'falafel', '🐪': 'camel', '🫖': 'teapot', '🚕': 'taxi', '🌵': 'cactus', '🏺': 'amphora', '🐈': 'cat' };
const MASS  = { falafel: 0.8, camel: 1.5, teapot: 1, taxi: 1.3, cactus: 1.1, amphora: 1.2, cat: 0.9 };

// what each emoji does when you click it
export const CLICK_ANIM = {
    falafel: [{ transform: 'scale(1,1)' }, { transform: 'scale(1.35,.65)' }, { transform: 'scale(.8,1.25)' }, { transform: 'scale(1,1)' }],
    camel:   [{ transform: 'translateY(0)' }, { transform: 'translateY(-30px) rotate(-8deg)' }, { transform: 'translateY(0)' }, { transform: 'translateY(-10px)' }, { transform: 'translateY(0)' }],
    teapot:  [{ transform: 'rotate(0)' }, { transform: 'rotate(-16deg)' }, { transform: 'rotate(13deg)' }, { transform: 'rotate(-7deg)' }, { transform: 'rotate(0)' }],
    taxi:    [{ transform: 'translateX(0)' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(9px)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }],
    cactus:  [{ transform: 'scale(1)' }, { transform: 'scale(.7,1.35)' }, { transform: 'scale(1.25,.8)' }, { transform: 'scale(.95,1.08)' }, { transform: 'scale(1)' }],
    amphora: [{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(10deg) scale(1.12)' }, { transform: 'rotate(-8deg) scale(1.05)' }, { transform: 'rotate(0) scale(1)' }],
    cat:     [{ transform: 'scale(1,1)' }, { transform: 'scale(.85,1.3)' }, { transform: 'scale(1.1,.9) rotate(6deg)' }, { transform: 'scale(1,1)' }]
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);

let bodies = [];
let obstacleEls = [];
let running = false;
let raf = 0;
let last = 0;
let W = 0, H = 0;

/* =============== Setting up one emoji =============== */
function makeBody(el, id) {
    const glyph = el.textContent.trim();
    const face = document.createElement('span');
    face.className = 'face';
    face.textContent = glyph;
    face.style.animationDelay = (-Math.random() * 3) + 's';
    el.textContent = '';
    el.appendChild(face);

    const name = NAMES[glyph] || 'falafel';
    const b = {
        el, face, name, id,
        m: MASS[name] || 1,
        x: 0, y: 0, vx: 0, vy: 0, r: 30, box: 80,
        a: 0, va: 0,
        phase: Math.random() * 6.28,
        dragging: false, broken: false, placed: false,
        cool: 0, pid: null, downT: 0, moved: 0, sx: 0, sy: 0, gx: 0, gy: 0, tx: 0, ty: 0
    };

    el.addEventListener('pointerdown', e => {
        if (!running || b.broken || e.button !== 0) return;
        e.preventDefault();
        unlockSfx();
        el.setPointerCapture(e.pointerId);
        b.dragging = true;
        b.pid = e.pointerId;
        b.downT = performance.now();
        b.moved = 0;
        b.sx = e.clientX; b.sy = e.clientY;
        b.gx = b.x - e.clientX; b.gy = b.y - e.clientY;
        b.tx = b.x; b.ty = b.y;
        el.classList.add('grabbed', 'raised');
        tick();
    });
    el.addEventListener('pointermove', e => {
        if (!b.dragging || e.pointerId !== b.pid) return;
        b.tx = e.clientX + b.gx;
        b.ty = e.clientY + b.gy;
        b.moved = Math.max(b.moved, Math.hypot(e.clientX - b.sx, e.clientY - b.sy));
    });
    const end = e => release(b, e);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    return b;
}

function release(b, e) {
    if (!b.dragging || e.pointerId !== b.pid) return;
    b.dragging = false;
    b.el.classList.remove('grabbed');

    const quick = performance.now() - b.downT < 400;
    if (b.moved < 6 && quick && e.type === 'pointerup') { poke(b); return; }

    const sp = Math.hypot(b.vx, b.vy);
    if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
    b.va = clamp(b.vx * 0.004, -7, 7);   // thrown sideways = it spins
}

// a click (no drag): sound + animation + a little hop
function poke(b) {
    playFor(b.name);
    b.face.animate(CLICK_ANIM[b.name], { duration: 560, easing: 'ease-out' });
    b.vx += rand(-220, 220);
    b.vy -= rand(260, 420);
    b.va += rand(-3, 3);
}

/* =============== Start / stop =============== */
function measure(b) {
    const rc = b.el.getBoundingClientRect();     // where CSS put it
    b.x = rc.left + rc.width / 2;
    b.y = rc.top + rc.height / 2;
    const fs = parseFloat(getComputedStyle(b.el).fontSize);
    b.r = fs * 0.5;
    b.box = fs * 1.3;
    b.vx = rand(-30, 30);
    b.vy = rand(-30, 30);
    b.a = 0; b.va = 0;
    b.placed = true;
}

function start() {
    if (running) return;
    bodies.forEach(measure);
    bodies.forEach(b => {
        b.el.classList.add('phys');
        b.el.style.width = b.el.style.height = b.box + 'px';
    });
    // anything starting on top of the card, title or another emoji moves to a free spot
    const rects = obstacleRects();
    bodies.forEach(b => {
        if (blocked(b.x, b.y, b, rects)) { const p = freeSpot(b); b.x = p.x; b.y = p.y; }
    });
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(loop);
}

function stop() {
    running = false;
    cancelAnimationFrame(raf);
    bodies.forEach(b => {
        b.dragging = false; b.broken = false; b.placed = false;
        b.el.classList.remove('phys', 'grabbed', 'raised', 'broken');
        b.el.style.transform = '';
        b.el.style.width = b.el.style.height = '';
    });
}

/* =============== Finding free space =============== */
const obstacleRects = () => obstacleEls.map(e => e.getBoundingClientRect());

function blocked(x, y, self, rects) {
    for (const rc of rects) {
        const cx = clamp(x, rc.left, rc.right), cy = clamp(y, rc.top, rc.bottom);
        if (Math.hypot(x - cx, y - cy) < self.r + GAP) return true;
    }
    for (const o of bodies) {
        if (o === self || o.broken || !o.placed) continue;
        if (Math.hypot(x - o.x, y - o.y) < self.r + o.r + GAP) return true;
    }
    return false;
}

function freeSpot(b) {
    const rects = obstacleRects();
    let x = b.x, y = b.y;
    for (let i = 0; i < 60; i++) {
        x = rand(b.r + 8, innerWidth - b.r - 8);
        y = rand(b.r + 8, innerHeight - b.r - 8);
        if (!blocked(x, y, b, rects)) break;
    }
    return { x, y };
}

/* =============== The physics loop =============== */
function loop(now) {
    if (!running) return;
    const dt = Math.min(Math.max((now - last) / 1000, 0), 1 / 30);
    last = now;
    if (dt > 0) step(dt, now);
    raf = requestAnimationFrame(loop);
}

function step(dt, now) {
    W = innerWidth; H = innerHeight;
    const rects = obstacleRects();
    const t = now / 1000;
    const slow = Math.exp(-DRAG * dt);

    // 1. move everyone
    for (const b of bodies) {
        if (b.broken) continue;

        if (b.dragging) {
            // follows your finger; its speed is measured so a throw (or a smash) has real force
            const nx = clamp(b.tx, b.r, W - b.r), ny = clamp(b.ty, b.r, H - b.r);
            b.vx += (clamp((nx - b.x) / dt, -MAX_SPEED, MAX_SPEED) - b.vx) * 0.35;
            b.vy += (clamp((ny - b.y) / dt, -MAX_SPEED, MAX_SPEED) - b.vy) * 0.35;
            b.x = nx; b.y = ny;
            b.a *= 0.9; b.va = 0;
            continue;
        }

        // gentle wandering so they keep floating
        b.vx += Math.sin(t * 0.4 + b.phase) * 28 * dt;
        b.vy += Math.cos(t * 0.33 + b.phase * 1.7) * 28 * dt;
        b.vx *= slow; b.vy *= slow;
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        b.va += -Math.sin(b.a) * 5 * dt;     // wobble back upright
        b.va *= Math.exp(-1.6 * dt);
        b.a += b.va * dt;
    }

    // 2. emoji vs emoji
    for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) collidePair(bodies[i], bodies[j], now);
    }

    // 3. walls and solid objects (card, title, sun)
    for (const b of bodies) {
        if (b.broken) continue;
        if (!b.dragging) {
            let impact = wallBounce(b);
            let touching = false;
            for (const rc of rects) {
                const r = collideRect(b, rc, dt);
                if (r >= 0) { touching = true; impact = Math.max(impact, r); }
            }
            if (impact > 220) thud(clamp(impact / 900, 0, 1));
            if (!touching) b.el.classList.remove('raised');   // back behind the card once it's free
        }
        b.el.style.transform =
            `translate3d(${(b.x - b.box / 2).toFixed(1)}px,${(b.y - b.box / 2).toFixed(1)}px,0) rotate(${b.a.toFixed(3)}rad)`;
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

// circle vs rectangle. Returns -1 if not touching, otherwise how hard it hit
function collideRect(b, rc, dt) {
    const cx = clamp(b.x, rc.left, rc.right), cy = clamp(b.y, rc.top, rc.bottom);
    const dx = b.x - cx, dy = b.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= b.r * b.r) return -1;

    let nx, ny, pen;
    const deep = d2 <= 1e-6;     // centre is inside the rectangle
    if (!deep) {
        const d = Math.sqrt(d2);
        nx = dx / d; ny = dy / d; pen = b.r - d;
    } else {
        const l = b.x - rc.left, r = rc.right - b.x, tp = b.y - rc.top, bt = rc.bottom - b.y;
        const m = Math.min(l, r, tp, bt);
        if (m === l)       { nx = -1; ny = 0; pen = l + b.r; }
        else if (m === r)  { nx = 1;  ny = 0; pen = r + b.r; }
        else if (m === tp) { nx = 0;  ny = -1; pen = tp + b.r; }
        else               { nx = 0;  ny = 1;  pen = bt + b.r; }
    }

    const move = Math.min(pen, Math.max(2, 700 * dt));   // pushed out smoothly, no teleporting
    b.x += nx * move;
    b.y += ny * move;

    let impact = 0;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
        impact = -vn;
        b.vx -= (1 + BOUNCE) * vn * nx;
        b.vy -= (1 + BOUNCE) * vn * ny;
        b.va += rand(-0.5, 0.5) * impact * 0.003;
    }
    if (deep) {
        const v2 = b.vx * nx + b.vy * ny;
        if (v2 < 260) { b.vx += nx * (260 - v2); b.vy += ny * (260 - v2); }
    }
    return impact;
}

function collidePair(a, b, now) {
    if (a.broken || b.broken) return;
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const minD = a.r + b.r;
    if (dist >= minD || dist === 0) return;

    const nx = dx / dist, ny = dy / dist;
    const ia = a.dragging ? 0 : 1 / a.m;      // a held emoji can't be pushed: it's like a hammer
    const ib = b.dragging ? 0 : 1 / b.m;
    const sum = ia + ib;
    if (sum === 0) return;

    const overlap = minD - dist;
    a.x -= nx * overlap * (ia / sum); a.y -= ny * overlap * (ia / sum);
    b.x += nx * overlap * (ib / sum); b.y += ny * overlap * (ib / sum);

    const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rvn >= 0) return;                       // already moving apart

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
function spawnFx(className, text, x, y) {
    const s = document.createElement('span');
    s.className = 'fx ' + className;
    s.textContent = text;
    s.style.transform = `translate(${x}px,${y}px)`;
    document.body.appendChild(s);
    return s;
}

function breakBody(b, hx, hy) {
    b.broken = true;
    b.dragging = false;
    b.el.classList.remove('grabbed', 'raised');
    b.el.classList.add('broken');
    crack();

    const boom = spawnFx('boom', '💥', hx, hy);
    boom.animate(
        [{ transform: `translate(${hx}px,${hy}px) scale(.3)`, opacity: 1 },
         { transform: `translate(${hx}px,${hy}px) scale(1.3)`, opacity: 1, offset: 0.4 },
         { transform: `translate(${hx}px,${hy}px) scale(1.6)`, opacity: 0 }],
        { duration: 450, easing: 'ease-out' }
    ).onfinish = () => boom.remove();

    const glyph = b.face.textContent;
    for (let i = 0; i < 7; i++) {
        const s = spawnFx('shard', glyph, b.x, b.y);
        const ang = rand(0, Math.PI * 2), dist = rand(50, 130);
        const ex = b.x + Math.cos(ang) * dist, ey = b.y + Math.sin(ang) * dist + 70;   // crumbs fall a little
        s.animate(
            [{ transform: `translate(${b.x}px,${b.y}px) rotate(0) scale(1)`, opacity: 1 },
             { transform: `translate(${ex}px,${ey}px) rotate(${rand(-360, 360)}deg) scale(.4)`, opacity: 0 }],
            { duration: rand(600, 900), easing: 'ease-out' }
        ).onfinish = () => s.remove();
    }

    setTimeout(() => respawn(b), RESPAWN_MS);
}

function respawn(b) {
    b.broken = false;
    b.el.classList.remove('broken');
    if (!running) return;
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
export function initToys() {
    const els = [...document.querySelectorAll('.floating-icon')];
    if (!els.length) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    obstacleEls = ['.translator-box', '.title-wrap', '#skyToggle']
        .map(s => document.querySelector(s)).filter(Boolean);
    bodies = els.map(makeBody);

    // only on big screens; smaller ones keep the old gentle floating
    const mq = matchMedia('(min-width: 1100px)');
    const sync = () => (mq.matches ? start() : stop());
    mq.addEventListener('change', sync);
    sync();
}