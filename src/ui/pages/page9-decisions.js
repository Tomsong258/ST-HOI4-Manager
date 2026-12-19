/**
 * Page 9: National Decisions Panel (HOI4 style categorized PP spending decisions)
 */

import { generateDecisionsFromAI } from '../../actions.js';
import { DECISION_CATEGORIES, DEFAULT_DECISIONS } from '../../constants.js';
import { applySocialRiftChange } from '../../engine.js';
import { addHistoryLog } from '../../state.js';
import { clamp, deepClone, escapeHtml, showToast, toNumber, uid } from '../../utils/dom.js';

let activeCat = 'all';

export function renderPage9Decisions(container, app) {
    const state = app.state;
    if (!Array.isArray(state.decisions) || state.decisions.length === 0) {
        state.decisions = deepClone(DEFAULT_DECISIONS);
    }
    const pp = toNumber(state.overview?.politicalPower, 0);
    const list = activeCat === 'all'
        ? state.decisions
        : state.decisions.filter((d) => d.category === activeCat);

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-scroll"></i> 国家决议面板（政治点数消耗）</h2>
                <p class="hoi4m-muted">参考钢4原版决议分类：花费政治点数（PP）立即获取民工、战时民工转军工、开发资源、优化货币政策、动员军队或镇压骚乱。</p>
            </div>
            <div class="hoi4m-inline-group">
                <span class="hoi4m-badge hoi4m-badge-accent">当前 PP：${Math.round(pp)}</span>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-dec-ai-gen">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成专属决议
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-dec-add">+ 新增自定义决议</button>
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
            ${list.map((d) => {
                const idx = state.decisions.findIndex((x) => x.id === d.id);
                const cat = DECISION_CATEGORIES.find((c) => c.key === d.category) || DECISION_CATEGORIES[0];
                const cd = Math.max(0, Math.round(toNumber(d.remainingCooldown, 0)));
                const canAfford = pp >= toNumber(d.ppCost, 0) && cd === 0;
                return `
                <div class="hoi4m-card hoi4m-dec-card">
                    <div class="hoi4m-card-head">
                        <div>
                            <span class="hoi4m-badge"><i class="fa-solid ${cat.icon}"></i> ${cat.label}</span>
                            <strong style="margin-left:6px;font-size:14px;">${escapeHtml(d.title)}</strong>
                        </div>
                        <div class="hoi4m-inline-group">
                            <span class="hoi4m-badge hoi4m-badge-accent">${d.ppCost} PP</span>
                            ${cd > 0 ? `<span class="hoi4m-badge hoi4m-badge-lock">冷却 ${cd} 天</span>` : ''}
                            <button type="button" class="hoi4m-icon-btn" data-del-dec="${idx}" title="删除">✕</button>
                        </div>
                    </div>
                    <p class="hoi4m-muted" style="margin:4px 0 6px;">${escapeHtml(d.desc)}</p>
                    <div class="hoi4m-flex-between" style="align-items:center;">
                        <span class="hoi4m-text-ok" style="font-size:12px;">效果：${escapeHtml(d.effectText || '见描述')}</span>
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm ${canAfford ? 'hoi4m-btn-primary' : 'hoi4m-btn-secondary'}" data-exec-dec="${idx}" ${canAfford ? '' : 'disabled'}>
                            ${cd > 0 ? `冷却中 (${cd}天)` : `执行决议 (-${d.ppCost} PP)`}
                        </button>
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
            cooldownDays: 60,
            remainingCooldown: 0,
            effectText: '稳定度 +3%',
            effects: { stabilityDelta: 3 },
            custom: true,
        });
        app.saveState();
        renderPage9Decisions(container, app);
    });

    container.querySelectorAll('[data-del-dec]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.decisions.splice(Number(btn.dataset.delDec), 1);
            app.saveState();
            renderPage9Decisions(container, app);
        });
    });

    container.querySelectorAll('[data-exec-dec]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const dec = state.decisions[Number(btn.dataset.execDec)];
            if (!dec) return;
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
            if (ef.civilianFactoriesDelta) state.economy.civilianFactories = Math.max(0, toNumber(state.economy.civilianFactories, 0) + toNumber(ef.civilianFactoriesDelta, 0));
            if (ef.militaryFactoriesDelta) state.economy.militaryFactories = Math.max(0, toNumber(state.economy.militaryFactories, 0) + toNumber(ef.militaryFactoriesDelta, 0));
            if (ef.stabilityDelta) state.overview.stability = clamp(toNumber(state.overview.stability, 50) + toNumber(ef.stabilityDelta, 0), 0, 100);
            if (ef.warSupportDelta) state.overview.warSupport = clamp(toNumber(state.overview.warSupport, 50) + toNumber(ef.warSupportDelta, 0), 0, 100);
            if (ef.tensionDelta) state.diplomacy.worldTension = clamp(toNumber(state.diplomacy.worldTension, 25) + toNumber(ef.tensionDelta, 0), 0, 100);
            if (ef.breakthroughDelta && state.specialProjects) {
                state.specialProjects.breakthroughPoints = Number((toNumber(state.specialProjects.breakthroughPoints, 0) + toNumber(ef.breakthroughDelta, 0)).toFixed(1));
            }
            if (ef.spiesDelta) state.espionage.availableSpies = Math.max(0, toNumber(state.espionage.availableSpies, 0) + toNumber(ef.spiesDelta, 0));
            if (ef.addSpirit?.name) {
                state.overview.nationalSpirits.push({ id: uid('sp'), ...ef.addSpirit });
            }
            let alerts = [];
            if (ef.socialRiftDelta) {
                alerts = applySocialRiftChange(state, ef.socialRiftDelta);
            }
            dec.remainingCooldown = Math.max(0, Math.round(toNumber(dec.cooldownDays, 0)));
            addHistoryLog(state, `执行国家决议【${dec.title}】（-${cost} PP）：${ef.addLog || dec.effectText}`, 'decision');
            app.saveState({ immediate: true });
            app.refreshHeader();
            app.handleAlerts(alerts);
            showToast(`已执行决议：${dec.title}`, 'success');
            renderPage9Decisions(container, app);
        });
    });
}
