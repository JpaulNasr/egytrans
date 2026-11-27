const $ = id => document.getElementById(id);

const canvas = $('dust');
const g = canvas.getContext('2d');
const veil = $('sandVeil');

let particles = [];
let running = false;
let gustStart = 0, gustEnd = 0, gustDir = 1;

const puffColors = ['#F3D9A0', '#E8C27A', '#F8E6BC', '#DDB066'];
const grainColors = ['#C98B3C', '#E0A850', '#B97A2E', '#F0C070'];
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

function resizeCanvas() {
    const d = window.devicePixelRatio || 1;
    canvas.width = innerWidth * d;
    canvas.height = innerHeight * d;
    g.setTransform(d, 0, 0, d, 0, 0);
}
resizeCanvas();
addEventListener('resize', resizeCanvas);

function ensureRunning() {
    if (!running) { running = true; requestAnimationFrame(tick); }
}

/* ---------- Dust puff under a button ---------- */
export function burstDust(el) {
    const r = el.getBoundingClientRect();
    const baseY = r.bottom + 4;

    for (let i = 0; i < 24; i++) {
        const dir = Math.random() < .5 ? -1 : 1;
        particles.push({
            x: r.left + r.width / 2 + (Math.random() - .5) * r.width * .8,
            y: baseY,
            vx: dir * (1 + Math.random() * 4.5),
            vy: -Math.random() * 1.6,
            r: 8 + Math.random() * 12,
            grow: .4 + Math.random() * .5,
            life: 1, decay: .012 + Math.random() * .01,
            alpha: .55, color: pick(puffColors), grain: false, t: 0
        });
    }
    for (let i = 0; i < 34; i++) {
        const angle = -Math.PI * (.08 + Math.random() * .84);
        const speed = 2 + Math.random() * 6;
        particles.push({
            x: r.left + r.width / 2 + (Math.random() - .5) * r.width * .7,
            y: baseY - 4,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            r: 1.5 + Math.random() * 2.5,
            life: 1, decay: .014 + Math.random() * .012,
            alpha: 1, color: pick(grainColors), grain: true, t: 0
        });
    }
    ensureRunning();
}

/* ---------- Gusts of wind over the bottom of the UI ---------- */
function startGust() {
    if (document.hidden) return;
    const dur = 3500 + Math.random() * 2000;
    gustDir = Math.random() < .5 ? 1 : -1;
    gustStart = performance.now();
    gustEnd = gustStart + dur;
    veil.classList.add('on');
    setTimeout(() => veil.classList.remove('on'), dur - 900);
    ensureRunning();
}

function emitGust(now) {
    const progress = (now - gustStart) / (gustEnd - gustStart);
    const k = Math.sin(Math.PI * Math.min(Math.max(progress, 0), 1));
    const count = Math.round(8 * k) + (Math.random() < k ? 1 : 0);
    const startX = gustDir > 0 ? -10 : innerWidth + 10;

    for (let i = 0; i < count; i++) {
        particles.push({
            x: startX,
            y: innerHeight * (.62 + Math.random() * .38),
            vx: gustDir * (7 + Math.random() * 9),
            vy: (Math.random() - .5) * .8,
            r: 1 + Math.random() * 2.2,
            life: 1, decay: .0035 + Math.random() * .002,
            alpha: .85, color: pick(grainColors),
            gust: true, t: 0, ph: Math.random() * 6.28
        });
    }
    if (Math.random() < .35 * k) {
        particles.push({
            x: startX,
            y: innerHeight * (.7 + Math.random() * .3),
            vx: gustDir * (4 + Math.random() * 4),
            vy: (Math.random() - .5) * .4,
            r: 25 + Math.random() * 35,
            life: 1, decay: .004 + Math.random() * .002,
            alpha: .1, color: pick(puffColors),
            gust: true, t: 0, ph: Math.random() * 6.28
        });
    }
}

function tick(now) {
    g.clearRect(0, 0, innerWidth, innerHeight);
    if (now < gustEnd) emitGust(now);

    particles = particles.filter(p => p.life > 0 && p.x > -100 && p.x < innerWidth + 100);
    for (const p of particles) {
        p.t++;
        p.x += p.vx;
        p.y += p.vy;
        if (p.gust) {
            p.y += Math.sin(p.t * .06 + p.ph) * .9;
        } else {
            p.vx *= .96;
            if (p.grain) p.vy += .2;
            else { p.vy *= .97; p.r += p.grow; }
        }
        p.life -= p.decay;
        g.globalAlpha = Math.max(p.life, 0) * p.alpha;
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        g.fill();
    }
    g.globalAlpha = 1;

    if (particles.length || now < gustEnd) requestAnimationFrame(tick);
    else running = false;
}

export function startGusts() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const schedule = (first = false) => {
        const wait = first ? 4000 : 8000 + Math.random() * 9000;
        setTimeout(() => { startGust(); schedule(); }, wait);
    };
    schedule(true);
}

/* ---------- Ambient grains drifting in the background ---------- */
export function startAmbientGrains() {
    for (let i = 0; i < 18; i++) {
        const s = document.createElement('span');
        s.className = 'grain';
        const size = 2 + Math.random() * 3;
        s.style.width = s.style.height = size + 'px';
        s.style.top = (35 + Math.random() * 60) + '%';
        s.style.animationDuration = (9 + Math.random() * 10) + 's';
        s.style.animationDelay = (-Math.random() * 15) + 's';
        document.body.appendChild(s);
    }
}