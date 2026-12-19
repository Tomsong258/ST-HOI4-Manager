/**
 * ST-HOI4-Manager - SillyTavern Third-Party Extension Entry Point
 */

import { runTurnUpdateFromAI } from './src/actions.js';
import { EXTENSION_NAME } from './src/constants.js';
import {
    getSTContext,
    loadChatState,
    loadGlobalSettings,
    normalizeState,
    saveChatState,
    saveGlobalSettings,
} from './src/state.js';
import { createShell } from './src/ui/shell.js';
import { clamp, escapeHtml, showModal, showToast } from './src/utils/dom.js';

let app = null;
let autoUpdateRunning = false;

function buildApp() {
    const globalSettings = loadGlobalSettings();
    let state = loadChatState();

    const instance = {
        get state() {
            return state;
        },
        globalSettings,
        shell: null,
        saveGlobal() {
            saveGlobalSettings(globalSettings);
        },
        saveState(opts) {
            saveChatState(state, opts);
        },
        replaceState(newState) {
            state = normalizeState(newState);
            saveChatState(state, { immediate: true });
            instance.shell?.rerenderIfOpen();
        },
        reloadChatState() {
            state = loadChatState();
            instance.shell?.rerenderIfOpen();
        },
        refreshHeader() {
            instance.shell?.refreshHeader();
        },
        navigate(pageId) {
            instance.shell?.navigate(pageId);
        },
        async handleAlerts(alerts = []) {
            for (const al of alerts) {
                if (!al) continue;
                showToast(`${al.title}：${al.message}`, al.type === 'danger' ? 'error' : 'warning', 6000);
                if (al.code === 'rift_60' || al.code === 'civil_war_start' || al.code === 'hidden_focus_unlocked') {
                    await showModal({
                        title: al.title,
                        bodyHtml: `<p>${escapeHtml(al.message)}</p>`,
                        buttons: [{ label: '知道了', value: true, variant: al.type === 'danger' ? 'danger' : 'primary' }],
                    });
                }
            }
        },
    };

    instance.shell = createShell(instance);
    return instance;
}

function mountFloatingButton() {
    if (document.getElementById('hoi4m-fab')) return;
    const fab = document.createElement('button');
    fab.id = 'hoi4m-fab';
    fab.type = 'button';
    fab.className = 'hoi4m-fab';
    fab.title = '打开 HOI4 国家管理系统（可拖拽调整位置）';
    fab.innerHTML = `<i class="fa-solid fa-earth-asia"></i><span>HOI4</span>`;

    const pos = app.globalSettings.ui?.floatingButtonPos;
    if (pos && Number.isFinite(pos.right) && Number.isFinite(pos.bottom)) {
        fab.style.right = `${clamp(pos.right, 8, Math.max(8, window.innerWidth - 90))}px`;
        fab.style.bottom = `${clamp(pos.bottom, 8, Math.max(8, window.innerHeight - 60))}px`;
    }

    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let startRight = 20;
    let startBottom = 96;

    fab.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        dragging = true;
        moved = false;
        startX = e.clientX;
        startY = e.clientY;
        const r = fab.getBoundingClientRect();
        startRight = window.innerWidth - r.right;
        startBottom = window.innerHeight - r.bottom;
        const move = (ev) => {
            if (!dragging) return;
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
            const newRight = clamp(startRight - dx, 8, Math.max(8, window.innerWidth - 88));
            const newBottom = clamp(startBottom - dy, 8, Math.max(8, window.innerHeight - 48));
            fab.style.right = `${newRight}px`;
            fab.style.bottom = `${newBottom}px`;
        };
        const up = () => {
            dragging = false;
            window.removeEventListener('mousemove', move);
            window.removeEventListener('mouseup', up);
            if (moved) {
                const r = fab.getBoundingClientRect();
                app.globalSettings.ui.floatingButtonPos = {
                    right: Math.round(window.innerWidth - r.right),
                    bottom: Math.round(window.innerHeight - r.bottom),
                };
                app.saveGlobal();
            }
        };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
    });

    fab.addEventListener('click', (e) => {
        if (moved) {
            e.preventDefault();
            return;
        }
        app.shell.toggle();
    });

    document.body.appendChild(fab);
}

function mountMagicWandMenuItem() {
    const inject = () => {
        const menu = document.getElementById('extensionsMenu');
        if (!menu || document.getElementById('hoi4m-wand-entry')) return Boolean(menu);

        const item = document.createElement('div');
        item.id = 'hoi4m-wand-entry';
        item.className = 'list-group-item flex-container flexGap5 interactable';
        item.title = '打开 HOI4 国家管理系统面板';
        item.innerHTML = `
            <div class="fa-solid fa-earth-asia extensionsMenuExtensionButton"></div>
            <span>HOI4 国家管理系统</span>
        `;
        item.addEventListener('click', () => {
            app.shell.toggle();
        });
        menu.appendChild(item);
        return true;
    };

    if (!inject()) {
        // SillyTavern may render #extensionsMenu slightly later; watch briefly
        const observer = new MutationObserver(() => {
            if (inject()) observer.disconnect();
        });
        observer.observe(document.body, { childList: true, subtree: true });
        setTimeout(() => observer.disconnect(), 15000);
    }
}

function bindSTEvents() {
    const ctx = getSTContext();
    const es = ctx?.eventSource;
    const et = ctx?.eventTypes || {};
    if (!es || typeof es.on !== 'function') return;

    const chatChangedEv = et.CHAT_CHANGED || 'chat_id_changed';
    es.on(chatChangedEv, () => {
        app.reloadChatState();
    });

    const msgRecvEv = et.MESSAGE_RECEIVED || 'message_received';
    es.on(msgRecvEv, async () => {
        if (!app.state?.initialized) return;
        const s = app.state.settings;
        const interval = Math.max(0, Number(s?.autoUpdateInterval) || 0);
        if (interval <= 0 || autoUpdateRunning) return;

        s.turnsSinceUpdate = (Number(s.turnsSinceUpdate) || 0) + 1;
        app.saveState();

        if (s.turnsSinceUpdate >= interval) {
            autoUpdateRunning = true;
            try {
                const res = await runTurnUpdateFromAI(app, { silent: true });
                if (!res?.skipped) {
                    app.shell.rerenderIfOpen();
                    app.handleAlerts(res.advSummary?.alerts || []);
                    showToast(`[HOI4 自动结算] +${res.daysPassed} 天${res.summary ? '：' + res.summary : ''}`, 'info', 4200);
                }
            } catch (err) {
                console.warn(`[${EXTENSION_NAME}] 自动更新失败:`, err);
                showToast(`[HOI4 自动结算失败] ${err.message}`, 'warning', 4500);
            } finally {
                autoUpdateRunning = false;
            }
        }
    });
}

function initExtension() {
    if (app) return;
    app = buildApp();
    mountFloatingButton();
    mountMagicWandMenuItem();
    bindSTEvents();
    console.log(`[${EXTENSION_NAME}] Loaded v0.3.0`);
}

if (typeof jQuery !== 'undefined') {
    jQuery(() => initExtension());
} else if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', initExtension);
}
