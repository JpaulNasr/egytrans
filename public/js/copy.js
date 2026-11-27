const $ = id => document.getElementById(id);

async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
    } catch {
        // fallback for older browsers
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
    }
}

function flash(button, label) {
    const old = button.textContent;
    button.textContent = label;
    button.classList.add('done');
    setTimeout(() => {
        button.textContent = old;
        button.classList.remove('done');
    }, 1300);
}

export function initCopy() {
    document.querySelectorAll('.copy-mini').forEach(b => {
        b.addEventListener('click', async () => {
            await copyText($(b.dataset.copy).textContent);
            flash(b, '✓ Copied!');
        });
    });

    $('copyAllBtn').addEventListener('click', async () => {
        const all = ['arabicOutput', 'phoneticOutput', 'francoOutput']
            .map(id => $(id).textContent).join('\n');
        await copyText(all);
        flash($('copyAllBtn'), '✓ Copied!');
    });
}