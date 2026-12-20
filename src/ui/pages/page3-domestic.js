/**
 * Page 3: Domestic Status (All 10 editable modules)
 * 1. Overview  2. Economy & Industry  3. Military & Nukes  4. Research  5. Espionage
 * 6. Active Focus  7. Diplomacy  8. Domestic Issues  9. Cabinet (6)  10. MIO Talent Trees
 */

import { generateCabinetPoolFromAI, generateMiosFromAI } from '../../actions.js';
import {
    CABINET_ROLES,
    CONSCRIPTION_LAWS,
    ECONOMY_MOBILIZATION_LAWS,
    ECONOMY_STATES,
    EQUIPMENT_LEVELS,
    ESPIONAGE_OPERATION_TYPES,
    INDUSTRIAL_LEVELS,
    TRADE_LAWS,
    TRAINING_LEVELS,
} from '../../constants.js';
import {
    estimateEspionageSuccessPct,
    getAgencyTier,
    getCurrentFocusNode,
    getFactoryUsage,
    getSpecialFacilityBonuses,
    getTotalResearchSpeedBonus,
    syncDefconWithTension,
} from '../../engine.js';
import { addHistoryLog } from '../../state.js';
import { clamp, escapeHtml, showToast, toNumber, uid } from '../../utils/dom.js';

let activePoolRole = 'all';

export function renderPage3Domestic(container, app) {
    const state = app.state;
    if (!Array.isArray(state.cabinetPool)) state.cabinetPool = [];
    if (!state.laws) state.laws = { conscription: 'volunteer', economyMob: 'civilian', trade: 'export' };
    if (!Array.isArray(state.diplomacy.organizations)) state.diplomacy.organizations = [];
    if (!Array.isArray(state.diplomacy.sanctions)) state.diplomacy.sanctions = [];
    if (!Array.isArray(state.diplomacy.treaties)) state.diplomacy.treaties = [];
    const curEconLaw = ECONOMY_MOBILIZATION_LAWS.find((x) => x.key === state.laws.economyMob) || ECONOMY_MOBILIZATION_LAWS[0];
    const curConsLaw = CONSCRIPTION_LAWS.find((x) => x.key === state.laws.conscription) || CONSCRIPTION_LAWS[0];
    const curTradeLaw = TRADE_LAWS.find((x) => x.key === state.laws.trade) || TRADE_LAWS[1];
    const ov = state.overview;
    const ec = state.economy;
    const usage = getFactoryUsage(state);
    const activeFocus = getCurrentFocusNode(state);
    const resBonus = getTotalResearchSpeedBonus(state);
    const nukesLocked = state.unlocks?.nukes && !state.unlocks.nukes.unlocked && !state.unlocks.nukes.forceUnlocked;
    const mioLocked = state.unlocks?.mio && !state.unlocks.mio.unlocked && !state.unlocks.mio.forceUnlocked;

    const curAgencyTier = getAgencyTier(state.espionage?.agencyLevel || 1);
    const isMaxAgency = curAgencyTier.level >= 5;
    const nextAgencyTier = isMaxAgency ? null : getAgencyTier(curAgencyTier.level + 1);
    const upEsp = state.espionage.upgradeProgress || {};
    const upPct = upEsp.active ? Math.min(100, Math.round((toNumber(upEsp.progressDays) / Math.max(1, toNumber(upEsp.totalDays, 60))) * 100)) : 0;
    const unlockedOpLabels = ESPIONAGE_OPERATION_TYPES.filter((t) => t.minLevel <= curAgencyTier.level).map((t) => t.key).join('、');

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-landmark"></i> 国内现状总览</h2>
                <p class="hoi4m-muted">所有字段均可直接修改并即时保存；修改完成后可点击右上角“同步世界书”。</p>
            </div>
            <div class="hoi4m-inline-group">
                <button type="button" class="hoi4m-btn hoi4m-btn-secondary" id="hoi4m-p3-go-focus">查看国策树</button>
            </div>
        </div>

        <!-- 1. 国家总览 -->
        <section class="hoi4m-card">
            <h3><i class="fa-solid fa-crown"></i> 1. 国家总览</h3>
            <div class="hoi4m-grid-4">
                <div class="hoi4m-field"><label>国家名称</label><input class="hoi4m-input" data-bind="overview.countryName" value="${escapeHtml(ov.countryName)}" /></div>
                <div class="hoi4m-field"><label>当前剧本时间</label><input class="hoi4m-input" data-bind="overview.date" value="${escapeHtml(ov.date)}" /></div>
                <div class="hoi4m-field"><label>最高领导人</label><input class="hoi4m-input" data-bind="overview.leader" value="${escapeHtml(ov.leader)}" /></div>
                <div class="hoi4m-field"><label>政体</label><input class="hoi4m-input" data-bind="overview.government" value="${escapeHtml(ov.government)}" /></div>
                <div class="hoi4m-field"><label>执政派系</label><input class="hoi4m-input" data-bind="overview.rulingParty" value="${escapeHtml(ov.rulingParty)}" /></div>
                <div class="hoi4m-field"><label>意识形态</label><input class="hoi4m-input" data-bind="overview.ideology" value="${escapeHtml(ov.ideology)}" /></div>
                <div class="hoi4m-field"><label>稳定度 (%)</label><input type="number" min="0" max="100" class="hoi4m-input" data-bind="overview.stability" data-num="1" value="${escapeHtml(ov.stability)}" /></div>
                <div class="hoi4m-field"><label>战争支持度 (%)</label><input type="number" min="0" max="100" class="hoi4m-input" data-bind="overview.warSupport" data-num="1" value="${escapeHtml(ov.warSupport)}" /></div>
                <div class="hoi4m-field"><label>可用政治点数 (PP)</label><input type="number" step="0.5" class="hoi4m-input" data-bind="overview.politicalPower" data-num="1" value="${escapeHtml(ov.politicalPower)}" /></div>
            </div>
            <div class="hoi4m-sub-section">
                <div class="hoi4m-card-head">
                    <strong>核心国家精神</strong>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-add-spirit">+ 添加精神</button>
                </div>
                <div class="hoi4m-list">
                    ${(ov.nationalSpirits || []).map((sp, i) => `
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-w-sm" data-arr="spirits" data-idx="${i}" data-k="name" value="${escapeHtml(sp.name)}" placeholder="名称" />
                            <input class="hoi4m-input hoi4m-flex-1" data-arr="spirits" data-idx="${i}" data-k="effect" value="${escapeHtml(sp.effect)}" placeholder="效果描述" />
                            <select class="hoi4m-select hoi4m-w-xs" data-arr="spirits" data-idx="${i}" data-k="type">
                                <option value="pos" ${sp.type === 'pos' ? 'selected' : ''}>正面</option>
                                <option value="mixed" ${sp.type === 'mixed' ? 'selected' : ''}>复合</option>
                                <option value="neg" ${sp.type === 'neg' ? 'selected' : ''}>负面</option>
                            </select>
                            <button type="button" class="hoi4m-icon-btn" data-del="spirits" data-idx="${i}">✕</button>
                        </div>
                    `).join('') || '<p class="hoi4m-muted">暂无国家精神</p>'}
                </div>
            </div>

            <div class="hoi4m-sub-section">
                <div class="hoi4m-card-head">
                    <strong><i class="fa-solid fa-gavel"></i> 现行国家法令（征兵 / 经济动员 / 贸易）</strong>
                    ${curEconLaw.convertRatio > 0 ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-warning" id="hoi4m-law-convert-civ">执行法令：转 ${Math.max(1, Math.round(toNumber(ec.civilianFactories, 0) * curEconLaw.convertRatio))} 座民工为军工</button>` : ''}
                </div>
                <div class="hoi4m-grid-3">
                    <div class="hoi4m-field">
                        <label>征兵法案</label>
                        <select class="hoi4m-select" data-bind="laws.conscription">
                            ${CONSCRIPTION_LAWS.map((l) => `<option value="${l.key}" ${state.laws.conscription === l.key ? 'selected' : ''}>${l.label}</option>`).join('')}
                        </select>
                        <small class="hoi4m-muted">${escapeHtml(curConsLaw.desc)}</small>
                    </div>
                    <div class="hoi4m-field">
                        <label>经济动员法案</label>
                        <select class="hoi4m-select" data-bind="laws.economyMob">
                            ${ECONOMY_MOBILIZATION_LAWS.map((l) => `<option value="${l.key}" ${state.laws.economyMob === l.key ? 'selected' : ''}>${l.label}${l.convertRatio > 0 ? `（可转化 ${Math.round(l.convertRatio * 100)}%）` : ''}</option>`).join('')}
                        </select>
                        <small class="hoi4m-muted">${escapeHtml(curEconLaw.desc)}</small>
                    </div>
                    <div class="hoi4m-field">
                        <label>贸易法案</label>
                        <select class="hoi4m-select" data-bind="laws.trade">
                            ${TRADE_LAWS.map((l) => `<option value="${l.key}" ${state.laws.trade === l.key ? 'selected' : ''}>${l.label}</option>`).join('')}
                        </select>
                        <small class="hoi4m-muted">${escapeHtml(curTradeLaw.desc)}</small>
                    </div>
                </div>
            </div>
        </section>

        <!-- 2. 经济与工业 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-industry"></i> 2. 经济与工业</h3>
                <span class="hoi4m-muted">民工空闲 <strong class="${usage.freeCiv < 0 ? 'hoi4m-text-danger' : ''}">${usage.freeCiv}</strong> / ${usage.totalCiv} ｜ 军工空闲 <strong class="${usage.freeMil < 0 ? 'hoi4m-text-danger' : ''}">${usage.freeMil}</strong> / ${usage.totalMil}</span>
            </div>
            <div class="hoi4m-grid-4">
                <div class="hoi4m-field"><label>国家 GDP</label><input class="hoi4m-input" data-bind="economy.gdp" value="${escapeHtml(ec.gdp)}" placeholder="如 19.5 万亿美元" /></div>
                <div class="hoi4m-field"><label>可用民用工厂数</label><input type="number" min="0" class="hoi4m-input" data-bind="economy.civilianFactories" data-num="1" value="${escapeHtml(ec.civilianFactories)}" /></div>
                <div class="hoi4m-field"><label>可用军用工厂数</label><input type="number" min="0" class="hoi4m-input" data-bind="economy.militaryFactories" data-num="1" value="${escapeHtml(ec.militaryFactories)}" /></div>
                <div class="hoi4m-field"><label>GDP 增速</label><input class="hoi4m-input" data-bind="economy.growthRate" value="${escapeHtml(ec.growthRate)}" placeholder="如 +4.8%" /></div>
                <div class="hoi4m-field">
                    <label>工业水平（5 档）</label>
                    <select class="hoi4m-select" data-bind="economy.industrialLevel">
                        ${renderSelectOptions(INDUSTRIAL_LEVELS, ec.industrialLevel)}
                    </select>
                </div>
                <div class="hoi4m-field">
                    <label>经济状态（5 档）</label>
                    <select class="hoi4m-select" data-bind="economy.economyState">
                        ${renderSelectOptions(ECONOMY_STATES, ec.economyState)}
                    </select>
                </div>
                <div class="hoi4m-field hoi4m-span-2"><label>债务 / 补充说明</label><input class="hoi4m-input" data-bind="economy.debtRatio" value="${escapeHtml(ec.debtRatio)}" /></div>
            </div>
        </section>

        <!-- 3. 军事力量 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-shield-halved"></i> 3. 军事力量</h3>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-add-branch">+ 添加军种/战区</button>
            </div>
            <div class="hoi4m-list">
                ${(state.military.branches || []).map((b, i) => `
                    <div class="hoi4m-subcard">
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-w-md" data-arr="branches" data-idx="${i}" data-k="name" value="${escapeHtml(b.name)}" placeholder="军种/集团军群名称" />
                            <input class="hoi4m-input hoi4m-w-sm" data-arr="branches" data-idx="${i}" data-k="personnel" value="${escapeHtml(b.personnel)}" placeholder="人员规模" />
                            <select class="hoi4m-select hoi4m-w-sm" data-arr="branches" data-idx="${i}" data-k="training">
                                ${TRAINING_LEVELS.map((lv) => `<option value="${escapeHtml(lv)}" ${b.training === lv ? 'selected' : ''}>${escapeHtml(lv)}</option>`).join('')}
                            </select>
                            <select class="hoi4m-select hoi4m-flex-1" data-arr="branches" data-idx="${i}" data-k="equipmentLevel" title="装备时代水平">
                                ${renderSelectOptions([...EQUIPMENT_LEVELS, '无'], b.equipmentLevel)}
                            </select>
                            <button type="button" class="hoi4m-icon-btn" data-del="branches" data-idx="${i}">✕</button>
                        </div>
                        <textarea class="hoi4m-textarea" rows="2" data-arr="branches" data-idx="${i}" data-k="composition" placeholder="武器配置、舰队/战区组成说明">${escapeHtml(b.composition)}</textarea>
                    </div>
                `).join('')}
            </div>

            <div class="hoi4m-sub-section">
                <div class="hoi4m-card-head">
                    <strong>高级军备</strong>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-add-adv">+ 添加高级军备</button>
                </div>
                <div class="hoi4m-list">
                    ${(state.military.advancedWeapons || []).map((w, i) => `
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-w-md" data-arr="adv" data-idx="${i}" data-k="name" value="${escapeHtml(w.name)}" placeholder="例如 东风-17D / 铁穹系统" />
                            <input class="hoi4m-input hoi4m-flex-1" data-arr="adv" data-idx="${i}" data-k="desc" value="${escapeHtml(w.desc)}" placeholder="战略作用说明" />
                            <button type="button" class="hoi4m-icon-btn" data-del="adv" data-idx="${i}">✕</button>
                        </div>
                    `).join('') || '<p class="hoi4m-muted">无</p>'}
                </div>
            </div>

            <div class="hoi4m-sub-section">
                <div class="hoi4m-card-head">
                    <strong>核武储备 ${nukesLocked ? `<span class="hoi4m-badge hoi4m-badge-lock">未解锁</span>` : ''}</strong>
                    ${nukesLocked ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-warning" id="hoi4m-unlock-nukes">强制解锁核武栏</button>` : ''}
                </div>
                ${nukesLocked ? `<p class="hoi4m-muted">${escapeHtml(state.unlocks.nukes.reason || '当前国家/剧本无核工业基础，可点击右上强制解锁。')}</p>` : `
                <div class="hoi4m-grid-4">
                    <div class="hoi4m-field">
                        <label>核武状态</label>
                        <select class="hoi4m-select" data-bind="military.nukes.status">
                            <option value="已部署" ${state.military.nukes.status === '已部署' ? 'selected' : ''}>已部署</option>
                            <option value="待部署" ${state.military.nukes.status === '待部署' ? 'selected' : ''}>待部署</option>
                            <option value="无核国家（0）" ${state.military.nukes.status === '无核国家（0）' ? 'selected' : ''}>无核国家（0）</option>
                        </select>
                    </div>
                    <div class="hoi4m-field"><label>核弹头数量</label><input type="number" min="0" class="hoi4m-input" data-bind="military.nukes.warheads" data-num="1" value="${escapeHtml(state.military.nukes.warheads)}" /></div>
                    <div class="hoi4m-field">
                        <label>国际制裁状态</label>
                        <label class="hoi4m-switch"><input type="checkbox" data-bind="military.nukes.sanctioned" data-bool="1" ${state.military.nukes.sanctioned ? 'checked' : ''} /><span>${state.military.nukes.sanctioned ? '正在遭受严厉制裁' : '正常'}</span></label>
                    </div>
                    <div class="hoi4m-field"><label>制裁备注</label><input class="hoi4m-input" data-bind="military.nukes.sanctionNote" value="${escapeHtml(state.military.nukes.sanctionNote)}" /></div>
                </div>`}
            </div>
        </section>

        <!-- 4. 科研项目（与页面 5 科技树联动） -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-flask"></i> 4. 科研项目（总速度加成 +${resBonus}%${getSpecialFacilityBonuses(state).extraResearchSlots > 0 ? ` · 实验设施 +${getSpecialFacilityBonuses(state).extraResearchSlots} 槽` : ''}）</h3>
                <div class="hoi4m-inline-group">
                    <label class="hoi4m-inline-label">基础科研槽 <input type="number" min="1" max="12" class="hoi4m-input hoi4m-w-xs" data-bind="research.totalSlots" data-num="1" value="${escapeHtml(state.research.totalSlots)}" /></label>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" id="hoi4m-p3-go-tech"><i class="fa-solid fa-microchip"></i> 前往科技树选择研发</button>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-add-research">+ 临时研究</button>
                </div>
            </div>
            <div class="hoi4m-list">
                ${(state.techTree?.nodes || []).filter((n) => n.status === 'active').map((n) => {
                    const pct = Math.min(100, Math.round((toNumber(n.progressDays) / Math.max(1, toNumber(n.days, 80))) * 100));
                    return `
                    <div class="hoi4m-subcard" style="border-color:rgba(212,166,58,0.6);">
                        <div class="hoi4m-row-item">
                            <span class="hoi4m-badge hoi4m-badge-accent">科技树 · 第${n.tier}代</span>
                            <strong>${escapeHtml(n.title)}</strong>
                            <span class="hoi4m-muted">${Math.round(n.progressDays || 0)} / ${n.days} 天（${pct}%）</span>
                            <span class="hoi4m-muted" style="margin-left:auto;">${escapeHtml(n.effect || '')}</span>
                        </div>
                        <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${pct}%"></div></div>
                    </div>`;
                }).join('')}
                ${(state.research.active || []).map((r, i) => {
                    const pct = Math.min(100, Math.round((toNumber(r.progressDays) / Math.max(1, toNumber(r.totalDays, 120))) * 100));
                    return `
                    <div class="hoi4m-subcard">
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-w-md" data-arr="res" data-idx="${i}" data-k="name" value="${escapeHtml(r.name)}" placeholder="科技名称" />
                            <input class="hoi4m-input hoi4m-w-xs" data-arr="res" data-idx="${i}" data-k="category" value="${escapeHtml(r.category)}" placeholder="分类" />
                            <input type="number" class="hoi4m-input hoi4m-w-xs" data-arr="res" data-idx="${i}" data-k="progressDays" data-num="1" value="${escapeHtml(Math.round(r.progressDays || 0))}" title="已推进天数" />
                            <span class="hoi4m-muted">/</span>
                            <input type="number" class="hoi4m-input hoi4m-w-xs" data-arr="res" data-idx="${i}" data-k="totalDays" data-num="1" value="${escapeHtml(r.totalDays)}" title="总天数" />
                            <select class="hoi4m-select hoi4m-w-sm" data-arr="res" data-idx="${i}" data-k="mioId">
                                <option value="">不绑定巨头</option>
                                ${(state.mios || []).map((m) => `<option value="${escapeHtml(m.id)}" ${r.mioId === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`).join('')}
                            </select>
                            <button type="button" class="hoi4m-icon-btn" data-del="res" data-idx="${i}">✕</button>
                        </div>
                        <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${pct}%"></div></div>
                    </div>`;
                }).join('')}
                ${(!(state.techTree?.nodes || []).some((n) => n.status === 'active') && !(state.research.active || []).length)
                    ? '<p class="hoi4m-muted">当前无正在研究的科技，点击右上“前往科技树选择研发”会自动联动显示在此。</p>'
                    : ''}
            </div>
            <details class="hoi4m-details">
                <summary>已研究的科技（科技树 ${(state.techTree?.nodes || []).filter((n) => n.status === 'completed').length} + 存档记录 ${(state.research.completed || []).length}）</summary>
                <div class="hoi4m-list" style="margin-top:8px;">
                    ${(state.techTree?.nodes || []).filter((n) => n.status === 'completed').map((n) => `
                        <div class="hoi4m-row-item">
                            <span class="hoi4m-badge hoi4m-badge-ok">科技树 · 第${n.tier}代</span>
                            <strong>${escapeHtml(n.title)}</strong>
                            <span class="hoi4m-muted">${escapeHtml(n.effect || '')}</span>
                        </div>
                    `).join('')}
                    ${(state.research.completed || []).map((t, i) => `
                        <div class="hoi4m-row-item">
                            <strong>${escapeHtml(t.name)}</strong>
                            <span class="hoi4m-muted">${escapeHtml(t.completedDate || '')} · ${escapeHtml(t.effect || '')}</span>
                            <button type="button" class="hoi4m-icon-btn" data-del="doneTech" data-idx="${i}">✕</button>
                        </div>
                    `).join('')}
                </div>
            </details>
        </section>

        <!-- 5. 间谍项目 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-user-secret"></i> 5. 间谍与情报机构 <span class="hoi4m-badge hoi4m-badge-accent">Lv.${curAgencyTier.level} · ${curAgencyTier.title}</span></h3>
                <div class="hoi4m-inline-group">
                    ${upEsp.active ? `
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-warning" id="hoi4m-intel-cancel">
                            <i class="fa-solid fa-rotate-left"></i> 取消升级（释放 ${upEsp.civFactories || 10} 民工）
                        </button>
                    ` : isMaxAgency ? `
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-ok" disabled>已达最高等级 Lv.5</button>
                    ` : `
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" id="hoi4m-intel-upgrade">
                            升级至 Lv.${nextAgencyTier.level}（10 民工 / 60 天 / +1 间谍）
                        </button>
                    `}
                </div>
            </div>
            <div class="hoi4m-subcard" style="margin-bottom:10px;">
                <div class="hoi4m-flex-between" style="align-items:center;">
                    <span>基础成功率：<strong>${curAgencyTier.baseSuccessPct}%</strong> ｜ 已解锁任务：<strong>${escapeHtml(unlockedOpLabels)}</strong></span>
                    <small class="hoi4m-muted">等级差修正：每高/低 1 级 ±12% 成功率（1 级小国难抗衡 5 级大国）</small>
                </div>
                <small class="hoi4m-muted">${escapeHtml(curAgencyTier.desc)}${nextAgencyTier ? `｜下一级 Lv.${nextAgencyTier.level}「${nextAgencyTier.title}」基础成功率 ${nextAgencyTier.baseSuccessPct}%` : ''}</small>
                ${upEsp.active ? `
                    <div style="margin-top:4px;">
                        <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${upPct}%"></div></div>
                        <small class="hoi4m-muted">升级进度：${Math.round(upEsp.progressDays || 0)} / ${upEsp.totalDays || 60} 天（${upPct}%）→ 目标 Lv.${upEsp.targetLevel}</small>
                    </div>
                ` : ''}
            </div>
            <div class="hoi4m-grid-4">
                <div class="hoi4m-field"><label>情报机构名称</label><input class="hoi4m-input" data-bind="espionage.agencyName" value="${escapeHtml(state.espionage.agencyName)}" placeholder="如 CIA / 摩萨德 / 国安部" /></div>
                <div class="hoi4m-field"><label>机构等级（1–5 级）</label><input type="number" min="1" max="5" class="hoi4m-input" data-bind="espionage.agencyLevel" data-num="1" value="${escapeHtml(curAgencyTier.level)}" /></div>
                <div class="hoi4m-field"><label>可用间谍数量</label><input type="number" min="0" class="hoi4m-input" data-bind="espionage.availableSpies" data-num="1" value="${escapeHtml(state.espionage.availableSpies)}" /></div>
                <div class="hoi4m-field"><label>工作重心</label><input class="hoi4m-input" data-bind="espionage.focus" value="${escapeHtml(state.espionage.focus)}" /></div>
                <div class="hoi4m-field hoi4m-span-4"><label>敌国对本国的渗透/行动</label><input class="hoi4m-input" data-bind="espionage.enemyActions" value="${escapeHtml(state.espionage.enemyActions)}" /></div>
            </div>
            <div class="hoi4m-sub-section">
                <div class="hoi4m-card-head">
                    <strong>外派间谍行动（按机构等级解锁任务与预估成功率）</strong>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-add-op">+ 派遣行动</button>
                </div>
                <div class="hoi4m-list">
                    ${(state.espionage.operations || []).map((o, i) => {
                        const tgtLv = clamp(Math.round(toNumber(o.targetLevel, 3)), 1, 5);
                        const estPct = estimateEspionageSuccessPct(curAgencyTier.level, tgtLv);
                        const knownKeys = ESPIONAGE_OPERATION_TYPES.map((t) => t.key);
                        return `
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-w-sm" data-arr="ops" data-idx="${i}" data-k="target" value="${escapeHtml(o.target)}" placeholder="目标国家/本国" />
                            <select class="hoi4m-select hoi4m-w-xs" data-arr="ops" data-idx="${i}" data-k="targetLevel" data-num="1" title="目标国情报机构等级">
                                ${[1, 2, 3, 4, 5].map((lv) => `<option value="${lv}" ${tgtLv === lv ? 'selected' : ''}>敌Lv.${lv}</option>`).join('')}
                            </select>
                            <select class="hoi4m-select hoi4m-w-md" data-arr="ops" data-idx="${i}" data-k="type">
                                ${!knownKeys.includes(o.type) && o.type ? `<option value="${escapeHtml(o.type)}" selected>${escapeHtml(o.type)}</option>` : ''}
                                ${ESPIONAGE_OPERATION_TYPES.map((t) => {
                                    const locked = t.minLevel > curAgencyTier.level;
                                    return `<option value="${t.key}" ${o.type === t.key ? 'selected' : ''} ${locked && o.type !== t.key ? 'disabled' : ''}>${t.label}${locked ? ` [需Lv.${t.minLevel}]` : ''}</option>`;
                                }).join('')}
                            </select>
                            <span class="hoi4m-badge ${estPct >= 70 ? 'hoi4m-badge-ok' : estPct >= 45 ? 'hoi4m-badge-accent' : 'hoi4m-badge-danger'}" title="根据我方 Lv.${curAgencyTier.level} vs 敌方 Lv.${tgtLv} 计算">成功率 ${estPct}%</span>
                            <input class="hoi4m-input hoi4m-flex-1" data-arr="ops" data-idx="${i}" data-k="note" value="${escapeHtml(o.note)}" placeholder="进度或说明" />
                            <span class="hoi4m-badge ${o.status === 'completed' ? 'hoi4m-badge-ok' : ''}">${o.status === 'completed' ? '已完成' : `${Math.round(o.progressDays || 0)}/${o.totalDays || 60}天`}</span>
                            <button type="button" class="hoi4m-icon-btn" data-del="ops" data-idx="${i}">✕</button>
                        </div>`;
                    }).join('') || '<p class="hoi4m-muted">暂无进行中的间谍行动</p>'}
                </div>
            </div>
        </section>

        <!-- 6. 正在进行中的国策 + 7. 外交 + 8. 问题 -->
        <div class="hoi4m-grid-2">
            <section class="hoi4m-card">
                <h3><i class="fa-solid fa-compass"></i> 6. 正在进行中的国策</h3>
                ${activeFocus ? `
                    <p><strong>${escapeHtml(activeFocus.title)}</strong></p>
                    <p class="hoi4m-muted">${escapeHtml(activeFocus.effect || activeFocus.desc || '')}</p>
                    <p>剩余 <strong>${Math.max(0, Math.round(activeFocus.days - (activeFocus.progressDays || 0)))}</strong> / ${activeFocus.days} 天</p>
                    <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${Math.min(100, Math.round(((activeFocus.progressDays || 0) / Math.max(1, activeFocus.days)) * 100))}%"></div></div>
                ` : '<p class="hoi4m-muted">当前未推进任何国策，请前往“国策树”页面点选或生成。</p>'}
            </section>

            <section class="hoi4m-card">
                <div class="hoi4m-card-head">
                    <h3><i class="fa-solid fa-handshake"></i> 7. 外交状态、国际组织与条约</h3>
                    <label class="hoi4m-inline-label">全球紧张度 <strong>${clamp(state.diplomacy.worldTension ?? 25, 0, 100)}%</strong>
                        <input type="range" min="0" max="100" data-bind="diplomacy.worldTension" data-num="1" value="${escapeHtml(state.diplomacy.worldTension ?? 25)}" style="width:110px;" />
                    </label>
                </div>
                ${renderDipGroup('当前盟友', 'allies', state.diplomacy.allies)}
                ${renderDipGroup('竞争对手', 'rivals', state.diplomacy.rivals)}
                ${renderDipGroup('交战国', 'atWar', state.diplomacy.atWar)}

                <div class="hoi4m-sub-section" style="margin-top:8px;">
                    <div class="hoi4m-card-head">
                        <strong>国际组织成员资格</strong>
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-add-org">+ 添加组织</button>
                    </div>
                    <div class="hoi4m-list">
                        ${state.diplomacy.organizations.map((o, i) => `
                            <div class="hoi4m-row-item">
                                <input class="hoi4m-input hoi4m-w-sm" data-arr="orgs" data-idx="${i}" data-k="name" value="${escapeHtml(o.name)}" placeholder="如 联合国/北约/金砖" />
                                <input class="hoi4m-input hoi4m-w-xs" data-arr="orgs" data-idx="${i}" data-k="role" value="${escapeHtml(o.role || '')}" placeholder="身份/席位" />
                                <input class="hoi4m-input hoi4m-flex-1" data-arr="orgs" data-idx="${i}" data-k="note" value="${escapeHtml(o.note || '')}" placeholder="备注" />
                                <button type="button" class="hoi4m-icon-btn" data-del="orgs" data-idx="${i}">✕</button>
                            </div>
                        `).join('') || '<span class="hoi4m-muted">无</span>'}
                    </div>
                </div>

                <div class="hoi4m-sub-section" style="margin-top:8px;">
                    <div class="hoi4m-card-head">
                        <strong>制裁与禁运清单</strong>
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-add-sanc">+ 添加制裁</button>
                    </div>
                    <div class="hoi4m-list">
                        ${state.diplomacy.sanctions.map((sc, i) => `
                            <div class="hoi4m-row-item">
                                <select class="hoi4m-select hoi4m-w-xs" data-arr="sanctions" data-idx="${i}" data-k="direction">
                                    <option value="imposed" ${sc.direction === 'imposed' ? 'selected' : ''}>本国发起</option>
                                    <option value="received" ${sc.direction === 'received' ? 'selected' : ''}>本国遭受</option>
                                </select>
                                <input class="hoi4m-input hoi4m-w-sm" data-arr="sanctions" data-idx="${i}" data-k="target" value="${escapeHtml(sc.target)}" placeholder="对象国家" />
                                <input class="hoi4m-input hoi4m-flex-1" data-arr="sanctions" data-idx="${i}" data-k="content" value="${escapeHtml(sc.content || '')}" placeholder="制裁内容（芯片/能源/金融）" />
                                <button type="button" class="hoi4m-icon-btn" data-del="sanctions" data-idx="${i}">✕</button>
                            </div>
                        `).join('') || '<span class="hoi4m-muted">无</span>'}
                    </div>
                </div>

                <div class="hoi4m-sub-section" style="margin-top:8px;">
                    <div class="hoi4m-card-head">
                        <strong>外交条约 / 军火贸易 / 租借法案</strong>
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-add-treaty">+ 添加条约</button>
                    </div>
                    <div class="hoi4m-list">
                        ${state.diplomacy.treaties.map((tr, i) => `
                            <div class="hoi4m-row-item">
                                <input class="hoi4m-input hoi4m-w-sm" data-arr="treaties" data-idx="${i}" data-k="name" value="${escapeHtml(tr.name)}" placeholder="条约名" />
                                <input class="hoi4m-input hoi4m-w-sm" data-arr="treaties" data-idx="${i}" data-k="partners" value="${escapeHtml(tr.partners || '')}" placeholder="缔约国" />
                                <input class="hoi4m-input hoi4m-flex-1" data-arr="treaties" data-idx="${i}" data-k="note" value="${escapeHtml(tr.note || '')}" placeholder="条款说明" />
                                <button type="button" class="hoi4m-icon-btn" data-del="treaties" data-idx="${i}">✕</button>
                            </div>
                        `).join('') || '<span class="hoi4m-muted">无</span>'}
                    </div>
                </div>
            </section>
        </div>

        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-triangle-exclamation"></i> 8. 国内面临的问题</h3>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-add-issue">+ 添加问题</button>
            </div>
            <div class="hoi4m-list">
                ${(state.issues || []).map((iss, i) => `
                    <div class="hoi4m-row-item">
                        <input class="hoi4m-input hoi4m-w-md" data-arr="issues" data-idx="${i}" data-k="title" value="${escapeHtml(iss.title)}" placeholder="问题标题" />
                        <input class="hoi4m-input hoi4m-flex-1" data-arr="issues" data-idx="${i}" data-k="desc" value="${escapeHtml(iss.desc)}" placeholder="成因与影响" />
                        <select class="hoi4m-select hoi4m-w-xs" data-arr="issues" data-idx="${i}" data-k="severity">
                            <option value="low" ${iss.severity === 'low' ? 'selected' : ''}>轻度</option>
                            <option value="medium" ${iss.severity === 'medium' ? 'selected' : ''}>中度</option>
                            <option value="high" ${iss.severity === 'high' ? 'selected' : ''}>严重</option>
                        </select>
                        <button type="button" class="hoi4m-icon-btn" data-del="issues" data-idx="${i}">✕</button>
                    </div>
                `).join('') || '<p class="hoi4m-muted">当前社会安定，无突出国内问题</p>'}
            </div>
        </section>

        <!-- 9. 当前内阁成员与三军总司令（共 9 名） -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-users"></i> 9. 当前内阁成员与三军总司令（共 9 名）</h3>
                <div class="hoi4m-inline-group">
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-cab-ai-pool">
                        <i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成其他党派备选人才
                    </button>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-cab-add-pool">+ 手动添加备选</button>
                </div>
            </div>
            <div class="hoi4m-grid-3">
                ${(state.cabinet || []).map((c, i) => {
                    const roleMeta = CABINET_ROLES.find((r) => r.key === c.roleKey) || {};
                    return `
                    <div class="hoi4m-subcard" style="${roleMeta.isCommander ? 'border-color:rgba(212,166,58,0.45);' : ''}">
                        <div class="hoi4m-flex-between" style="align-items:center;">
                            <strong class="hoi4m-role-title">${escapeHtml(c.roleTitle)}</strong>
                            ${roleMeta.isCommander ? '<span class="hoi4m-badge hoi4m-badge-accent">三军统帅</span>' : ''}
                        </div>
                        <input class="hoi4m-input" data-arr="cabinet" data-idx="${i}" data-k="name" value="${escapeHtml(c.name)}" placeholder="姓名" />
                        ${roleMeta.isCommander ? `<input class="hoi4m-input" style="border-color:rgba(212,166,58,0.55);" data-arr="cabinet" data-idx="${i}" data-k="specialTrait" value="${escapeHtml(c.specialTrait || '')}" placeholder="★ 专属特性（${escapeHtml(roleMeta.exampleTrait || '')}）" />` : ''}
                        <input class="hoi4m-input hoi4m-input-pos" data-arr="cabinet" data-idx="${i}" data-k="positiveTrait" value="${escapeHtml(c.positiveTrait)}" placeholder="＋ 正面特质" />
                        <input class="hoi4m-input hoi4m-input-neg" data-arr="cabinet" data-idx="${i}" data-k="negativeTrait" value="${escapeHtml(c.negativeTrait)}" placeholder="－ 负面特质" />
                    </div>`;
                }).join('')}
            </div>

            <div class="hoi4m-sub-section">
                <div class="hoi4m-card-head">
                    <strong><i class="fa-solid fa-user-plus"></i> 备用人才池（其他党派 / 派系备选，替换需花费 <span class="hoi4m-text-ok">150 PP</span> · 当前 PP ${Math.round(toNumber(ov.politicalPower, 0))}）</strong>
                </div>
                <div class="hoi4m-tabs" style="margin-bottom:8px;">
                    <button type="button" class="hoi4m-tab ${activePoolRole === 'all' ? 'is-active' : ''}" data-pool-role="all">全部 (${state.cabinetPool.length})</button>
                    ${CABINET_ROLES.map((r) => {
                        const cnt = state.cabinetPool.filter((x) => x.roleKey === r.key).length;
                        return `<button type="button" class="hoi4m-tab ${activePoolRole === r.key ? 'is-active' : ''}" data-pool-role="${r.key}">${r.title}${cnt ? ` <span class="hoi4m-tab-count">${cnt}</span>` : ''}</button>`;
                    }).join('')}
                </div>
                <div class="hoi4m-grid-3">
                    ${state.cabinetPool
                        .filter((cand) => activePoolRole === 'all' || cand.roleKey === activePoolRole)
                        .map((cand) => {
                            const pi = state.cabinetPool.indexOf(cand);
                            const roleMeta = CABINET_ROLES.find((r) => r.key === cand.roleKey) || CABINET_ROLES[0];
                            const canAfford = toNumber(ov.politicalPower, 0) >= 150;
                            return `
                            <div class="hoi4m-subcard">
                                <div class="hoi4m-row-item">
                                    <select class="hoi4m-select hoi4m-w-sm" data-pool="${pi}" data-k="roleKey">
                                        ${CABINET_ROLES.map((r) => `<option value="${r.key}" ${cand.roleKey === r.key ? 'selected' : ''}>${r.title}</option>`).join('')}
                                    </select>
                                    <input class="hoi4m-input hoi4m-flex-1" data-pool="${pi}" data-k="party" value="${escapeHtml(cand.party || '')}" placeholder="党派/派系" />
                                    <button type="button" class="hoi4m-icon-btn" data-del-pool="${pi}">✕</button>
                                </div>
                                <input class="hoi4m-input" data-pool="${pi}" data-k="name" value="${escapeHtml(cand.name || '')}" placeholder="备选姓名" />
                                ${roleMeta.isCommander ? `<input class="hoi4m-input" style="border-color:rgba(212,166,58,0.55);" data-pool="${pi}" data-k="specialTrait" value="${escapeHtml(cand.specialTrait || '')}" placeholder="★ 专属军事特性" />` : ''}
                                <input class="hoi4m-input hoi4m-input-pos" data-pool="${pi}" data-k="positiveTrait" value="${escapeHtml(cand.positiveTrait || '')}" placeholder="＋ 正面特质" />
                                <input class="hoi4m-input hoi4m-input-neg" data-pool="${pi}" data-k="negativeTrait" value="${escapeHtml(cand.negativeTrait || '')}" placeholder="－ 负面特质" />
                                <button type="button" class="hoi4m-btn hoi4m-btn-sm ${canAfford ? 'hoi4m-btn-accent' : 'hoi4m-btn-secondary'}" data-swap-pool="${pi}" ${canAfford ? '' : 'disabled'}>
                                    <i class="fa-solid fa-repeat"></i> 任免替换 (-150 PP)
                                </button>
                            </div>`;
                        }).join('') || '<p class="hoi4m-muted">备用人才池为空，可点击右上“AI 生成其他党派备选人才”或“+ 手动添加备选”。</p>'}
                </div>
            </div>
        </section>

        <!-- 10. 军工巨头 (MIO) -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-gears"></i> 10. 军工巨头（MIO 天赋树） ${mioLocked ? '<span class="hoi4m-badge hoi4m-badge-lock">未解锁</span>' : ''}</h3>
                <div class="hoi4m-inline-group">
                    ${mioLocked
                        ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-warning" id="hoi4m-unlock-mio">强制解锁军工巨头</button>`
                        : `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-ai-mio"><i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成军工巨头</button><button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-add-mio">+ 新增巨头</button>`}
                </div>
            </div>
            ${mioLocked ? `<p class="hoi4m-muted">${escapeHtml(state.unlocks.mio.reason || '当前国家工业基础薄弱，暂无现代军工巨头体系。')}</p>` : `
            <div class="hoi4m-grid-2">
                ${(state.mios || []).map((m, mi) => `
                    <div class="hoi4m-subcard">
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-flex-1" data-mio="${mi}" data-k="name" value="${escapeHtml(m.name)}" placeholder="巨头名称" />
                            <span class="hoi4m-badge hoi4m-badge-accent">Lv.${m.level || 1}</span>
                            <button type="button" class="hoi4m-icon-btn" data-del-mio="${mi}">✕</button>
                        </div>
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-flex-1" data-mio="${mi}" data-k="specialty" value="${escapeHtml(m.specialty)}" placeholder="主营方向" />
                            <span class="hoi4m-muted">资金 ${Math.round(m.funds || 0)} · XP ${Math.round(m.xp || 0)}/${m.xpToNext || 100}</span>
                        </div>
                        <div class="hoi4m-talent-list">
                            ${(m.talents || []).map((t, ti) => {
                                const canUnlock = !t.unlocked && (m.level || 1) >= (t.costLevel || 1);
                                return `
                                <div class="hoi4m-talent-node ${t.unlocked ? 'is-unlocked' : (canUnlock ? 'is-ready' : '')}">
                                    <div>
                                        <strong>${escapeHtml(t.name)}</strong> <small class="hoi4m-muted">[${escapeHtml(t.branch || '通用')} · 需 Lv.${t.costLevel || 2}]</small>
                                        <div class="hoi4m-muted">${escapeHtml(t.effect)}</div>
                                    </div>
                                    <button type="button" class="hoi4m-btn hoi4m-btn-sm ${t.unlocked ? 'hoi4m-btn-ok' : 'hoi4m-btn-secondary'}" data-toggle-talent="${mi}:${ti}">
                                        ${t.unlocked ? '已激活' : '解锁/切换'}
                                    </button>
                                </div>`;
                            }).join('')}
                        </div>
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-add-talent="${mi}">+ 自定义天赋节点</button>
                    </div>
                `).join('') || '<p class="hoi4m-muted">暂无军工巨头，可点击“新增巨头”或重新 AI 填表。</p>'}
            </div>`}
        </section>
    `;

    // Generic dot-path binding
    container.querySelectorAll('[data-bind]').forEach((el) => {
        el.addEventListener('change', () => {
            const path = el.getAttribute('data-bind').split('.');
            let obj = state;
            for (let i = 0; i < path.length - 1; i++) obj = obj[path[i]];
            const key = path[path.length - 1];
            if (el.dataset.bool) obj[key] = el.checked;
            else if (el.dataset.num) obj[key] = toNumber(el.value, 0);
            else obj[key] = el.value;
            if (el.dataset.bind === 'diplomacy.worldTension') {
                const defRes = syncDefconWithTension(state);
                if (defRes.changed) showToast(`全球紧张度变化：自动切换为 DEFCON ${defRes.level}`, 'info');
            }
            app.saveState();
            app.refreshHeader();
            if (el.dataset.bind === 'economy.civilianFactories' || el.dataset.bind === 'economy.militaryFactories' || el.dataset.bind === 'military.nukes.sanctioned' || el.dataset.bind === 'espionage.agencyLevel' || el.dataset.bind.startsWith('laws.') || el.dataset.bind === 'diplomacy.worldTension') {
                renderPage3Domestic(container, app);
            }
        });
    });

    const arrMap = {
        spirits: state.overview.nationalSpirits,
        branches: state.military.branches,
        adv: state.military.advancedWeapons,
        res: state.research.active,
        doneTech: state.research.completed,
        ops: state.espionage.operations,
        issues: state.issues,
        cabinet: state.cabinet,
        allies: state.diplomacy.allies,
        rivals: state.diplomacy.rivals,
        atWar: state.diplomacy.atWar,
        orgs: state.diplomacy.organizations,
        sanctions: state.diplomacy.sanctions,
        treaties: state.diplomacy.treaties,
    };

    container.querySelectorAll('[data-arr]').forEach((el) => {
        el.addEventListener('change', () => {
            const list = arrMap[el.dataset.arr];
            const item = list?.[Number(el.dataset.idx)];
            if (!item) return;
            item[el.dataset.k] = el.dataset.num ? toNumber(el.value, 0) : el.value;
            app.saveState();
            if (el.dataset.arr === 'ops' && (el.dataset.k === 'targetLevel' || el.dataset.k === 'type')) {
                renderPage3Domestic(container, app);
            }
        });
    });

    container.querySelectorAll('[data-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const list = arrMap[btn.dataset.del];
            if (!Array.isArray(list)) return;
            list.splice(Number(btn.dataset.idx), 1);
            app.saveState();
            renderPage3Domestic(container, app);
        });
    });

    const addHandlers = [
        ['#hoi4m-add-spirit', () => state.overview.nationalSpirits.push({ id: uid('sp'), name: '新国家精神', effect: '', type: 'mixed' })],
        ['#hoi4m-add-branch', () => state.military.branches.push({ id: uid('br'), type: 'custom', name: '新军种/战区', composition: '', personnel: '', training: '基础训练', equipmentLevel: '冷战时代部队（如越/巴/朝）', notes: '' })],
        ['#hoi4m-add-adv', () => state.military.advancedWeapons.push({ id: uid('aw'), name: '新高级军备', desc: '' })],
        ['#hoi4m-add-research', () => state.research.active.push({ id: uid('res'), name: '新科技项目', category: '综合', totalDays: 120, progressDays: 0, mioId: '', desc: '' })],
        ['#hoi4m-add-op', () => state.espionage.operations.push({ id: uid('op'), target: '目标国家', targetLevel: 3, type: '保护政要', spyCount: 1, status: 'active', progressDays: 0, totalDays: 60, note: '' })],
        ['#hoi4m-add-issue', () => state.issues.push({ id: uid('iss'), title: '新国内问题', desc: '', severity: 'medium' })],
        ['#hoi4m-add-org', () => state.diplomacy.organizations.push({ id: uid('org'), name: '新国际组织', role: '成员国', status: 'active', note: '' })],
        ['#hoi4m-add-sanc', () => state.diplomacy.sanctions.push({ id: uid('sanc'), direction: 'imposed', target: '目标国', content: '', note: '' })],
        ['#hoi4m-add-treaty', () => state.diplomacy.treaties.push({ id: uid('trt'), name: '新条约/军贸协议', partners: '', type: '条约', note: '' })],
        ['#hoi4m-add-mio', () => state.mios.push({
            id: uid('mio'),
            name: '新军工巨头',
            specialty: '综合军工',
            level: 1,
            xp: 0,
            xpToNext: 100,
            funds: 100,
            boundTo: '',
            talents: [
                { id: uid('tal'), name: '极致流水线降本增效', branch: '量产线', effect: '产量 +20%', unlocked: false, costLevel: 2 },
                { id: uid('tal'), name: '精工重甲实验室', branch: '质量线', effect: '穿深与护甲 +15%', unlocked: false, costLevel: 2 },
            ],
        })],
    ];
    for (const [sel, fn] of addHandlers) {
        container.querySelector(sel)?.addEventListener('click', () => {
            fn();
            app.saveState();
            renderPage3Domestic(container, app);
        });
    }

    container.querySelectorAll('[data-add-dip]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const key = btn.dataset.addDip;
            state.diplomacy[key].push({ id: uid('dip'), name: '国家名', note: '' });
            app.saveState();
            renderPage3Domestic(container, app);
        });
    });

    container.querySelector('#hoi4m-law-convert-civ')?.addEventListener('click', () => {
        const cur = Math.max(0, toNumber(ec.civilianFactories, 0));
        const amount = Math.max(1, Math.min(cur, Math.round(cur * curEconLaw.convertRatio)));
        if (cur <= 0) {
            showToast('没有可转化的民用工厂', 'warning');
            return;
        }
        ec.civilianFactories = cur - amount;
        ec.militaryFactories = toNumber(ec.militaryFactories, 0) + amount;
        addHistoryLog(state, `依据【${curEconLaw.label}】将 ${amount} 座民用工厂军事化转为军用工厂。`, 'industry');
        app.saveState({ immediate: true });
        showToast(`已转化 ${amount} 座民工 → 军工！`, 'success');
        renderPage3Domestic(container, app);
    });

    container.querySelector('#hoi4m-intel-upgrade')?.addEventListener('click', () => {
        const curLv = clamp(Math.round(toNumber(state.espionage.agencyLevel, 1)), 1, 5);
        if (curLv >= 5) {
            showToast('情报机构已达最高等级 Lv.5', 'info');
            return;
        }
        const up = state.espionage.upgradeProgress;
        up.active = true;
        up.civFactories = 10;
        up.totalDays = 60;
        up.progressDays = 0;
        up.targetLevel = curLv + 1;
        addHistoryLog(state, `启动情报机构升级：Lv.${curLv} → Lv.${up.targetLevel}（占用 10 民工 / 60 天）`, 'espionage');
        app.saveState({ immediate: true });
        showToast(`已拨付 10 座民用工厂启动升级（预计 60 天升至 Lv.${up.targetLevel}）`, 'success');
        renderPage3Domestic(container, app);
    });

    container.querySelector('#hoi4m-intel-cancel')?.addEventListener('click', () => {
        const up = state.espionage.upgradeProgress;
        if (!up?.active) return;
        const targetLv = up.targetLevel;
        up.active = false;
        up.progressDays = 0;
        up.civFactories = 0;
        addHistoryLog(state, `取消情报机构升级（原目标 Lv.${targetLv}），已释放占用民工。`, 'espionage');
        app.saveState({ immediate: true });
        showToast('已取消情报机构升级并释放 10 座民用工厂', 'info');
        renderPage3Domestic(container, app);
    });

    container.querySelector('#hoi4m-cab-ai-pool')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 生成中...';
        try {
            const added = await generateCabinetPoolFromAI(app);
            showToast(`已生成 ${added.length} 位备选人才！`, 'success');
            renderPage3Domestic(container, app);
        } catch (err) {
            showToast(`生成备选人才失败：${err.message}`, 'error', 5000);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-cab-add-pool')?.addEventListener('click', () => {
        const roleKey = activePoolRole === 'all' ? 'prime_minister' : activePoolRole;
        const meta = CABINET_ROLES.find((r) => r.key === roleKey) || CABINET_ROLES[0];
        state.cabinetPool.unshift({
            id: uid('cand'),
            roleKey: meta.key,
            roleTitle: meta.title,
            name: '新备选人员',
            party: '在野派系',
            specialTrait: '',
            positiveTrait: '',
            negativeTrait: '',
            notes: '',
        });
        app.saveState();
        renderPage3Domestic(container, app);
    });

    container.querySelectorAll('[data-pool-role]').forEach((btn) => {
        btn.addEventListener('click', () => {
            activePoolRole = btn.dataset.poolRole;
            renderPage3Domestic(container, app);
        });
    });

    container.querySelectorAll('[data-pool]').forEach((el) => {
        el.addEventListener('change', () => {
            const cand = state.cabinetPool[Number(el.dataset.pool)];
            if (!cand) return;
            cand[el.dataset.k] = el.value;
            if (el.dataset.k === 'roleKey') {
                const meta = CABINET_ROLES.find((r) => r.key === el.value);
                if (meta) cand.roleTitle = meta.title;
                renderPage3Domestic(container, app);
            }
            app.saveState();
        });
    });

    container.querySelectorAll('[data-del-pool]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.cabinetPool.splice(Number(btn.dataset.delPool), 1);
            app.saveState();
            renderPage3Domestic(container, app);
        });
    });

    container.querySelectorAll('[data-swap-pool]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.swapPool);
            const cand = state.cabinetPool[idx];
            if (!cand) return;
            const curPP = toNumber(state.overview.politicalPower, 0);
            if (curPP < 150) {
                showToast(`政治点数不足！任免替换内阁/统帅需要 150 PP（当前 ${Math.round(curPP)}）`, 'warning');
                return;
            }
            const slotIdx = (state.cabinet || []).findIndex((c) => c.roleKey === cand.roleKey);
            if (slotIdx === -1) return;
            const prev = state.cabinet[slotIdx];
            state.overview.politicalPower = Number((curPP - 150).toFixed(1));
            state.cabinetPool.splice(idx, 1);

            // Place outgoing minister back into the talent pool if they had a name
            if (prev?.name?.trim()) {
                state.cabinetPool.unshift({
                    id: uid('cand'),
                    roleKey: prev.roleKey,
                    roleTitle: prev.roleTitle,
                    name: prev.name,
                    party: state.overview?.rulingParty || '原执政内阁',
                    specialTrait: prev.specialTrait || '',
                    positiveTrait: prev.positiveTrait || '',
                    negativeTrait: prev.negativeTrait || '',
                    notes: prev.notes || '',
                });
            }

            state.cabinet[slotIdx] = {
                roleKey: prev.roleKey,
                roleTitle: prev.roleTitle,
                name: cand.name,
                specialTrait: cand.specialTrait || '',
                positiveTrait: cand.positiveTrait || '',
                negativeTrait: cand.negativeTrait || '',
                notes: cand.notes || '',
            };
            addHistoryLog(
                state,
                `花费 150 PP 任免【${prev.roleTitle}】：${prev.name || '空缺'} → ${cand.name}（${cand.party || '备选派系'}）`,
                'decision',
            );
            app.saveState({ immediate: true });
            app.refreshHeader();
            showToast(`已替换【${prev.roleTitle}】：${cand.name}（-150 PP）`, 'success');
            renderPage3Domestic(container, app);
        });
    });

    container.querySelector('#hoi4m-unlock-nukes')?.addEventListener('click', () => {
        state.unlocks.nukes.forceUnlocked = true;
        app.saveState();
        renderPage3Domestic(container, app);
    });
    container.querySelector('#hoi4m-ai-mio')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 设计中...';
        try {
            const added = await generateMiosFromAI(app);
            showToast(`已新增 ${added.length} 个军工巨头：${added.map((x) => x.name).join('、')}`, 'success', 4800);
            renderPage3Domestic(container, app);
        } catch (err) {
            showToast(`AI 生成军工巨头失败：${err.message}`, 'error', 5000);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-unlock-mio')?.addEventListener('click', () => {
        state.unlocks.mio.forceUnlocked = true;
        app.saveState();
        renderPage3Domestic(container, app);
    });
    container.querySelector('#hoi4m-p3-go-focus')?.addEventListener('click', () => app.navigate('focus'));
    container.querySelector('#hoi4m-p3-go-tech')?.addEventListener('click', () => app.navigate('techtree'));

    container.querySelectorAll('[data-mio]').forEach((el) => {
        el.addEventListener('change', () => {
            state.mios[Number(el.dataset.mio)][el.dataset.k] = el.value;
            app.saveState();
        });
    });
    container.querySelectorAll('[data-del-mio]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.mios.splice(Number(btn.dataset.delMio), 1);
            app.saveState();
            renderPage3Domestic(container, app);
        });
    });
    container.querySelectorAll('[data-toggle-talent]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const [mi, ti] = btn.dataset.toggleTalent.split(':').map(Number);
            const t = state.mios[mi]?.talents?.[ti];
            if (!t) return;
            t.unlocked = !t.unlocked;
            app.saveState();
            renderPage3Domestic(container, app);
        });
    });
    container.querySelectorAll('[data-add-talent]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const mi = Number(btn.dataset.addTalent);
            state.mios[mi].talents.push({ id: uid('tal'), name: '新天赋', branch: '量产线', effect: '产量 +10%', unlocked: false, costLevel: 2 });
            app.saveState();
            renderPage3Domestic(container, app);
        });
    });
}

function renderSelectOptions(options, currentValue) {
    const cur = currentValue ?? '';
    const hasCurrent = cur === '' || options.includes(cur);
    const list = hasCurrent ? options : [cur, ...options];
    return list
        .map((v) => `<option value="${escapeHtml(v)}" ${v === cur ? 'selected' : ''}>${escapeHtml(v)}</option>`)
        .join('');
}

function renderDipGroup(label, key, list) {
    return `
        <div class="hoi4m-sub-section" style="margin-top:8px;">
            <div class="hoi4m-card-head">
                <strong>${label}</strong>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-add-dip="${key}">+ 添加</button>
            </div>
            <div class="hoi4m-list">
                ${(list || []).map((x, i) => `
                    <div class="hoi4m-row-item">
                        <input class="hoi4m-input hoi4m-w-sm" data-arr="${key}" data-idx="${i}" data-k="name" value="${escapeHtml(x.name)}" placeholder="国家名" />
                        <input class="hoi4m-input hoi4m-flex-1" data-arr="${key}" data-idx="${i}" data-k="note" value="${escapeHtml(x.note)}" placeholder="关系说明" />
                        <button type="button" class="hoi4m-icon-btn" data-del="${key}" data-idx="${i}">✕</button>
                    </div>
                `).join('') || '<span class="hoi4m-muted">无</span>'}
            </div>
        </div>
    `;
}
