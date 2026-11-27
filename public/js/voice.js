import { API_BASE } from './config.js';

const $ = id => document.getElementById(id);

// A tiny silent sound. Playing it during your click "unlocks" audio in Safari,
// so the real voice is allowed to play after it downloads.
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAABErAAABAAgAZGF0YQAAAAA=';

const player = new Audio();
const audioCache = new Map();   // remembers voices already downloaded (saves money!)
let controller = null;

/* ---------- Fallback: voices built into the browser ---------- */
let voices = [];
if ('speechSynthesis' in window) {
    const load = () => { voices = speechSynthesis.getVoices(); };
    load();
    speechSynthesis.onvoiceschanged = load;
}
const FEMALE = /salma|laila|leila|hoda|zariyah|amira|noura|fatima|female/i;
const MALE = /shakir|majed|maged|tarik|tarek|hamed|naayf|male/i;

function pickBrowserVoice(gender) {
    const ar = voices.filter(v => v.lang.toLowerCase().startsWith('ar'));
    if (!ar.length) return null;
    const eg = ar.filter(v => v.lang.replace('_', '-').toLowerCase() === 'ar-eg');
    const pool = eg.length ? eg : ar;
    const wanted = gender === 'f' ? FEMALE : MALE;
    const score = v => (/natural|online/i.test(v.name) ? 2 : 0) + (wanted.test(v.name) ? 1 : 0);
    return [...pool].sort((a, b) => score(b) - score(a))[0];
}

/* ---------- Main ---------- */
export function initVoice({ getState, getText }) {
    const listenBtn = $('listenBtn');
    const slowBtn = $('slowBtn');
    const status = $('voiceStatus');

    const setBusy = on => listenBtn.classList.toggle('speaking', on);

    function stop() {
        controller?.abort();
        player.pause();
        if ('speechSynthesis' in window) speechSynthesis.cancel();
        setBusy(false);
    }

    function browserFallback(text, gender, slow) {
        if (!('speechSynthesis' in window)) {
            status.textContent = '⚠️ This browser cannot speak out loud.';
            return;
        }
        const u = new SpeechSynthesisUtterance(text);
        const v = pickBrowserVoice(gender);
        if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = 'ar-EG'; }
        u.rate = slow ? 0.6 : 0.92;
        u.onstart = () => setBusy(true);
        u.onend = u.onerror = () => setBusy(false);
        speechSynthesis.speak(u);
    }

    async function play(slow) {
        const text = getText();
        if (!text) {
            status.textContent = '👆 Translate something first!';
            return;
        }

        // unlock audio inside the click, then stop whatever was playing
        stop();
        player.src = SILENT;
        player.play().catch(() => {});

        const gender = getState().speaker;
        const key = `${gender}|${slow ? 1 : 0}|${text}`;

        setBusy(true);
        status.textContent = audioCache.has(key) ? '🎙️ Natural Egyptian voice' : '🎙️ Getting a natural Egyptian voice…';

        try {
            let url = audioCache.get(key);
            if (!url) {
                controller = new AbortController();
                const res = await fetch(`${API_BASE}/api/speak`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ text, gender, slow }),
                    signal: controller.signal
                });
                if (!res.ok) {
                    const err = await res.json().catch(() => ({}));
                    throw new Error(err.error || 'Voice failed');
                }
                url = URL.createObjectURL(await res.blob());
                audioCache.set(key, url);
            }

            player.src = url;
            player.onended = () => setBusy(false);
            await player.play();
            status.textContent = '🎙️ Natural Egyptian voice';
        } catch (err) {
            if (err.name === 'AbortError') return;
            console.warn('Cloud voice failed:', err.message);
            status.textContent = '⚠️ Natural voice unavailable, using your browser voice instead.';
            setBusy(false);
            browserFallback(text, gender, slow);
        }
    }

    listenBtn.addEventListener('click', () => play(false));
    slowBtn.addEventListener('click', () => play(true));

    return { stop };
}