/**
 * Page 4: Interactive SVG National Focus Tree
 * Features: pan/zoom canvas, drag nodes, prereq & exclusive links, social rift 0-100% & civil war,
 * critical focus negative events, hidden focus tree generation/switch.
 */

import { generateFocusTreeFromAI } from '../../actions.js';
import { FOCUS_BRANCH_META } from '../../constants.js';
import { applySocialRiftChange, recomputeFocusAvailability } from '../../engine.js';
import { addHistoryLog } from '../../state.js';
import { clamp, escapeHtml, showModal, showToast, toNumber, uid } from '../../utils/dom.js';

const NODE_W = 190;
const NODE_H = 74;

// Keep viewport transform per session so panning/zooming persists during re-renders
const viewState = {
    x: 20,
    y: 20,
    scale: 1,
    selectedNodeId: null,
};

export function renderPage4Focus(container, app) {
    const state = app.state;
    const ft = state.focusTree;
    recomputeFocusAvailability(state);
    const nodes = ft.activeTree === 'hidden' ? (ft.hiddenNodes || []) : (ft.nodes || []);
    const selected = nodes.find((n) => n.id === viewState.selectedNodeId) || null;
    const rift = clamp(ft.socialRift, 0, 100);
    const cw = ft.civilWar || { status: 'none' };

    const cwBadge = {
        none: '<span class="hoi4m-badge">和平稳定</span>',
        active: '<span class="hoi4m-badge hoi4m-badge-danger">内战进行中！</span>',
        won: '<span class="hoi4m-badge hoi4m-badge-ok">内战胜利（已清算反对派）</span>',
        lost: '<span class="hoi4m-badge hoi4m-badge-danger">内战失败（国策锁死）</span>',
    }[cw.status];

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-diagram-project"></i> 国策树系统面板</h2>
                <p class="hoi4m-muted">可拖拽画布平移、滚轮缩放、拖拽单个节点调整排版；点击节点可编辑、设为当前推进或标记完成。</p>
            </div>
            <div class="hoi4m-inline-group">
                <button type="button" class="hoi4m-btn hoi4m-btn-sm ${ft.activeTree === 'main' ? 'hoi4m-btn-primary' : 'hoi4m-btn-secondary'}" id="hoi4m-ft-tab-main">主国策树 (${(ft.nodes || []).length})</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm ${ft.activeTree === 'hidden' ? 'hoi4m-btn-danger' : 'hoi4m-btn-secondary'}" id="hoi4m-ft-tab-hidden">
                    隐藏路线 ${ft.hiddenTreeUnlocked ? '★' : ''} (${(ft.hiddenNodes || []).length})
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" id="hoi4m-ft-ai-gen">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成/重绘
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-danger" id="hoi4m-ft-ai-hidden">
                    <i class="fa-solid fa-bolt"></i> 生成隐藏国策树
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-ft-add-node">+ 新建节点</button>
            </div>
        </div>

        <!-- 社会撕裂度 & 内战状态条 -->
        <div class="hoi4m-card hoi4m-rift-bar-card">
            <div class="hoi4m-card-head">
                <div class="hoi4m-inline-group">
                    <strong><i class="fa-solid fa-bolt-lightning"></i> 社会撕裂度：${Math.round(rift)}%</strong>
                    ${cwBadge}
                    ${rift >= 60 && cw.status === 'none' ? '<span class="hoi4m-text-danger">⚠ 罢工、罢课与军队抗命高发！</span>' : ''}
                </div>
                <div class="hoi4m-inline-group">
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-rift-minus">-10%</button>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-rift-plus">+10%</button>
                    ${cw.status === 'active' ? `
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-ok" id="hoi4m-cw-win">判定：内战胜利</button>
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-danger" id="hoi4m-cw-lose">判定：内战失败</button>
                    ` : ''}
                    ${cw.status !== 'none' ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-cw-reset">重置内战状态</button>` : ''}
                </div>
            </div>
            <div class="hoi4m-progress hoi4m-progress-rift">
                <div class="hoi4m-progress-bar" style="width:${rift}%;background:${rift >= 80 ? '#c93838' : rift >= 60 ? '#d96b27' : '#d4a63a'}"></div>
                <div class="hoi4m-rift-mark" style="left:60%" title="60% 警戒线：罢工/抗命"></div>
            </div>
        </div>

        ${ft.activeTree === 'hidden' ? (() => {
            const preservedMain = (ft.nodes || []).filter((n) => n.status === 'completed');
            return `
        <div class="hoi4m-card" style="border-left:3px solid #d4a63a;padding:10px 12px;">
            <div class="hoi4m-flex-between" style="align-items:center;flex-wrap:wrap;gap:6px;">
                <strong><i class="fa-solid fa-shield-heart" style="color:#d4a63a;"></i> 隐藏危机补充模式：已永久保留主线已完成国策 ${preservedMain.length} 项（所有加成继续生效，不会作废）</strong>
                ${ft.hiddenTreeReason ? `<span class="hoi4m-badge hoi4m-badge-danger">触发原因：${escapeHtml(ft.hiddenTreeReason)}</span>` : ''}
            </div>
            ${preservedMain.length ? `
            <details class="hoi4m-details" style="margin-top:6px;">
                <summary>查看已保留的主线国策加成明细</summary>
                <div class="hoi4m-inline-group" style="flex-wrap:wrap;gap:6px;margin-top:6px;">
                    ${preservedMain.map((n) => `<span class="hoi4m-badge hoi4m-badge-ok" title="${escapeHtml(n.effect || n.desc || '')}">✓ ${escapeHtml(n.title)}${n.effect ? `（${escapeHtml(n.effect)}）` : ''}</span>`).join('')}
                </div>
            </details>` : ''}
        </div>`;
        })() : ''}

        ${ft.pendingEvent ? `
        <div class="hoi4m-alert-banner">
            <div>
                <strong><i class="fa-solid fa-triangle-exclamation"></i> 关键国策负面事件：${escapeHtml(ft.pendingEvent.title)}</strong>
                <p>${escapeHtml(ft.pendingEvent.desc)}</p>
            </div>
            <div class="hoi4m-inline-group">
                <button type="button" class="hoi4m-btn hoi4m-btn-primary" id="hoi4m-ev-pay">花费 ${ft.pendingEvent.ppCost} PP 平息局势</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-danger" id="hoi4m-ev-ignore">拒不处理（撕裂度 +${ft.pendingEvent.riftIncrease}%）</button>
            </div>
        </div>` : ''}

        <div class="hoi4m-focus-layout">
            <div class="hoi4m-focus-canvas-wrap" id="hoi4m-ft-viewport">
                <div class="hoi4m-focus-toolbar">
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-ft-zoom-in">＋</button>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-ft-zoom-out">－</button>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-ft-reset-view">重置视图</button>
                    <span class="hoi4m-muted">${Math.round(viewState.scale * 100)}%</span>
                </div>
                <svg id="hoi4m-ft-svg" class="hoi4m-focus-svg" width="100%" height="100%">
                    <defs>
                        <marker id="hoi4m-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                            <path d="M0,0 L8,4 L0,8 Z" fill="#9fb0c3"></path>
                        </marker>
                    </defs>
                    <g id="hoi4m-ft-world" transform="translate(${viewState.x},${viewState.y}) scale(${viewState.scale})">
                        ${renderLinksSvg(nodes)}
                        ${nodes.map((n) => renderNodeSvg(n, selected?.id === n.id, ft.activeFocusId === n.id)).join('')}
                    </g>
                </svg>
                ${nodes.length === 0 ? `<div class="hoi4m-focus-empty">暂无国策节点，点击右上“AI 生成/重绘”或“+ 新建节点”创建。</div>` : ''}
            </div>

            <aside class="hoi4m-focus-inspector">
                ${selected ? renderInspector(selected, nodes, ft) : '<div class="hoi4m-muted" style="padding:12px;">点击左侧任意国策节点查看详情、编辑属性、设置前置/互斥关系或开始推进。</div>'}
            </aside>
        </div>
    `;

    // Branch / Tree switching
    container.querySelector('#hoi4m-ft-tab-main')?.addEventListener('click', () => {
        ft.activeTree = 'main';
        viewState.selectedNodeId = null;
        app.saveState();
        renderPage4Focus(container, app);
    });
    container.querySelector('#hoi4m-ft-tab-hidden')?.addEventListener('click', () => {
        ft.activeTree = 'hidden';
        viewState.selectedNodeId = null;
        app.saveState();
        renderPage4Focus(container, app);
    });

    // AI generate main focus tree
    container.querySelector('#hoi4m-ft-ai-gen')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 生成中...';
        try {
            const created = await generateFocusTreeFromAI(app, { hidden: false });
            showToast(`已生成主国策树（${created.length} 个节点）`, 'success');
            app.refreshHeader();
            renderPage4Focus(container, app);
        } catch (err) {
            showToast(`生成国策树失败：${err.message}`, 'error', 5200);
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成/重绘';
        }
    });

    // AI generate hidden focus tree
    container.querySelector('#hoi4m-ft-ai-hidden')?.addEventListener('click', async () => {
        let reason = '';
        const ok = await showModal({
            title: '生成隐藏危机补充国策（约 10 个）',
            bodyHtml: `
                <p>将生成约 <strong>10 个</strong>危机国策作为现有主国策树的<strong>补充</strong>；主线中已完成的国策及其加成<strong>不会作废</strong>。</p>
                <p>请输入触发隐藏路线的剧烈事件原因（如“首都遭遇核打击，复仇派掌权”）：</p>
                <textarea id="hoi4m-hidden-reason-inp" class="hoi4m-textarea" rows="3" placeholder="例如：遭遇外部核打击，建制派崩溃，极端复仇派夺权">${escapeHtml(ft.hiddenTreeReason || '')}</textarea>
            `,
            buttons: [
                { label: '取消', value: null, variant: 'secondary' },
                { label: '生成隐藏补充路线', value: 'go', variant: 'danger' },
            ],
            onBeforeClose: (val, backdrop) => {
                if (val === 'go') {
                    reason = backdrop.querySelector('#hoi4m-hidden-reason-inp')?.value?.trim() || '';
                }
            },
        });
        if (ok !== 'go') return;
        reason = reason || '剧烈政局变动';
        try {
            await generateFocusTreeFromAI(app, { hidden: true, reason });
            showToast('隐藏国策树已解锁并生成！', 'success');
            app.refreshHeader();
            renderPage4Focus(container, app);
        } catch (err) {
            showToast(`生成隐藏国策树失败：${err.message}`, 'error');
        }
    });

    // Add node manually
    container.querySelector('#hoi4m-ft-add-node')?.addEventListener('click', () => {
        const newNode = {
            id: uid('foc'),
            tree: ft.activeTree,
            branch: ft.activeTree === 'hidden' ? 'hidden' : 'economy',
            title: '新国策',
            desc: '',
            effect: '',
            days: 70,
            progressDays: 0,
            status: 'available',
            prereqIds: [],
            exclusiveIds: [],
            isCritical: false,
            criticalEvent: null,
            x: 120 + (nodes.length % 5) * 220,
            y: 80 + Math.floor(nodes.length / 5) * 130,
        };
        nodes.push(newNode);
        viewState.selectedNodeId = newNode.id;
        recomputeFocusAvailability(state);
        app.saveState();
        renderPage4Focus(container, app);
    });

    // Social rift & Civil war controls
    container.querySelector('#hoi4m-rift-plus')?.addEventListener('click', () => {
        const alerts = applySocialRiftChange(state, 10);
        app.saveState({ immediate: true });
        app.refreshHeader();
        app.handleAlerts(alerts);
        renderPage4Focus(container, app);
    });
    container.querySelector('#hoi4m-rift-minus')?.addEventListener('click', () => {
        applySocialRiftChange(state, -10);
        app.saveState({ immediate: true });
        app.refreshHeader();
        renderPage4Focus(container, app);
    });
    container.querySelector('#hoi4m-cw-win')?.addEventListener('click', () => {
        ft.civilWar = { status: 'won', note: '政府平定内战，反对派被彻底清算。' };
        ft.socialRift = 0;
        addHistoryLog(state, '内战胜利！反对派已被清算，后续关键国策不再触发负面事件。', 'focus');
        app.saveState({ immediate: true });
        app.refreshHeader();
        showToast('内战胜利：后续关键国策不再触发负面随机事件！', 'success');
        renderPage4Focus(container, app);
    });
    container.querySelector('#hoi4m-cw-lose')?.addEventListener('click', () => {
        ft.civilWar = { status: 'lost', note: '内战失败，原有国策树已锁死，需切换国家或转入游击战。' };
        ft.activeFocusId = null;
        recomputeFocusAvailability(state);
        addHistoryLog(state, '内战失败！原有国策被锁死。', 'danger');
        app.saveState({ immediate: true });
        app.refreshHeader();
        showToast('内战失败：国策树已锁死', 'error');
        renderPage4Focus(container, app);
    });
    container.querySelector('#hoi4m-cw-reset')?.addEventListener('click', () => {
        ft.civilWar = { status: 'none', note: '' };
        recomputeFocusAvailability(state);
        app.saveState({ immediate: true });
        app.refreshHeader();
        renderPage4Focus(container, app);
    });

    // Pending critical focus event buttons
    container.querySelector('#hoi4m-ev-pay')?.addEventListener('click', () => {
        const ev = ft.pendingEvent;
        if (!ev) return;
        const pp = toNumber(state.overview.politicalPower, 0);
        if (pp < ev.ppCost) {
            showToast(`政治点数不足（需要 ${ev.ppCost}，当前 ${pp}）`, 'warning');
            return;
        }
        state.overview.politicalPower = Number((pp - ev.ppCost).toFixed(1));
        const node = nodes.find((n) => n.id === ev.nodeId);
        if (node?.criticalEvent) node.criticalEvent.resolved = true;
        ft.pendingEvent = null;
        addHistoryLog(state, `花费 ${ev.ppCost} PP 平息了【${ev.title}】。`, 'focus');
        app.saveState({ immediate: true });
        app.refreshHeader();
        showToast('已平息关键国策负面事件', 'success');
        renderPage4Focus(container, app);
    });
    container.querySelector('#hoi4m-ev-ignore')?.addEventListener('click', () => {
        const ev = ft.pendingEvent;
        if (!ev) return;
        const alerts = applySocialRiftChange(state, ev.riftIncrease);
        const node = nodes.find((n) => n.id === ev.nodeId);
        if (node?.criticalEvent) node.criticalEvent.resolved = true;
        ft.pendingEvent = null;
        app.saveState({ immediate: true });
        app.refreshHeader();
        app.handleAlerts(alerts);
        renderPage4Focus(container, app);
    });

    // Zoom toolbar
    const updateWorldTransform = () => {
        const g = container.querySelector('#hoi4m-ft-world');
        if (g) g.setAttribute('transform', `translate(${viewState.x},${viewState.y}) scale(${viewState.scale})`);
        const pctEl = container.querySelector('.hoi4m-focus-toolbar span');
        if (pctEl) pctEl.textContent = `${Math.round(viewState.scale * 100)}%`;
    };
    container.querySelector('#hoi4m-ft-zoom-in')?.addEventListener('click', () => {
        viewState.scale = clamp(viewState.scale + 0.15, 0.35, 2.2);
        updateWorldTransform();
    });
    container.querySelector('#hoi4m-ft-zoom-out')?.addEventListener('click', () => {
        viewState.scale = clamp(viewState.scale - 0.15, 0.35, 2.2);
        updateWorldTransform();
    });
    container.querySelector('#hoi4m-ft-reset-view')?.addEventListener('click', () => {
        viewState.x = 20; viewState.y = 20; viewState.scale = 1;
        updateWorldTransform();
    });

    // SVG Pan / Zoom / Node Dragging
    const svg = container.querySelector('#hoi4m-ft-svg');
    let dragMode = null; // 'pan' | 'node'
    let dragNode = null;
    let startClient = { x: 0, y: 0 };
    let startPos = { x: 0, y: 0 };
    let moved = false;

    svg?.addEventListener('mousedown', (e) => {
        const nodeEl = e.target.closest('[data-node-id]');
        startClient = { x: e.clientX, y: e.clientY };
        moved = false;
        if (nodeEl) {
            const id = nodeEl.getAttribute('data-node-id');
            dragNode = nodes.find((n) => n.id === id);
            if (!dragNode) return;
            dragMode = 'node';
            startPos = { x: toNumber(dragNode.x, 100), y: toNumber(dragNode.y, 100) };
        } else {
            dragMode = 'pan';
            startPos = { x: viewState.x, y: viewState.y };
        }
    });

    const onMouseMove = (e) => {
        if (!dragMode) return;
        const dx = e.clientX - startClient.x;
        const dy = e.clientY - startClient.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        if (dragMode === 'pan') {
            viewState.x = startPos.x + dx;
            viewState.y = startPos.y + dy;
            updateWorldTransform();
        } else if (dragMode === 'node' && dragNode) {
            dragNode.x = Math.round(startPos.x + dx / viewState.scale);
            dragNode.y = Math.round(startPos.y + dy / viewState.scale);
            const g = svg.querySelector(`[data-node-id="${CSS.escape(dragNode.id)}"]`);
            if (g) g.setAttribute('transform', `translate(${dragNode.x},${dragNode.y})`);
        }
    };

    const onMouseUp = (e) => {
        if (!dragMode) return;
        const wasNode = dragMode === 'node' ? dragNode : null;
        const didMove = moved;
        dragMode = null;
        dragNode = null;
        if (wasNode && !didMove) {
            viewState.selectedNodeId = wasNode.id;
            renderPage4Focus(container, app);
        } else if (wasNode && didMove) {
            app.saveState();
            renderPage4Focus(container, app);
        }
    };
    svg?.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        viewState.scale = clamp(viewState.scale + delta, 0.35, 2.2);
        updateWorldTransform();
    }, { passive: false });

    // Cleanly detach window listeners on re-render
    if (window.__hoi4mFocusMove) window.removeEventListener('mousemove', window.__hoi4mFocusMove);
    if (window.__hoi4mFocusUp) window.removeEventListener('mouseup', window.__hoi4mFocusUp);
    window.__hoi4mFocusMove = onMouseMove;
    window.__hoi4mFocusUp = onMouseUp;
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    // Inspector bindings
    if (selected) {
        container.querySelector('#hoi4m-insp-start')?.addEventListener('click', () => {
            if (ft.civilWar?.status === 'lost') {
                showToast('内战失败，国策树已锁死！', 'error');
                return;
            }
            // Release any previously active node back to available/locked before switching
            if (ft.activeFocusId && ft.activeFocusId !== selected.id) {
                const prev = nodes.find((n) => n.id === ft.activeFocusId);
                if (prev && prev.status === 'active') prev.status = 'available';
            }
            for (const n of nodes) {
                if (n.id !== selected.id && n.status === 'active') n.status = 'available';
            }
            ft.activeFocusId = selected.id;
            selected.status = 'active';
            recomputeFocusAvailability(state);
            app.saveState({ immediate: true });
            app.refreshHeader();
            renderPage4Focus(container, app);
        });
        container.querySelector('#hoi4m-insp-complete')?.addEventListener('click', () => {
            selected.status = 'completed';
            selected.progressDays = selected.days;
            if (ft.activeFocusId === selected.id) ft.activeFocusId = null;
            recomputeFocusAvailability(state);
            app.saveState({ immediate: true });
            renderPage4Focus(container, app);
        });
        container.querySelector('#hoi4m-insp-reset')?.addEventListener('click', () => {
            selected.status = 'available';
            selected.progressDays = 0;
            if (ft.activeFocusId === selected.id) ft.activeFocusId = null;
            recomputeFocusAvailability(state);
            app.saveState({ immediate: true });
            renderPage4Focus(container, app);
        });
        container.querySelector('#hoi4m-insp-delete')?.addEventListener('click', () => {
            const idx = nodes.findIndex((n) => n.id === selected.id);
            if (idx >= 0) nodes.splice(idx, 1);
            if (ft.activeFocusId === selected.id) ft.activeFocusId = null;
            viewState.selectedNodeId = null;
            recomputeFocusAvailability(state);
            app.saveState({ immediate: true });
            renderPage4Focus(container, app);
        });
        container.querySelectorAll('[data-node-bind]').forEach((el) => {
            el.addEventListener('change', () => {
                const k = el.dataset.nodeBind;
                if (k === 'isCritical') {
                    selected.isCritical = el.checked;
                    if (selected.isCritical && !selected.criticalEvent) {
                        selected.criticalEvent = { title: `${selected.title}：反对派反扑`, desc: '', ppCost: 75, riftIncrease: 25, resolved: false };
                    }
                } else if (k === 'prereqIds' || k === 'exclusiveIds') {
                    selected[k] = el.value.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
                } else if (k === 'days' || k === 'progressDays') {
                    selected[k] = Math.max(0, toNumber(el.value, 0));
                } else if (k.startsWith('ev.')) {
                    if (!selected.criticalEvent) selected.criticalEvent = { title: '', desc: '', ppCost: 75, riftIncrease: 25, resolved: false };
                    const ek = k.slice(3);
                    selected.criticalEvent[ek] = (ek === 'ppCost' || ek === 'riftIncrease') ? toNumber(el.value, 0) : el.value;
                } else {
                    selected[k] = el.value;
                }
                recomputeFocusAvailability(state);
                app.saveState();
                renderPage4Focus(container, app);
            });
        });
    }
}

function renderLinksSvg(nodes) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const lines = [];
    const seenExcl = new Set();

    for (const n of nodes) {
        const tx = toNumber(n.x, 100) + NODE_W / 2;
        const ty = toNumber(n.y, 100);
        for (const pid of (n.prereqIds || [])) {
            const p = byId.get(pid);
            if (!p) continue;
            const sx = toNumber(p.x, 100) + NODE_W / 2;
            const sy = toNumber(p.y, 100) + NODE_H;
            const midY = (sy + ty) / 2;
            lines.push(`<path d="M ${sx} ${sy} L ${sx} ${midY} L ${tx} ${midY} L ${tx} ${ty}" fill="none" stroke="${p.status === 'completed' ? '#58c47d' : '#7b8fa6'}" stroke-width="2" marker-end="url(#hoi4m-arrow)" />`);
        }
        for (const eid of (n.exclusiveIds || [])) {
            const key = [n.id, eid].sort().join('|');
            if (seenExcl.has(key)) continue;
            seenExcl.add(key);
            const e = byId.get(eid);
            if (!e) continue;
            const ax = toNumber(n.x, 100) + NODE_W / 2;
            const ay = toNumber(n.y, 100) + NODE_H / 2;
            const bx = toNumber(e.x, 100) + NODE_W / 2;
            const by = toNumber(e.y, 100) + NODE_H / 2;
            lines.push(`<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#d96b27" stroke-dasharray="6,4" stroke-width="2" />`);
        }
    }
    return lines.join('');
}

function renderNodeSvg(n, isSelected, isActive) {
    const meta = FOCUS_BRANCH_META[n.branch] || FOCUS_BRANCH_META.economy;
    const statusFill = n.status === 'completed'
        ? '#1f3b2c'
        : isActive
            ? '#3a3118'
            : n.status === 'available'
                ? '#222b36'
                : '#171b22';
    const stroke = isSelected ? '#ffd166' : (isActive ? '#d4a63a' : (n.status === 'completed' ? '#4d9c6c' : meta.color));
    const pct = Math.min(100, Math.round((toNumber(n.progressDays) / Math.max(1, toNumber(n.days, 70))) * 100));
    const title = n.title.length > 12 ? `${n.title.slice(0, 12)}…` : n.title;

    return `
        <g class="hoi4m-svg-node" data-node-id="${escapeHtml(n.id)}" transform="translate(${toNumber(n.x, 100)},${toNumber(n.y, 100)})" style="cursor:pointer;">
            <rect width="${NODE_W}" height="${NODE_H}" rx="8" fill="${statusFill}" stroke="${stroke}" stroke-width="${isSelected ? 3 : 2}"></rect>
            <rect width="6" height="${NODE_H}" rx="3" fill="${meta.color}"></rect>
            <text x="14" y="21" fill="#9fb0c3" font-size="10">${escapeHtml(meta.label)}${n.isCritical ? ' · ⚠关键' : ''}</text>
            <text x="14" y="42" fill="#eef3f8" font-size="13" font-weight="600">${escapeHtml(title)}</text>
            <text x="14" y="61" fill="#9fb0c3" font-size="10">ID:${escapeHtml(n.id)} · ${Math.round(n.progressDays || 0)}/${n.days}天</text>
            ${isActive || n.status === 'completed' ? `<rect x="14" y="66" width="${(NODE_W - 24) * pct / 100}" height="4" rx="2" fill="${n.status === 'completed' ? '#4d9c6c' : '#d4a63a'}"></rect>` : ''}
        </g>
    `;
}

function renderInspector(n, allNodes, ft) {
    const isActive = ft.activeFocusId === n.id;
    return `
        <div class="hoi4m-insp-body">
            <h4>${escapeHtml(n.title)}</h4>
            <div class="hoi4m-inline-group" style="margin-bottom:10px;flex-wrap:wrap;">
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-insp-start">${isActive ? '推进中' : '开始推进'}</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-ok" id="hoi4m-insp-complete">标记完成</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-insp-reset">重置</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-danger" id="hoi4m-insp-delete">删除</button>
            </div>
            <div class="hoi4m-field"><label>标题</label><input class="hoi4m-input" data-node-bind="title" value="${escapeHtml(n.title)}" /></div>
            <div class="hoi4m-field">
                <label>所属路线</label>
                <select class="hoi4m-select" data-node-bind="branch">
                    ${Object.entries(FOCUS_BRANCH_META).map(([k, v]) => `<option value="${k}" ${n.branch === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                </select>
            </div>
            <div class="hoi4m-grid-2">
                <div class="hoi4m-field"><label>总天数</label><input type="number" class="hoi4m-input" data-node-bind="days" value="${escapeHtml(n.days)}" /></div>
                <div class="hoi4m-field"><label>已推进</label><input type="number" class="hoi4m-input" data-node-bind="progressDays" value="${escapeHtml(Math.round(n.progressDays || 0))}" /></div>
            </div>
            <div class="hoi4m-field"><label>效果</label><textarea class="hoi4m-textarea" rows="2" data-node-bind="effect">${escapeHtml(n.effect)}</textarea></div>
            <div class="hoi4m-field"><label>背景描述</label><textarea class="hoi4m-textarea" rows="2" data-node-bind="desc">${escapeHtml(n.desc)}</textarea></div>
            <div class="hoi4m-field"><label>前置节点 ID（逗号分隔）</label><input class="hoi4m-input" data-node-bind="prereqIds" value="${escapeHtml((n.prereqIds || []).join(', '))}" placeholder="${allNodes.slice(0, 2).map((x) => x.id).join(', ')}" /></div>
            <div class="hoi4m-field"><label>互斥节点 ID（逗号分隔）</label><input class="hoi4m-input" data-node-bind="exclusiveIds" value="${escapeHtml((n.exclusiveIds || []).join(', '))}" /></div>
            <label class="hoi4m-switch" style="margin:8px 0;">
                <input type="checkbox" data-node-bind="isCritical" ${n.isCritical ? 'checked' : ''} />
                <span>关键国策（完成触发负面事件）</span>
            </label>
            ${n.isCritical ? `
                <div class="hoi4m-field"><label>负面事件名</label><input class="hoi4m-input" data-node-bind="ev.title" value="${escapeHtml(n.criticalEvent?.title || '')}" /></div>
                <div class="hoi4m-field"><label>事件说明</label><textarea class="hoi4m-textarea" rows="2" data-node-bind="ev.desc">${escapeHtml(n.criticalEvent?.desc || '')}</textarea></div>
                <div class="hoi4m-grid-2">
                    <div class="hoi4m-field"><label>处理消耗 PP</label><input type="number" class="hoi4m-input" data-node-bind="ev.ppCost" value="${escapeHtml(n.criticalEvent?.ppCost ?? 75)}" /></div>
                    <div class="hoi4m-field"><label>忽略撕裂度 +%</label><input type="number" class="hoi4m-input" data-node-bind="ev.riftIncrease" value="${escapeHtml(n.criticalEvent?.riftIncrease ?? 25)}" /></div>
                </div>
            ` : ''}
        </div>
    `;
}
