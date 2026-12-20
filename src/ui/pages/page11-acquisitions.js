/**
 * Page 11: Organizations & Acquisitions
 * - Cash <-> Political Power bidirectional exchange (e.g., 1亿日元 <-> 1 PP)
 * - 10 organization categories + conditional 11th: Anomaly Containment & Control (SCP/Lobotomy Corp/FBC)
 * - Rules: Domestic & Ally assets acquirable; Overlord & Rival locked (neutral marked restricted)
 * - PP acquisition -> State-owned (indirect obedience, control 100%)
 * - Cash acquisition -> Private-owned (direct loyalty, starts at 35% control, grows daily to 100%)
 */

import { generateAcquisitionsFromAI } from '../../actions.js';
import { ORGANIZATION_TYPES, ORG_ORIGINS } from '../../constants.js';
import { buildAcquisitionsPrompts } from '../../prompts.js';
import { addHistoryLog } from '../../state.js';
import { clamp, escapeHtml, showToast, toNumber, uid } from '../../utils/dom.js';

let activeOrgType = 'all';

export function renderPage11Acquisitions(container, app) {
    const state = app.state;
    if (!state.acquisitions) {
        state.acquisitions = {
            currencyName: '亿日元',
            cash: 100,
            cashPerPP: 1,
            anomalyEnabled: false,
            owned: [],
            market: [],
        };
    }
    const acq = state.acquisitions;
    if (!Array.isArray(acq.owned)) acq.owned = [];
    if (!Array.isArray(acq.market)) acq.market = [];

    const pp = toNumber(state.overview?.politicalPower, 0);
    const rate = Math.max(0.01, toNumber(acq.cashPerPP, 1));
    const cur = acq.currencyName || '亿日元';
    const visibleMarket = activeOrgType === 'all'
        ? acq.market
        : acq.market.filter((o) => o.type === activeOrgType);

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-briefcase"></i> 组织收购与资本掌控</h2>
                <p class="hoi4m-muted">可收购<strong>本国/盟友(合作)国</strong>资产（竞争/交战/宗主国资产可通过下拉手动切换国家性质后解锁收购）。<strong>PP 收购</strong>归国家管辖；<strong>现金收购</strong>归私人掌控，控制力从 35% 随时间升至 100%。</p>
            </div>
            <div class="hoi4m-inline-group">
                <span class="hoi4m-badge hoi4m-badge-accent">PP：${Math.round(pp)}</span>
                <span class="hoi4m-badge hoi4m-badge-ok">资金：${Number(toNumber(acq.cash, 0).toFixed(2))} ${escapeHtml(cur)}</span>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-acq-ai-gen">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成目标组织清单
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-acq-add-custom">+ 手动添加目标</button>
            </div>
        </div>

        <!-- 现金 ↔ 政治点数双向兑换 + 异常/灵能开关 -->
        <section class="hoi4m-card">
            <div class="hoi4m-grid-4">
                <div class="hoi4m-field">
                    <label>货币单位名称</label>
                    <input class="hoi4m-input" id="hoi4m-acq-currency" value="${escapeHtml(cur)}" placeholder="如 亿日元 / 亿美元 / 亿元" />
                </div>
                <div class="hoi4m-field">
                    <label>当前私人资金余额（可直改）</label>
                    <input type="number" step="0.5" class="hoi4m-input" id="hoi4m-acq-cash" value="${escapeHtml(acq.cash ?? 0)}" />
                </div>
                <div class="hoi4m-field">
                    <label>汇率（多少${escapeHtml(cur)} ↔ 1 PP）</label>
                    <input type="number" step="0.1" min="0.01" class="hoi4m-input" id="hoi4m-acq-rate" value="${escapeHtml(rate)}" />
                </div>
                <div class="hoi4m-field">
                    <label>异常 / 灵能现象开关</label>
                    <label class="hoi4m-switch" style="margin-top:6px;">
                        <input type="checkbox" id="hoi4m-acq-anomaly" ${acq.anomalyEnabled ? 'checked' : ''} />
                        <span>${acq.anomalyEnabled ? '已开启：解锁异常收容与控制机构' : '关闭：无异常/灵能机构'}</span>
                    </label>
                </div>
            </div>
            <div class="hoi4m-sub-section" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <label class="hoi4m-inline-label">兑换政治点数数量：
                    <input type="number" min="1" step="1" class="hoi4m-input hoi4m-w-xs" id="hoi4m-exch-pp" value="10" />
                </label>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-btn-cash-to-pp">
                    <i class="fa-solid fa-arrow-right-arrow-left"></i> 资金 → 政治点数
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" id="hoi4m-btn-pp-to-cash">
                    <i class="fa-solid fa-arrow-right-arrow-left"></i> 政治点数 → 资金
                </button>
                <small class="hoi4m-muted">当前换算：10 PP ↔ ${Number((10 * rate).toFixed(2))} ${escapeHtml(cur)}</small>
            </div>
        </section>

        <!-- 组织收购提示词编辑器（搬迁至本页，随时可改） -->
        <section class="hoi4m-card">
            <details class="hoi4m-details">
                <summary><i class="fa-solid fa-code"></i> 查看 / 自定义生成机构的提示词 ${state.customPrompts?.acquisitions ? '<span class="hoi4m-badge hoi4m-badge-accent">已自定义</span>' : ''}</summary>
                <div style="margin-top:8px;">
                    <div class="hoi4m-card-head" style="margin-bottom:4px;">
                        <span class="hoi4m-muted"><strong>System Prompt：</strong>（默认会读取当前本国、盟友、竞争国、交战国及玩家补充设定，生成约 50 家机构）</span>
                        <div class="hoi4m-inline-group">
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-acq-save-prompt"><i class="fa-solid fa-floppy-disk"></i> 保存自定义</button>
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-acq-reset-prompt"><i class="fa-solid fa-rotate-left"></i> 恢复默认</button>
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-acq-copy-prompt"><i class="fa-regular fa-copy"></i> 复制</button>
                        </div>
                    </div>
                    <textarea class="hoi4m-textarea hoi4m-prompt-editor" id="hoi4m-acq-prompt-sys" rows="7"></textarea>
                    <div class="hoi4m-muted" style="margin:6px 0 4px;"><strong>User Prompt：</strong>（支持占位符 <code>{{COUNTRY}}</code>、<code>{{DATE}}</code>）</div>
                    <textarea class="hoi4m-textarea hoi4m-prompt-editor" id="hoi4m-acq-prompt-user" rows="10"></textarea>
                </div>
            </details>
        </section>

        <!-- 已控股组织（独立分区） -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-crown"></i> 已收购 / 控股组织（${acq.owned.length}）</h3>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-acq-add-owned">+ 手动添加机构</button>
            </div>
            <div class="hoi4m-list">
                ${acq.owned.map((o, i) => {
                    const tMeta = ORGANIZATION_TYPES.find((t) => t.key === o.type) || ORGANIZATION_TYPES[0];
                    const isState = o.ownership === 'state';
                    const ctrl = clamp(toNumber(o.controlPct, isState ? 100 : 35), 0, 100);
                    return `
                    <div class="hoi4m-subcard" style="border-color:${isState ? 'rgba(59,124,196,0.6)' : 'rgba(212,166,58,0.6)'};">
                        <div class="hoi4m-row-item">
                            <i class="fa-solid ${tMeta.icon}" style="color:var(--hoi4m-accent);"></i>
                            <input class="hoi4m-input hoi4m-w-md" style="font-weight:600;" data-owned="${i}" data-k="name" value="${escapeHtml(o.name)}" placeholder="机构名称" />
                            <select class="hoi4m-select hoi4m-w-sm" data-owned="${i}" data-k="type">
                                ${ORGANIZATION_TYPES.map((tp) => `<option value="${tp.key}" ${o.type === tp.key ? 'selected' : ''}>${tp.label}</option>`).join('')}
                            </select>
                            <select class="hoi4m-select hoi4m-w-sm" data-owned="${i}" data-k="ownership">
                                <option value="state" ${isState ? 'selected' : ''}>国家管辖（间接听命）</option>
                                <option value="private" ${!isState ? 'selected' : ''}>私人控股（直接听命）</option>
                            </select>
                            <input class="hoi4m-input hoi4m-w-xs" data-owned="${i}" data-k="country" value="${escapeHtml(o.country || '')}" placeholder="所属国" />
                            <button type="button" class="hoi4m-icon-btn" style="margin-left:auto;" data-del-owned="${i}" title="剥离/移除">✕</button>
                        </div>
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-w-sm" data-owned="${i}" data-k="leaderName" value="${escapeHtml(o.leaderName || '')}" placeholder="负责人" />
                            <input class="hoi4m-input hoi4m-flex-1" data-owned="${i}" data-k="buff" value="${escapeHtml(o.buff || '')}" placeholder="提供加成/功能" />
                            <label class="hoi4m-inline-label">月收益 <input type="number" step="0.5" class="hoi4m-input hoi4m-w-xs" data-owned="${i}" data-k="monthlyCashIncome" data-num="1" value="${escapeHtml(o.monthlyCashIncome ?? Number(((o.dailyCashIncome || 0) * 30).toFixed(1)))}" /> ${escapeHtml(cur)}/月</label>
                            ${!isState ? `<label class="hoi4m-inline-label">控制力 <input type="number" min="0" max="100" class="hoi4m-input hoi4m-w-xs" data-owned="${i}" data-k="controlPct" data-num="1" value="${escapeHtml(Math.round(ctrl))}" />%</label>` : ''}
                        </div>
                        <textarea class="hoi4m-textarea" rows="2" data-owned="${i}" data-k="notes" placeholder="备注 / 机构背景与当前指令（可自由修改）">${escapeHtml(o.notes || '')}</textarea>
                        ${!isState ? `
                            <div>
                                <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${ctrl}%"></div></div>
                                <small class="hoi4m-muted">${ctrl >= 100 ? '负责人已完全信任并彻底效忠于玩家！' : `私人控制力随时间自动提升（+${o.dailyControlGain ?? 0.6}%/天），达到 100% 后彻底听命。`}</small>
                            </div>
                        ` : ''}
                    </div>`;
                }).join('') || '<p class="hoi4m-muted">尚未收购任何组织，请从下方目标市场中使用 PP 或资金收购。</p>'}
            </div>
        </section>

        <!-- 分类筛选 -->
        <div class="hoi4m-tabs">
            <button type="button" class="hoi4m-tab ${activeOrgType === 'all' ? 'is-active' : ''}" data-org-filter="all">全部 (${acq.market.length})</button>
            ${ORGANIZATION_TYPES.map((t) => {
                const locked = t.requiresAnomaly && !acq.anomalyEnabled;
                const count = acq.market.filter((o) => o.type === t.key).length;
                return `
                    <button type="button" class="hoi4m-tab ${activeOrgType === t.key ? 'is-active' : ''}" data-org-filter="${t.key}" ${locked ? 'style="opacity:0.5;"' : ''}>
                        <i class="fa-solid ${t.icon}"></i> ${t.label.replace('类', '').replace('机构', '')}${locked ? '🔒' : ''} ${count ? `<span class="hoi4m-tab-count">${count}</span>` : ''}
                    </button>
                `;
            }).join('')}
        </div>

        <!-- 待收购市场 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-store"></i> 全球目标组织清单（待收购）</h3>
                <small class="hoi4m-muted">规则：仅可收购【本国资产】与【盟友/合作国资产】；手动把竞争/交战/宗主国下拉改为本国或合作国即可解锁收购。</small>
            </div>
            <div class="hoi4m-grid-2">
                ${visibleMarket.map((m) => {
                    const realIdx = acq.market.findIndex((x) => x.id === m.id);
                    const tMeta = ORGANIZATION_TYPES.find((t) => t.key === m.type) || ORGANIZATION_TYPES[0];
                    const oMeta = ORG_ORIGINS.find((o) => o.key === m.origin) || ORG_ORIGINS[0];
                    const anomalyLocked = tMeta.requiresAnomaly && !acq.anomalyEnabled;
                    const originLocked = !oMeta.acquirable;
                    const blocked = anomalyLocked || originLocked;
                    return `
                    <div class="hoi4m-subcard" style="${blocked ? 'opacity:0.75;border-color:rgba(201,56,56,0.45);' : ''}">
                        <div class="hoi4m-row-item">
                            <i class="fa-solid ${tMeta.icon}" style="color:var(--hoi4m-accent);"></i>
                            <input class="hoi4m-input hoi4m-flex-1" style="font-weight:600;" data-mkt="${realIdx}" data-k="name" value="${escapeHtml(m.name)}" />
                            <select class="hoi4m-select hoi4m-w-sm" data-mkt="${realIdx}" data-k="origin">
                                ${ORG_ORIGINS.map((og) => `<option value="${og.key}" ${m.origin === og.key ? 'selected' : ''}>${og.label}</option>`).join('')}
                            </select>
                            <button type="button" class="hoi4m-icon-btn" data-del-mkt="${realIdx}">✕</button>
                        </div>
                        <div class="hoi4m-row-item">
                            <select class="hoi4m-select hoi4m-w-sm" data-mkt="${realIdx}" data-k="type">
                                ${ORGANIZATION_TYPES.map((tp) => `<option value="${tp.key}" ${m.type === tp.key ? 'selected' : ''}>${tp.label}</option>`).join('')}
                            </select>
                            <input class="hoi4m-input hoi4m-w-xs" data-mkt="${realIdx}" data-k="country" value="${escapeHtml(m.country || '')}" placeholder="所属国" />
                            <span class="hoi4m-badge ${originLocked ? 'hoi4m-badge-danger' : 'hoi4m-badge-ok'}">${oMeta.label}</span>
                        </div>
                        <input class="hoi4m-input" data-mkt="${realIdx}" data-k="buff" value="${escapeHtml(m.buff || '')}" placeholder="加成效果（资金/建造/科研/太空/情报/合法性/海外行动）" />
                        <textarea class="hoi4m-textarea" rows="2" data-mkt="${realIdx}" data-k="desc" placeholder="备注 / 机构背景说明（可自由修改）">${escapeHtml(m.desc || '')}</textarea>
                        <div class="hoi4m-flex-between" style="align-items:center;margin-top:4px;">
                            <small class="hoi4m-muted">国家收购 ${m.ppCost} PP ｜ 私人收购 ${m.cashCost} ${escapeHtml(cur)} ｜ 月收益 ${m.monthlyCashIncome ?? Number(((m.dailyCashIncome || 0) * 30).toFixed(1))}</small>
                            ${blocked ? `
                                <span class="hoi4m-badge hoi4m-badge-danger">${anomalyLocked ? '未开启异常/灵能现象' : `不可收购（${oMeta.label}）`}</span>
                            ` : `
                                <div class="hoi4m-inline-group">
                                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" data-buy-state="${realIdx}">PP 国有收购 (-${m.ppCost})</button>
                                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" data-buy-priv="${realIdx}">现金私人收购 (-${m.cashCost})</button>
                                </div>
                            `}
                        </div>
                    </div>`;
                }).join('') || '<p class="hoi4m-muted">当前分类暂无目标组织，点击右上“AI 生成目标组织清单”或“+ 手动添加目标”。</p>'}
            </div>
        </section>
    `;

    // Inline acquisitions prompt editor
    const defaultAcqPrompt = buildAcquisitionsPrompts({ state });
    const acqOverride = state.customPrompts?.acquisitions;
    const hasAcqOverride = Boolean(acqOverride && (acqOverride.systemPrompt?.trim() || acqOverride.userPrompt?.trim()));
    const sysEl = container.querySelector('#hoi4m-acq-prompt-sys');
    const usrEl = container.querySelector('#hoi4m-acq-prompt-user');
    if (sysEl) sysEl.value = hasAcqOverride ? (acqOverride.systemPrompt ?? defaultAcqPrompt.systemPrompt) : defaultAcqPrompt.systemPrompt;
    if (usrEl) usrEl.value = hasAcqOverride ? (acqOverride.userPrompt ?? defaultAcqPrompt.userPrompt) : defaultAcqPrompt.userPrompt;

    container.querySelector('#hoi4m-acq-save-prompt')?.addEventListener('click', () => {
        if (!state.customPrompts) state.customPrompts = {};
        state.customPrompts.acquisitions = {
            systemPrompt: sysEl?.value || '',
            userPrompt: usrEl?.value || '',
        };
        app.saveState({ immediate: true });
        showToast('已保存组织收购自定义提示词', 'success');
        renderPage11Acquisitions(container, app);
    });
    container.querySelector('#hoi4m-acq-reset-prompt')?.addEventListener('click', () => {
        if (state.customPrompts?.acquisitions) {
            delete state.customPrompts.acquisitions;
            app.saveState({ immediate: true });
        }
        showToast('已恢复默认组织收购提示词', 'info');
        renderPage11Acquisitions(container, app);
    });
    container.querySelector('#hoi4m-acq-copy-prompt')?.addEventListener('click', async () => {
        const text = `=== SYSTEM PROMPT ===\n${sysEl?.value || ''}\n\n=== USER PROMPT ===\n${usrEl?.value || ''}`;
        try {
            await navigator.clipboard.writeText(text);
            showToast('已复制组织收购提示词', 'success');
        } catch {
            showToast('复制失败，请手动选中复制', 'warning');
        }
    });

    // Settings bindings
    container.querySelector('#hoi4m-acq-currency')?.addEventListener('change', (e) => { acq.currencyName = e.target.value.trim() || '亿日元'; app.saveState(); renderPage11Acquisitions(container, app); });
    container.querySelector('#hoi4m-acq-cash')?.addEventListener('change', (e) => { acq.cash = toNumber(e.target.value, 0); app.saveState(); renderPage11Acquisitions(container, app); });
    container.querySelector('#hoi4m-acq-rate')?.addEventListener('change', (e) => { acq.cashPerPP = Math.max(0.01, toNumber(e.target.value, 1)); app.saveState(); renderPage11Acquisitions(container, app); });
    container.querySelector('#hoi4m-acq-anomaly')?.addEventListener('change', (e) => {
        acq.anomalyEnabled = e.target.checked;
        app.saveState({ immediate: true });
        showToast(acq.anomalyEnabled ? '已开启异常/灵能现象：异常收容与控制机构已解锁！' : '已关闭异常/灵能现象', 'info');
        renderPage11Acquisitions(container, app);
    });

    // Cash <-> PP conversions
    container.querySelector('#hoi4m-btn-cash-to-pp')?.addEventListener('click', () => {
        const amountPP = Math.max(1, toNumber(container.querySelector('#hoi4m-exch-pp')?.value, 10));
        const costCash = Number((amountPP * rate).toFixed(2));
        if (toNumber(acq.cash, 0) < costCash) {
            showToast(`资金不足（需要 ${costCash} ${cur}）`, 'warning');
            return;
        }
        acq.cash = Number((toNumber(acq.cash, 0) - costCash).toFixed(2));
        state.overview.politicalPower = Number((toNumber(state.overview.politicalPower, 0) + amountPP).toFixed(1));
        addHistoryLog(state, `动用资金 ${costCash} ${cur} 兑换了 ${amountPP} 点政治点数。`, 'decision');
        app.saveState({ immediate: true });
        app.refreshHeader();
        showToast(`已兑换：-${costCash} ${cur} → +${amountPP} PP`, 'success');
        renderPage11Acquisitions(container, app);
    });
    container.querySelector('#hoi4m-btn-pp-to-cash')?.addEventListener('click', () => {
        const amountPP = Math.max(1, toNumber(container.querySelector('#hoi4m-exch-pp')?.value, 10));
        if (toNumber(state.overview.politicalPower, 0) < amountPP) {
            showToast(`政治点数不足（需要 ${amountPP} PP）`, 'warning');
            return;
        }
        const gainCash = Number((amountPP * rate).toFixed(2));
        state.overview.politicalPower = Number((toNumber(state.overview.politicalPower, 0) - amountPP).toFixed(1));
        acq.cash = Number((toNumber(acq.cash, 0) + gainCash).toFixed(2));
        addHistoryLog(state, `消耗 ${amountPP} 点政治点数筹措了 ${gainCash} ${cur} 私人资金。`, 'decision');
        app.saveState({ immediate: true });
        app.refreshHeader();
        showToast(`已兑换：-${amountPP} PP → +${gainCash} ${cur}`, 'success');
        renderPage11Acquisitions(container, app);
    });

    // AI generate market
    container.querySelector('#hoi4m-acq-ai-gen')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 梳理中...';
        try {
            const added = await generateAcquisitionsFromAI(app);
            showToast(`AI 生成了 ${added.length} 家目标组织！`, 'success');
            renderPage11Acquisitions(container, app);
        } catch (err) {
            showToast(`生成失败：${err.message}`, 'error', 5000);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-acq-add-owned')?.addEventListener('click', () => {
        acq.owned.unshift({
            id: uid('orgo'),
            name: '新控股机构',
            type: activeOrgType === 'all' ? 'investment' : activeOrgType,
            country: state.overview?.countryName || '',
            origin: 'domestic',
            ownership: 'private',
            controlPct: 100,
            dailyControlGain: 0.6,
            monthlyCashIncome: 0,
            leaderName: '',
            buff: '',
            notes: '',
        });
        app.saveState({ immediate: true });
        renderPage11Acquisitions(container, app);
    });

    container.querySelector('#hoi4m-acq-add-custom')?.addEventListener('click', () => {
        acq.market.unshift({
            id: uid('orgm'),
            name: '新目标组织',
            type: activeOrgType === 'all' ? 'investment' : activeOrgType,
            country: state.overview?.countryName || '',
            origin: 'domestic',
            ppCost: 60,
            cashCost: 80,
            monthlyCashIncome: 15,
            leaderName: '',
            buff: '',
            desc: '',
        });
        app.saveState();
        renderPage11Acquisitions(container, app);
    });

    container.querySelectorAll('[data-org-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
            activeOrgType = btn.dataset.orgFilter;
            renderPage11Acquisitions(container, app);
        });
    });

    // Purchase handlers
    const buyOrg = (idx, mode) => {
        const m = acq.market[idx];
        if (!m) return;
        const oMeta = ORG_ORIGINS.find((o) => o.key === m.origin) || ORG_ORIGINS[0];
        if (!oMeta.acquirable) {
            showToast(`无法收购${oMeta.label}！`, 'error');
            return;
        }
        const tMeta = ORGANIZATION_TYPES.find((t) => t.key === m.type);
        if (tMeta?.requiresAnomaly && !acq.anomalyEnabled) {
            showToast('请先开启“异常/灵能现象”开关', 'warning');
            return;
        }
        if (mode === 'state') {
            const cost = Math.max(0, toNumber(m.ppCost, 60));
            if (toNumber(state.overview.politicalPower, 0) < cost) {
                showToast(`政治点数不足（需要 ${cost} PP）`, 'warning');
                return;
            }
            state.overview.politicalPower = Number((toNumber(state.overview.politicalPower, 0) - cost).toFixed(1));
        } else {
            const cost = Math.max(0, toNumber(m.cashCost, 80));
            if (toNumber(acq.cash, 0) < cost) {
                showToast(`私人资金不足（需要 ${cost} ${cur}）`, 'warning');
                return;
            }
            acq.cash = Number((toNumber(acq.cash, 0) - cost).toFixed(2));
        }
        acq.market.splice(idx, 1);
        acq.owned.unshift({
            id: uid('orgo'),
            name: m.name,
            type: m.type,
            country: m.country || '',
            origin: m.origin,
            ownership: mode,
            controlPct: mode === 'state' ? 100 : 35,
            dailyControlGain: 0.6,
            monthlyCashIncome: m.monthlyCashIncome ?? Number((toNumber(m.dailyCashIncome, 0) * 30).toFixed(1)),
            leaderName: m.leaderName || '',
            buff: m.buff || '',
            notes: m.desc || '',
        });
        addHistoryLog(
            state,
            mode === 'state'
                ? `使用政治点数收购【${m.name}】，归国家管辖（间接听命）。`
                : `使用私人资金收购【${m.name}】，归玩家本人掌控（初始控制力 35%，随时间提升）。`,
            'decision',
        );
        app.saveState({ immediate: true });
        app.refreshHeader();
        showToast(mode === 'state' ? `已国有化收购【${m.name}】` : `已私人收购【${m.name}】（初始控制力 35%）`, 'success');
        renderPage11Acquisitions(container, app);
    };

    container.querySelectorAll('[data-buy-state]').forEach((b) => b.addEventListener('click', () => buyOrg(Number(b.dataset.buyState), 'state')));
    container.querySelectorAll('[data-buy-priv]').forEach((b) => b.addEventListener('click', () => buyOrg(Number(b.dataset.buyPriv), 'private')));

    const bindArr = (attr, arr, rerenderOnKeys = []) => {
        container.querySelectorAll(`[${attr}]`).forEach((el) => {
            el.addEventListener('change', () => {
                const item = arr[Number(el.getAttribute(attr))];
                if (!item) return;
                item[el.dataset.k] = el.dataset.num ? toNumber(el.value, 0) : el.value;
                if (el.dataset.k === 'controlPct') item.controlPct = clamp(toNumber(el.value, 0), 0, 100);
                app.saveState();
                if (rerenderOnKeys.includes(el.dataset.k)) renderPage11Acquisitions(container, app);
            });
        });
    };
    bindArr('data-owned', acq.owned, ['controlPct', 'ownership', 'type']);
    bindArr('data-mkt', acq.market, ['origin', 'type']);

    container.querySelectorAll('[data-del-owned]').forEach((b) => b.addEventListener('click', () => { acq.owned.splice(Number(b.dataset.delOwned), 1); app.saveState(); renderPage11Acquisitions(container, app); }));
    container.querySelectorAll('[data-del-mkt]').forEach((b) => b.addEventListener('click', () => { acq.market.splice(Number(b.dataset.delMkt), 1); app.saveState(); renderPage11Acquisitions(container, app); }));
}
