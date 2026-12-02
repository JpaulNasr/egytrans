import { API_BASE, MAX_CHARS } from './config.js';
import { buildTitle } from './title.js';
import { burstDust, startGusts, startAmbientGrains } from './effects.js';
import { initCopy } from './copy.js';
import { initVoice } from './voice.js';
import { initTheme } from './theme.js';
import { initToys } from './toys.js';
import { initPlayground } from './playground.js';

const $ = id => document.getElementById(id);
const input = $('englishInput');
const btn = $('translateBtn');
const card = $('outputCard');
const errorBox = $('errorMsg');

input.maxLength = MAX_CHARS;

/* ---------- Start up ---------- */
buildTitle();
startAmbientGrains();
startGusts();
initCopy();
initTheme();
initToys();
initPlayground();

/* ---------- Settings (vibe + genders) ---------- */
const state = { tone: 'street', speaker: 'm', listener: 'm' };
const G = { m: '👨 Man', f: '👩 Woman' };

let lastResult = null;

const voice = initVoice({
    getState: () => state,
    getText: () => lastResult?.arabic || ''
});

function syncUI() {
    document.querySelectorAll('.seg').forEach(seg => {
        seg.querySelectorAll('.seg-btn').forEach(b => {
            b.classList.toggle('active', state[seg.dataset.group] === b.dataset.value);
        });
    });
    $('contextBadge').textContent =
        `${G[state.speaker]} → ${G[state.listener]} · ${state.tone === 'polite' ? '🎩 Polite' : '😎 Street'}`;
}

// When a setting changes, re-translate automatically (after a short pause)
let retranslateTimer;
function settingsChanged() {
    syncUI();
    clearTimeout(retranslateTimer);
    if (lastResult && input.value.trim()) {
        retranslateTimer = setTimeout(() => translateText({ withDust: false }), 450);
    }
}

document.querySelectorAll('.seg').forEach(seg => {
    seg.addEventListener('click', e => {
        const b = e.target.closest('.seg-btn');
        if (!b) return;
        state[seg.dataset.group] = b.dataset.value;
        settingsChanged();
    });
});

$('swapBtn').addEventListener('click', () => {
    [state.speaker, state.listener] = [state.listener, state.speaker];
    settingsChanged();
});

/* ---------- Quick-try pills ---------- */
document.querySelectorAll('.pill').forEach(p => {
    p.addEventListener('click', () => {
        input.value = p.dataset.text;
        translateText();
    });
});

/* ---------- Cmd/Ctrl + Enter ---------- */
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
$('kbdKey').textContent = isMac ? '⌘' : 'Ctrl';
$('btnKbd').textContent = (isMac ? '⌘' : 'Ctrl') + ' + ↵';

document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (e.repeat) return;
        btn.classList.add('pressed');
        setTimeout(() => btn.classList.remove('pressed'), 180);
        translateText();
    }
});

btn.addEventListener('click', () => translateText());

/* ---------- Translate (talks to our secure server) ---------- */
const cache = new Map();   // same sentence + same settings = no new AI call
let controller = null;

function setLoading(on) {
    card.classList.toggle('loading', on);
    btn.classList.toggle('busy', on);
    $('btnLabel').textContent = on ? 'Thinking…' : 'Yalla Translate!';
    $('btnEmoji').textContent = on ? '🐪' : '🚀';
}

function showError(msg) {
    errorBox.textContent = '⚠️ ' + msg;
    errorBox.hidden = false;
}

function showResult(r) {
    lastResult = r;
    $('arabicOutput').textContent = r.arabic;
    $('phoneticOutput').textContent = r.phonetic;
    $('francoOutput').textContent = r.franco;

    card.classList.remove('pop');
    void card.offsetWidth;   // restart the animation
    card.classList.add('pop');
}

async function translateText({ withDust = true } = {}) {
    const text = input.value.trim();
    errorBox.hidden = true;

    if (!text) {
        input.classList.remove('shake');
        void input.offsetWidth;
        input.classList.add('shake');
        input.focus();
        return;
    }

    if (withDust) burstDust(btn);
    voice.stop();

    const key = [state.tone, state.speaker, state.listener, text].join('|');
    if (cache.has(key)) {
        showResult(cache.get(key));
        return;
    }

    controller?.abort();                       // cancel an older, still-running request
    const mine = controller = new AbortController();
    setLoading(true);

    try {
        const res = await fetch(`${API_BASE}/api/translate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, ...state }),
            signal: mine.signal
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Something went wrong.');

        cache.set(key, data);
        showResult(data);
    } catch (err) {
        if (err.name === 'AbortError') return;
        if (err instanceof TypeError) {
            showError("Can't reach the server. Is it running? Type  npm run dev  in the VS Code terminal.");
        } else {
            showError(err.message);
        }
    } finally {
        if (controller === mine) setLoading(false);
    }
}

syncUI();

/* ---------- Sticky Header / Shrink on Scroll ---------- */
let scrollTicking = false;
function handleScroll() {
  if (!scrollTicking) {
    requestAnimationFrame(() => {
      document.body.classList.toggle('scrolled', window.scrollY > 40);
      scrollTicking = false;
    });
    scrollTicking = true;
  }
}
window.addEventListener('scroll', handleScroll, { passive: true });
handleScroll();


/* ---------- Creator Modal (JeanPaul Nasr) ---------- */
const creatorBtn = $('creatorBtn');
const creatorModal = $('creatorModal');
const creatorClose = $('creatorClose');

if (creatorBtn && creatorModal && creatorClose) {
  function openCreator() {
    creatorModal.hidden = false;
    creatorBtn.setAttribute('aria-expanded', 'true');
    creatorClose.focus();
  }
  function closeCreator() {
    creatorModal.hidden = true;
    creatorBtn.setAttribute('aria-expanded', 'false');
    creatorBtn.focus();
  }

  creatorBtn.addEventListener('click', openCreator);
  creatorClose.addEventListener('click', closeCreator);
  creatorModal.addEventListener('click', e => {
    if (e.target === creatorModal) closeCreator();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !creatorModal.hidden) closeCreator();
  });
}


// Check if user is visiting for the first time
window.addEventListener('DOMContentLoaded', () => {
  const hasVisited = localStorage.getItem('yalla_masri_visited');
  const modal = document.getElementById('welcome-modal');
  const dismissBtn = document.getElementById('welcome-dismiss-btn');

  if (!hasVisited && modal && dismissBtn) {
    // Show after small delay for smooth entrance
    setTimeout(() => {
      modal.classList.add('show');
    }, 600);

    dismissBtn.addEventListener('click', () => {
      modal.classList.remove('show');
      localStorage.setItem('yalla_masri_visited', 'true');
    });
  }
});

// Open creator modal when clicking signature under the title
document.addEventListener('DOMContentLoaded', () => {
  const headerBtn = document.getElementById('headerCreatorBtn');
  const modal = document.querySelector('.creator-modal-backdrop') || document.getElementById('creatorModal');
  if (headerBtn && modal) {
    headerBtn.addEventListener('click', () => {
      modal.classList.add('open');
      modal.classList.add('show');
    });
  }
});