/**
 * ST-HOI4-Manager - Draggable / Resizable / Fullscreen floating command center shell
 */

import { DEFCON_LEVELS } from '../constants.js';
import { syncStateToLorebook } from '../lorebook.js';
import { clamp, escapeHtml, showToast } from '../utils/dom.js';
import { renderPage1Api } from './pages/page1-api.js';
import { renderPage2Settings } from './pages/page2-settings.js';
import { renderPage3Domestic } from './pages/page3-domestic.js';
import { renderPageDiplomacy } from './pages/page-diplomacy.js';
import { renderPageWarfare } from './pages/page-warfare.js';
import { renderPage4Focus } from './pages/page4-focus.js';
import { renderPageTechTree } from './pages/page-techtree.js';
import { renderPage5Designer } from './pages/page5-designer.js';
import { renderPage6Industry } from './pages/page6-industry.js';
import { renderPage7Space } from './pages/page7-space.js';
import { renderPage8Special } from './pages/page8-special.js';
import { renderPage9Decisions } from './pages/page9-decisions.js';
import { renderPage11Acquisitions } from './pages/page11-acquisitions.js';
import { renderPage10News } from './pages/page10-news.js';

const PAGES = [
    { id: 'api', label: '接口配置', icon: 'fa-plug', render: renderPage1Api },
    { id: 'settings', label: '设置/填表', icon: 'fa-sliders', render: renderPage2Settings },
    { id: 'domestic', label: '国内现状', icon: 'fa-landmark', render: renderPage3Domestic },
    { id: 'diplomacy', label: '国际外交', icon: 'fa-globe', render: renderPageDiplomacy },
    { id: 'warfare', label: '交战面板', icon: 'fa-crosshairs', render: renderPageWarfare },
    { id: 'focus', label: '国策树', icon: 'fa-diagram-project', render: renderPage4Focus },
    { id: 'techtree', label: '科技树', icon: 'fa-microchip', render: renderPageTechTree },
    { id: 'designer', label: '装备设计', icon: 'fa-wrench', render: renderPage5Designer },
    { id: 'industry', label: '工业/工程', icon: 'fa-city', render: renderPage6Industry },
    { id: 'space', label: '太空计划', icon: 'fa-rocket', render: renderPage7Space },
    { id: 'special', label: '特殊计划', icon: 'fa-atom', render: renderPage8Special },
    { id: 'decisions', label: '国家决议', icon: 'fa-scroll', render: renderPage9Decisions },
    { id: 'acquisitions', label: '组织收购', icon: 'fa-briefcase', render: renderPage11Acquisitions },
    { id: 'news', label: '世界新闻', icon: 'fa-newspaper', render: renderPage10News },
];

export function createShell(app) {
    let root = document.getElementById('hoi4m-window');
    if (root) return { open: () => root.classList.add('is-open'), close: () => root.classList.remove('is-open'), toggle: () => root.classList.toggle('is-open'), refreshHeader: () => {}, navigate: () => {} };

    root = document.createElement('div');
    root.id = 'hoi4m-window';
    root.className = 'hoi4m-window';
    if (app.globalSettings.ui?.maximized) root.classList.add('is-maximized');

    root.innerHTML = `
        <div class="hoi4m-titlebar" id="hoi4m-drag-handle">
            <div class="hoi4m-title-left">
                <i class="fa-solid fa-earth-asia hoi4m-logo-icon"></i>
                <span class="hoi4m-app-title">HOI4 国家管理系统</span>
                <span class="hoi4m-top-pill" id="hoi4m-hdr-country">未初始化</span>
                <span class="hoi4m-top-pill" id="hoi4m-hdr-date">2026-01-01</span>
                <span class="hoi4m-top-pill hoi4m-pill-pp" id="hoi4m-hdr-pp">PP 0</span>
                <span class="hoi4m-top-pill" id="hoi4m-hdr-stab">稳定 0%</span>
                <span class="hoi4m-top-pill" id="hoi4m-hdr-ws">战支 0%</span>
                <span class="hoi4m-top-pill" id="hoi4m-hdr-rift">撕裂 0%</span>
                <span class="hoi4m-defcon-pill" id="hoi4m-hdr-defcon">DEFCON 5</span>
            </div>
            <div class="hoi4m-title-actions">
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" id="hoi4m-hdr-sync" title="将当前国家状态同步至聊天世界书">
                    <i class="fa-solid fa-book"></i> 同步世界书
                </button>
                <button type="button" class="hoi4m-icon-btn" id="hoi4m-btn-max" title="${app.globalSettings.ui?.maximized ? '还原窗口' : '放大/最大化'}"><i class="fa-solid ${app.globalSettings.ui?.maximized ? 'fa-compress' : 'fa-expand'}"></i></button>
                <button type="button" class="hoi4m-icon-btn" id="hoi4m-btn-close" title="关闭面板">✕</button>
            </div>
        </div>
        <div class="hoi4m-body-wrap">
            <nav class="hoi4m-sidebar">
                ${PAGES.map((p, idx) => `
                    <button type="button" class="hoi4m-nav-item" data-page="${p.id}">
                        <i class="fa-solid ${p.icon}"></i>
                        <span>${idx + 1}. ${p.label}</span>
                    </button>
                `).join('')}
            </nav>
            <main class="hoi4m-content" id="hoi4m-page-content"></main>
        </div>
        <div class="hoi4m-resize-handle" id="hoi4m-resize-handle" title="拖拽调整大小"></div>
    `;
    document.body.appendChild(root);

    const contentEl = root.querySelector('#hoi4m-page-content');
    let currentPage = app.globalSettings.ui?.lastPage || 'settings';

    const applySavedRect = () => {
        const rect = app.globalSettings.ui?.panelRect;
        if (rect && !root.classList.contains('is-maximized')) {
            root.style.left = `${clamp(rect.left, 8, Math.max(8, window.innerWidth - 200))}px`;
            root.style.top = `${clamp(rect.top, 8, Math.max(8, window.innerHeight - 120))}px`;
            root.style.width = `${clamp(rect.width, 720, window.innerWidth - 16)}px`;
            root.style.height = `${clamp(rect.height, 480, window.innerHeight - 16)}px`;
        }
    };
    applySavedRect();

    const saveRect = () => {
        if (root.classList.contains('is-maximized')) return;
        const r = root.getBoundingClientRect();
        app.globalSettings.ui.panelRect = { left: r.left, top: r.top, width: r.width, height: r.height };
        app.saveGlobal();
    };

    const refreshHeader = () => {
        const st = app.state;
        const ov = st.overview || {};
        const d = DEFCON_LEVELS[st.settings?.defconLevel] || DEFCON_LEVELS[5];
        root.querySelector('#hoi4m-hdr-country').textContent = ov.countryName || st.settings?.countryName || '未初始化';
        root.querySelector('#hoi4m-hdr-date').textContent = ov.date || st.settings?.scenarioDate || '2026-01-01';
        root.querySelector('#hoi4m-hdr-pp').textContent = `PP ${Math.round(ov.politicalPower || 0)}`;
        root.querySelector('#hoi4m-hdr-stab').textContent = `稳定 ${Math.round(ov.stability || 0)}%`;
        root.querySelector('#hoi4m-hdr-ws').textContent = `战支 ${Math.round(ov.warSupport || 0)}%`;
        const rift = Math.round(st.focusTree?.socialRift || 0);
        const riftEl = root.querySelector('#hoi4m-hdr-rift');
        riftEl.textContent = `撕裂 ${rift}%`;
        riftEl.style.color = rift >= 60 ? '#ff8b8b' : '';
        const defEl = root.querySelector('#hoi4m-hdr-defcon');
        defEl.textContent = `${d.code} ${d.label}`;
        defEl.style.background = d.color;
    };

    const navigate = (pageId) => {
        const page = PAGES.find((p) => p.id === pageId) || PAGES[2];
        currentPage = page.id;
        app.globalSettings.ui.lastPage = page.id;
        app.saveGlobal();
        root.querySelectorAll('.hoi4m-nav-item').forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.page === page.id);
        });
        contentEl.scrollTop = 0;
        page.render(contentEl, app);
        refreshHeader();
    };

    root.querySelectorAll('.hoi4m-nav-item').forEach((btn) => {
        btn.addEventListener('click', () => navigate(btn.dataset.page));
    });

    root.querySelector('#hoi4m-btn-close')?.addEventListener('click', () => root.classList.remove('is-open'));
    root.querySelector('#hoi4m-btn-max')?.addEventListener('click', (e) => {
        root.classList.toggle('is-maximized');
        const isMax = root.classList.contains('is-maximized');
        app.globalSettings.ui.maximized = isMax;
        app.saveGlobal();
        const btn = e.currentTarget;
        btn.title = isMax ? '还原窗口' : '放大/最大化';
        btn.innerHTML = `<i class="fa-solid ${isMax ? 'fa-compress' : 'fa-expand'}"></i>`;
        if (!isMax) applySavedRect();
    });
    root.querySelector('#hoi4m-hdr-sync')?.addEventListener('click', async () => {
        try {
            const res = await syncStateToLorebook(app.state);
            if (res.skipped) showToast(res.reason, 'warning');
            else showToast(`已同步至世界书「${res.bookName}」(${res.totalEntries} 条)`, 'success');
        } catch (err) {
            showToast(`同步失败：${err.message}`, 'error');
        }
    });

    // Window dragging
    const dragHandle = root.querySelector('#hoi4m-drag-handle');
    dragHandle?.addEventListener('mousedown', (e) => {
        if (e.target.closest('button') || root.classList.contains('is-maximized')) return;
        const r = root.getBoundingClientRect();
        const ox = e.clientX - r.left;
        const oy = e.clientY - r.top;
        const move = (ev) => {
            root.style.left = `${clamp(ev.clientX - ox, 0, Math.max(0, window.innerWidth - 160))}px`;
            root.style.top = `${clamp(ev.clientY - oy, 0, Math.max(0, window.innerHeight - 60))}px`;
        };
        const up = () => {
            window.removeEventListener('mousemove', move);
            window.removeEventListener('mouseup', up);
            saveRect();
        };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
    });

    // Window resizing
    const resizeHandle = root.querySelector('#hoi4m-resize-handle');
    resizeHandle?.addEventListener('mousedown', (e) => {
        if (root.classList.contains('is-maximized')) return;
        e.preventDefault();
        const r = root.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        const move = (ev) => {
            root.style.width = `${clamp(r.width + (ev.clientX - startX), 720, window.innerWidth - r.left - 8)}px`;
            root.style.height = `${clamp(r.height + (ev.clientY - startY), 480, window.innerHeight - r.top - 8)}px`;
        };
        const up = () => {
            window.removeEventListener('mousemove', move);
            window.removeEventListener('mouseup', up);
            saveRect();
        };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
    });

    return {
        open: () => {
            root.classList.add('is-open');
            navigate(currentPage);
        },
        close: () => root.classList.remove('is-open'),
        toggle: () => {
            if (root.classList.contains('is-open')) root.classList.remove('is-open');
            else {
                root.classList.add('is-open');
                navigate(currentPage);
            }
        },
        refreshHeader,
        navigate,
        rerenderIfOpen: () => {
            refreshHeader();
            if (root.classList.contains('is-open')) navigate(currentPage);
        },
    };
}
