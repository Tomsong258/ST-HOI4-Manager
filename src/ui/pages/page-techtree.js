/**
 * Tech Tree Panel (inserted between Focus Tree and Equipment Designer)
 * 10 linear HOI4-style branches:
 *  - Army / Navy / Air (links to Equipment Designer parts & references)
 *  - Electronics & Computing
 *  - Industry & Construction (advanced medicine, infrastructure)
 *  - Materials Science (room-temp superconductors, composites)
 *  - Nuclear Theory & Energy (civilian nuclear power)
 *  - Missiles & Penetration Engineering (military missiles)
 *  - Space Rockets & Missions (links to Space Program bonuses)
 *  - Army Doctrine
 * Advanced nodes can unlock new Special Projects on the Special Projects page!
 */

import { generateTechTreeFromAI } from '../../actions.js';
import { advanceDays, completeTechNode, getTotalResearchSpeedBonus, recomputeTechAvailability } from '../../engine.js';
import { TECH_BRANCHES, createDefaultTechTree } from '../../tech-tree-data.js';
import { escapeHtml, showModal, showToast, toNumber } from '../../utils/dom.js';

let activeBranch = 'all';

export function renderPageTechTree(container, app) {
    const state = app.state;
    if (!state.techTree || !Array.isArray(state.techTree.nodes) || state.techTree.nodes.length === 0) {
        state.techTree = { nodes: createDefaultTechTree() };
    } else if (state.techTree.nodes.some((n) => n.branch === 'nuclear_missile')) {
        // Non-destructively upgrade legacy 8-branch tree to 10 branches if missing materials/nuclear/missile
        const defaults = createDefaultTechTree();
        const existingBranches = new Set(state.techTree.nodes.map((n) => n.branch));
        for (const br of ['materials', 'nuclear', 'missile']) {
            if (!existingBranches.has(br)) {
                state.techTree.nodes.push(...defaults.filter((d) => d.branch === br));
            }
        }
        state.techTree.nodes = state.techTree.nodes.filter((n) => n.branch !== 'nuclear_missile');
    }
    recomputeTechAvailability(state);

    const nodes = state.techTree.nodes;
    const totalSlots = Math.max(1, toNumber(state.research?.totalSlots, 4));
    const usedSlots = (state.research?.active || []).length + nodes.filter((n) => n.status === 'active').length;
    const speedBonus = getTotalResearchSpeedBonus(state);
    const doneCount = nodes.filter((n) => n.status === 'completed').length;
    const visibleBranches = activeBranch === 'all'
        ? TECH_BRANCHES
        : TECH_BRANCHES.filter((b) => b.key === activeBranch);

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-microchip"></i> 科技树面板（10 大线性分支）</h2>
                <p class="hoi4m-muted">联动页面 3 科研槽与军工巨头、<strong>装备设计</strong>（解锁部件参考）、<strong>太空计划</strong>（运力/科研加成）与<strong>特殊计划</strong>（前沿科技自动解锁先进特殊计划备选）。</p>
            </div>
            <div class="hoi4m-inline-group">
                <span class="hoi4m-badge ${usedSlots > totalSlots ? 'hoi4m-badge-danger' : 'hoi4m-badge-accent'}">科研槽 ${usedSlots}/${totalSlots}</span>
                <span class="hoi4m-badge hoi4m-badge-ok">总速度 +${speedBonus}%</span>
                <span class="hoi4m-badge">已解锁 ${doneCount}/${nodes.length}</span>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-tech-adv="15">+15 天</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-tech-adv="30">+30 天</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-tech-ai-gen">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 定制科技树
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-tech-reset-def">恢复默认树</button>
            </div>
        </div>

        <div class="hoi4m-tabs">
            <button type="button" class="hoi4m-tab ${activeBranch === 'all' ? 'is-active' : ''}" data-tech-br="all">全部分支 (10)</button>
            ${TECH_BRANCHES.map((b) => {
                const brNodes = nodes.filter((n) => n.branch === b.key);
                const brDone = brNodes.filter((n) => n.status === 'completed').length;
                return `
                    <button type="button" class="hoi4m-tab ${activeBranch === b.key ? 'is-active' : ''}" data-tech-br="${b.key}">
                        <i class="fa-solid ${b.icon}" style="color:${b.color};"></i> ${b.label}
                        <span class="hoi4m-tab-count">${brDone}/${brNodes.length}</span>
                    </button>
                `;
            }).join('')}
        </div>

        <div class="hoi4m-list" style="margin-top:8px;">
            ${visibleBranches.map((br) => {
                const brNodes = nodes
                    .filter((n) => n.branch === br.key)
                    .sort((a, b) => toNumber(a.tier, 1) - toNumber(b.tier, 1));
                return `
                <section class="hoi4m-card">
                    <div class="hoi4m-card-head" style="margin-bottom:8px;">
                        <h3><i class="fa-solid ${br.icon}" style="color:${br.color};"></i> ${br.label}</h3>
                        ${br.designerCat ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-go-designer="${br.designerCat}">前往装备设计查看参考</button>` : ''}
                    </div>
                    <div class="hoi4m-tech-row">
                        ${brNodes.map((n, idx) => {
                            const pct = Math.min(100, Math.round((toNumber(n.progressDays) / Math.max(1, toNumber(n.days, 80))) * 100));
                            const stLabel = { completed: '已解锁', active: `研发中 ${pct}%`, available: '可研发', locked: '未解锁前置' }[n.status] || '未解锁';
                            return `
                                ${idx > 0 ? '<div class="hoi4m-tech-arrow">➔</div>' : ''}
                                <div class="hoi4m-tech-card is-${escapeHtml(n.status)}" style="--br-color:${br.color}">
                                    <div class="hoi4m-flex-between" style="align-items:center;">
                                        <span class="hoi4m-muted">第${n.tier}代 · ${n.days}天</span>
                                        <span class="hoi4m-badge ${n.status === 'completed' ? 'hoi4m-badge-ok' : n.status === 'active' ? 'hoi4m-badge-accent' : ''}">${stLabel}</span>
                                    </div>
                                    <strong class="hoi4m-tech-title">${escapeHtml(n.title)}</strong>
                                    <div class="hoi4m-tech-effect">${escapeHtml(n.effect || '')}</div>
                                    ${n.unlocksPart ? `<div class="hoi4m-tech-tag"><i class="fa-solid fa-wrench"></i> 部件：${escapeHtml(n.unlocksPart)}</div>` : ''}
                                    ${n.spaceBonusPct ? `<div class="hoi4m-tech-tag hoi4m-tag-space"><i class="fa-solid fa-rocket"></i> 太空科研 +${n.spaceBonusPct}%</div>` : ''}
                                    ${n.unlocksSpecial?.name ? `<div class="hoi4m-tech-tag hoi4m-tag-special"><i class="fa-solid fa-atom"></i> 解锁特殊计划：${escapeHtml(n.unlocksSpecial.name)}</div>` : ''}
                                    ${n.status === 'active' ? `<div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${pct}%"></div></div>` : ''}
                                    <div class="hoi4m-tech-actions">
                                        ${n.status === 'available' ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" data-tech-start="${escapeHtml(n.id)}">开始研发</button>` : ''}
                                        ${n.status === 'active' ? `
                                            <select class="hoi4m-select" style="font-size:11px;padding:3px;" data-tech-mio="${escapeHtml(n.id)}">
                                                <option value="">不绑巨头</option>
                                                ${(state.mios || []).map((m) => `<option value="${escapeHtml(m.id)}" ${n.mioId === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}
                                            </select>
                                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-warning" data-tech-cancel="${escapeHtml(n.id)}">取消</button>
                                        ` : ''}
                                        ${n.status !== 'completed' ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-tech-done="${escapeHtml(n.id)}" title="直接标记已解锁">✓解锁</button>` : ''}
                                        ${n.status === 'completed' ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-tech-undo="${escapeHtml(n.id)}">撤回</button>` : ''}
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </section>`;
            }).join('')}
        </div>
    `;

    container.querySelectorAll('[data-tech-br]').forEach((btn) => {
        btn.addEventListener('click', () => {
            activeBranch = btn.dataset.techBr;
            renderPageTechTree(container, app);
        });
    });

    container.querySelectorAll('[data-go-designer]').forEach((btn) => {
        btn.addEventListener('click', () => app.navigate('designer'));
    });

    container.querySelectorAll('[data-tech-adv]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const days = Number(btn.dataset.techAdv);
            const summary = advanceDays(state, days);
            app.saveState({ immediate: true });
            app.refreshHeader();
            app.handleAlerts(summary.alerts || []);
            const techEv = summary.events.filter((e) => e.includes('科技') || e.includes('特殊计划'));
            showToast(techEv.length ? techEv.join('；') : `已推进 ${days} 天 → ${summary.newDate}`, techEv.length ? 'success' : 'info', 4500);
            renderPageTechTree(container, app);
        });
    });

    container.querySelectorAll('[data-tech-start]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const n = nodes.find((x) => x.id === btn.dataset.techStart);
            if (!n) return;
            if (usedSlots >= totalSlots) {
                showToast(`科研槽已满（${usedSlots}/${totalSlots}），可在页面 3 增加科研槽或取消其他项目`, 'warning');
                return;
            }
            n.status = 'active';
            n.progressDays = 0;
            app.saveState({ immediate: true });
            showToast(`已开始研发：${n.title}`, 'success');
            renderPageTechTree(container, app);
        });
    });

    container.querySelectorAll('[data-tech-cancel]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const n = nodes.find((x) => x.id === btn.dataset.techCancel);
            if (!n) return;
            n.status = 'available';
            n.progressDays = 0;
            recomputeTechAvailability(state);
            app.saveState({ immediate: true });
            renderPageTechTree(container, app);
        });
    });

    container.querySelectorAll('[data-tech-mio]').forEach((sel) => {
        sel.addEventListener('change', () => {
            const n = nodes.find((x) => x.id === sel.dataset.techMio);
            if (n) n.mioId = sel.value;
            app.saveState();
        });
    });

    container.querySelectorAll('[data-tech-done]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const n = nodes.find((x) => x.id === btn.dataset.techDone);
            if (!n) return;
            completeTechNode(state, n);
            app.saveState({ immediate: true });
            app.refreshHeader();
            showToast(n.unlocksSpecial?.name ? `已解锁【${n.title}】并开启特殊计划【${n.unlocksSpecial.name}】！` : `已解锁科技：${n.title}`, 'success', 4200);
            renderPageTechTree(container, app);
        });
    });

    container.querySelectorAll('[data-tech-undo]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const n = nodes.find((x) => x.id === btn.dataset.techUndo);
            if (!n) return;
            n.status = 'available';
            n.progressDays = 0;
            recomputeTechAvailability(state);
            app.saveState({ immediate: true });
            renderPageTechTree(container, app);
        });
    });

    container.querySelector('#hoi4m-tech-ai-gen')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 生成中...';
        try {
            const created = await generateTechTreeFromAI(app);
            showToast(`AI 已定制生成 ${created.length} 个科技节点！`, 'success');
            renderPageTechTree(container, app);
        } catch (err) {
            showToast(`生成科技树失败：${err.message}`, 'error', 5000);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-tech-reset-def')?.addEventListener('click', async () => {
        const ok = await showModal({
            title: '恢复默认 10 分支科技树',
            bodyHtml: '<p>将重置科技树节点为内置默认 2020–2040 现代科技树，确定继续吗？</p>',
            buttons: [
                { label: '取消', value: false, variant: 'secondary' },
                { label: '确定恢复', value: true, variant: 'danger' },
            ],
        });
        if (!ok) return;
        state.techTree.nodes = createDefaultTechTree();
        app.saveState({ immediate: true });
        renderPageTechTree(container, app);
    });
}
