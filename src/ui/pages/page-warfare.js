/**
 * Page 5: Warfare & Theater Command Panel (inserted between Diplomacy and Focus Tree)
 * Features:
 * - Interactive SVG tactical map (pan/zoom, terrain polygons, landmarks, order arrows)
 * - Draggable HOI4/NATO-style counters for self, allies/overlords, rivals, and enemies
 * - Local hard-formula unit stats: training -> morale/combat penalty, blueprint linkage, equipment fill penalty
 * - Equipment stockpile fed by military production lines + one-click resupply
 * - AI theater generation + AI battle resolution + inline prompt editor
 */

import { generateWarfareTheaterFromAI, resolveWarfareBattleFromAI } from '../../actions.js';
import {
    TERRAIN_META,
    TRAINING_COMBAT_MODS,
    TRAINING_LEVELS,
    WARFARE_FACTIONS,
    WARFARE_ORDERS,
    WARFARE_UNIT_TYPES,
} from '../../constants.js';
import {
    advanceDays,
    buildDefaultSelfUnitsFromDomestic,
    computeUnitCombatStats,
    getSatelliteIntelTier,
    resupplySelfUnitsFromStockpile,
    syncUnitTrainingLabel,
} from '../../engine.js';
import { buildWarfareBattlePrompts, buildWarfareGeneratePrompts } from '../../prompts.js';
import { addHistoryLog } from '../../state.js';
import { clamp, escapeHtml, showToast, toNumber, uid } from '../../utils/dom.js';

const viewState = {
    x: 0,
    y: 0,
    scale: 1,
    selectedUnitId: null,
    factionFilter: 'all',
    promptTab: 'gen', // 'gen' | 'battle'
};

function ensureWarfareState(state) {
    if (!state.warfare || typeof state.warfare !== 'object') {
        state.warfare = { mapTitle: '当前战区态势图', mapWidth: 1000, mapHeight: 600, regions: [], markers: [], stockpile: { infantry: 0, tank: 0, navy: 0, aircraft: 0 }, units: [], battleLog: [] };
    }
    for (const k of ['regions', 'markers', 'units', 'battleLog']) {
        if (!Array.isArray(state.warfare[k])) state.warfare[k] = [];
    }
    if (!state.warfare.stockpile || typeof state.warfare.stockpile !== 'object') {
        state.warfare.stockpile = { infantry: 0, tank: 0, navy: 0, aircraft: 0 };
    }
}

export function renderPageWarfare(container, app) {
    const state = app.state;
    ensureWarfareState(state);
    const wf = state.warfare;
    const units = wf.units;
    const regions = wf.regions;
    const markers = wf.markers;
    const selected = units.find((u) => u.id === viewState.selectedUnitId) || null;
    const mapW = toNumber(wf.mapWidth, 1000);
    const mapH = toNumber(wf.mapHeight, 600);

    const selfCnt = units.filter((u) => u.faction === 'self').length;
    const allyCnt = units.filter((u) => u.faction === 'ally' || u.faction === 'overlord').length;
    const rivalCnt = units.filter((u) => u.faction === 'rival').length;
    const enemyCnt = units.filter((u) => u.faction === 'enemy').length;
    const penaltyCnt = units.filter((u) => u.faction === 'self' && computeUnitCombatStats(u, state).warnings.length > 0).length;

    const commanders = (state.cabinet || []).filter((c) => ['army_chief', 'navy_chief', 'air_chief'].includes(c.roleKey));
    const satTier = (state.space?.unlocked || state.space?.forceUnlocked)
        ? getSatelliteIntelTier(state.space.satellitesInOrbit || 0, Boolean(state.space.shareIntelWithAllies))
        : null;

    const filteredUnits = units.filter((u) => {
        if (viewState.factionFilter === 'all') return true;
        if (viewState.factionFilter === 'friendly') return u.faction === 'ally' || u.faction === 'overlord';
        return u.faction === viewState.factionFilter;
    });

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-crosshairs"></i> 交战面板与战区指挥 <span class="hoi4m-badge hoi4m-badge-accent">${escapeHtml(wf.mapTitle || '当前战区态势图')}</span></h2>
                <p class="hoi4m-muted">联动页面 3 军事力量/三军统帅与页面 8 装备设计；缺装与低训练/士气将由本地硬公式触发战斗力惩罚。可拖拽兵牌调整部署，或由 AI 生成地图并推演战局。</p>
            </div>
            <div class="hoi4m-inline-group" style="flex-wrap:wrap;">
                <span class="hoi4m-badge hoi4m-badge-ok">我方 ${selfCnt}</span>
                <span class="hoi4m-badge" style="background:#1c3d5e;">盟/宗 ${allyCnt}</span>
                <span class="hoi4m-badge hoi4m-badge-lock">竞争 ${rivalCnt}</span>
                <span class="hoi4m-badge hoi4m-badge-danger">敌对 ${enemyCnt}</span>
                ${penaltyCnt ? `<span class="hoi4m-badge hoi4m-badge-danger">⚠ ${penaltyCnt} 支受惩罚</span>` : ''}
            </div>
        </div>

        <!-- 快捷操作栏 -->
        <section class="hoi4m-card" style="padding:10px 12px;">
            <div class="hoi4m-inline-group" style="flex-wrap:wrap;gap:8px;">
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-wf-ai-gen">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成战区地图与兵牌
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" id="hoi4m-wf-ai-battle">
                    <i class="fa-solid fa-fire"></i> AI 推演当前战局
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-quick-self" title="不调用 AI，直接根据页面 3 军种与页面 8 图纸生成我方 4/4/4 编制">
                    <i class="fa-solid fa-sitemap"></i> 按页面 3 生成我方编制 (4/4/4)
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-add-unit">+ 手动新增单位</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-add-region">+ 新增地图区域</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-ok" id="hoi4m-wf-resupply-all">
                    <i class="fa-solid fa-boxes-stacked"></i> 一键从库存补装我军
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-adv15">+15 天整训/产装</button>
            </div>
        </section>

        <!-- 三军统帅 + 军备库存 + 天基协同 -->
        <div class="hoi4m-grid-2">
            <section class="hoi4m-card" style="padding:10px 12px;">
                <div class="hoi4m-card-head" style="margin-bottom:6px;">
                    <strong><i class="fa-solid fa-boxes-stacked"></i> 军备库存（自动接收军工产线产出）</strong>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-go-ind">前往工业产线</button>
                </div>
                <div class="hoi4m-grid-4">
                    ${[
                        ['infantry', '步兵武器'],
                        ['tank', '坦克装甲'],
                        ['navy', '海军舰艇'],
                        ['aircraft', '航空飞机'],
                    ].map(([k, label]) => `
                        <div class="hoi4m-field">
                            <label>${label}</label>
                            <input type="number" min="0" class="hoi4m-input" data-wf-stock="${k}" value="${escapeHtml(Math.round(toNumber(wf.stockpile[k], 0)))}" />
                        </div>
                    `).join('')}
                </div>
            </section>

            <section class="hoi4m-card" style="padding:10px 12px;">
                <div class="hoi4m-card-head" style="margin-bottom:6px;">
                    <strong><i class="fa-solid fa-star"></i> 三军统帅特性与天基情报协同</strong>
                    ${satTier ? `<span class="hoi4m-badge hoi4m-badge-ok">天基战力 +${satTier.militaryBonusPct}%</span>` : '<span class="hoi4m-badge">天基未解锁</span>'}
                </div>
                <div class="hoi4m-list" style="gap:4px;">
                    ${commanders.map((c) => `
                        <div style="font-size:12px;">
                            <strong style="color:var(--hoi4m-accent);">${escapeHtml(c.roleTitle)}</strong>：${escapeHtml(c.name || '空缺')}
                            ${c.specialTrait ? `<span class="hoi4m-badge hoi4m-badge-accent">${escapeHtml(c.specialTrait)}</span>` : '<span class="hoi4m-muted">（暂无专属特性）</span>'}
                        </div>
                    `).join('')}
                </div>
            </section>
        </div>

        <!-- 主体：简易战术 SVG 地图 + 右侧单位指挥检视器 -->
        <div class="hoi4m-warfare-layout">
            <div class="hoi4m-warfare-canvas-wrap" id="hoi4m-wf-viewport">
                <div class="hoi4m-focus-toolbar">
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-zoom-in">＋</button>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-zoom-out">－</button>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-reset-view">重置视图</button>
                    <span class="hoi4m-muted">${Math.round(viewState.scale * 100)}%</span>
                    <span class="hoi4m-wf-legend">
                        <i style="background:#3f9d5f"></i>我方
                        <i style="background:#4e8bc9"></i>盟友
                        <i style="background:#a876c4"></i>宗主
                        <i style="background:#d98a2b"></i>竞争
                        <i style="background:#c93838"></i>敌对
                    </span>
                </div>
                <svg id="hoi4m-wf-svg" class="hoi4m-warfare-svg" width="100%" height="100%" viewBox="0 0 ${mapW} ${mapH}">
                    <defs>
                        <marker id="hoi4m-wf-arrow" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
                            <path d="M0,0 L9,4.5 L0,9 Z" fill="#f6cf6c"></path>
                        </marker>
                        <pattern id="hoi4m-wf-grid" width="50" height="50" patternUnits="userSpaceOnUse">
                            <path d="M 50 0 L 0 0 0 50" fill="none" stroke="rgba(160,190,220,0.08)" stroke-width="1"></path>
                        </pattern>
                    </defs>
                    <g id="hoi4m-wf-world" transform="translate(${viewState.x},${viewState.y}) scale(${viewState.scale})">
                        <rect x="0" y="0" width="${mapW}" height="${mapH}" fill="#0d1722"></rect>
                        <rect x="0" y="0" width="${mapW}" height="${mapH}" fill="url(#hoi4m-wf-grid)"></rect>
                        ${renderRegionsSvg(regions)}
                        ${renderMarkersSvg(markers)}
                        ${renderOrderArrowsSvg(units)}
                        ${units.map((u) => renderCounterSvg(u, state, selected?.id === u.id)).join('')}
                    </g>
                </svg>
                ${units.length === 0 ? '<div class="hoi4m-focus-empty">暂无战区兵牌，点击上方“AI 生成战区地图与兵牌”或“按页面 3 生成我方编制 (4/4/4)”。</div>' : ''}
            </div>

            <aside class="hoi4m-warfare-inspector">
                ${selected ? renderUnitInspector(selected, state) : '<div class="hoi4m-muted" style="padding:12px;">点击地图上或下方列表中的任意兵牌，查看其硬公式战力、装备缺口惩罚、训练/士气修正，并下达作战指令或绑定装备图纸。</div>'}
            </aside>
        </div>

        <!-- 部队编制总表 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-list-check"></i> 战区编制与指令总表（${filteredUnits.length} / ${units.length}）</h3>
                <div class="hoi4m-tabs">
                    ${[
                        ['all', `全部 (${units.length})`],
                        ['self', `我方 (${selfCnt})`],
                        ['friendly', `盟友/宗主 (${allyCnt})`],
                        ['rival', `竞争国 (${rivalCnt})`],
                        ['enemy', `敌对 (${enemyCnt})`],
                    ].map(([k, lbl]) => `<button type="button" class="hoi4m-tab ${viewState.factionFilter === k ? 'is-active' : ''}" data-wf-filter="${k}">${lbl}</button>`).join('')}
                </div>
            </div>
            <div class="hoi4m-list" style="max-height:300px;overflow-y:auto;">
                ${filteredUnits.map((u) => {
                    const fm = WARFARE_FACTIONS[u.faction] || WARFARE_FACTIONS.neutral;
                    const tm = WARFARE_UNIT_TYPES[u.type] || WARFARE_UNIT_TYPES.army;
                    const st = computeUnitCombatStats(u, state);
                    const ord = WARFARE_ORDERS.find((o) => o.key === u.order) || WARFARE_ORDERS[0];
                    const isSel = selected?.id === u.id;
                    return `
                    <div class="hoi4m-row-item hoi4m-wf-roster-row ${isSel ? 'is-selected' : ''}" data-wf-select="${escapeHtml(u.id)}" style="border-left:3px solid ${fm.color};cursor:pointer;">
                        <span class="hoi4m-badge" style="background:${fm.color};color:#fff;">${fm.label}</span>
                        <span class="hoi4m-badge">${tm.short}</span>
                        <strong style="min-width:150px;">${escapeHtml(u.country)} · ${escapeHtml(u.name)}</strong>
                        <span class="hoi4m-muted">[${escapeHtml(u.code)}]</span>
                        <span class="hoi4m-badge hoi4m-badge-accent">战力 ${st.combatPower}</span>
                        <span class="hoi4m-badge ${st.equipFillPct < 90 ? 'hoi4m-badge-danger' : 'hoi4m-badge-ok'}">齐装 ${st.equipFillPct}%</span>
                        <span class="hoi4m-badge ${st.trainingPct < 60 ? 'hoi4m-badge-danger' : ''}">训练 ${st.trainingPct}%</span>
                        <span class="hoi4m-badge ${st.morale < 60 ? 'hoi4m-badge-danger' : ''}">士气 ${st.morale}</span>
                        <span class="hoi4m-badge" style="border:1px solid ${ord.color};">${escapeHtml(ord.label)}</span>
                        ${st.warnings.length ? `<span class="hoi4m-text-danger" style="font-size:11.5px;">⚠ ${escapeHtml(st.warnings[0])}</span>` : ''}
                        <button type="button" class="hoi4m-icon-btn" style="margin-left:auto;" data-wf-del="${escapeHtml(u.id)}" title="删除该单位">✕</button>
                    </div>`;
                }).join('') || '<p class="hoi4m-muted">当前筛选下暂无单位。</p>'}
            </div>
        </section>

        <!-- 战报与可编辑提示词 -->
        <div class="hoi4m-grid-2">
            <section class="hoi4m-card">
                <h3><i class="fa-solid fa-scroll"></i> 战局推演战报（${wf.battleLog.length}）</h3>
                <div class="hoi4m-list" style="max-height:220px;overflow-y:auto;">
                    ${wf.battleLog.map((b, i) => `
                        <div class="hoi4m-subcard" style="padding:8px 10px;">
                            <div class="hoi4m-flex-between" style="align-items:center;">
                                <strong>[${escapeHtml(b.date)}] ${escapeHtml(b.title)}</strong>
                                <div class="hoi4m-inline-group">
                                    <span class="hoi4m-badge ${b.outcome === 'victory' || b.outcome === 'advantage' ? 'hoi4m-badge-ok' : b.outcome === 'defeat' || b.outcome === 'setback' ? 'hoi4m-badge-danger' : 'hoi4m-badge-accent'}">${escapeHtml(outcomeLabel(b.outcome))}</span>
                                    <button type="button" class="hoi4m-icon-btn" data-wf-del-log="${i}">✕</button>
                                </div>
                            </div>
                            <p class="hoi4m-muted" style="margin:2px 0 0;font-size:12px;">${escapeHtml(b.summary)}</p>
                        </div>
                    `).join('') || '<p class="hoi4m-muted">尚未进行战局推演，下达指令后点击“AI 推演当前战局”。</p>'}
                </div>
            </section>

            <section class="hoi4m-card">
                <details class="hoi4m-details">
                    <summary><i class="fa-solid fa-code"></i> 查看 / 自定义交战面板提示词</summary>
                    <div class="hoi4m-tabs" style="margin:8px 0 6px;">
                        <button type="button" class="hoi4m-tab ${viewState.promptTab === 'gen' ? 'is-active' : ''}" data-wf-ptab="gen">生成地图与兵牌 ${state.customPrompts?.warfare ? '★' : ''}</button>
                        <button type="button" class="hoi4m-tab ${viewState.promptTab === 'battle' ? 'is-active' : ''}" data-wf-ptab="battle">战局推演裁决 ${state.customPrompts?.warfareBattle ? '★' : ''}</button>
                    </div>
                    <div class="hoi4m-inline-group" style="margin-bottom:6px;">
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-wf-save-prompt">保存自定义</button>
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-reset-prompt">恢复默认</button>
                    </div>
                    <textarea class="hoi4m-textarea hoi4m-prompt-editor" id="hoi4m-wf-prompt-sys" rows="5"></textarea>
                    <textarea class="hoi4m-textarea hoi4m-prompt-editor" id="hoi4m-wf-prompt-user" rows="7" style="margin-top:6px;"></textarea>
                </details>
            </section>
        </div>
    `;

    // Bind inline prompt editor
    const promptKey = viewState.promptTab === 'battle' ? 'warfareBattle' : 'warfare';
    const buildCurDefaultPrompt = () => {
        if (viewState.promptTab === 'battle') {
            const unitSummaries = units.map((u) => {
                const st = computeUnitCombatStats(u, state);
                return `- [${u.faction}/${u.type}] ${u.country}·${u.name} 战力:${st.combatPower} 齐装:${st.equipFillPct}% 训练:${st.trainingPct}% 士气:${st.morale}`;
            }).join('\n') || '（暂无单位）';
            return buildWarfareBattlePrompts({ state, unitSummaries, chatContextText: '' });
        }
        return buildWarfareGeneratePrompts({ state });
    };
    const refreshWfPrompt = () => {
        const ov = state.customPrompts?.[promptKey];
        const def = buildCurDefaultPrompt();
        const sysEl = container.querySelector('#hoi4m-wf-prompt-sys');
        const usrEl = container.querySelector('#hoi4m-wf-prompt-user');
        if (sysEl) sysEl.value = ov?.systemPrompt?.trim() ? ov.systemPrompt : def.systemPrompt;
        if (usrEl) usrEl.value = ov?.userPrompt?.trim() ? ov.userPrompt : def.userPrompt;
    };
    refreshWfPrompt();

    container.querySelectorAll('[data-wf-ptab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            viewState.promptTab = btn.dataset.wfPtab;
            renderPageWarfare(container, app);
        });
    });
    container.querySelector('#hoi4m-wf-save-prompt')?.addEventListener('click', () => {
        if (!state.customPrompts) state.customPrompts = {};
        state.customPrompts[promptKey] = {
            systemPrompt: container.querySelector('#hoi4m-wf-prompt-sys')?.value || '',
            userPrompt: container.querySelector('#hoi4m-wf-prompt-user')?.value || '',
        };
        app.saveState({ immediate: true });
        showToast('已保存自定义提示词', 'success');
        const tabBtn = container.querySelector(`[data-wf-ptab="${viewState.promptTab}"]`);
        if (tabBtn && !tabBtn.textContent.includes('★')) tabBtn.textContent = `${tabBtn.textContent.trim()} ★`;
    });
    container.querySelector('#hoi4m-wf-reset-prompt')?.addEventListener('click', () => {
        if (state.customPrompts) delete state.customPrompts[promptKey];
        app.saveState({ immediate: true });
        refreshWfPrompt();
        const tabBtn = container.querySelector(`[data-wf-ptab="${viewState.promptTab}"]`);
        if (tabBtn) tabBtn.textContent = tabBtn.textContent.replace(/\s*★$/, '');
        showToast('已恢复默认提示词', 'info');
    });

    // Top action buttons
    container.querySelector('#hoi4m-wf-ai-gen')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 生成地图与兵牌...';
        try {
            const res = await generateWarfareTheaterFromAI(app);
            viewState.selectedUnitId = res.units[0]?.id || null;
            showToast(`已生成【${wf.mapTitle}】：${res.units.length} 支单位 / ${res.regions.length} 个区域`, 'success', 4800);
            app.refreshHeader();
            renderPageWarfare(container, app);
        } catch (err) {
            showToast(`生成战区失败：${err.message}`, 'error', 5200);
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-wf-ai-battle')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 推演战局中...';
        try {
            const report = await resolveWarfareBattleFromAI(app);
            showToast(`战报已生成：【${report.title}】`, 'success', 4800);
            app.refreshHeader();
            renderPageWarfare(container, app);
        } catch (err) {
            showToast(`战局推演失败：${err.message}`, 'error', 5200);
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-wf-quick-self')?.addEventListener('click', () => {
        const generated = buildDefaultSelfUnitsFromDomestic(state);
        const keepForeign = wf.units.filter((u) => u.faction !== 'self');
        wf.units = [...generated, ...keepForeign];
        if (!wf.regions.length) {
            wf.regions = [
                { id: uid('reg'), name: `${state.overview?.countryName || '我方'}本土防区`, owner: 'self', terrain: 'plains', points: '60,70 430,70 450,530 60,530', labelX: 240, labelY: 105 },
                { id: uid('reg'), name: '前沿争议海域', owner: 'neutral', terrain: 'sea', points: '430,70 620,70 620,530 450,530', labelX: 525, labelY: 105 },
                { id: uid('reg'), name: '对岸战区', owner: 'rival', terrain: 'mountain', points: '620,70 940,70 940,530 620,530', labelX: 780, labelY: 105 },
            ];
        }
        viewState.selectedUnitId = generated[0]?.id || null;
        addHistoryLog(state, `按页面 3 军事力量与页面 8 装备设计生成我方 ${generated.length} 支标准编制。`, 'military');
        app.saveState({ immediate: true });
        showToast(`已生成我方 ${generated.length} 支编制（含 4 集团军群 / 4 舰队 / 4 航空大队）`, 'success');
        renderPageWarfare(container, app);
    });

    container.querySelector('#hoi4m-wf-add-unit')?.addEventListener('click', () => {
        const u = {
            id: uid('unit'),
            name: '新建作战单位',
            code: 'NEW',
            country: state.overview?.countryName || '本国',
            faction: 'self',
            type: 'army',
            personnel: '5万人',
            training: '训练有素',
            trainingPct: 70,
            morale: 80,
            strengthPct: 100,
            equipmentLevel: '',
            order: 'garrison',
            targetUnitId: '',
            targetX: null,
            targetY: null,
            targetDesc: '',
            x: 260,
            y: 300,
            notes: '',
            equipmentSlots: [
                { category: 'infantry', label: '步兵武器', blueprintId: state.designer?.blueprints?.find((b) => b.category === 'infantry')?.id || '', required: 1000, equipped: 850 },
            ],
            baseStats: { attack: 28, defense: 24, armor: 20, piercing: 20 },
        };
        wf.units.push(u);
        viewState.selectedUnitId = u.id;
        app.saveState({ immediate: true });
        renderPageWarfare(container, app);
    });

    container.querySelector('#hoi4m-wf-add-region')?.addEventListener('click', () => {
        wf.regions.push({
            id: uid('reg'),
            name: `新区域 ${wf.regions.length + 1}`,
            owner: 'neutral',
            terrain: 'plains',
            points: '400,220 560,220 560,360 400,360',
            labelX: 480,
            labelY: 290,
        });
        app.saveState({ immediate: true });
        showToast('已添加简化矩形战区多边形', 'info');
        renderPageWarfare(container, app);
    });

    container.querySelector('#hoi4m-wf-resupply-all')?.addEventListener('click', () => {
        const res = resupplySelfUnitsFromStockpile(state);
        if (res.suppliedCount <= 0) {
            showToast('无可补装缺口，或军备库存不足', 'info');
            return;
        }
        addHistoryLog(state, `军备补给：向我军补装 ${res.details.join('、')}。`, 'military');
        app.saveState({ immediate: true });
        showToast(`补装完成：${res.details.join('、')}`, 'success');
        renderPageWarfare(container, app);
    });

    container.querySelector('#hoi4m-wf-adv15')?.addEventListener('click', () => {
        const s = advanceDays(state, 15);
        app.saveState({ immediate: true });
        app.refreshHeader();
        showToast(`已推进 15 天 → ${s.newDate}${s.producedItems?.length ? `｜产出：${s.producedItems.slice(0, 3).join('、')}` : ''}`, 'success', 4200);
        renderPageWarfare(container, app);
    });

    container.querySelector('#hoi4m-wf-go-ind')?.addEventListener('click', () => app.navigate('industry'));

    // Stockpile manual edits
    container.querySelectorAll('[data-wf-stock]').forEach((el) => {
        el.addEventListener('change', () => {
            wf.stockpile[el.dataset.wfStock] = Math.max(0, Math.round(toNumber(el.value, 0)));
            app.saveState();
        });
    });

    // Faction filter tabs
    container.querySelectorAll('[data-wf-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
            viewState.factionFilter = btn.dataset.wfFilter;
            renderPageWarfare(container, app);
        });
    });

    // Roster select / delete
    container.querySelectorAll('[data-wf-select]').forEach((row) => {
        row.addEventListener('click', (e) => {
            if (e.target.closest('[data-wf-del]')) return;
            viewState.selectedUnitId = row.dataset.wfSelect;
            renderPageWarfare(container, app);
        });
    });
    container.querySelectorAll('[data-wf-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.wfDel;
            wf.units = wf.units.filter((u) => u.id !== id);
            for (const other of wf.units) {
                if (other.targetUnitId === id) other.targetUnitId = '';
            }
            if (viewState.selectedUnitId === id) viewState.selectedUnitId = null;
            app.saveState({ immediate: true });
            renderPageWarfare(container, app);
        });
    });
    container.querySelectorAll('[data-wf-del-log]').forEach((btn) => {
        btn.addEventListener('click', () => {
            wf.battleLog.splice(Number(btn.dataset.wfDelLog), 1);
            app.saveState();
            renderPageWarfare(container, app);
        });
    });

    // Inspector bindings
    if (selected) {
        container.querySelectorAll('[data-wfi]').forEach((el) => {
            el.addEventListener('change', () => {
                const k = el.dataset.wfi;
                if (k.startsWith('baseStats.')) {
                    const sk = k.split('.')[1];
                    if (!selected.baseStats) selected.baseStats = { attack: 20, defense: 18, armor: 15, piercing: 15 };
                    selected.baseStats[sk] = Math.max(0, Math.round(toNumber(el.value, 0)));
                } else if (el.dataset.num) {
                    selected[k] = clamp(Math.round(toNumber(el.value, 0)), 0, 100);
                    if (k === 'trainingPct') syncUnitTrainingLabel(selected);
                } else {
                    selected[k] = el.value;
                    if (k === 'training') {
                        const meta = TRAINING_COMBAT_MODS[el.value];
                        if (meta) selected.trainingPct = meta.pct;
                    }
                }
                app.saveState();
                renderPageWarfare(container, app);
            });
        });

        container.querySelectorAll('[data-wfslot]').forEach((el) => {
            el.addEventListener('change', () => {
                const [idxStr, k] = el.dataset.wfslot.split(':');
                const sl = selected.equipmentSlots?.[Number(idxStr)];
                if (!sl) return;
                sl[k] = (k === 'required' || k === 'equipped') ? Math.max(0, Math.round(toNumber(el.value, 0))) : el.value;
                app.saveState();
                renderPageWarfare(container, app);
            });
        });

        container.querySelectorAll('[data-wfslot-fill]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const sl = selected.equipmentSlots?.[Number(btn.dataset.wfslotFill)];
                if (!sl) return;
                const cat = sl.category;
                const need = Math.max(0, Math.round(toNumber(sl.required, 0)) - Math.round(toNumber(sl.equipped, 0)));
                const avail = Math.max(0, Math.round(toNumber(wf.stockpile[cat], 0)));
                const move = Math.min(need, avail);
                if (move <= 0) {
                    showToast(need <= 0 ? '该槽位已满编' : `库存中的该类装备不足（当前 ${avail}）`, 'info');
                    return;
                }
                sl.equipped = Math.round(toNumber(sl.equipped, 0)) + move;
                wf.stockpile[cat] = avail - move;
                app.saveState({ immediate: true });
                showToast(`已从库存补装 +${move}`, 'success');
                renderPageWarfare(container, app);
            });
        });

        container.querySelector('#hoi4m-wfi-del')?.addEventListener('click', () => {
            const delId = selected.id;
            wf.units = wf.units.filter((u) => u.id !== delId);
            for (const other of wf.units) {
                if (other.targetUnitId === delId) other.targetUnitId = '';
            }
            viewState.selectedUnitId = null;
            app.saveState({ immediate: true });
            renderPageWarfare(container, app);
        });
    }

    // SVG Pan / Zoom & Drag Counters
    const svg = container.querySelector('#hoi4m-wf-svg');
    const world = container.querySelector('#hoi4m-wf-world');
    const applyTransform = () => {
        if (world) world.setAttribute('transform', `translate(${viewState.x},${viewState.y}) scale(${viewState.scale})`);
        const pctEl = container.querySelector('.hoi4m-focus-toolbar span.hoi4m-muted');
        if (pctEl) pctEl.textContent = `${Math.round(viewState.scale * 100)}%`;
    };

    container.querySelector('#hoi4m-wf-zoom-in')?.addEventListener('click', () => {
        viewState.scale = clamp(viewState.scale + 0.15, 0.5, 2.4);
        renderPageWarfare(container, app);
    });
    container.querySelector('#hoi4m-wf-zoom-out')?.addEventListener('click', () => {
        viewState.scale = clamp(viewState.scale - 0.15, 0.5, 2.4);
        renderPageWarfare(container, app);
    });
    container.querySelector('#hoi4m-wf-reset-view')?.addEventListener('click', () => {
        viewState.x = 0;
        viewState.y = 0;
        viewState.scale = 1;
        renderPageWarfare(container, app);
    });

    svg?.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.12 : -0.12;
        viewState.scale = clamp(viewState.scale + delta, 0.5, 2.4);
        applyTransform();
    }, { passive: false });

    const toSvgCoords = (clientX, clientY) => {
        const pt = svg.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const ctm = svg.getScreenCTM();
        if (!ctm) return { x: 0, y: 0 };
        const p = pt.matrixTransform(ctm.inverse());
        return {
            x: (p.x - viewState.x) / viewState.scale,
            y: (p.y - viewState.y) / viewState.scale,
        };
    };

    svg?.addEventListener('mousedown', (e) => {
        const counterEl = e.target.closest('[data-unit-id]');
        if (counterEl) {
            const unitId = counterEl.dataset.unitId;
            const unit = units.find((u) => u.id === unitId);
            if (!unit) return;
            e.stopPropagation();
            const start = toSvgCoords(e.clientX, e.clientY);
            const ox = start.x - toNumber(unit.x, 200);
            const oy = start.y - toNumber(unit.y, 200);
            let moved = false;
            const onMove = (ev) => {
                const cur = toSvgCoords(ev.clientX, ev.clientY);
                const nx = clamp(cur.x - ox, 36, mapW - 36);
                const ny = clamp(cur.y - oy, 26, mapH - 26);
                if (Math.hypot(nx - unit.x, ny - unit.y) > 3) moved = true;
                unit.x = Math.round(nx);
                unit.y = Math.round(ny);
                counterEl.setAttribute('transform', `translate(${unit.x - 36},${unit.y - 22})`);
            };
            const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                viewState.selectedUnitId = unit.id;
                if (moved) app.saveState();
                renderPageWarfare(container, app);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
            return;
        }

        // Canvas pan
        const startX = e.clientX;
        const startY = e.clientY;
        const ox = viewState.x;
        const oy = viewState.y;
        const onMove = (ev) => {
            viewState.x = ox + (ev.clientX - startX);
            viewState.y = oy + (ev.clientY - startY);
            applyTransform();
        };
        const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    });
}

function renderRegionsSvg(regions) {
    return regions.map((r) => {
        const tm = TERRAIN_META[r.terrain] || TERRAIN_META.plains;
        const fm = WARFARE_FACTIONS[r.owner] || WARFARE_FACTIONS.neutral;
        const isSea = r.terrain === 'sea';
        return `
            <g class="hoi4m-wf-region">
                <polygon points="${escapeHtml(r.points)}" fill="${isSea ? tm.fill : fm.bg}" fill-opacity="${isSea ? 0.72 : 0.65}" stroke="${fm.color}" stroke-width="1.6" stroke-dasharray="${isSea ? '6,4' : 'none'}"></polygon>
                <text x="${toNumber(r.labelX, 200)}" y="${toNumber(r.labelY, 150)}" text-anchor="middle" fill="rgba(235,242,250,0.68)" font-size="12" font-weight="600" pointer-events="none">${escapeHtml(r.name)}</text>
            </g>`;
    }).join('');
}

function renderMarkersSvg(markers) {
    const iconMap = { capital: '★', port: '⚓', base: '◆', chokepoint: '▲' };
    return markers.map((m) => `
        <g transform="translate(${toNumber(m.x, 500)},${toNumber(m.y, 300)})" pointer-events="none">
            <text x="0" y="4" text-anchor="middle" fill="#f6cf6c" font-size="12">${iconMap[m.type] || '◆'}</text>
            <text x="0" y="16" text-anchor="middle" fill="rgba(255,255,255,0.72)" font-size="10">${escapeHtml(m.name)}</text>
        </g>`).join('');
}

function renderOrderArrowsSvg(units) {
    const byId = new Map(units.map((u) => [u.id, u]));
    return units.map((u) => {
        const target = u.targetUnitId ? byId.get(u.targetUnitId) : null;
        if (!target || target.id === u.id) return '';
        const ord = WARFARE_ORDERS.find((o) => o.key === u.order) || WARFARE_ORDERS[0];
        return `<line x1="${u.x}" y1="${u.y}" x2="${target.x}" y2="${target.y}" stroke="${ord.color}" stroke-width="2.2" stroke-dasharray="7,5" marker-end="url(#hoi4m-wf-arrow)" opacity="0.88" pointer-events="none"></line>`;
    }).join('');
}

function renderCounterSvg(unit, state, isSelected) {
    const fm = WARFARE_FACTIONS[unit.faction] || WARFARE_FACTIONS.neutral;
    const tm = WARFARE_UNIT_TYPES[unit.type] || WARFARE_UNIT_TYPES.army;
    const st = computeUnitCombatStats(unit, state);
    const barColor = st.strengthPct >= 75 ? '#58c47d' : st.strengthPct >= 45 ? '#d4a63a' : '#ff6b6b';
    const eqColor = st.equipFillPct >= 90 ? '#63b3ed' : st.equipFillPct >= 65 ? '#f6ad55' : '#ff6b6b';
    const warn = st.warnings.length > 0;
    const x = toNumber(unit.x, 200) - 36;
    const y = toNumber(unit.y, 200) - 22;

    return `
        <g class="hoi4m-wf-counter ${isSelected ? 'is-selected' : ''}" data-unit-id="${escapeHtml(unit.id)}" transform="translate(${x},${y})" style="cursor:grab;">
            <rect width="72" height="44" rx="5" fill="${fm.bg}" stroke="${isSelected ? '#f6cf6c' : fm.border}" stroke-width="${isSelected ? 2.6 : 1.5}"></rect>
            <rect x="0" y="0" width="72" height="12" rx="4" fill="${fm.color}" fill-opacity="0.9"></rect>
            <text x="5" y="9.5" fill="#fff" font-size="9" font-weight="700">${tm.short} ${escapeHtml(unit.code)}</text>
            ${warn ? `<text x="65" y="10" text-anchor="end" fill="#ffe066" font-size="9.5" font-weight="800">!</text>` : ''}
            <text x="36" y="25" text-anchor="middle" fill="#f1f5f9" font-size="10.5" font-weight="700">战力 ${st.combatPower}</text>
            <rect x="5" y="31" width="62" height="3.5" rx="1.5" fill="rgba(0,0,0,0.45)"></rect>
            <rect x="5" y="31" width="${Math.max(2, Math.round(62 * (st.strengthPct / 100)))}" height="3.5" rx="1.5" fill="${barColor}"></rect>
            <rect x="5" y="37" width="62" height="3.5" rx="1.5" fill="rgba(0,0,0,0.45)"></rect>
            <rect x="5" y="37" width="${Math.max(2, Math.round(62 * (st.equipFillPct / 100)))}" height="3.5" rx="1.5" fill="${eqColor}"></rect>
        </g>
    `;
}

function renderUnitInspector(u, state) {
    const fm = WARFARE_FACTIONS[u.faction] || WARFARE_FACTIONS.neutral;
    const st = computeUnitCombatStats(u, state);
    const bps = state.designer?.blueprints || [];
    const others = (state.warfare?.units || []).filter((x) => x.id !== u.id);

    return `
        <div class="hoi4m-list" style="padding:10px;gap:8px;">
            <div class="hoi4m-flex-between" style="align-items:center;">
                <span class="hoi4m-badge" style="background:${fm.color};color:#fff;">${fm.label} · ${escapeHtml(u.country)}</span>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-danger" id="hoi4m-wfi-del">删除</button>
            </div>
            <input class="hoi4m-input" data-wfi="name" value="${escapeHtml(u.name)}" placeholder="单位名称" />
            <div class="hoi4m-grid-2">
                <div class="hoi4m-field"><label>简称</label><input class="hoi4m-input" data-wfi="code" value="${escapeHtml(u.code)}" /></div>
                <div class="hoi4m-field"><label>所属国</label><input class="hoi4m-input" data-wfi="country" value="${escapeHtml(u.country)}" /></div>
                <div class="hoi4m-field">
                    <label>阵营</label>
                    <select class="hoi4m-select" data-wfi="faction">
                        ${Object.values(WARFARE_FACTIONS).filter((x) => x.key !== 'neutral').map((f) => `<option value="${f.key}" ${u.faction === f.key ? 'selected' : ''}>${f.label}</option>`).join('')}
                    </select>
                </div>
                <div class="hoi4m-field">
                    <label>军种</label>
                    <select class="hoi4m-select" data-wfi="type">
                        ${Object.values(WARFARE_UNIT_TYPES).map((t) => `<option value="${t.key}" ${u.type === t.key ? 'selected' : ''}>${t.label}</option>`).join('')}
                    </select>
                </div>
            </div>

            <!-- 硬公式战力计算板 -->
            <div class="hoi4m-subcard" style="border-color:${st.warnings.length ? 'rgba(201,56,56,0.7)' : 'rgba(63,157,95,0.6)'};">
                <div class="hoi4m-flex-between"><strong>综合有效战力：${st.combatPower}</strong><span class="hoi4m-muted">${st.totalMultPct}%</span></div>
                <div style="font-size:11.5px;display:flex;gap:8px;flex-wrap:wrap;">
                    <span>攻 <strong>${st.attack}</strong></span>
                    <span>防 <strong>${st.defense}</strong></span>
                    <span>甲 <strong>${st.armor}</strong></span>
                    <span>穿 <strong>${st.piercing}</strong></span>
                </div>
                <div style="font-size:11.5px;color:#cbd5e1;">
                    齐装 ${st.equipFillPct}%（${st.equipPenaltyPct}%）· 训练 ${st.trainingPct}%（${st.trainingModPct >= 0 ? '+' : ''}${st.trainingModPct}%）· 士气 ${st.morale}（${st.moraleModPct >= 0 ? '+' : ''}${st.moraleModPct}%）${st.satBonusPct ? ` · 天基 +${st.satBonusPct}%` : ''}
                </div>
                ${st.warnings.length ? `<div class="hoi4m-text-danger" style="font-size:11.5px;">⚠ ${escapeHtml(st.warnings.join('；'))}</div>` : '<div class="hoi4m-text-ok" style="font-size:11.5px;">✓ 编制满装、士气良好，无惩罚</div>'}
            </div>

            <!-- 作战指令 -->
            <div class="hoi4m-field">
                <label>作战指令</label>
                <select class="hoi4m-select" data-wfi="order">
                    ${WARFARE_ORDERS.map((o) => `<option value="${o.key}" ${u.order === o.key ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
                </select>
            </div>
            <div class="hoi4m-field">
                <label>指向目标单位（在地图绘制虚线箭头）</label>
                <select class="hoi4m-select" data-wfi="targetUnitId">
                    <option value="">无指向目标</option>
                    ${others.map((x) => `<option value="${escapeHtml(x.id)}" ${u.targetUnitId === x.id ? 'selected' : ''}>[${(WARFARE_FACTIONS[x.faction] || {}).label || ''}] ${escapeHtml(x.country)}·${escapeHtml(x.name)}</option>`).join('')}
                </select>
            </div>
            <div class="hoi4m-field"><label>指令/目标备注</label><input class="hoi4m-input" data-wfi="targetDesc" value="${escapeHtml(u.targetDesc || '')}" placeholder="如 夺取制海权 / 增援首都防线" /></div>

            <!-- 训练 / 士气 / 满编 -->
            <div class="hoi4m-grid-2">
                <div class="hoi4m-field">
                    <label>训练等级</label>
                    <select class="hoi4m-select" data-wfi="training">
                        ${TRAINING_LEVELS.map((lv) => `<option value="${escapeHtml(lv)}" ${u.training === lv ? 'selected' : ''}>${escapeHtml(lv)}</option>`).join('')}
                    </select>
                </div>
                <div class="hoi4m-field"><label>训练度 (%)</label><input type="number" min="0" max="100" class="hoi4m-input" data-wfi="trainingPct" data-num="1" value="${escapeHtml(Math.round(toNumber(u.trainingPct, 70)))}" /></div>
                <div class="hoi4m-field"><label>士气 (%)</label><input type="number" min="0" max="100" class="hoi4m-input" data-wfi="morale" data-num="1" value="${escapeHtml(Math.round(toNumber(u.morale, 80)))}" /></div>
                <div class="hoi4m-field"><label>人员满编 (%)</label><input type="number" min="1" max="100" class="hoi4m-input" data-wfi="strengthPct" data-num="1" value="${escapeHtml(Math.round(toNumber(u.strengthPct, 100)))}" /></div>
            </div>

            <!-- 武器装备槽（联动页面 8 装备设计图纸） -->
            <div class="hoi4m-sub-section" style="margin-top:4px;padding-top:6px;">
                <strong style="font-size:12px;">武器装备需求（缺装触发惩罚）</strong>
                ${(u.equipmentSlots || []).map((sl, si) => {
                    const pct = sl.required > 0 ? Math.min(100, Math.round((toNumber(sl.equipped, 0) / toNumber(sl.required, 1)) * 100)) : 100;
                    const matchBps = bps.filter((b) => b.category === sl.category);
                    return `
                    <div class="hoi4m-subcard" style="margin-top:6px;padding:6px 8px;gap:5px;">
                        <div class="hoi4m-flex-between" style="align-items:center;">
                            <span style="font-size:12px;"><strong>${escapeHtml(sl.label)}</strong> (${pct}%)</span>
                            ${u.faction === 'self' ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-ok" data-wfslot-fill="${si}">补装</button>` : ''}
                        </div>
                        <div class="hoi4m-row-item">
                            <input type="number" min="0" class="hoi4m-input hoi4m-w-xs" data-wfslot="${si}:equipped" value="${escapeHtml(Math.round(toNumber(sl.equipped, 0)))}" title="已装备数量" />
                            <span>/</span>
                            <input type="number" min="1" class="hoi4m-input hoi4m-w-xs" data-wfslot="${si}:required" value="${escapeHtml(Math.round(toNumber(sl.required, 1)))}" title="满编需求数量" />
                        </div>
                        <select class="hoi4m-select" data-wfslot="${si}:blueprintId">
                            <option value="">默认时代基准（未绑定图纸）</option>
                            ${(matchBps.length ? matchBps : bps).map((b) => `<option value="${escapeHtml(b.id)}" ${sl.blueprintId === b.id ? 'selected' : ''}>${escapeHtml(b.name)} (攻${b.stats?.attack ?? 0}/防${b.stats?.defense ?? 0})</option>`).join('')}
                        </select>
                        <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${pct}%;background:${pct < 90 ? '#d96b27' : '#3f9d5f'}"></div></div>
                    </div>`;
                }).join('')}
            </div>

            <div class="hoi4m-sub-section" style="margin-top:4px;padding-top:6px;">
                <strong style="font-size:12px;">基准战力（无绑定图纸/外军参考）</strong>
                <div class="hoi4m-grid-4" style="margin-top:4px;">
                    <div class="hoi4m-field"><label>攻</label><input type="number" class="hoi4m-input" data-wfi="baseStats.attack" value="${escapeHtml(u.baseStats?.attack ?? 20)}" /></div>
                    <div class="hoi4m-field"><label>防</label><input type="number" class="hoi4m-input" data-wfi="baseStats.defense" value="${escapeHtml(u.baseStats?.defense ?? 18)}" /></div>
                    <div class="hoi4m-field"><label>甲</label><input type="number" class="hoi4m-input" data-wfi="baseStats.armor" value="${escapeHtml(u.baseStats?.armor ?? 15)}" /></div>
                    <div class="hoi4m-field"><label>穿</label><input type="number" class="hoi4m-input" data-wfi="baseStats.piercing" value="${escapeHtml(u.baseStats?.piercing ?? 15)}" /></div>
                </div>
            </div>
        </div>
    `;
}

function outcomeLabel(outcome) {
    return {
        victory: '大胜',
        advantage: '占优',
        stalemate: '胶着',
        setback: '受挫',
        defeat: '失利',
    }[outcome] || outcome || '未知';
}
