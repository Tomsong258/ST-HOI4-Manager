/**
 * Page 5: Equipment Designer (Infantry, Tank, Navy, Aircraft)
 * Supports manual module editing, 2026 modern tech templates, and direct assignment to Page 6 production lines.
 */

import { generateEquipmentFromAI } from '../../actions.js';
import { MODERN_2026_EQUIPMENT_TEMPLATES } from '../../constants.js';
import { deepClone, escapeHtml, showToast, toNumber, uid } from '../../utils/dom.js';

const CATEGORIES = [
    { key: 'infantry', label: '步兵武器', icon: 'fa-person-rifle' },
    { key: 'tank', label: '坦克装甲', icon: 'fa-shield' },
    { key: 'navy', label: '海军舰艇', icon: 'fa-ship' },
    { key: 'aircraft', label: '航空飞行器', icon: 'fa-jet-fighter' },
];

let activeCategory = 'infantry';

export function renderPage5Designer(container, app) {
    const state = app.state;
    const blueprints = (state.designer?.blueprints || []).filter((b) => b.category === activeCategory);
    const unlockedTechParts = (state.techTree?.nodes || []).filter(
        (n) => n.status === 'completed' && n.unlocksPart && (n.designerCat === activeCategory || (activeCategory === 'infantry' && n.branch === 'army') || (activeCategory === 'tank' && n.branch === 'army')),
    );

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-wrench"></i> 装备设计界面</h2>
                <p class="hoi4m-muted">可让 AI 根据当前国家与时代先行设计一整套装备图纸，或手动编辑模块与载入 2026 示范模板；完成后可直接安排军工量产。</p>
            </div>
            <div class="hoi4m-inline-group">
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-eq-ai-all">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 设计全套 (4 类)
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" id="hoi4m-eq-ai-cat">
                    <i class="fa-solid fa-wand-sparkles"></i> AI 设计当前分类
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-eq-load-2026">
                    <i class="fa-solid fa-microchip"></i> 套用 2026 示范模板
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-eq-new">+ 新建空白图纸</button>
            </div>
        </div>

        <div class="hoi4m-tabs">
            ${CATEGORIES.map((c) => `
                <button type="button" class="hoi4m-tab ${activeCategory === c.key ? 'is-active' : ''}" data-eq-cat="${c.key}">
                    <i class="fa-solid ${c.icon}"></i> ${c.label}
                    <span class="hoi4m-tab-count">${(state.designer.blueprints || []).filter((b) => b.category === c.key).length}</span>
                </button>
            `).join('')}
        </div>

        ${unlockedTechParts.length ? `
        <div class="hoi4m-card" style="padding:9px 12px;">
            <div class="hoi4m-inline-group" style="gap:8px;">
                <span class="hoi4m-muted"><strong><i class="fa-solid fa-microchip"></i> 已解锁科技部件参考：</strong></span>
                ${unlockedTechParts.map((t) => `<span class="hoi4m-badge hoi4m-badge-ok" title="${escapeHtml(t.effect || '')}">${escapeHtml(t.title)}：${escapeHtml(t.unlocksPart)}</span>`).join('')}
            </div>
        </div>` : ''}

        <div class="hoi4m-list" style="margin-top:12px;">
            ${blueprints.length === 0 ? `
                <div class="hoi4m-card"><p class="hoi4m-muted">当前分类暂无装备图纸，点击右上“套用 2026 现代模板”或“+ 新建空白图纸”。</p></div>
            ` : blueprints.map((bp) => {
                const realIdx = state.designer.blueprints.findIndex((x) => x.id === bp.id);
                return `
                <div class="hoi4m-card">
                    <div class="hoi4m-card-head">
                        <input class="hoi4m-input hoi4m-w-lg" style="font-weight:600;font-size:15px;" data-bp="${realIdx}" data-k="name" value="${escapeHtml(bp.name)}" placeholder="装备型号名称" />
                        <div class="hoi4m-inline-group">
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" data-send-prod="${realIdx}">
                                <i class="fa-solid fa-industry"></i> 安排军工量产
                            </button>
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-add-mod="${realIdx}">+ 模块</button>
                            <button type="button" class="hoi4m-icon-btn" data-del-bp="${realIdx}">✕</button>
                        </div>
                    </div>

                    <div class="hoi4m-grid-6" style="margin-bottom:10px;">
                        ${renderStatField(realIdx, 'attack', '攻击力', bp.stats?.attack)}
                        ${renderStatField(realIdx, 'defense', '防御力', bp.stats?.defense)}
                        ${renderStatField(realIdx, 'armor', '护甲', bp.stats?.armor)}
                        ${renderStatField(realIdx, 'piercing', '穿深', bp.stats?.piercing)}
                        ${renderStatField(realIdx, 'icCost', '单位造价(IC)', bp.stats?.icCost)}
                        ${renderStatField(realIdx, 'productionSpeed', '月产基数/厂', bp.stats?.productionSpeed)}
                    </div>

                    <div class="hoi4m-grid-2">
                        ${(bp.modules || []).map((m, mi) => `
                            <div class="hoi4m-subcard">
                                <div class="hoi4m-row-item">
                                    <input class="hoi4m-input hoi4m-w-xs" data-mod="${realIdx}:${mi}" data-k="slot" value="${escapeHtml(m.slot)}" placeholder="槽位" />
                                    <input class="hoi4m-input hoi4m-flex-1" data-mod="${realIdx}:${mi}" data-k="name" value="${escapeHtml(m.name)}" placeholder="模块名称" />
                                    <button type="button" class="hoi4m-icon-btn" data-del-mod="${realIdx}:${mi}">✕</button>
                                </div>
                                <textarea class="hoi4m-textarea" rows="2" data-mod="${realIdx}:${mi}" data-k="desc" placeholder="配件性能与描述">${escapeHtml(m.desc)}</textarea>
                            </div>
                        `).join('')}
                    </div>
                </div>`;
            }).join('')}
        </div>
    `;

    container.querySelectorAll('[data-eq-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
            activeCategory = btn.dataset.eqCat;
            renderPage5Designer(container, app);
        });
    });

    container.querySelector('#hoi4m-eq-ai-all')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 设计中...';
        try {
            const added = await generateEquipmentFromAI(app, { scope: 'all' });
            showToast(`AI 已设计 ${added.length} 套主力装备图纸！`, 'success');
            renderPage5Designer(container, app);
        } catch (err) {
            showToast(`AI 设计失败：${err.message}`, 'error', 5000);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-eq-ai-cat')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 设计中...';
        try {
            const added = await generateEquipmentFromAI(app, { scope: 'category', category: activeCategory });
            showToast(`AI 已为当前分类设计 ${added.length} 套装备！`, 'success');
            renderPage5Designer(container, app);
        } catch (err) {
            showToast(`AI 设计失败：${err.message}`, 'error', 5000);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-eq-load-2026')?.addEventListener('click', () => {
        const tpl = MODERN_2026_EQUIPMENT_TEMPLATES[activeCategory]?.[0];
        if (!tpl) return;
        const copy = deepClone(tpl);
        copy.id = uid('bp');
        state.designer.blueprints.unshift(copy);
        app.saveState({ immediate: true });
        showToast(`已载入 2026 现代模板：${copy.name}`, 'success');
        renderPage5Designer(container, app);
    });

    container.querySelector('#hoi4m-eq-new')?.addEventListener('click', () => {
        state.designer.blueprints.unshift({
            id: uid('bp'),
            name: '新设计型号',
            category: activeCategory,
            modules: [
                { slot: '主武器/核心', name: '', desc: '' },
                { slot: '防护/结构', name: '', desc: '' },
                { slot: '动力/电子', name: '', desc: '' },
            ],
            stats: { attack: 20, defense: 15, armor: 20, piercing: 20, icCost: 30, productionSpeed: 15 },
            notes: '',
        });
        app.saveState({ immediate: true });
        renderPage5Designer(container, app);
    });

    container.querySelectorAll('[data-bp]').forEach((el) => {
        el.addEventListener('change', () => {
            const bp = state.designer.blueprints[Number(el.dataset.bp)];
            if (bp) bp[el.dataset.k] = el.value;
            app.saveState();
        });
    });

    container.querySelectorAll('[data-stat]').forEach((el) => {
        el.addEventListener('change', () => {
            const [bi, sk] = el.dataset.stat.split(':');
            const bp = state.designer.blueprints[Number(bi)];
            if (bp) {
                if (!bp.stats) bp.stats = {};
                bp.stats[sk] = toNumber(el.value, 0);
            }
            app.saveState();
        });
    });

    container.querySelectorAll('[data-mod]').forEach((el) => {
        el.addEventListener('change', () => {
            const [bi, mi] = el.dataset.mod.split(':').map(Number);
            const m = state.designer.blueprints[bi]?.modules?.[mi];
            if (m) m[el.dataset.k] = el.value;
            app.saveState();
        });
    });

    container.querySelectorAll('[data-add-mod]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.designer.blueprints[Number(btn.dataset.addMod)].modules.push({ slot: '附加模块', name: '', desc: '' });
            app.saveState();
            renderPage5Designer(container, app);
        });
    });
    container.querySelectorAll('[data-del-mod]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const [bi, mi] = btn.dataset.delMod.split(':').map(Number);
            state.designer.blueprints[bi].modules.splice(mi, 1);
            app.saveState();
            renderPage5Designer(container, app);
        });
    });
    container.querySelectorAll('[data-del-bp]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.designer.blueprints.splice(Number(btn.dataset.delBp), 1);
            app.saveState();
            renderPage5Designer(container, app);
        });
    });
    container.querySelectorAll('[data-send-prod]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const bp = state.designer.blueprints[Number(btn.dataset.sendProd)];
            if (!bp) return;
            state.industry.militaryLines.push({
                id: uid('line'),
                blueprintId: bp.id,
                blueprintName: bp.name,
                category: bp.category,
                milFactories: 5,
                mioId: state.mios?.[0]?.id || '',
                totalProduced: 0,
                unitProgress: 0,
                status: 'active',
                notes: '',
            });
            app.saveState({ immediate: true });
            showToast(`已将【${bp.name}】加入军工生产线（分配 5 座军工）`, 'success');
            app.navigate('industry');
        });
    });
}

function renderStatField(idx, key, label, val) {
    return `
        <div class="hoi4m-field">
            <label>${label}</label>
            <input type="number" step="0.5" class="hoi4m-input" data-stat="${idx}:${key}" value="${escapeHtml(val ?? 0)}" />
        </div>
    `;
}
