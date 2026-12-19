/**
 * Page 7: Space Program Expansion Panel
 * Rockets, unmanned probes, launch missions, research speed bonuses & off-world outposts.
 */

import { escapeHtml, showToast, toNumber, uid } from '../../utils/dom.js';

export function renderPage7Space(container, app) {
    const state = app.state;
    const sp = state.space;
    const locked = state.unlocks?.space && !state.unlocks.space.unlocked && !state.unlocks.space.forceUnlocked && !sp.forceUnlocked;

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-rocket"></i> 太空计划扩展面板</h2>
                <p class="hoi4m-muted">设计运载火箭与无人探测器，编排发射任务；完成任务后获得永久科研速度加成或建立外星球前哨站。</p>
            </div>
            <span class="hoi4m-badge hoi4m-badge-accent">太空科研加成 +${sp.researchBonusPct || 0}%</span>
        </div>

        ${locked ? `
            <div class="hoi4m-card">
                <h3><i class="fa-solid fa-lock"></i> 太空计划当前未解锁</h3>
                <p class="hoi4m-muted">${escapeHtml(state.unlocks.space.reason || sp.lockReason || '当前国家工业/科技水平暂不具备独立航天能力。')}</p>
                <button type="button" class="hoi4m-btn hoi4m-btn-warning" id="hoi4m-space-force-unlock">强制解锁太空计划</button>
            </div>
        ` : `
        <div class="hoi4m-grid-2">
            <!-- 运载火箭设计 -->
            <section class="hoi4m-card">
                <div class="hoi4m-card-head">
                    <h3><i class="fa-solid fa-shuttle-space"></i> 运载火箭</h3>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-sp-add-rocket">+ 设计火箭</button>
                </div>
                <div class="hoi4m-list">
                    ${(sp.rockets || []).map((r, i) => `
                        <div class="hoi4m-subcard">
                            <div class="hoi4m-row-item">
                                <input class="hoi4m-input hoi4m-flex-1" data-rk="${i}" data-k="name" value="${escapeHtml(r.name)}" placeholder="火箭型号（如 长征九号/星舰）" />
                                <label class="hoi4m-inline-label">近地运力(吨) <input type="number" class="hoi4m-input hoi4m-w-xs" data-rk="${i}" data-k="payloadTons" data-num="1" value="${escapeHtml(r.payloadTons)}" /></label>
                                <button type="button" class="hoi4m-icon-btn" data-del-rk="${i}">✕</button>
                            </div>
                            <div class="hoi4m-row-item">
                                <select class="hoi4m-select hoi4m-w-sm" data-rk="${i}" data-k="reusability">
                                    <option value="一次性" ${r.reusability === '一次性' ? 'selected' : ''}>一次性</option>
                                    <option value="一级回收" ${r.reusability === '一级回收' ? 'selected' : ''}>一级回收</option>
                                    <option value="完全可复用" ${r.reusability === '完全可复用' ? 'selected' : ''}>完全可复用</option>
                                </select>
                                <input class="hoi4m-input hoi4m-flex-1" data-rk="${i}" data-k="desc" value="${escapeHtml(r.desc)}" placeholder="发动机/构型描述" />
                            </div>
                        </div>
                    `).join('') || '<p class="hoi4m-muted">暂无运载火箭设计</p>'}
                </div>
            </section>

            <!-- 无人探测器设计 -->
            <section class="hoi4m-card">
                <div class="hoi4m-card-head">
                    <h3><i class="fa-solid fa-satellite"></i> 无人探测器 / 载荷</h3>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-sp-add-probe">+ 设计探测器</button>
                </div>
                <div class="hoi4m-list">
                    ${(sp.probes || []).map((p, i) => `
                        <div class="hoi4m-subcard">
                            <div class="hoi4m-row-item">
                                <input class="hoi4m-input hoi4m-flex-1" data-pb="${i}" data-k="name" value="${escapeHtml(p.name)}" placeholder="探测器名称" />
                                <input class="hoi4m-input hoi4m-w-sm" data-pb="${i}" data-k="type" value="${escapeHtml(p.type)}" placeholder="类型（环绕/着陆/巡视）" />
                                <button type="button" class="hoi4m-icon-btn" data-del-pb="${i}">✕</button>
                            </div>
                            <input class="hoi4m-input" data-pb="${i}" data-k="instruments" value="${escapeHtml(p.instruments)}" placeholder="搭载仪器与任务功能" />
                        </div>
                    `).join('') || '<p class="hoi4m-muted">暂无探测器设计</p>'}
                </div>
            </section>
        </div>

        <!-- 发射任务 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-earth-asia"></i> 发射任务队列</h3>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-sp-add-mission">+ 安排发射任务</button>
            </div>
            <div class="hoi4m-list">
                ${(sp.missions || []).map((m, i) => {
                    const pct = Math.min(100, Math.round((toNumber(m.progressDays) / Math.max(1, toNumber(m.totalDays, 90))) * 100));
                    return `
                    <div class="hoi4m-subcard">
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-w-md" data-ms="${i}" data-k="name" value="${escapeHtml(m.name)}" placeholder="任务名称" />
                            <input class="hoi4m-input hoi4m-w-sm" data-ms="${i}" data-k="target" value="${escapeHtml(m.target)}" placeholder="目标天体（月球/火星）" />
                            <select class="hoi4m-select hoi4m-w-sm" data-ms="${i}" data-k="rewardType">
                                <option value="research_bonus" ${m.rewardType === 'research_bonus' ? 'selected' : ''}>奖励：科研速度加成</option>
                                <option value="outpost" ${m.rewardType === 'outpost' ? 'selected' : ''}>奖励：建立外星前哨站</option>
                            </select>
                            <input type="number" class="hoi4m-input hoi4m-w-xs" data-ms="${i}" data-k="rewardValue" data-num="1" value="${escapeHtml(m.rewardValue ?? 5)}" title="加成%" />
                            <span class="hoi4m-badge ${m.status === 'completed' ? 'hoi4m-badge-ok' : ''}">${m.status === 'completed' ? '已完成' : `${Math.round(m.progressDays || 0)}/${m.totalDays}天`}</span>
                            <button type="button" class="hoi4m-icon-btn" data-del-ms="${i}">✕</button>
                        </div>
                        <div class="hoi4m-row-item">
                            <select class="hoi4m-select hoi4m-w-sm" data-ms="${i}" data-k="rocketId">
                                <option value="">选择运载火箭</option>
                                ${(sp.rockets || []).map((r) => `<option value="${escapeHtml(r.id)}" ${m.rocketId === r.id ? 'selected' : ''}>${escapeHtml(r.name)}</option>`).join('')}
                            </select>
                            <select class="hoi4m-select hoi4m-w-sm" data-ms="${i}" data-k="probeId">
                                <option value="">选择探测器</option>
                                ${(sp.probes || []).map((p) => `<option value="${escapeHtml(p.id)}" ${m.probeId === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
                            </select>
                            <label class="hoi4m-inline-label">总周期 <input type="number" class="hoi4m-input hoi4m-w-xs" data-ms="${i}" data-k="totalDays" data-num="1" value="${escapeHtml(m.totalDays)}" /> 天</label>
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm ${m.status === 'active' ? 'hoi4m-btn-ok' : 'hoi4m-btn-secondary'}" data-toggle-ms="${i}">${m.status === 'completed' ? '已完成' : (m.status === 'active' ? '执行中' : '点火启动')}</button>
                        </div>
                        <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${pct}%"></div></div>
                    </div>`;
                }).join('') || '<p class="hoi4m-muted">暂无发射任务</p>'}
            </div>
        </section>

        <!-- 外星前哨站 -->
        <section class="hoi4m-card">
            <h3><i class="fa-solid fa-moon"></i> 已建立的外星球前哨站</h3>
            <div class="hoi4m-list">
                ${(sp.outposts || []).map((o) => `
                    <div class="hoi4m-row-item">
                        <strong>${escapeHtml(o.name)}</strong>
                        <span class="hoi4m-muted">${escapeHtml(o.body)} · 建立于 ${escapeHtml(o.establishedDate)} · ${escapeHtml(o.effect)}</span>
                    </div>
                `).join('') || '<p class="hoi4m-muted">尚未建立任何外星球前哨站</p>'}
            </div>
        </section>
        `}
    `;

    container.querySelector('#hoi4m-space-force-unlock')?.addEventListener('click', () => {
        state.unlocks.space.forceUnlocked = true;
        sp.forceUnlocked = true;
        app.saveState({ immediate: true });
        showToast('已强制解锁太空计划', 'success');
        renderPage7Space(container, app);
    });

    container.querySelector('#hoi4m-sp-add-rocket')?.addEventListener('click', () => {
        sp.rockets.push({ id: uid('rk'), name: '新一代重型运载火箭', payloadTons: 100, reusability: '完全可复用', desc: '液氧甲烷全流量分级燃烧' });
        app.saveState();
        renderPage7Space(container, app);
    });
    container.querySelector('#hoi4m-sp-add-probe')?.addEventListener('click', () => {
        sp.probes.push({ id: uid('pb'), name: '深空综合探测器', type: '着陆/巡视', instruments: '光谱仪、激光测距与中继通信载荷' });
        app.saveState();
        renderPage7Space(container, app);
    });
    container.querySelector('#hoi4m-sp-add-mission')?.addEventListener('click', () => {
        sp.missions.push({
            id: uid('ms'),
            name: '月球南极科研前哨发射',
            rocketId: sp.rockets?.[0]?.id || '',
            probeId: sp.probes?.[0]?.id || '',
            target: '月球南极',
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
    bindArr('data-rk', sp.rockets);
    bindArr('data-pb', sp.probes);
    bindArr('data-ms', sp.missions);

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
