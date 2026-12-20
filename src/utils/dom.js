/**
 * ST-HOI4-Manager - Safe DOM & formatting helpers
 */

export function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function clamp(num, min, max) {
    const n = Number(num);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
}

export function toNumber(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

export function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
}

export function formatNumber(n, digits = 0) {
    const num = Number(n);
    if (!Number.isFinite(num)) return '0';
    return num.toLocaleString('zh-CN', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    });
}

export function addDaysToDate(dateStr, days) {
    const d = parseDateSafe(dateStr);
    d.setUTCDate(d.getUTCDate() + Math.round(toNumber(days, 0)));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function parseDateSafe(dateStr) {
    if (typeof dateStr === 'string') {
        const m = dateStr.match(/^(\d{1,4})[-/年.](\d{1,2})[-/月.](\d{1,2})/);
        if (m) {
            return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
        }
        const y = dateStr.match(/^(\d{1,4})/);
        if (y) {
            return new Date(Date.UTC(Number(y[1]), 0, 1));
        }
    }
    return new Date(Date.UTC(2026, 0, 1));
}

export function showToast(message, type = 'info', duration = 3200) {
    let container = document.getElementById('hoi4m-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'hoi4m-toast-container';
        document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.className = `hoi4m-toast hoi4m-toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    requestAnimationFrame(() => el.classList.add('is-visible'));
    setTimeout(() => {
        el.classList.remove('is-visible');
        setTimeout(() => el.remove(), 260);
    }, duration);
}

/**
 * Simple styled modal dialog (non-blocking alternative to window.alert/confirm)
 */
export function showModal({ title, bodyHtml, buttons = [{ label: '确定', value: true, variant: 'primary' }], width = '560px', onBeforeClose = null }) {
    return new Promise((resolve) => {
        const backdrop = document.createElement('div');
        backdrop.className = 'hoi4m-dialog-backdrop';
        backdrop.innerHTML = `
            <div class="hoi4m-dialog" style="max-width:${escapeHtml(width)}">
                <div class="hoi4m-dialog-header">
                    <span>${escapeHtml(title)}</span>
                    <button class="hoi4m-icon-btn" data-dialog-close title="关闭">✕</button>
                </div>
                <div class="hoi4m-dialog-body">${bodyHtml}</div>
                <div class="hoi4m-dialog-footer">
                    ${buttons.map((b, i) => `<button class="hoi4m-btn hoi4m-btn-${escapeHtml(b.variant || 'secondary')}" data-dialog-btn="${i}">${escapeHtml(b.label)}</button>`).join('')}
                </div>
            </div>
        `;
        const close = (val) => {
            if (typeof onBeforeClose === 'function') {
                try { onBeforeClose(val, backdrop); } catch { /* ignore */ }
            }
            backdrop.remove();
            resolve(val);
        };
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) close(null);
            const btn = e.target.closest('[data-dialog-btn]');
            if (btn) {
                const idx = Number(btn.getAttribute('data-dialog-btn'));
                close(buttons[idx]?.value ?? true);
            }
            if (e.target.closest('[data-dialog-close]')) close(null);
        });
        document.body.appendChild(backdrop);
    });
}
