const $ = id => document.getElementById(id);

export function buildTitle() {
    const colors = ['#FF5964', '#FFE74C', '#35A7FF', '#FFFFFF', '#7BE495'];
    const el = $('titleEn');
    let i = 0;

    for (const ch of 'YALLA MASRI!') {
        if (ch === ' ') {
            const gap = document.createElement('span');
            gap.className = 'gap';
            el.appendChild(gap);
            continue;
        }
        const s = document.createElement('span');
        s.className = 'ltr';
        s.textContent = ch;
        s.style.color = colors[i % colors.length];
        s.style.setProperty('--r', (i % 2 ? 4 : -4) + 'deg');
        s.style.animationDelay = (i * 0.12) + 's';
        el.appendChild(s);
        i++;
    }
}