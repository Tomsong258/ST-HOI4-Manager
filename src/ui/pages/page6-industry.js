/**
 * Page 6: Civilian Factory Construction, Megaprojects & Military Production Lines
 */

import { generateCivilianBuildingsFromAI, generateMegaprojectsFromAI } from '../../actions.js';
import { CIVILIAN_BUILDING_PRESETS, MEGAPROJECT_PRESETS } from '../../constants.js';
import { getFactoryUsage, getMioModifier } from '../../engine.js';
import { addHistoryLog } from '../../state.js';
import { deepClone, escapeHtml, showToast, toNumber, uid } from '../../utils/dom.js';

export function renderPage6Industry(container, app) {
    const state = app.state;
    const usage = getFactoryUsage(state);
    const hasCustomCiv = Array.isArray(state.industry.civilianBuildingPresets) && state.industry.civilianBuildingPresets.length > 0;
    const civPresets = hasCustomCiv ? state.industry.civilianBuildingPresets : CIVILIAN_BUILDING_PRESETS;

    container.innerHTML = `
        <div class="hoi4m-page-head">
            <h2><i class="fa-solid fa-city"></i> 民用工程、超级工程与军工生产</h2>
            <p class="hoi4m-muted">直接联动页面 3 的可用民工/军工总数、页面 8 的装备图纸与页面 3 的军工巨头天赋树；随时间推进自动结算进度、产出（自动入库交战面板）与巨头经验。</p>
        </div>

        <div class="hoi4m-grid-2">
            <div class="hoi4m-card hoi4m-kpi-card">
                <div class="hoi4m-kpi-label">民用工厂占用（含情报升级 ${usage.intelCiv} · 实验设施 ${usage.specialCiv || 0} · 航天 ${usage.spaceCiv || 0}）</div>
                <div class="hoi4m-kpi-value">
                    <span>${usage.usedCiv} / ${usage.totalCiv}</span>
                    <small class="${usage.freeCiv < 0 ? 'hoi4m-text-danger' : 'hoi4m-text-ok'}">空闲 ${usage.freeCiv}</small>
                </div>
                <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${Math.min(100, usage.totalCiv > 0 ? Math.round((usage.usedCiv / usage.totalCiv) * 100) : 0)}%;background:${usage.freeCiv < 0 ? '#c93838' : '#4d9c6c'}"></div></div>
            </div>
            <div class="hoi4m-card hoi4m-kpi-card">
                <div class="hoi4m-kpi-label">军用工厂占用</div>
                <div class="hoi4m-kpi-value">
                    <span>${usage.usedMil} / ${usage.totalMil}</span>
                    <small class="${usage.freeMil < 0 ? 'hoi4m-text-danger' : 'hoi4m-text-ok'}">空闲 ${usage.freeMil}</small>
                </div>
                <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${Math.min(100, usage.totalMil > 0 ? Math.round((usage.usedMil / usage.totalMil) * 100) : 0)}%;background:${usage.freeMil < 0 ? '#c93838' : '#d4a63a'}"></div></div>
            </div>
        </div>

        <!-- 常规民用建筑立项 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-building"></i> 常规民用建筑扩建 ${hasCustomCiv ? '<span class="hoi4m-badge hoi4m-badge-accent">AI 时代定制</span>' : '<span class="hoi4m-badge">2020 现代默认</span>'}</h3>
                <div class="hoi4m-inline-group">
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-ind-ai-civ">
                        <i class="fa-solid fa-wand-magic-sparkles"></i> AI 适配本时代建筑
                    </button>
                    ${hasCustomCiv ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-ind-reset-civ">恢复 2020 现代默认</button>` : ''}
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-ind-add-civ">+ 新建自定义民用工程</button>
                </div>
            </div>
            <div class="hoi4m-grid-3">
                ${civPresets.map((b, i) => `
                    <div class="hoi4m-subcard hoi4m-mega-card">
                        <strong>${escapeHtml(b.name)}</strong>
                        <small class="hoi4m-muted">占民工 ${b.civFactories} ｜ 工期 ${b.totalDays} 天</small>
                        <p class="hoi4m-muted" style="font-size:12px;margin:2px 0;">${escapeHtml(b.buff)}</p>
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" data-start-civbuild="${i}">开工建设</button>
                    </div>
                `).join('')}
            </div>
        </section>

        <!-- 国家级超级工程立项 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-monument"></i> 国家级超级工程立项</h3>
                <div class="hoi4m-inline-group">
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-ind-ai-mega">
                        <i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成专属超级工程
                    </button>
                </div>
            </div>

            ${(state.industry.megaprojectProposals || []).length ? `
                <div class="hoi4m-sub-section" style="margin-top:0;padding-top:0;border-top:none;">
                    <div class="hoi4m-muted" style="margin-bottom:6px;"><strong><i class="fa-solid fa-wand-magic-sparkles"></i> AI 专属规划方案（点击即可立项开工）：</strong></div>
                    <div class="hoi4m-grid-3">
                        ${state.industry.megaprojectProposals.map((p, i) => `
                            <div class="hoi4m-subcard hoi4m-mega-card" style="border-color:rgba(212,166,58,0.45);">
                                <div class="hoi4m-card-head" style="margin-bottom:2px;">
                                    <strong>${escapeHtml(p.name)}</strong>
                                    <button type="button" class="hoi4m-icon-btn" data-del-mprop="${i}" title="移除该提案">✕</button>
                                </div>
                                <small class="hoi4m-muted">需民工 ${p.civFactories} ｜ 需 PP ${p.ppCost} ｜ ${p.totalDays} 天</small>
                                <p class="hoi4m-muted" style="font-size:12px;margin:2px 0;"><strong>增益：</strong>${escapeHtml(p.buff)}</p>
                                ${p.notes ? `<p class="hoi4m-muted" style="font-size:11.5px;margin:0;">${escapeHtml(p.notes)}</p>` : ''}
                                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" data-start-mprop="${i}">立项开工</button>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : `<p class="hoi4m-muted" style="margin:0 0 8px;">尚未生成本国专属超级工程方案，点击右上 <strong>“AI 生成专属超级工程”</strong> 可根据当前国家、时代与民工总量量身策划。</p>`}

            <details class="hoi4m-details">
                <summary>查看示范预设（4 个示例，仅供参考）</summary>
                <div class="hoi4m-grid-4" style="margin-top:8px;">
                    ${MEGAPROJECT_PRESETS.map((p, i) => `
                        <div class="hoi4m-subcard hoi4m-mega-card">
                            <strong>${escapeHtml(p.name)} <span class="hoi4m-badge">示范</span></strong>
                            <small class="hoi4m-muted">需民工 ${p.civFactories} ｜ 需 PP ${p.ppCost} ｜ ${p.totalDays} 天</small>
                            <p class="hoi4m-muted" style="font-size:12px;">${escapeHtml(p.buff)}</p>
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-start-mega="${i}">套用示范立项</button>
                        </div>
                    `).join('')}
                </div>
            </details>
        </section>

        <!-- 当前民用建筑与超级工程列表 -->
        <section class="hoi4m-card">
            <h3><i class="fa-solid fa-helmet-safety"></i> 进行中 / 已竣工民用与超级工程</h3>
            <div class="hoi4m-list">
                ${(state.industry.civilianProjects || []).map((p, i) => {
                    const pct = Math.min(100, Math.round((toNumber(p.progressDays) / Math.max(1, toNumber(p.totalDays, 180))) * 100));
                    return `
                    <div class="hoi4m-subcard">
                        <div class="hoi4m-row-item">
                            <span class="hoi4m-badge ${p.type === 'megaproject' ? 'hoi4m-badge-accent' : ''}">${p.type === 'megaproject' ? '超级工程' : '民用工程'}</span>
                            <input class="hoi4m-input hoi4m-w-md" data-proj="${i}" data-k="name" value="${escapeHtml(p.name)}" />
                            <label class="hoi4m-inline-label">民工 <input type="number" min="0" class="hoi4m-input hoi4m-w-xs" data-proj="${i}" data-k="civFactories" data-num="1" value="${escapeHtml(p.civFactories)}" /></label>
                            <label class="hoi4m-inline-label">进度 <input type="number" min="0" class="hoi4m-input hoi4m-w-xs" data-proj="${i}" data-k="progressDays" data-num="1" value="${escapeHtml(Math.round(p.progressDays || 0))}" /> / <input type="number" min="1" class="hoi4m-input hoi4m-w-xs" data-proj="${i}" data-k="totalDays" data-num="1" value="${escapeHtml(p.totalDays)}" /> 天</label>
                            <span class="hoi4m-badge ${p.status === 'completed' ? 'hoi4m-badge-ok' : ''}">${p.status === 'completed' ? '已竣工' : `${pct}%`}</span>
                            <button type="button" class="hoi4m-icon-btn" data-del-proj="${i}">✕</button>
                        </div>
                        <input class="hoi4m-input" data-proj="${i}" data-k="buff" value="${escapeHtml(p.buff || '')}" placeholder="竣工后增益 Buff 说明" />
                        <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${pct}%"></div></div>
                    </div>`;
                }).join('') || '<p class="hoi4m-muted">暂无民用建筑或超级工程</p>'}
            </div>
            ${(state.industry.completedBuffs || []).length ? `
                <div class="hoi4m-sub-section">
                    <strong>已生效国家工程 Buff：</strong>
                    <ul>${state.industry.completedBuffs.map((b) => `<li class="hoi4m-text-ok">${escapeHtml(b)}</li>`).join('')}</ul>
                </div>` : ''}
        </section>

        <!-- 军工生产线 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-gun"></i> 军工生产线</h3>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-ind-add-mil">+ 新增军工生产线</button>
            </div>
            <div class="hoi4m-list">
                ${(state.industry.militaryLines || []).map((line, i) => {
                    const mio = (state.mios || []).find((m) => m.id === line.mioId);
                    const mioMod = getMioModifier(mio);
                    return `
                    <div class="hoi4m-subcard">
                        <div class="hoi4m-row-item">
                            <select class="hoi4m-select hoi4m-w-md" data-line="${i}" data-k="blueprintId">
                                <option value="">（自定义/未绑定图纸）</option>
                                ${(state.designer.blueprints || []).map((bp) => `<option value="${escapeHtml(bp.id)}" ${line.blueprintId === bp.id ? 'selected' : ''}>${escapeHtml(bp.name)}</option>`).join('')}
                            </select>
                            <input class="hoi4m-input hoi4m-w-sm" data-line="${i}" data-k="blueprintName" value="${escapeHtml(line.blueprintName)}" placeholder="产出型号名" />
                            <label class="hoi4m-inline-label">军工 <input type="number" min="0" class="hoi4m-input hoi4m-w-xs" data-line="${i}" data-k="milFactories" data-num="1" value="${escapeHtml(line.milFactories)}" /></label>
                            <select class="hoi4m-select hoi4m-w-sm" data-line="${i}" data-k="mioId">
                                <option value="">不绑定巨头</option>
                                ${(state.mios || []).map((m) => `<option value="${escapeHtml(m.id)}" ${line.mioId === m.id ? 'selected' : ''}>${escapeHtml(m.name)} (Lv.${m.level || 1})</option>`).join('')}
                            </select>
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm ${line.status === 'active' ? 'hoi4m-btn-ok' : 'hoi4m-btn-secondary'}" data-toggle-line="${i}">${line.status === 'active' ? '生产中' : '已暂停'}</button>
                            <button type="button" class="hoi4m-icon-btn" data-del-line="${i}">✕</button>
                        </div>
                        <small class="hoi4m-muted">累计已产出：<strong>${line.totalProduced || 0}</strong> ｜ 当前产线巨头加成：产量 +${mioMod.outputPct}% / 性能 +${mioMod.statsPct}%</small>
                    </div>`;
                }).join('') || '<p class="hoi4m-muted">暂无军工生产线，可点击上方新增或从“装备设计”页一键下发。</p>'}
            </div>
        </section>
    `;

    container.querySelector('#hoi4m-ind-ai-civ')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 适配中...';
        try {
            const list = await generateCivilianBuildingsFromAI(app);
            showToast(`已生成 ${list.length} 项适配本时代的常规民用建筑！`, 'success');
            renderPage6Industry(container, app);
        } catch (err) {
            showToast(`生成失败：${err.message}`, 'error', 5000);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-ind-reset-civ')?.addEventListener('click', () => {
        state.industry.civilianBuildingPresets = null;
        app.saveState({ immediate: true });
        showToast('已恢复 2020 现代默认建筑列表', 'info');
        renderPage6Industry(container, app);
    });

    container.querySelectorAll('[data-start-civbuild]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const b = deepClone(civPresets[Number(btn.dataset.startCivbuild)]);
            if (!b) return;
            state.industry.civilianProjects.unshift({
                id: uid('proj'),
                ...b,
                progressDays: 0,
                status: 'active',
                notes: '',
            });
            addHistoryLog(state, `开工常规民用建筑【${b.name}】（占用 ${b.civFactories} 民工）`, 'industry');
            app.saveState({ immediate: true });
            showToast(`已开工：${b.name}`, 'success');
            renderPage6Industry(container, app);
        });
    });

    container.querySelector('#hoi4m-ind-ai-mega')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 策划中...';
        try {
            const props = await generateMegaprojectsFromAI(app);
            showToast(`AI 已策划 ${props.length} 个超级工程立项方案！`, 'success');
            renderPage6Industry(container, app);
        } catch (err) {
            showToast(`AI 生成失败：${err.message}`, 'error', 5000);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    const startMegaproject = (preset) => {
        if (!preset) return;
        const pp = toNumber(state.overview.politicalPower, 0);
        if (pp < preset.ppCost) {
            showToast(`政治点数不足（需要 ${preset.ppCost} PP，当前 ${pp}）`, 'warning');
            return;
        }
        state.overview.politicalPower = Number((pp - preset.ppCost).toFixed(1));
        state.industry.civilianProjects.unshift({
            id: uid('proj'),
            name: preset.name,
            type: 'megaproject',
            civFactories: preset.civFactories,
            ppCost: preset.ppCost,
            totalDays: preset.totalDays,
            progressDays: 0,
            status: 'active',
            buff: preset.buff || '',
            notes: preset.notes || '',
        });
        addHistoryLog(state, `立项超级工程【${preset.name}】（占用 ${preset.civFactories} 民工，消耗 ${preset.ppCost} PP）`, 'industry');
        app.saveState({ immediate: true });
        app.refreshHeader();
        showToast(`已立项：${preset.name}`, 'success');
        renderPage6Industry(container, app);
    };

    container.querySelectorAll('[data-start-mprop]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.startMprop);
            const prop = deepClone(state.industry.megaprojectProposals?.[idx]);
            if (prop) startMegaproject(prop);
        });
    });

    container.querySelectorAll('[data-del-mprop]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.industry.megaprojectProposals.splice(Number(btn.dataset.delMprop), 1);
            app.saveState();
            renderPage6Industry(container, app);
        });
    });

    container.querySelectorAll('[data-start-mega]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const preset = deepClone(MEGAPROJECT_PRESETS[Number(btn.dataset.startMega)]);
            startMegaproject(preset);
        });
    });

    container.querySelector('#hoi4m-ind-add-civ')?.addEventListener('click', () => {
        state.industry.civilianProjects.unshift({
            id: uid('proj'),
            name: '新建基础设施/民用工厂集群',
            type: 'civilian',
            civFactories: 15,
            ppCost: 0,
            totalDays: 180,
            progressDays: 0,
            status: 'active',
            buff: '提升地区产能与就业',
            notes: '',
        });
        app.saveState();
        renderPage6Industry(container, app);
    });

    container.querySelector('#hoi4m-ind-add-mil')?.addEventListener('click', () => {
        const firstBp = state.designer.blueprints?.[0];
        state.industry.militaryLines.push({
            id: uid('line'),
            blueprintId: firstBp?.id || '',
            blueprintName: firstBp?.name || '常规军备',
            category: firstBp?.category || 'infantry',
            milFactories: 5,
            mioId: state.mios?.[0]?.id || '',
            totalProduced: 0,
            unitProgress: 0,
            status: 'active',
            notes: '',
        });
        app.saveState();
        renderPage6Industry(container, app);
    });

    container.querySelectorAll('[data-proj]').forEach((el) => {
        el.addEventListener('change', () => {
            const p = state.industry.civilianProjects[Number(el.dataset.proj)];
            if (!p) return;
            p[el.dataset.k] = el.dataset.num ? toNumber(el.value, 0) : el.value;
            if (p.progressDays >= p.totalDays) p.status = 'completed';
            app.saveState();
            renderPage6Industry(container, app);
        });
    });
    container.querySelectorAll('[data-del-proj]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.industry.civilianProjects.splice(Number(btn.dataset.delProj), 1);
            app.saveState();
            renderPage6Industry(container, app);
        });
    });

    container.querySelectorAll('[data-line]').forEach((el) => {
        el.addEventListener('change', () => {
            const line = state.industry.militaryLines[Number(el.dataset.line)];
            if (!line) return;
            const k = el.dataset.k;
            line[k] = el.dataset.num ? toNumber(el.value, 0) : el.value;
            if (k === 'blueprintId') {
                const bp = state.designer.blueprints.find((b) => b.id === el.value);
                if (bp) {
                    line.blueprintName = bp.name;
                    line.category = bp.category;
                }
            }
            app.saveState();
            renderPage6Industry(container, app);
        });
    });
    container.querySelectorAll('[data-toggle-line]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const line = state.industry.militaryLines[Number(btn.dataset.toggleLine)];
            if (line) line.status = line.status === 'active' ? 'paused' : 'active';
            app.saveState();
            renderPage6Industry(container, app);
        });
    });
    container.querySelectorAll('[data-del-line]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.industry.militaryLines.splice(Number(btn.dataset.delLine), 1);
            app.saveState();
            renderPage6Industry(container, app);
        });
    });
}
