/**
 * Page 10: World News Headlines & Chronology (HOI4 style newspaper frontpage)
 */

import { generateWorldNewsFromAI } from '../../actions.js';
import { addHistoryLog } from '../../state.js';
import { escapeHtml, showToast } from '../../utils/dom.js';

let activeLogFilter = 'all';

const LOG_TYPE_LABELS = {
    all: '全部',
    init: '初始化',
    turn: '回合结算',
    focus: '国策',
    diplomacy: '外交',
    military: '军事/交战',
    industry: '工业/工程',
    tech: '科研/装备',
    special: '特殊计划',
    space: '太空',
    decision: '决议',
    espionage: '情报',
    warning: '警示',
    danger: '危机',
};

export function renderPage10News(container, app) {
    const state = app.state;
    if (!Array.isArray(state.worldNews)) state.worldNews = [];
    if (!Array.isArray(state.historyLog)) state.historyLog = [];

    const newsSorted = [...state.worldNews].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
    const filteredLogs = activeLogFilter === 'all'
        ? state.historyLog
        : state.historyLog.filter((l) => l.type === activeLogFilter);

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-newspaper"></i> 世界新闻头条与事件年表</h2>
                <p class="hoi4m-muted">基于当前国家事件日志与聊天剧情生成钢4风格全球头版快讯；下方完整保留可筛选的历史事件年表。</p>
            </div>
            <div class="hoi4m-inline-group">
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-news-ai-gen">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成本期全球头条
                </button>
            </div>
        </div>

        <!-- 报纸头版区 -->
        <section class="hoi4m-news-grid">
            ${newsSorted.length === 0 ? `
                <div class="hoi4m-card">
                    <p class="hoi4m-muted" style="margin:0;">尚未出版任何新闻头条，点击右上 <strong>“AI 生成本期全球头条”</strong> 即可根据当前局势与事件日志生成钢4风格报纸快讯！</p>
                </div>
            ` : newsSorted.map((n) => {
                const realIdx = state.worldNews.findIndex((x) => x.id === n.id);
                return `
                <article class="hoi4m-newspaper">
                    <div class="hoi4m-paper-mast">
                        <span><i class="fa-solid fa-earth-asia"></i> ${escapeHtml(n.source || '环球战略电讯')}</span>
                        <span>${escapeHtml(n.date || '')} · ${escapeHtml(n.category || '综合')}</span>
                        <div class="hoi4m-inline-group">
                            <button type="button" class="hoi4m-icon-btn" data-pin-news="${realIdx}" title="置顶/取消">${n.pinned ? '📌' : '☆'}</button>
                            <button type="button" class="hoi4m-icon-btn" data-del-news="${realIdx}" title="删除">✕</button>
                        </div>
                    </div>
                    <h3 class="hoi4m-paper-headline">${escapeHtml(n.headline)}</h3>
                    ${n.subhead ? `<div class="hoi4m-paper-subhead">${escapeHtml(n.subhead)}</div>` : ''}
                    <p class="hoi4m-paper-body">${escapeHtml(n.body)}</p>
                    ${n.reactions ? `<div class="hoi4m-paper-react"><strong>各国反应：</strong>${escapeHtml(n.reactions)}</div>` : ''}
                </article>`;
            }).join('')}
        </section>

        <!-- 历史事件年表 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-timeline"></i> 完整事件年表（${state.historyLog.length} 条）</h3>
                <div class="hoi4m-inline-group">
                    <input class="hoi4m-input hoi4m-w-md" id="hoi4m-log-manual" placeholder="手动记录一条历史大事件..." />
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-log-add">+ 补录</button>
                </div>
            </div>
            <div class="hoi4m-tabs" style="margin-bottom:10px;">
                ${Object.entries(LOG_TYPE_LABELS).map(([k, lbl]) => `
                    <button type="button" class="hoi4m-tab ${activeLogFilter === k ? 'is-active' : ''}" data-log-filter="${k}">${lbl}</button>
                `).join('')}
            </div>
            <div class="hoi4m-chronology">
                ${filteredLogs.map((l) => {
                    const realIdx = state.historyLog.indexOf(l);
                    return `
                    <div class="hoi4m-chrono-item hoi4m-chrono-${escapeHtml(l.type || 'info')}">
                        <span class="hoi4m-chrono-date">${escapeHtml(l.date || '')}</span>
                        <span class="hoi4m-badge">${escapeHtml(LOG_TYPE_LABELS[l.type] || l.type || '事件')}</span>
                        <span class="hoi4m-chrono-text">${escapeHtml(l.text)}</span>
                        <button type="button" class="hoi4m-icon-btn" data-del-log="${realIdx}" title="删除此条记录">✕</button>
                    </div>`;
                }).join('') || '<p class="hoi4m-muted">当前筛选下暂无事件记录。</p>'}
            </div>
        </section>
    `;

    container.querySelector('#hoi4m-news-ai-gen')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 排版印刷中...';
        try {
            const art = await generateWorldNewsFromAI(app);
            showToast(`已出版头条：《${art.headline}》`, 'success', 4500);
            renderPage10News(container, app);
        } catch (err) {
            showToast(`生成新闻失败：${err.message}`, 'error', 5000);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelectorAll('[data-pin-news]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const n = state.worldNews[Number(btn.dataset.pinNews)];
            if (n) n.pinned = !n.pinned;
            app.saveState();
            renderPage10News(container, app);
        });
    });
    container.querySelectorAll('[data-del-news]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.worldNews.splice(Number(btn.dataset.delNews), 1);
            app.saveState();
            renderPage10News(container, app);
        });
    });

    container.querySelectorAll('[data-log-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
            activeLogFilter = btn.dataset.logFilter;
            renderPage10News(container, app);
        });
    });

    container.querySelectorAll('[data-del-log]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.delLog);
            if (idx >= 0 && idx < state.historyLog.length) {
                state.historyLog.splice(idx, 1);
                app.saveState({ immediate: true });
                renderPage10News(container, app);
            }
        });
    });

    container.querySelector('#hoi4m-log-add')?.addEventListener('click', () => {
        const inp = container.querySelector('#hoi4m-log-manual');
        const txt = inp?.value?.trim();
        if (!txt) return;
        addHistoryLog(state, txt, 'info');
        app.saveState({ immediate: true });
        renderPage10News(container, app);
    });
}
