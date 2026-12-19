/**
 * Page 9: National Decisions Panel (HOI4 style categorized PP spending decisions)
 * Decisions run with a progress bar, can be cancelled to refund PP, and only disappear
 * (while applying all linked factory/stability/rift/tension effects) after finishing.
 */

import { generateDecisionsFromAI } from '../../actions.js';
import { DECISION_CATEGORIES, DEFAULT_DECISIONS } from '../../constants.js';
import { advanceDays } from '../../engine.js';
import { addHistoryLog } from '../../state.js';
import { deepClone, escapeHtml, showToast, toNumber, uid } from '../../utils/dom.js';

let activeCat = 'all';

export function renderPage9Decisions(container, app) {
    const state = app.state;
    if (!Array.isArray(state.decisions)) {
        state.decisions = deepClone(DEFAULT_DECISIONS);
    }
    // Normalize legacy entries without durationDays/status
    for (const d of state.decisions) {
        if (!d.status) d.status = 'available';
        if (!Number.isFinite(Number(d.durationDays)) || Number(d.durationDays) <= 0) d.durationDays = 30;
        if (!Number.isFinite(Number(d.progressDays))) d.progressDays = 0;
    }

    const pp = toNumber(state.overview?.politicalPower, 0);
    const activeCount = state.decisions.filter((d) => d.status === 'active').length;
    const list = activeCat === 'all'
        ? state.decisions
        : state.decisions.filter((d) => d.category === activeCat);

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-scroll"></i> 国家决议面板（政治点数消耗）</h2>
                <p class="hoi4m-muted">花费 PP 后决议进入<strong>执行读条</strong>，读条期间可随时<strong>取消并退还 PP</strong>；进度条读完后自动生效（联动民工/军工/稳定度/撕裂度等）并从列表中移除。</p>
            </div>
            <div class="hoi4m-inline-group">
                <span class="hoi4m-badge hoi4m-badge-accent">当前 PP：${Math.round(pp)}</span>
                ${activeCount > 0 ? `<span class="hoi4m-badge hoi4m-badge-ok">读条中 ${activeCount} 项</span>` : ''}
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-dec-adv="7">+7 天</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-dec-adv="30">+30 天</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-dec-ai-gen">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成专属决议
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-dec-add">+ 新增自定义决议</button>
                ${state.decisions.length === 0 ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-dec-restore">恢复默认决议池</button>` : ''}
            </div>
        </div>

        <div class="hoi4m-tabs">
            <button type="button" class="hoi4m-tab ${activeCat === 'all' ? 'is-active' : ''}" data-dec-cat="all">
                全部 <span class="hoi4m-tab-count">${state.decisions.length}</span>
            </button>
            ${DECISION_CATEGORIES.map((c) => `
                <button type="button" class="hoi4m-tab ${activeCat === c.key ? 'is-active' : ''}" data-dec-cat="${c.key}">
                    <i class="fa-solid ${c.icon}"></i> ${c.label}
                    <span class="hoi4m-tab-count">${state.decisions.filter((d) => d.category === c.key).length}</span>
                </button>
            `).join('')}
        </div>

        <div class="hoi4m-grid-2" style="margin-top:8px;">
            ${list.length === 0 ? `
                <div class="hoi4m-card"><p class="hoi4m-muted" style="margin:0;">当前分类暂无决议，可点击“AI 生成专属决议”或“+ 新增自定义决议”。</p></div>
            ` : list.map((d) => {
                const idx = state.decisions.findIndex((x) => x.id === d.id);
                const cat = DECISION_CATEGORIES.find((c) => c.key === d.category) || DECISION_CATEGORIES[0];
                const isActive = d.status === 'active';
                const total = Math.max(1, toNumber(d.durationDays, 30));
                const prog = Math.min(total, Math.max(0, toNumber(d.progressDays, 0)));
                const rem = Math.max(0, Math.round(total - prog));
                const pct = Math.min(100, Math.round((prog / total) * 100));
                const canAfford = !isActive && pp >= toNumber(d.ppCost, 0);
                return `
                <div class="hoi4m-card hoi4m-dec-card" style="${isActive ? 'border-color:rgba(212,166,58,0.75);' : ''}">
                    <div class="hoi4m-card-head">
                        <div>
                            <span class="hoi4m-badge"><i class="fa-solid ${cat.icon}"></i> ${cat.label}</span>
                            <strong style="margin-left:6px;font-size:14px;">${escapeHtml(d.title)}</strong>
                        </div>
                        <div class="hoi4m-inline-group">
                            <span class="hoi4m-badge hoi4m-badge-accent">${d.ppCost} PP</span>
                            <span class="hoi4m-badge">工期 ${total} 天</span>
                            ${isActive ? `<span class="hoi4m-badge hoi4m-badge-ok">执行中 · 剩 ${rem} 天</span>` : ''}
                            <button type="button" class="hoi4m-icon-btn" data-del-dec="${idx}" title="${isActive ? '删除（不退 PP）' : '删除'}">✕</button>
                        </div>
                    </div>
                    <p class="hoi4m-muted" style="margin:4px 0 6px;">${escapeHtml(d.desc)}</p>
                    ${isActive ? `
                        <div style="margin:6px 0 8px;">
                            <div class="hoi4m-progress">
                                <div class="hoi4m-progress-bar" style="width:${pct}%"></div>
                            </div>
                            <small class="hoi4m-muted">进度：${Math.round(prog)} / ${total} 天（${pct}%）—— 读条完成后自动生效并移出列表</small>
                        </div>
                    ` : ''}
                    <div class="hoi4m-flex-between" style="align-items:center;">
                        <span class="hoi4m-text-ok" style="font-size:12px;">完成效果：${escapeHtml(d.effectText || '见描述')}</span>
                        ${isActive ? `
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-warning" data-cancel-dec="${idx}">
                                <i class="fa-solid fa-rotate-left"></i> 取消决议（退还 ${d.ppCost} PP）
                            </button>
                        ` : `
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm ${canAfford ? 'hoi4m-btn-primary' : 'hoi4m-btn-secondary'}" data-exec-dec="${idx}" ${canAfford ? '' : 'disabled'}>
                                执行决议 (-${d.ppCost} PP)
                            </button>
                        `}
                    </div>
                </div>`;
            }).join('')}
        </div>
    `;

    container.querySelectorAll('[data-dec-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
            activeCat = btn.dataset.decCat;
            renderPage9Decisions(container, app);
        });
    });

    container.querySelectorAll('[data-dec-adv]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const days = Number(btn.dataset.decAdv);
            const summary = advanceDays(state, days);
            app.saveState({ immediate: true });
            app.refreshHeader();
            app.handleAlerts(summary.alerts || []);
            const decEvents = summary.events.filter((ev) => ev.startsWith('决议完成'));
            showToast(decEvents.length ? decEvents.join('；') : `已推进 ${days} 天 → ${summary.newDate}`, decEvents.length ? 'success' : 'info', 4500);
            renderPage9Decisions(container, app);
        });
    });

    container.querySelector('#hoi4m-dec-ai-gen')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 生成中...';
        try {
            const added = await generateDecisionsFromAI(app);
            showToast(`AI 新增了 ${added.length} 条专属国家决议！`, 'success');
            renderPage9Decisions(container, app);
        } catch (err) {
            showToast(`生成决议失败：${err.message}`, 'error', 5000);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-dec-add')?.addEventListener('click', () => {
        state.decisions.unshift({
            id: uid('dec'),
            category: activeCat === 'all' ? 'domestic' : activeCat,
            title: '新自定义决议',
            desc: '请按需修改或配合剧情执行',
            ppCost: 30,
            durationDays: 30,
            progressDays: 0,
            status: 'available',
            cooldownDays: 60,
            remainingCooldown: 0,
            effectText: '稳定度 +3%',
            effects: { stabilityDelta: 3 },
            custom: true,
        });
        app.saveState();
        renderPage9Decisions(container, app);
    });

    container.querySelector('#hoi4m-dec-restore')?.addEventListener('click', () => {
        state.decisions = deepClone(DEFAULT_DECISIONS);
        app.saveState({ immediate: true });
        renderPage9Decisions(container, app);
        showToast('已恢复默认国家决议池', 'info');
    });

    container.querySelectorAll('[data-del-dec]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.decisions.splice(Number(btn.dataset.delDec), 1);
            app.saveState({ immediate: true });
            renderPage9Decisions(container, app);
        });
    });

    container.querySelectorAll('[data-exec-dec]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const dec = state.decisions[Number(btn.dataset.execDec)];
            if (!dec || dec.status === 'active') return;
            const curPP = toNumber(state.overview.politicalPower, 0);
            const cost = toNumber(dec.ppCost, 0);
            if (curPP < cost) {
                showToast(`政治点数不足（需 ${cost}，当前 ${Math.round(curPP)}）`, 'warning');
                return;
            }
            const ef = dec.effects || {};
            if (toNumber(ef.civilianFactoriesDelta, 0) < 0 && toNumber(state.economy.civilianFactories, 0) < Math.abs(ef.civilianFactoriesDelta)) {
                showToast('可用民用工厂不足以执行该转换决议', 'warning');
                return;
            }
            state.overview.politicalPower = Number((curPP - cost).toFixed(1));
            dec.status = 'active';
            dec.progressDays = 0;
            addHistoryLog(state, `启动国家决议【${dec.title}】（投入 ${cost} PP，预计 ${dec.durationDays || 30} 天后生效）`, 'decision');
            app.saveState({ immediate: true });
            app.refreshHeader();
            showToast(`已开始执行【${dec.title}】，读条期间可随时取消并退还 ${cost} PP`, 'info', 4000);
            renderPage9Decisions(container, app);
        });
    });

    container.querySelectorAll('[data-cancel-dec]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const dec = state.decisions[Number(btn.dataset.cancelDec)];
            if (!dec || dec.status !== 'active') return;
            const refund = Math.max(0, toNumber(dec.ppCost, 0));
            state.overview.politicalPower = Number((toNumber(state.overview.politicalPower, 0) + refund).toFixed(1));
            dec.status = 'available';
            dec.progressDays = 0;
            addHistoryLog(state, `取消国家决议【${dec.title}】，已退还 ${refund} PP`, 'decision');
            app.saveState({ immediate: true });
            app.refreshHeader();
            showToast(`已取消【${dec.title}】，退还 ${refund} PP`, 'success');
            renderPage9Decisions(container, app);
        });
    });
}
