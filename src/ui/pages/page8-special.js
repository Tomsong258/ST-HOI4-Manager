/**
 * Page 8: Special Projects (HOI4 Götterdämmerung DLC style)
 * Experimental facilities (consuming Page 6 civilian factories), lead scientists,
 * breakthrough points, 3-phase projects (theory -> prototype -> completed),
 * and one-click deployment to Page 3 advanced armaments.
 */

import { generateSpecialProjectsFromAI } from '../../actions.js';
import { SPECIAL_FACILITY_TYPES, SPECIAL_PROJECT_PHASES } from '../../constants.js';
import { getFactoryUsage, getSpecialFacilityBonuses } from '../../engine.js';
import { addHistoryLog } from '../../state.js';
import { escapeHtml, showToast, toNumber, uid } from '../../utils/dom.js';

export function renderPage8Special(container, app) {
    const state = app.state;
    if (!state.specialProjects) {
        state.specialProjects = { breakthroughPoints: 10, facilities: [], scientists: [], projects: [] };
    }
    const sp = state.specialProjects;
    if (!Array.isArray(sp.facilities)) sp.facilities = [];
    if (!Array.isArray(sp.scientists)) sp.scientists = [];
    if (!Array.isArray(sp.projects)) sp.projects = [];
    const usage = getFactoryUsage(state);
    const facBonus = getSpecialFacilityBonuses(state);

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-atom"></i> 特殊计划与实验设施（诸神黄昏风格）</h2>
                <p class="hoi4m-muted">建造实验设施占用页面 9 的民用工厂余额并每日产出突破点；特殊计划分“理论立项 → 原型试制 → 定型列装”三阶段，原型阶段由 AI 自行推演事故/泄密等随机事件。</p>
            </div>
            <div class="hoi4m-inline-group">
                <span class="hoi4m-badge hoi4m-badge-accent">突破点数 ${Math.round(sp.breakthroughPoints || 0)}</span>
                <span class="hoi4m-badge">民工空闲 ${usage.freeCiv}</span>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-spj-ai-gen">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成特殊计划与科学家
                </button>
            </div>
        </div>

        <!-- 四大实验设施 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-flask-vial"></i> 实验设施（已占用民工 ${usage.specialCiv || 0} 座 · 已建成 ${facBonus.activeCount} 座 → <span class="hoi4m-text-ok">科研速度 +${facBonus.researchSpeedBonusPct}%</span>${facBonus.extraResearchSlots > 0 ? ` / <span class="hoi4m-text-ok">科研槽 +${facBonus.extraResearchSlots}</span>` : '（每建成 2 座 +1 科研槽）'}）</h3>
                <div class="hoi4m-inline-group">
                    ${SPECIAL_FACILITY_TYPES.map((ft) => `
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-build-fac="${ft.key}">
                            <i class="fa-solid ${ft.icon}"></i> 建造${ft.shortLabel || ft.label}
                        </button>
                    `).join('')}
                </div>
            </div>
            <div class="hoi4m-grid-2">
                ${sp.facilities.map((f, i) => {
                    const meta = SPECIAL_FACILITY_TYPES.find((x) => x.key === f.type) || SPECIAL_FACILITY_TYPES[0];
                    const pct = f.status === 'active' ? 100 : Math.min(100, Math.round((toNumber(f.progressDays) / Math.max(1, toNumber(f.totalDays, 120))) * 100));
                    return `
                    <div class="hoi4m-subcard">
                        <div class="hoi4m-row-item">
                            <i class="fa-solid ${meta.icon}" style="color:var(--hoi4m-accent);"></i>
                            <input class="hoi4m-input hoi4m-flex-1" data-sfac="${i}" data-k="name" value="${escapeHtml(f.name)}" />
                            <span class="hoi4m-badge ${f.status === 'active' ? 'hoi4m-badge-ok' : 'hoi4m-badge-accent'}">${f.status === 'active' ? '运行中' : `建设中 ${pct}%`}</span>
                            <button type="button" class="hoi4m-icon-btn" data-del-sfac="${i}">✕</button>
                        </div>
                        <div class="hoi4m-row-item">
                            <label class="hoi4m-inline-label">占民工 <input type="number" min="0" class="hoi4m-input hoi4m-w-xs" data-sfac="${i}" data-k="civFactories" data-num="1" value="${escapeHtml(f.civFactories)}" /></label>
                            <label class="hoi4m-inline-label">日产突破 <input type="number" step="0.1" class="hoi4m-input hoi4m-w-xs" data-sfac="${i}" data-k="dailyBreakthrough" data-num="1" value="${escapeHtml(f.dailyBreakthrough ?? 0.35)}" /></label>
                            <select class="hoi4m-select hoi4m-flex-1" data-sfac="${i}" data-k="scientistId">
                                <option value="">未派驻首席科学家</option>
                                ${sp.scientists.map((sc) => `<option value="${escapeHtml(sc.id)}" ${f.scientistId === sc.id ? 'selected' : ''}>${escapeHtml(sc.name)}（+${sc.speedBonusPct || 0}%）</option>`).join('')}
                            </select>
                        </div>
                        <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${pct}%"></div></div>
                    </div>`;
                }).join('') || '<p class="hoi4m-muted">暂无实验设施，点击右上四个按钮即可开工建造（占用页面 9 的民用工厂余额）。</p>'}
            </div>
        </section>

        <!-- 首席科学家 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-user-graduate"></i> 首席科学家名录</h3>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-add-sci">+ 新增科学家</button>
            </div>
            <div class="hoi4m-grid-3">
                ${sp.scientists.map((sc, i) => `
                    <div class="hoi4m-subcard">
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-flex-1" data-sci="${i}" data-k="name" value="${escapeHtml(sc.name)}" placeholder="姓名" />
                            <select class="hoi4m-select hoi4m-w-xs" data-sci="${i}" data-k="field">
                                ${SPECIAL_FACILITY_TYPES.map((ft) => `<option value="${ft.key}" ${sc.field === ft.key ? 'selected' : ''}>${ft.shortLabel || ft.label}</option>`).join('')}
                            </select>
                            <button type="button" class="hoi4m-icon-btn" data-del-sci="${i}">✕</button>
                        </div>
                        <input class="hoi4m-input hoi4m-input-pos" data-sci="${i}" data-k="positiveTrait" value="${escapeHtml(sc.positiveTrait || '')}" placeholder="＋ 正面特质" />
                        <input class="hoi4m-input hoi4m-input-neg" data-sci="${i}" data-k="negativeTrait" value="${escapeHtml(sc.negativeTrait || '')}" placeholder="－ 负面特质" />
                        <label class="hoi4m-inline-label">速度加成 % <input type="number" class="hoi4m-input hoi4m-w-xs" data-sci="${i}" data-k="speedBonusPct" data-num="1" value="${escapeHtml(sc.speedBonusPct ?? 10)}" /></label>
                    </div>
                `).join('') || '<p class="hoi4m-muted">暂无首席科学家，可由 AI 生成或手动添加。</p>'}
            </div>
        </section>

        <!-- 正在进行中的特殊计划项目（独立分区） -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-spinner"></i> 正在进行中的特殊计划项目（${sp.projects.filter((p) => p.status === 'active').length}）</h3>
            </div>
            <div class="hoi4m-list">
                ${sp.projects.filter((p) => p.status === 'active').map((p) => renderSpecialProjectCard(p, sp.projects.indexOf(p))).join('') || '<p class="hoi4m-muted">当前没有正在推进的特殊计划，请从下方“备选项目”中消耗突破点立项。</p>'}
            </div>
        </section>

        <!-- 备选特殊计划项目（独立分区） -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-layer-group"></i> 备选项目（${sp.projects.filter((p) => p.status === 'available' || !p.status).length}）</h3>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-add-spj">+ 新增备选项目</button>
            </div>
            <div class="hoi4m-list">
                ${sp.projects.filter((p) => p.status === 'available' || !p.status).map((p) => renderSpecialProjectCard(p, sp.projects.indexOf(p))).join('') || '<p class="hoi4m-muted">暂无备选项目，点击右上“AI 生成特殊计划与科学家”可生成 8 个备用项目。</p>'}
            </div>
        </section>

        ${sp.projects.some((p) => p.status === 'completed') ? `
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-check-double"></i> 已定型列装项目（${sp.projects.filter((p) => p.status === 'completed').length}）</h3>
            </div>
            <div class="hoi4m-list">
                ${sp.projects.filter((p) => p.status === 'completed').map((p) => renderSpecialProjectCard(p, sp.projects.indexOf(p))).join('')}
            </div>
        </section>` : ''}
    `;

    container.querySelector('#hoi4m-spj-ai-gen')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 规划中...';
        try {
            const res = await generateSpecialProjectsFromAI(app);
            showToast(`已生成 ${res.projects.length} 项特殊计划与 ${res.scientists.length} 位科学家！`, 'success');
            renderPage8Special(container, app);
        } catch (err) {
            showToast(`生成失败：${err.message}`, 'error', 5000);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelectorAll('[data-build-fac]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const key = btn.dataset.buildFac;
            const meta = SPECIAL_FACILITY_TYPES.find((x) => x.key === key);
            if (!meta) return;
            sp.facilities.push({
                id: uid('sfac'),
                name: meta.defaultName,
                type: key,
                status: 'building',
                civFactories: 25,
                totalDays: 120,
                progressDays: 0,
                scientistId: sp.scientists.find((s) => s.field === key)?.id || '',
                dailyBreakthrough: 0.35,
            });
            addHistoryLog(state, `开工建造实验设施【${meta.defaultName}】（占用 25 民工）`, 'special');
            app.saveState({ immediate: true });
            showToast(`已开工建造：${meta.defaultName}（占用 25 民工）`, 'success');
            renderPage8Special(container, app);
        });
    });

    container.querySelector('#hoi4m-add-sci')?.addEventListener('click', () => {
        sp.scientists.push({ id: uid('sci'), name: '新首席科学家', field: 'nuclear', positiveTrait: '', negativeTrait: '', speedBonusPct: 10, riskBonusPct: 0 });
        app.saveState();
        renderPage8Special(container, app);
    });
    container.querySelector('#hoi4m-add-spj')?.addEventListener('click', () => {
        sp.projects.unshift({
            id: uid('spj'),
            name: '新特殊计划',
            facilityType: 'nuclear',
            phase: 'theory',
            breakthroughCost: 20,
            totalDays: 240,
            progressDays: 0,
            riskLevel: '高',
            status: 'available',
            desc: '',
            effect: '',
            prototypeNote: '',
            deployedToArmaments: false,
        });
        app.saveState();
        renderPage8Special(container, app);
    });

    container.querySelectorAll('[data-start-spj]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const p = sp.projects[Number(btn.dataset.startSpj)];
            if (!p) return;
            const cost = toNumber(p.breakthroughCost, 0);
            if (toNumber(sp.breakthroughPoints, 0) < cost) {
                showToast(`突破点数不足（需 ${cost}，当前 ${Math.round(sp.breakthroughPoints || 0)}）`, 'warning');
                return;
            }
            sp.breakthroughPoints = Number((toNumber(sp.breakthroughPoints, 0) - cost).toFixed(1));
            p.status = 'active';
            p.phase = 'theory';
            addHistoryLog(state, `立项推进特殊计划【${p.name}】（消耗突破点 ${cost}）`, 'special');
            app.saveState({ immediate: true });
            showToast(`已启动特殊计划：${p.name}`, 'success');
            renderPage8Special(container, app);
        });
    });

    container.querySelectorAll('[data-cancel-spj]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const p = sp.projects[Number(btn.dataset.cancelSpj)];
            if (!p || p.status !== 'active') return;
            const refund = Math.max(0, toNumber(p.breakthroughCost, 0));
            sp.breakthroughPoints = Number((toNumber(sp.breakthroughPoints, 0) + refund).toFixed(1));
            p.status = 'available';
            p.phase = 'theory';
            p.progressDays = 0;
            addHistoryLog(state, `取消推进特殊计划【${p.name}】，退回备选并返还突破点 ${refund}`, 'special');
            app.saveState({ immediate: true });
            showToast(`已退回备选项目，返还突破点 ${refund}`, 'info');
            renderPage8Special(container, app);
        });
    });

    container.querySelectorAll('[data-deploy-spj]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const p = sp.projects[Number(btn.dataset.deploySpj)];
            if (!p) return;
            if (!Array.isArray(state.military.advancedWeapons)) state.military.advancedWeapons = [];
            state.military.advancedWeapons.push({ id: uid('aw'), name: `[特殊计划] ${p.name}`, desc: p.effect || p.desc || '' });
            p.deployedToArmaments = true;
            addHistoryLog(state, `特殊计划【${p.name}】正式列装至国家高级军备！`, 'special');
            app.saveState({ immediate: true });
            showToast(`已列装至页面 3 高级军备：${p.name}`, 'success');
            renderPage8Special(container, app);
        });
    });

    const bindArr = (attr, arr) => {
        container.querySelectorAll(`[${attr}]`).forEach((el) => {
            el.addEventListener('change', () => {
                const item = arr[Number(el.getAttribute(attr))];
                if (!item) return;
                item[el.dataset.k] = el.dataset.num ? toNumber(el.value, 0) : el.value;
                app.saveState();
            });
        });
    };
    bindArr('data-sfac', sp.facilities);
    bindArr('data-sci', sp.scientists);
    bindArr('data-spj', sp.projects);

    container.querySelectorAll('[data-del-sfac]').forEach((b) => b.addEventListener('click', () => { sp.facilities.splice(Number(b.dataset.delSfac), 1); app.saveState(); renderPage8Special(container, app); }));
    container.querySelectorAll('[data-del-sci]').forEach((b) => b.addEventListener('click', () => { sp.scientists.splice(Number(b.dataset.delSci), 1); app.saveState(); renderPage8Special(container, app); }));
    container.querySelectorAll('[data-del-spj]').forEach((b) => b.addEventListener('click', () => { sp.projects.splice(Number(b.dataset.delSpj), 1); app.saveState(); renderPage8Special(container, app); }));
}

function renderSpecialProjectCard(p, i) {
    const phaseMeta = SPECIAL_PROJECT_PHASES.find((x) => x.key === p.phase) || SPECIAL_PROJECT_PHASES[0];
    const pct = Math.min(100, Math.round((toNumber(p.progressDays) / Math.max(1, toNumber(p.totalDays, 240))) * 100));
    const isAvailable = !p.status || p.status === 'available';
    return `
        <div class="hoi4m-subcard" style="border-color:${p.phase === 'prototype' ? 'rgba(217,107,39,0.7)' : p.status === 'completed' ? 'rgba(63,157,95,0.7)' : 'var(--hoi4m-border)'};">
            <div class="hoi4m-row-item">
                <input class="hoi4m-input hoi4m-w-md" style="font-weight:600;" data-spj="${i}" data-k="name" value="${escapeHtml(p.name)}" />
                <select class="hoi4m-select hoi4m-w-sm" data-spj="${i}" data-k="facilityType">
                    ${SPECIAL_FACILITY_TYPES.map((x) => `<option value="${x.key}" ${p.facilityType === x.key ? 'selected' : ''}>${x.label}</option>`).join('')}
                </select>
                <span class="hoi4m-badge ${p.phase === 'prototype' ? 'hoi4m-badge-lock' : p.status === 'completed' ? 'hoi4m-badge-ok' : 'hoi4m-badge-accent'}">${isAvailable ? '备选' : phaseMeta.label}</span>
                <span class="hoi4m-badge">风险：${escapeHtml(p.riskLevel || '中')}</span>
                <span class="hoi4m-badge">需突破点 ${p.breakthroughCost || 0}</span>
                <button type="button" class="hoi4m-icon-btn" data-del-spj="${i}">✕</button>
            </div>
            <div class="hoi4m-row-item">
                <input class="hoi4m-input hoi4m-flex-1" data-spj="${i}" data-k="desc" value="${escapeHtml(p.desc || '')}" placeholder="项目构想与说明" />
                <input class="hoi4m-input hoi4m-flex-1" data-spj="${i}" data-k="effect" value="${escapeHtml(p.effect || '')}" placeholder="定型后重大效果" />
            </div>
            <div class="hoi4m-row-item">
                <label class="hoi4m-inline-label">工期 <input type="number" class="hoi4m-input hoi4m-w-xs" data-spj="${i}" data-k="progressDays" data-num="1" value="${escapeHtml(Math.round(p.progressDays || 0))}" /> / <input type="number" class="hoi4m-input hoi4m-w-xs" data-spj="${i}" data-k="totalDays" data-num="1" value="${escapeHtml(p.totalDays)}" /> 天</label>
                ${isAvailable ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" data-start-spj="${i}">消耗 ${p.breakthroughCost || 0} 突破点立项</button>` : ''}
                ${p.status === 'active' ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-warning" data-cancel-spj="${i}">退回备选（退突破点）</button>` : ''}
                ${p.status === 'completed' && !p.deployedToArmaments ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-ok" data-deploy-spj="${i}">列装至页面 3 高级军备</button>` : ''}
                ${p.deployedToArmaments ? `<span class="hoi4m-text-ok"><i class="fa-solid fa-check"></i> 已列装高级军备</span>` : ''}
            </div>
            ${p.prototypeNote ? `<small class="hoi4m-muted">原型试制风险备注（供 AI 推演）：${escapeHtml(p.prototypeNote)}</small>` : ''}
            ${p.status !== 'available' && p.status ? `<div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${pct}%"></div></div>` : ''}
        </div>
    `;
}
