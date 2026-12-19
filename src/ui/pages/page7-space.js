/**
 * Page 7: Space Program Expansion Panel (real-world inspired)
 * Rockets, probes/spacecraft, facilities (launch sites/stations/DSN/constellations),
 * launch missions, milestones, outposts, and AI generation.
 */

import { generateSpaceProgramFromAI } from '../../actions.js';
import { SPACE_DEMO_PRESET, SPACE_MILESTONE_DEFS, SPACE_MISSION_PHASES } from '../../constants.js';
import { getFactoryUsage, getSatelliteIntelTier } from '../../engine.js';
import { deepClone, escapeHtml, showToast, toNumber, uid } from '../../utils/dom.js';

export function renderPage7Space(container, app) {
    const state = app.state;
    const sp = state.space;
    if (!Array.isArray(sp.facilities)) sp.facilities = [];
    if (!Array.isArray(sp.milestones)) sp.milestones = [];
    if (!Array.isArray(sp.rockets)) sp.rockets = [];
    if (!Array.isArray(sp.probes)) sp.probes = [];
    if (!Array.isArray(sp.missions)) sp.missions = [];
    if (!Array.isArray(sp.outposts)) sp.outposts = [];

    const locked = state.unlocks?.space && !state.unlocks.space.unlocked && !state.unlocks.space.forceUnlocked && !sp.forceUnlocked;
    const satTier = getSatelliteIntelTier(sp.satellitesInOrbit || 0, Boolean(sp.shareIntelWithAllies));
    const usage = getFactoryUsage(state);

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-rocket"></i> 太空计划扩展面板</h2>
                <p class="hoi4m-muted">参考现实航天体系（发射场/空间站/巨型星座/深空测控/火箭/探测器/里程碑）；可让 AI 根据当前国家与时代直接生成整套太空计划。</p>
            </div>
            <div class="hoi4m-inline-group">
                <span class="hoi4m-badge hoi4m-badge-accent">太空科研加成 +${sp.researchBonusPct || 0}%</span>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-sp-ai-gen">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成太空计划
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-sp-load-demo">
                    套用 2026 现实示范
                </button>
            </div>
        </div>

        ${locked ? `
            <div class="hoi4m-card">
                <h3><i class="fa-solid fa-lock"></i> 太空计划当前未解锁</h3>
                <p class="hoi4m-muted">${escapeHtml(state.unlocks.space.reason || sp.lockReason || '当前国家工业/科技水平暂不具备独立航天能力。')}</p>
                <div class="hoi4m-inline-group">
                    <button type="button" class="hoi4m-btn hoi4m-btn-warning" id="hoi4m-space-force-unlock">强制解锁太空计划</button>
                </div>
            </div>
        ` : `
        <!-- 机构与预算 + 里程碑 -->
        <section class="hoi4m-card">
            <div class="hoi4m-grid-4">
                <div class="hoi4m-field hoi4m-span-2">
                    <label>航天机构名称</label>
                    <input class="hoi4m-input" id="hoi4m-sp-agency" value="${escapeHtml(sp.agencyName || '')}" placeholder="如 CNSA 国家航天局 / NASA / ESA" />
                </div>
                <div class="hoi4m-field">
                    <label>航天占用民工（当前空闲 ${usage.freeCiv} 座）</label>
                    <input type="number" min="0" class="hoi4m-input" id="hoi4m-sp-civ" value="${escapeHtml(sp.civFactories ?? 0)}" />
                </div>
                <div class="hoi4m-field">
                    <label>在轨卫星数（颗）</label>
                    <input type="number" min="0" class="hoi4m-input" id="hoi4m-sp-sats" value="${escapeHtml(sp.satellitesInOrbit ?? 0)}" />
                </div>
            </div>
            <div class="hoi4m-sub-section" style="margin-top:10px;padding-top:8px;">
                <div class="hoi4m-card-head" style="margin-bottom:4px;">
                    <div>
                        <span class="hoi4m-badge ${satTier.level >= 5 ? 'hoi4m-badge-ok' : 'hoi4m-badge-accent'}">${satTier.label}</span>
                        <span class="hoi4m-muted" style="margin-left:6px;">间谍情报加成 <strong>+${satTier.intelBonusPct}%</strong> ｜ 军队协同加成 <strong>+${satTier.militaryBonusPct}%</strong></span>
                    </div>
                    <label class="hoi4m-switch">
                        <input type="checkbox" id="hoi4m-sp-share" ${sp.shareIntelWithAllies ? 'checked' : ''} />
                        <span>向盟友实时共享天基情报（盟友海陆空军同步获得加成）</span>
                    </label>
                </div>
                <p class="hoi4m-muted" style="margin:0;">${escapeHtml(satTier.desc)}</p>
            </div>
            <div class="hoi4m-sub-section">
                <div class="hoi4m-card-head">
                    <strong><i class="fa-solid fa-trophy"></i> 太空里程碑（已达成 ${sp.milestones.length} / ${SPACE_MILESTONE_DEFS.length}）</strong>
                </div>
                <div class="hoi4m-milestone-grid">
                    ${SPACE_MILESTONE_DEFS.map((m) => {
                        const checked = sp.milestones.includes(m.key);
                        return `
                            <label class="hoi4m-milestone-chip ${checked ? 'is-done' : ''}">
                                <input type="checkbox" data-sp-ms="${m.key}" ${checked ? 'checked' : ''} />
                                <span>${escapeHtml(m.label)}</span>
                            </label>
                        `;
                    }).join('')}
                </div>
            </div>
        </section>

        <!-- 航天基础设施（发射场 / 空间站 / 测控网 / 星座） -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-satellite-dish"></i> 发射场、空间站、测控网与低轨星座</h3>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-sp-add-fac">+ 新增设施</button>
            </div>
            <div class="hoi4m-grid-2">
                ${sp.facilities.map((f, i) => `
                    <div class="hoi4m-subcard">
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-flex-1" data-fac="${i}" data-k="name" value="${escapeHtml(f.name)}" placeholder="设施名称" />
                            <select class="hoi4m-select hoi4m-w-xs" data-fac="${i}" data-k="type">
                                ${['发射场', '空间站', '测控网', '卫星星座', '总装基地'].map((t) => `<option value="${t}" ${f.type === t ? 'selected' : ''}>${t}</option>`).join('')}
                            </select>
                            <select class="hoi4m-select hoi4m-w-xs" data-fac="${i}" data-k="status">
                                ${['现役', '扩建中', '在建', '规划中'].map((st) => `<option value="${st}" ${f.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                            </select>
                            <button type="button" class="hoi4m-icon-btn" data-del-fac="${i}">✕</button>
                        </div>
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-w-sm" data-fac="${i}" data-k="location" value="${escapeHtml(f.location || '')}" placeholder="地理/轨道位置" />
                            <input class="hoi4m-input hoi4m-flex-1" data-fac="${i}" data-k="capacity" value="${escapeHtml(f.capacity || '')}" placeholder="规模/发射频次/常驻人数" />
                        </div>
                        <input class="hoi4m-input" data-fac="${i}" data-k="effect" value="${escapeHtml(f.effect || '')}" placeholder="战略与科研增益效果" />
                    </div>
                `).join('') || '<p class="hoi4m-muted">暂无基础设施记录，可点击“AI 生成太空计划”或“+ 新增设施”。</p>'}
            </div>
        </section>

        <div class="hoi4m-grid-2">
            <!-- 运载火箭设计 -->
            <section class="hoi4m-card">
                <div class="hoi4m-card-head">
                    <h3><i class="fa-solid fa-shuttle-space"></i> 运载火箭</h3>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-sp-add-rocket">+ 设计火箭</button>
                </div>
                <div class="hoi4m-list">
                    ${sp.rockets.map((r, i) => `
                        <div class="hoi4m-subcard">
                            <div class="hoi4m-row-item">
                                <input class="hoi4m-input hoi4m-flex-1" data-rk="${i}" data-k="name" value="${escapeHtml(r.name)}" placeholder="火箭型号（如 长征九号/星舰）" />
                                <select class="hoi4m-select hoi4m-w-xs" data-rk="${i}" data-k="status">
                                    ${['现役', '试飞验证中', '研发中', '退役'].map((st) => `<option value="${st}" ${r.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                                </select>
                                <button type="button" class="hoi4m-icon-btn" data-del-rk="${i}">✕</button>
                            </div>
                            <div class="hoi4m-row-item">
                                <input class="hoi4m-input hoi4m-w-sm" data-rk="${i}" data-k="fuelType" value="${escapeHtml(r.fuelType || '')}" placeholder="推进剂（液氧甲烷）" />
                                <label class="hoi4m-inline-label">LEO <input type="number" class="hoi4m-input hoi4m-w-xs" data-rk="${i}" data-k="payloadTons" data-num="1" value="${escapeHtml(r.payloadTons)}" />t</label>
                                <label class="hoi4m-inline-label">GTO <input type="number" class="hoi4m-input hoi4m-w-xs" data-rk="${i}" data-k="gtoPayloadTons" data-num="1" value="${escapeHtml(r.gtoPayloadTons ?? 0)}" />t</label>
                                <label class="hoi4m-inline-label">可靠性 <input type="number" min="1" max="100" class="hoi4m-input hoi4m-w-xs" data-rk="${i}" data-k="reliability" data-num="1" value="${escapeHtml(r.reliability ?? 95)}" />%</label>
                            </div>
                            <div class="hoi4m-row-item">
                                <select class="hoi4m-select hoi4m-w-sm" data-rk="${i}" data-k="reusability">
                                    <option value="一次性" ${r.reusability === '一次性' ? 'selected' : ''}>一次性</option>
                                    <option value="一级回收" ${r.reusability === '一级回收' ? 'selected' : ''}>一级回收</option>
                                    <option value="完全可复用" ${r.reusability === '完全可复用' ? 'selected' : ''}>完全可复用</option>
                                </select>
                                <input class="hoi4m-input hoi4m-w-sm" data-rk="${i}" data-k="costPerLaunch" value="${escapeHtml(r.costPerLaunch || '')}" placeholder="单发成本" />
                                <input class="hoi4m-input hoi4m-flex-1" data-rk="${i}" data-k="desc" value="${escapeHtml(r.desc || '')}" placeholder="构型与发动机说明" />
                            </div>
                        </div>
                    `).join('') || '<p class="hoi4m-muted">暂无运载火箭设计</p>'}
                </div>
            </section>

            <!-- 无人探测器 / 飞船设计 -->
            <section class="hoi4m-card">
                <div class="hoi4m-card-head">
                    <h3><i class="fa-solid fa-satellite"></i> 无人探测器 / 载人飞船</h3>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-sp-add-probe">+ 设计载荷</button>
                </div>
                <div class="hoi4m-list">
                    ${sp.probes.map((p, i) => `
                        <div class="hoi4m-subcard">
                            <div class="hoi4m-row-item">
                                <input class="hoi4m-input hoi4m-flex-1" data-pb="${i}" data-k="name" value="${escapeHtml(p.name)}" placeholder="探测器/飞船名称" />
                                <input class="hoi4m-input hoi4m-w-sm" data-pb="${i}" data-k="type" value="${escapeHtml(p.type || '')}" placeholder="类型（环绕/着陆/载人）" />
                                <label class="hoi4m-inline-label">质量 <input type="number" step="0.1" class="hoi4m-input hoi4m-w-xs" data-pb="${i}" data-k="massTons" data-num="1" value="${escapeHtml(p.massTons ?? 0)}" />t</label>
                                <button type="button" class="hoi4m-icon-btn" data-del-pb="${i}">✕</button>
                            </div>
                            <input class="hoi4m-input" data-pb="${i}" data-k="powerSource" value="${escapeHtml(p.powerSource || '')}" placeholder="能源系统（太阳能帆板 / 同位素核电池 RTG / 空间核反应堆）" />
                            <input class="hoi4m-input" data-pb="${i}" data-k="instruments" value="${escapeHtml(p.instruments || '')}" placeholder="搭载科学仪器与核心载荷" />
                            <input class="hoi4m-input" data-pb="${i}" data-k="desc" value="${escapeHtml(p.desc || '')}" placeholder="任务定位说明" />
                        </div>
                    `).join('') || '<p class="hoi4m-muted">暂无探测器/飞船设计</p>'}
                </div>
            </section>
        </div>

        <!-- 发射任务队列 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-earth-asia"></i> 发射任务队列</h3>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-sp-add-mission">+ 安排发射任务</button>
            </div>
            <div class="hoi4m-list">
                ${sp.missions.map((m, i) => {
                    const pct = Math.min(100, Math.round((toNumber(m.progressDays) / Math.max(1, toNumber(m.totalDays, 90))) * 100));
                    return `
                    <div class="hoi4m-subcard">
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-w-md" data-ms="${i}" data-k="name" value="${escapeHtml(m.name)}" placeholder="任务名称" />
                            <input class="hoi4m-input hoi4m-w-sm" data-ms="${i}" data-k="target" value="${escapeHtml(m.target)}" placeholder="目标天体" />
                            <select class="hoi4m-select hoi4m-w-sm" data-ms="${i}" data-k="phase">
                                ${SPACE_MISSION_PHASES.map((ph) => `<option value="${ph}" ${m.phase === ph ? 'selected' : ''}>${ph}</option>`).join('')}
                            </select>
                            <label class="hoi4m-inline-label">载人 <input type="number" min="0" class="hoi4m-input hoi4m-w-xs" data-ms="${i}" data-k="crewCount" data-num="1" value="${escapeHtml(m.crewCount ?? 0)}" />人</label>
                            <span class="hoi4m-badge ${m.status === 'completed' ? 'hoi4m-badge-ok' : ''}">${m.status === 'completed' ? '已完成' : `${Math.round(m.progressDays || 0)}/${m.totalDays}天`}</span>
                            <button type="button" class="hoi4m-icon-btn" data-del-ms="${i}">✕</button>
                        </div>
                        <div class="hoi4m-row-item">
                            <select class="hoi4m-select hoi4m-w-sm" data-ms="${i}" data-k="rocketId">
                                <option value="">选择运载火箭</option>
                                ${sp.rockets.map((r) => `<option value="${escapeHtml(r.id)}" ${m.rocketId === r.id ? 'selected' : ''}>${escapeHtml(r.name)}</option>`).join('')}
                            </select>
                            <select class="hoi4m-select hoi4m-w-sm" data-ms="${i}" data-k="probeId">
                                <option value="">选择探测器/飞船</option>
                                ${sp.probes.map((p) => `<option value="${escapeHtml(p.id)}" ${m.probeId === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
                            </select>
                            <input class="hoi4m-input hoi4m-w-sm" data-ms="${i}" data-k="launchSite" value="${escapeHtml(m.launchSite || '')}" placeholder="发射场" />
                            <select class="hoi4m-select hoi4m-w-sm" data-ms="${i}" data-k="rewardType">
                                <option value="research_bonus" ${m.rewardType === 'research_bonus' ? 'selected' : ''}>奖励：科研速度加成</option>
                                <option value="outpost" ${m.rewardType === 'outpost' ? 'selected' : ''}>奖励：建立外星前哨站</option>
                            </select>
                            <input type="number" class="hoi4m-input hoi4m-w-xs" data-ms="${i}" data-k="rewardValue" data-num="1" value="${escapeHtml(m.rewardValue ?? 5)}" title="加成%" />
                            <label class="hoi4m-inline-label">总 <input type="number" class="hoi4m-input hoi4m-w-xs" data-ms="${i}" data-k="totalDays" data-num="1" value="${escapeHtml(m.totalDays)}" /> 天</label>
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm ${m.status === 'active' ? 'hoi4m-btn-ok' : 'hoi4m-btn-secondary'}" data-toggle-ms="${i}">${m.status === 'completed' ? '已完成' : (m.status === 'active' ? '执行中' : '点火启动')}</button>
                        </div>
                        <input class="hoi4m-input" data-ms="${i}" data-k="rewardNote" value="${escapeHtml(m.rewardNote || '')}" placeholder="任务目标与预期成果说明" />
                        <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${pct}%"></div></div>
                    </div>`;
                }).join('') || '<p class="hoi4m-muted">暂无发射任务</p>'}
            </div>
        </section>

        <!-- 外星前哨站 -->
        <section class="hoi4m-card">
            <h3><i class="fa-solid fa-moon"></i> 已建立的外星球前哨站</h3>
            <div class="hoi4m-list">
                ${sp.outposts.map((o) => `
                    <div class="hoi4m-row-item">
                        <strong>${escapeHtml(o.name)}</strong>
                        <span class="hoi4m-muted">${escapeHtml(o.body)} · 建立于 ${escapeHtml(o.establishedDate)} · ${escapeHtml(o.effect)}</span>
                    </div>
                `).join('') || '<p class="hoi4m-muted">尚未建立任何外星球前哨站</p>'}
            </div>
        </section>
        `}
    `;

    container.querySelector('#hoi4m-sp-ai-gen')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 生成中...';
        try {
            const res = await generateSpaceProgramFromAI(app);
            showToast(`已生成太空计划：火箭 ${res.rockets.length} / 航天器 ${res.probes.length} / 设施 ${res.facilities.length} / 任务 ${res.missions.length}`, 'success', 4500);
            renderPage7Space(container, app);
        } catch (err) {
            showToast(`AI 生成太空计划失败：${err.message}`, 'error', 5200);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-sp-load-demo')?.addEventListener('click', () => {
        const demo = deepClone(SPACE_DEMO_PRESET);
        sp.agencyName = demo.agencyName;
        sp.civFactories = demo.civFactories ?? 35;
        sp.satellitesInOrbit = demo.satellitesInOrbit ?? 1000;
        sp.shareIntelWithAllies = Boolean(demo.shareIntelWithAllies);
        sp.rockets = demo.rockets.map((r) => ({ id: uid('rk'), ...r }));
        sp.probes = demo.probes.map((p) => ({ id: uid('pb'), ...p }));
        sp.facilities = demo.facilities.map((f) => ({ id: uid('fac'), ...f }));
        sp.missions = demo.missions.map((m) => ({
            id: uid('ms'),
            rocketId: sp.rockets[0]?.id || '',
            probeId: sp.probes[0]?.id || '',
            ...m,
        }));
        sp.milestones = demo.milestones;
        sp.unlocked = true;
        sp.forceUnlocked = true;
        app.saveState({ immediate: true });
        showToast('已套用 2026 现实航天示范模板', 'success');
        renderPage7Space(container, app);
    });

    container.querySelector('#hoi4m-space-force-unlock')?.addEventListener('click', () => {
        state.unlocks.space.forceUnlocked = true;
        sp.forceUnlocked = true;
        app.saveState({ immediate: true });
        showToast('已强制解锁太空计划', 'success');
        renderPage7Space(container, app);
    });

    container.querySelector('#hoi4m-sp-agency')?.addEventListener('change', (e) => { sp.agencyName = e.target.value; app.saveState(); });
    container.querySelector('#hoi4m-sp-civ')?.addEventListener('change', (e) => {
        sp.civFactories = Math.max(0, Math.round(toNumber(e.target.value, 0)));
        app.saveState();
        renderPage7Space(container, app);
    });
    container.querySelector('#hoi4m-sp-sats')?.addEventListener('change', (e) => {
        sp.satellitesInOrbit = Math.max(0, Math.round(toNumber(e.target.value, 0)));
        app.saveState();
        renderPage7Space(container, app);
    });
    container.querySelector('#hoi4m-sp-share')?.addEventListener('change', (e) => {
        sp.shareIntelWithAllies = e.target.checked;
        app.saveState();
        renderPage7Space(container, app);
    });

    container.querySelectorAll('[data-sp-ms]').forEach((cb) => {
        cb.addEventListener('change', () => {
            const k = cb.dataset.spMs;
            if (cb.checked && !sp.milestones.includes(k)) sp.milestones.push(k);
            if (!cb.checked) sp.milestones = sp.milestones.filter((x) => x !== k);
            app.saveState();
            renderPage7Space(container, app);
        });
    });

    container.querySelector('#hoi4m-sp-add-fac')?.addEventListener('click', () => {
        sp.facilities.push({ id: uid('fac'), name: '新航天设施', type: '发射场', location: '', capacity: '', status: '现役', effect: '' });
        app.saveState();
        renderPage7Space(container, app);
    });
    container.querySelector('#hoi4m-sp-add-rocket')?.addEventListener('click', () => {
        sp.rockets.push({ id: uid('rk'), name: '新一代重型运载火箭', fuelType: '液氧甲烷', payloadTons: 100, gtoPayloadTons: 35, reusability: '完全可复用', costPerLaunch: '中', reliability: 92, status: '研发中', desc: '全流量分级燃烧循环发动机' });
        app.saveState();
        renderPage7Space(container, app);
    });
    container.querySelector('#hoi4m-sp-add-probe')?.addEventListener('click', () => {
        sp.probes.push({ id: uid('pb'), name: '深空综合探测器', type: '着陆/巡视', massTons: 5, powerSource: '同位素核电池 (RTG)', instruments: '光谱仪、激光测距与中继通信载荷', desc: '' });
        app.saveState();
        renderPage7Space(container, app);
    });
    container.querySelector('#hoi4m-sp-add-mission')?.addEventListener('click', () => {
        sp.missions.push({
            id: uid('ms'),
            name: '月球南极科研前哨发射',
            rocketId: sp.rockets[0]?.id || '',
            probeId: sp.probes[0]?.id || '',
            target: '月球南极',
            phase: '方案论证',
            launchSite: sp.facilities.find((f) => f.type === '发射场')?.name || '',
            crewCount: 0,
            goal: '建立地外科研站',
            totalDays: 120,
            progressDays: 0,
            status: 'active',
            rewardType: 'outpost',
            rewardValue: 5,
            rewardNote: '月球资源勘探与科研加成 +5%',
        });
        app.saveState();
        renderPage7Space(container, app);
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
    bindArr('data-fac', sp.facilities);
    bindArr('data-rk', sp.rockets);
    bindArr('data-pb', sp.probes);
    bindArr('data-ms', sp.missions);

    container.querySelectorAll('[data-del-fac]').forEach((b) => b.addEventListener('click', () => { sp.facilities.splice(Number(b.dataset.delFac), 1); app.saveState(); renderPage7Space(container, app); }));
    container.querySelectorAll('[data-del-rk]').forEach((b) => b.addEventListener('click', () => { sp.rockets.splice(Number(b.dataset.delRk), 1); app.saveState(); renderPage7Space(container, app); }));
    container.querySelectorAll('[data-del-pb]').forEach((b) => b.addEventListener('click', () => { sp.probes.splice(Number(b.dataset.delPb), 1); app.saveState(); renderPage7Space(container, app); }));
    container.querySelectorAll('[data-del-ms]').forEach((b) => b.addEventListener('click', () => { sp.missions.splice(Number(b.dataset.delMs), 1); app.saveState(); renderPage7Space(container, app); }));

    container.querySelectorAll('[data-toggle-ms]').forEach((b) => {
        b.addEventListener('click', () => {
            const m = sp.missions[Number(b.dataset.toggleMs)];
            if (!m || m.status === 'completed') return;
            m.status = m.status === 'active' ? 'planned' : 'active';
            app.saveState();
            renderPage7Space(container, app);
        });
    });
}
