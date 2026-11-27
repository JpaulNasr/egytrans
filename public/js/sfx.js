// Tiny sound effects made in the browser (no files). Everything is kept quiet on purpose.
let ac = null, master = null, noiseBuf = null;
const lastPlayed = {};

// Called from a click/touch on an emoji, because browsers only allow audio after a gesture
export function unlockSfx() {
    if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.5;
        const comp = ac.createDynamicsCompressor();
        master.connect(comp);
        comp.connect(ac.destination);
        noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.6), ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
}

const ready = () => !!ac && ac.state === 'running';
const gate = (key, ms) => {
    const n = performance.now();
    if (n - (lastPlayed[key] || 0) < ms) return false;
    lastPlayed[key] = n;
    return true;
};

// one note: starts at f0, glides through the "path" points [secondsLater, frequency]
function tone({ type = 'sine', f0, path = [], dur = 0.15, vol = 0.2, attack = 0.005, delay = 0, filter = null }) {
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    for (const [dt, f] of path) osc.frequency.exponentialRampToValueAtTime(f, t + dt);

    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);   // always ends in silence, so no clicks

    let node = osc;
    if (filter) {
        const f = ac.createBiquadFilter();
        f.type = filter.type;
        f.frequency.value = filter.freq;
        f.Q.value = filter.q ?? 1;
        osc.connect(f);
        node = f;
    }
    node.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
}

function noise({ dur = 0.1, vol = 0.2, type = 'bandpass', freq = 1500, q = 1, delay = 0 }) {
    const t = ac.currentTime + delay;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t, Math.random() * 0.3);
    src.stop(t + dur + 0.02);
}

/* ---------- One sound per emoji (played on click) ---------- */
const sounds = {
    falafel() {   // soft crunchy pop
        noise({ dur: 0.09, vol: 0.18, freq: 1700, q: 1.2 });
        tone({ f0: 240, path: [[0.08, 110]], dur: 0.08, vol: 0.12 });
    },
    camel() {     // low grumble
        const f = { type: 'lowpass', freq: 420, q: 2 };
        tone({ type: 'sawtooth', f0: 135, path: [[0.45, 80]], dur: 0.45, vol: 0.16, attack: 0.06, filter: f });
        tone({ type: 'sawtooth', f0: 141, path: [[0.45, 84]], dur: 0.45, vol: 0.12, attack: 0.06, filter: f });
    },
    teapot() {    // ceramic ting
        tone({ f0: 1568, dur: 0.5, vol: 0.1 });
        tone({ f0: 2349, dur: 0.3, vol: 0.05 });
        noise({ dur: 0.03, vol: 0.06, type: 'highpass', freq: 5000 });
    },
    taxi() {      // beep-beep
        const f = { type: 'lowpass', freq: 1200 };
        [0, 0.17].forEach(delay => {
            tone({ type: 'square', f0: 392, dur: 0.12, vol: 0.07, delay, filter: f });
            tone({ type: 'square', f0: 494, dur: 0.12, vol: 0.07, delay, filter: f });
        });
    },
    cactus() {    // boing
        tone({ f0: 180, path: [[0.05, 520], [0.32, 170]], dur: 0.32, vol: 0.22 });
    },
    amphora() {   // hollow tonk
        tone({ f0: 340, path: [[0.28, 290]], dur: 0.28, vol: 0.22 });
        tone({ f0: 680, dur: 0.15, vol: 0.06 });
        noise({ dur: 0.08, vol: 0.12, freq: 700, q: 6 });
    },
    cat() {       // meow
        tone({ type: 'sawtooth', f0: 420, path: [[0.12, 760], [0.38, 430]], dur: 0.38, vol: 0.12, attack: 0.04,
               filter: { type: 'bandpass', freq: 1100, q: 3 } });
    }
};

export function playFor(name) {
    if (ready()) sounds[name]?.();
}

// two emoji bump: pitch changes with "seed", loudness with strength (0 to 1)
export function hit(strength, seed = 0) {
    if (!ready() || !gate('hit', 45)) return;
    const f = 300 + seed * 60;
    tone({ f0: f, path: [[0.09, f * 0.55]], dur: 0.09, vol: 0.06 + 0.22 * strength });
    noise({ dur: 0.03, vol: 0.05 + 0.1 * strength, freq: 2500, q: 1 });
}

// bump on a wall or on the card
export function thud(strength) {
    if (!ready() || !gate('wall', 80)) return;
    tone({ f0: 120, path: [[0.12, 55]], dur: 0.12, vol: 0.05 + 0.2 * strength });
}

export function crack() {
    if (!ready()) return;
    noise({ dur: 0.2, vol: 0.22, type: 'highpass', freq: 1200 });
    noise({ dur: 0.12, vol: 0.14, type: 'highpass', freq: 2000, delay: 0.07 });
    tone({ type: 'sawtooth', f0: 420, path: [[0.18, 70]], dur: 0.18, vol: 0.1, filter: { type: 'lowpass', freq: 900 } });
}

export function pop() {
    if (!ready()) return;
    tone({ f0: 280, path: [[0.1, 760]], dur: 0.1, vol: 0.12 });
}

export function tick() {
    if (!ready()) return;
    tone({ f0: 700, path: [[0.035, 900]], dur: 0.035, vol: 0.05 });
}