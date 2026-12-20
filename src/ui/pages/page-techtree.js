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

import { extendTechTreeFromAI, generateTechTreeFromAI } from '../../actions.js';
import { advanceDays, completeTechNode, getEffectiveTotalResearchSlots, getSpecialFacilityBonuses, getTotalResearchSpeedBonus, recomputeTechAvailability } from '../../engine.js';
import { createDefaultTechTree, getTechBranches } from '../../tech-tree-data.js';
import { escapeHtml, showModal, showToast, toNumber, uid } from '../../utils/dom.js';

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
    const branches = getTechBranches(state);
    const maxTier = nodes.reduce((mx, n) => Math.max(mx, toNumber(n.tier, 0)), 0) || 5;
    const facBonus = getSpecialFacilityBonuses(state);
    const totalSlots = getEffectiveTotalResearchSlots(state);
    const usedSlots = (state.research?.active || []).length + nodes.filter((n) => n.status === 'active').length;
    const speedBonus = getTotalResearchSpeedBonus(state);
    const doneCount = nodes.filter((n) => n.status === 'completed').length;
    const visibleBranches = activeBranch === 'all'
        ? branches
        : branches.filter((b) => b.key === activeBranch);

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-microchip"></i> 科技树面板（${branches.length} 分支 · 最高第${maxTier}代）</h2>
                <p class="hoi4m-muted">联动页面 3 科研槽与军工巨头、<strong>装备设计</strong>（解锁部件参考）、<strong>太空计划</strong>（运力/科研加成）与<strong>特殊计划</strong>（前沿科技自动解锁先进特殊计划备选）。</p>
            </div>
            <div class="hoi4m-inline-group">
                <span class="hoi4m-badge ${usedSlots > totalSlots ? 'hoi4m-badge-danger' : 'hoi4m-badge-accent'}">科研槽 ${usedSlots}/${totalSlots}${facBonus.extraResearchSlots ? `（含设施+${facBonus.extraResearchSlots}）` : ''}</span>
                <span class="hoi4m-badge hoi4m-badge-ok">总速度 +${speedBonus}%</span>
                <span class="hoi4m-badge">已解锁 ${doneCount}/${nodes.length}</span>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-tech-adv="15">+15 天</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-tech-adv="30">+30 天</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-tech-ai-extend">
                    <i class="fa-solid fa-forward-fast"></i> AI 拓展科技树（第${maxTier + 1}~${maxTier + 5}代）
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" id="hoi4m-tech-ai-gen">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 重建时代科技树（10×5）
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-tech-reset-def">恢复默认树</button>
            </div>
        </div>

        <div class="hoi4m-tabs">
            <button type="button" class="hoi4m-tab ${activeBranch === 'all' ? 'is-active' : ''}" data-tech-br="all">全部分支 (${branches.length})</button>
            ${branches.map((b) => {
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
                        <div class="hoi4m-inline-group">
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-tech-add="${br.key}">+ 新增科技</button>
                            ${br.designerCat ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-go-designer="${br.designerCat}">前往装备设计查看参考</button>` : ''}
                        </div>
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
                                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-tech-edit="${escapeHtml(n.id)}" title="手动编辑此科技">✎</button>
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

    container.querySelectorAll('[data-tech-add]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const brKey = btn.dataset.techAdd;
            const brNodes = nodes.filter((x) => x.branch === brKey).sort((a, b) => toNumber(a.tier, 1) - toNumber(b.tier, 1));
            const last = brNodes[brNodes.length - 1];
            const newNode = {
                id: uid(brKey),
                branch: brKey,
                tier: last ? toNumber(last.tier, 1) + 1 : 1,
                title: '新自定义科技',
                days: 90,
                progressDays: 0,
                status: 'locked',
                prereqId: last ? last.id : null,
                effect: '',
                unlocksPart: '',
                designerCat: brKey === 'navy' ? 'navy' : brKey === 'air' ? 'aircraft' : brKey === 'army' ? 'tank' : '',
                researchBonusPct: 0,
                spaceBonusPct: 0,
                unlocksSpecial: null,
                mioId: '',
            };
            nodes.push(newNode);
            recomputeTechAvailability(state);
            app.saveState({ immediate: true });
            renderPageTechTree(container, app);
            showToast('已在分支末尾新增科技，点击 ✎ 可编辑内容', 'success');
        });
    });

    container.querySelectorAll('[data-tech-edit]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const n = nodes.find((x) => x.id === btn.dataset.techEdit);
            if (!n) return;
            let draft = null;
            const action = await showModal({
                title: `编辑科技：${n.title}`,
                width: '600px',
                bodyHtml: `
                    <div class="hoi4m-grid-2">
                        <div class="hoi4m-field hoi4m-span-2"><label>科技名称</label><input id="te-title" class="hoi4m-input" value="${escapeHtml(n.title)}" /></div>
                        <div class="hoi4m-field"><label>代数（第几代）</label><input id="te-tier" type="number" min="1" class="hoi4m-input" value="${escapeHtml(n.tier)}" /></div>
                        <div class="hoi4m-field"><label>研发所需天数</label><input id="te-days" type="number" min="1" class="hoi4m-input" value="${escapeHtml(n.days)}" /></div>
                        <div class="hoi4m-field"><label>已推进天数</label><input id="te-prog" type="number" min="0" class="hoi4m-input" value="${escapeHtml(Math.round(n.progressDays || 0))}" /></div>
                        <div class="hoi4m-field"><label>前置节点 ID（留空=无前置）</label><input id="te-pre" class="hoi4m-input" value="${escapeHtml(n.prereqId || '')}" /></div>
                        <div class="hoi4m-field hoi4m-span-2"><label>效果描述</label><textarea id="te-effect" class="hoi4m-textarea" rows="2">${escapeHtml(n.effect || '')}</textarea></div>
                        <div class="hoi4m-field hoi4m-span-2"><label>解锁装备部件（联动装备设计参考）</label><input id="te-part" class="hoi4m-input" value="${escapeHtml(n.unlocksPart || '')}" /></div>
                        <div class="hoi4m-field"><label>科研速度加成 %</label><input id="te-res" type="number" class="hoi4m-input" value="${escapeHtml(n.researchBonusPct ?? 0)}" /></div>
                        <div class="hoi4m-field"><label>太空科研加成 %</label><input id="te-spc" type="number" class="hoi4m-input" value="${escapeHtml(n.spaceBonusPct ?? 0)}" /></div>
                        <div class="hoi4m-field hoi4m-span-2"><label>解锁特殊计划名（可选，留空=不解锁）</label><input id="te-spname" class="hoi4m-input" value="${escapeHtml(n.unlocksSpecial?.name || '')}" /></div>
                    </div>
                `,
                buttons: [
                    { label: '删除此节点', value: 'delete', variant: 'danger' },
                    { label: '取消', value: null, variant: 'secondary' },
                    { label: '保存修改', value: 'save', variant: 'primary' },
                ],
                onBeforeClose: (val, backdrop) => {
                    if (val !== 'save') return;
                    const q = (sel) => backdrop.querySelector(sel)?.value;
                    draft = {
                        title: q('#te-title')?.trim() ?? '',
                        tier: q('#te-tier'),
                        days: q('#te-days'),
                        prog: q('#te-prog'),
                        pre: q('#te-pre')?.trim() ?? '',
                        effect: q('#te-effect') ?? '',
                        part: q('#te-part')?.trim() ?? '',
                        res: q('#te-res'),
                        spc: q('#te-spc'),
                        spName: q('#te-spname')?.trim() ?? '',
                    };
                },
            });
            if (action === 'delete') {
                const idx = nodes.indexOf(n);
                if (idx >= 0) nodes.splice(idx, 1);
                recomputeTechAvailability(state);
                app.saveState({ immediate: true });
                renderPageTechTree(container, app);
                showToast('已删除科技节点', 'info');
                return;
            }
            if (action !== 'save' || !draft) return;
            n.title = draft.title || n.title;
            n.tier = Math.max(1, Math.round(toNumber(draft.tier, n.tier)));
            n.days = Math.max(1, Math.round(toNumber(draft.days, n.days)));
            n.progressDays = Math.max(0, toNumber(draft.prog, 0));
            n.prereqId = draft.pre || null;
            n.effect = draft.effect;
            n.unlocksPart = draft.part;
            n.researchBonusPct = toNumber(draft.res, 0);
            n.spaceBonusPct = toNumber(draft.spc, 0);
            if (draft.spName) {
                n.unlocksSpecial = {
                    ...(n.unlocksSpecial || { facilityType: 'nuclear', riskLevel: '高', effect: '' }),
                    name: draft.spName,
                };
            } else {
                n.unlocksSpecial = null;
            }
            recomputeTechAvailability(state);
            app.saveState({ immediate: true });
            renderPageTechTree(container, app);
            showToast(`已保存科技：${n.title}`, 'success');
        });
    });

    container.querySelector('#hoi4m-tech-ai-extend')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 拓展中...';
        try {
            const res = await extendTechTreeFromAI(app);
            showToast(`已拓展新增 ${res.added.length} 个节点（延伸至第 ${res.maxTier} 代）！`, 'success', 4800);
            renderPageTechTree(container, app);
        } catch (err) {
            showToast(`拓展科技树失败：${err.message}`, 'error', 5000);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-tech-ai-gen')?.addEventListener('click', async (e) => {
        const ok = await showModal({
            title: 'AI 重建时代科技树（10 类 × 5 代）',
            bodyHtml: '<p>将根据当前剧本时代重新设计 10 个科技分支各 5 代节点（会覆盖当前科技树）。只想往后延伸请点 <strong>「AI 拓展科技树」</strong>。</p>',
            buttons: [
                { label: '取消', value: false, variant: 'secondary' },
                { label: '确认重建', value: true, variant: 'danger' },
            ],
        });
        if (!ok) return;
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 重建中...';
        try {
            const created = await generateTechTreeFromAI(app);
            activeBranch = 'all';
            showToast(`AI 已按时代重建科技树（${created.length} 个节点）！`, 'success');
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
        state.techTree.branches = null;
        state.techTree.nodes = createDefaultTechTree();
        activeBranch = 'all';
        app.saveState({ immediate: true });
        renderPageTechTree(container, app);
    });
}
