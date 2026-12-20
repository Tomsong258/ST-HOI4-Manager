/**
 * Diplomacy Page (inserted between Domestic Status and Focus Tree)
 * HOI4-style interactive diplomacy panel:
 * - World tension slider linked to automatic DEFCON switching
 * - Overlord (宗主国) management (e.g., US as Japan's overlord)
 * - Quick diplomatic action launcher against any country
 * - Allies / Rivals / At War lists with per-country HOI4 actions
 * - International organizations, sanctions/embargoes, and treaties/lend-lease
 */

import { DEFCON_LEVELS } from '../../constants.js';
import { syncDefconWithTension } from '../../engine.js';
import { addHistoryLog } from '../../state.js';
import { clamp, escapeHtml, showToast, toNumber, uid } from '../../utils/dom.js';

const CONTROL_LEVELS = [
    '驻军/安保条约',
    '势力范围/经济依存',
    '自治附庸',
    '完全傀儡/托管',
];

function ensureDipArrays(state) {
    if (!state.diplomacy || typeof state.diplomacy !== 'object') {
        state.diplomacy = { worldTension: 25 };
    }
    for (const k of ['overlords', 'allies', 'rivals', 'atWar', 'organizations', 'sanctions', 'treaties']) {
        if (!Array.isArray(state.diplomacy[k])) state.diplomacy[k] = [];
    }
    if (!state.espionage || typeof state.espionage !== 'object') {
        state.espionage = { operations: [] };
    }
    if (!Array.isArray(state.espionage.operations)) state.espionage.operations = [];
}

function removeFromStatusLists(dip, name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    dip.allies = dip.allies.filter((x) => x.name !== clean);
    dip.rivals = dip.rivals.filter((x) => x.name !== clean);
    dip.atWar = dip.atWar.filter((x) => x.name !== clean);
}

function performDipAction(app, container, action, targetName, extraNote = '') {
    const state = app.state;
    const dip = state.diplomacy;
    const name = String(targetName || '').trim();
    if (!name) {
        showToast('请先填写目标国家名称', 'warning');
        return;
    }

    const note = String(extraNote || '').trim();
    let tensionDelta = 0;

    if (action === 'overlord') {
        if (!dip.overlords.some((x) => x.name === name)) {
            dip.overlords.push({ id: uid('ovl'), name, controlLevel: CONTROL_LEVELS[0], note: note || '防务与外交受其主导' });
            addHistoryLog(state, `外交格局变更：将【${name}】列为本国宗主国。`, 'diplomacy');
            showToast(`已将【${name}】设为宗主国`, 'info');
        } else {
            showToast(`【${name}】已在宗主国列表中`, 'info');
            return;
        }
    } else if (action === 'ally') {
        removeFromStatusLists(dip, name);
        dip.allies.push({ id: uid('dip'), name, note: note || '结盟/关系友好' });
        addHistoryLog(state, `外交行动：与【${name}】结成盟友/建立紧密友好关系。`, 'diplomacy');
        tensionDelta = -2;
        showToast(`已与【${name}】结盟 / 改善关系`, 'success');
    } else if (action === 'rival') {
        removeFromStatusLists(dip, name);
        dip.rivals.push({ id: uid('dip'), name, note: note || '地缘战略竞争' });
        addHistoryLog(state, `外交行动：将【${name}】列为竞争对手。`, 'diplomacy');
        tensionDelta = 3;
        showToast(`已将【${name}】列为竞争对手`, 'warning');
    } else if (action === 'war') {
        removeFromStatusLists(dip, name);
        dip.atWar.push({ id: uid('dip'), name, note: note || '正式宣战，进入全面对抗' });
        addHistoryLog(state, `宣战！本国向【${name}】正式宣战（全球紧张度 +10%）。`, 'danger');
        tensionDelta = 10;
        showToast(`已向【${name}】宣战！`, 'error', 4000);
    } else if (action === 'peace') {
        const wasAtWar = dip.atWar.some((x) => x.name === name);
        dip.atWar = dip.atWar.filter((x) => x.name !== name);
        if (wasAtWar) {
            dip.rivals.push({ id: uid('dip'), name, note: note || '停战议和后保持警惕' });
            addHistoryLog(state, `外交行动：与【${name}】达成停战议和（全球紧张度 -5%）。`, 'diplomacy');
            tensionDelta = -5;
            showToast(`已与【${name}】停战议和`, 'success');
        } else {
            showToast(`当前未与【${name}】处于交战状态`, 'info');
            return;
        }
    } else if (action === 'sanction') {
        if (!dip.sanctions.some((s) => s.target === name && s.direction === 'imposed')) {
            dip.sanctions.push({
                id: uid('sanc'),
                direction: 'imposed',
                target: name,
                content: note || '贸易、技术与金融禁运',
                note: '',
            });
            addHistoryLog(state, `外交制裁：对【${name}】实施制裁禁运（${note || '贸易、技术与金融禁运'}）。`, 'diplomacy');
            tensionDelta = 2;
            showToast(`已对【${name}】发起制裁禁运`, 'warning');
        } else {
            showToast(`已在对【${name}】的制裁清单中`, 'info');
            return;
        }
    } else if (action === 'treaty') {
        dip.treaties.push({
            id: uid('trt'),
            name: note || `${name} 双边协议/军贸协定`,
            partners: name,
            type: '条约',
            note: '外交页面签署',
        });
        addHistoryLog(state, `外交条约：与【${name}】签署【${note || `${name} 双边协议/军贸协定`}】。`, 'diplomacy');
        showToast(`已与【${name}】签署条约 / 军贸协议`, 'success');
    } else if (action === 'spy') {
        state.espionage.operations.push({
            id: uid('op'),
            target: name,
            targetLevel: 3,
            type: '获取情报',
            spyCount: 1,
            status: 'active',
            progressDays: 0,
            totalDays: 60,
            note: note || '自国际外交页面发起渗透',
        });
        addHistoryLog(state, `情报部署：向【${name}】派遣间谍开展渗透行动。`, 'espionage');
        app.saveState({ immediate: true });
        app.refreshHeader();
        showToast(`已向【${name}】预置间谍行动，正跳转至国内现状页调整细节`, 'success', 3800);
        app.navigate('domestic');
        return;
    }

    if (tensionDelta !== 0) {
        dip.worldTension = clamp(toNumber(dip.worldTension, 25) + tensionDelta, 0, 100);
        const defRes = syncDefconWithTension(state);
        if (defRes.changed) {
            showToast(`全球紧张度 ${dip.worldTension}%：自动切换为 DEFCON ${defRes.level}`, 'info');
        }
    }

    app.saveState({ immediate: true });
    app.refreshHeader();
    renderPageDiplomacy(container, app);
}

export function renderPageDiplomacy(container, app) {
    const state = app.state;
    ensureDipArrays(state);
    const dip = state.diplomacy;
    const tension = clamp(toNumber(dip.worldTension, 25), 0, 100);
    const defcon = DEFCON_LEVELS[state.settings?.defconLevel] || DEFCON_LEVELS[5];

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-globe"></i> 国际外交与宗主关系</h2>
                <p class="hoi4m-muted">仿《钢铁雄心4》外交面板：管理宗主国关系、全球紧张度、对各国直接发起外交行动（结盟/制裁/宣战/议和/条约/派间谍），并编辑国际组织与条约。</p>
            </div>
            <div class="hoi4m-inline-group">
                <span class="hoi4m-badge" style="background:${defcon.color};color:#fff;">${defcon.code} ${defcon.label}</span>
                <span class="hoi4m-badge ${tension >= 60 ? 'hoi4m-badge-danger' : tension >= 30 ? 'hoi4m-badge-accent' : 'hoi4m-badge-ok'}">紧张度 ${tension}%</span>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-dip-go-dom">返回国内现状</button>
            </div>
        </div>

        <!-- 全球紧张度 + 快速外交行动台 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-fire-flame-curved"></i> 全球紧张度与快捷外交行动台</h3>
                <label class="hoi4m-inline-label">
                    全球紧张度：<strong id="hoi4m-dip-tension-val">${tension}%</strong>
                    <input type="range" min="0" max="100" id="hoi4m-dip-tension" value="${tension}" style="width:180px;" />
                    <small class="hoi4m-muted">${state.settings?.autoDefconByTension !== false ? '（自动联动 DEFCON）' : '（当前为手动 DEFCON）'}</small>
                </label>
            </div>
            <div class="hoi4m-row-item" style="flex-wrap:wrap;gap:6px;">
                <input class="hoi4m-input hoi4m-w-md" id="hoi4m-dip-target" placeholder="目标国家名（如 美国 / 俄罗斯 / 日本 / 欧盟）" />
                <input class="hoi4m-input hoi4m-flex-1" id="hoi4m-dip-note" placeholder="外交备注 / 制裁内容 / 条约名（可选）" />
            </div>
            <div class="hoi4m-inline-group" style="margin-top:8px;flex-wrap:wrap;">
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" data-quick-dip="ally"><i class="fa-solid fa-handshake"></i> 结盟 / 改善关系</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-quick-dip="treaty"><i class="fa-solid fa-file-signature"></i> 签署条约 / 军贸</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-quick-dip="rival"><i class="fa-solid fa-bolt"></i> 列为竞争对手</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-warning" data-quick-dip="sanction"><i class="fa-solid fa-ban"></i> 制裁禁运</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-danger" data-quick-dip="war"><i class="fa-solid fa-skull-crossbones"></i> 宣战</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-ok" data-quick-dip="peace"><i class="fa-solid fa-dove"></i> 停战议和</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" data-quick-dip="spy"><i class="fa-solid fa-user-secret"></i> 派遣间谍渗透</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-quick-dip="overlord"><i class="fa-solid fa-crown"></i> 设为宗主国</button>
            </div>
        </section>

        <!-- 宗主国 -->
        <section class="hoi4m-card" style="${dip.overlords.length ? 'border-color:rgba(212,166,58,0.55);' : ''}">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-crown"></i> 宗主国 / 庇护掌控国（${dip.overlords.length}）</h3>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-dip-add-overlord">+ 添加宗主国</button>
            </div>
            <p class="hoi4m-muted" style="margin:0 0 8px;">例如：现代剧本中可将“美国”设为日本或韩国的宗主国/驻军安保主导国；组织收购页也会据此限制或提示宗主国资产。</p>
            <div class="hoi4m-list">
                ${dip.overlords.map((ov, i) => `
                    <div class="hoi4m-row-item" style="flex-wrap:wrap;">
                        <input class="hoi4m-input hoi4m-w-sm" data-arr="overlords" data-idx="${i}" data-k="name" value="${escapeHtml(ov.name)}" placeholder="宗主国名" />
                        <select class="hoi4m-select hoi4m-w-md" data-arr="overlords" data-idx="${i}" data-k="controlLevel">
                            ${renderControlOptions(ov.controlLevel)}
                        </select>
                        <input class="hoi4m-input hoi4m-flex-1" data-arr="overlords" data-idx="${i}" data-k="note" value="${escapeHtml(ov.note || '')}" placeholder="驻军/条约/控制力说明" />
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-warning" data-indep="${i}" title="移除宗主国并记录宣布独立事件">宣布独立 / 解除</button>
                        <button type="button" class="hoi4m-icon-btn" data-del="overlords" data-idx="${i}">✕</button>
                    </div>
                `).join('') || '<p class="hoi4m-muted">当前无宗主国（完全独立主权国家）。</p>'}
            </div>
        </section>

        <!-- 交战国 / 竞争对手 / 盟友 -->
        ${renderCountrySection('当前交战国', 'atWar', dip.atWar, 'fa-skull-crossbones', '#c93838')}
        ${renderCountrySection('竞争对手', 'rivals', dip.rivals, 'fa-bolt', '#d96b27')}
        ${renderCountrySection('当前盟友', 'allies', dip.allies, 'fa-handshake', '#3f9d5f')}

        <!-- 国际组织 / 制裁 / 条约 -->
        <div class="hoi4m-grid-2">
            <section class="hoi4m-card">
                <div class="hoi4m-card-head">
                    <h3><i class="fa-solid fa-building-columns"></i> 国际组织成员资格（${dip.organizations.length}）</h3>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-dip-add-org">+ 添加组织</button>
                </div>
                <div class="hoi4m-list">
                    ${dip.organizations.map((o, i) => `
                        <div class="hoi4m-row-item">
                            <input class="hoi4m-input hoi4m-w-sm" data-arr="organizations" data-idx="${i}" data-k="name" value="${escapeHtml(o.name)}" placeholder="如 联合国/北约/金砖" />
                            <input class="hoi4m-input hoi4m-w-xs" data-arr="organizations" data-idx="${i}" data-k="role" value="${escapeHtml(o.role || '')}" placeholder="席位/身份" />
                            <input class="hoi4m-input hoi4m-flex-1" data-arr="organizations" data-idx="${i}" data-k="note" value="${escapeHtml(o.note || '')}" placeholder="备注" />
                            <button type="button" class="hoi4m-icon-btn" data-del="organizations" data-idx="${i}">✕</button>
                        </div>
                    `).join('') || '<span class="hoi4m-muted">暂无国际组织成员记录</span>'}
                </div>
            </section>

            <section class="hoi4m-card">
                <div class="hoi4m-card-head">
                    <h3><i class="fa-solid fa-ban"></i> 制裁与禁运清单（${dip.sanctions.length}）</h3>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-dip-add-sanc">+ 添加制裁</button>
                </div>
                <div class="hoi4m-list">
                    ${dip.sanctions.map((sc, i) => `
                        <div class="hoi4m-row-item">
                            <select class="hoi4m-select hoi4m-w-xs" data-arr="sanctions" data-idx="${i}" data-k="direction">
                                <option value="imposed" ${sc.direction === 'imposed' ? 'selected' : ''}>本国发起</option>
                                <option value="received" ${sc.direction === 'received' ? 'selected' : ''}>本国遭受</option>
                            </select>
                            <input class="hoi4m-input hoi4m-w-sm" data-arr="sanctions" data-idx="${i}" data-k="target" value="${escapeHtml(sc.target)}" placeholder="对象国家" />
                            <input class="hoi4m-input hoi4m-flex-1" data-arr="sanctions" data-idx="${i}" data-k="content" value="${escapeHtml(sc.content || '')}" placeholder="制裁内容（芯片/能源/金融）" />
                            <button type="button" class="hoi4m-icon-btn" data-del="sanctions" data-idx="${i}">✕</button>
                        </div>
                    `).join('') || '<span class="hoi4m-muted">暂无制裁或禁运</span>'}
                </div>
            </section>
        </div>

        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-file-signature"></i> 外交条约 / 军火贸易 / 租借法案（${dip.treaties.length}）</h3>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-dip-add-treaty">+ 添加条约</button>
            </div>
            <div class="hoi4m-list">
                ${dip.treaties.map((tr, i) => `
                    <div class="hoi4m-row-item">
                        <input class="hoi4m-input hoi4m-w-md" data-arr="treaties" data-idx="${i}" data-k="name" value="${escapeHtml(tr.name)}" placeholder="条约名" />
                        <input class="hoi4m-input hoi4m-w-sm" data-arr="treaties" data-idx="${i}" data-k="partners" value="${escapeHtml(tr.partners || '')}" placeholder="缔约国" />
                        <input class="hoi4m-input hoi4m-flex-1" data-arr="treaties" data-idx="${i}" data-k="note" value="${escapeHtml(tr.note || '')}" placeholder="条款与军贸内容说明" />
                        <button type="button" class="hoi4m-icon-btn" data-del="treaties" data-idx="${i}">✕</button>
                    </div>
                `).join('') || '<span class="hoi4m-muted">暂无外交条约或军火贸易记录</span>'}
            </div>
        </section>
    `;

    // Back button
    container.querySelector('#hoi4m-dip-go-dom')?.addEventListener('click', () => app.navigate('domestic'));

    // Tension slider
    const tensionEl = container.querySelector('#hoi4m-dip-tension');
    tensionEl?.addEventListener('input', () => {
        const val = container.querySelector('#hoi4m-dip-tension-val');
        if (val) val.textContent = `${tensionEl.value}%`;
    });
    tensionEl?.addEventListener('change', () => {
        dip.worldTension = clamp(toNumber(tensionEl.value, 25), 0, 100);
        const defRes = syncDefconWithTension(state);
        if (defRes.changed) {
            showToast(`全球紧张度 ${dip.worldTension}%：自动切换为 DEFCON ${defRes.level}`, 'info');
        }
        app.saveState();
        app.refreshHeader();
        renderPageDiplomacy(container, app);
    });

    // Quick action bar
    container.querySelectorAll('[data-quick-dip]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const target = container.querySelector('#hoi4m-dip-target')?.value || '';
            const note = container.querySelector('#hoi4m-dip-note')?.value || '';
            performDipAction(app, container, btn.dataset.quickDip, target, note);
        });
    });

    // Per-country actions
    container.querySelectorAll('[data-dip-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const [action, key, idxStr] = btn.dataset.dipAct.split(':');
            const item = dip[key]?.[Number(idxStr)];
            if (!item) return;
            performDipAction(app, container, action, item.name, '');
        });
    });

    // Declare independence / remove overlord
    container.querySelectorAll('[data-indep]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.indep);
            const ov = dip.overlords[idx];
            if (!ov) return;
            dip.overlords.splice(idx, 1);
            dip.worldTension = clamp(toNumber(dip.worldTension, 25) + 5, 0, 100);
            syncDefconWithTension(state);
            addHistoryLog(state, `重大外交事件：宣布解除与宗主国【${ov.name}】的依附关系，争取完全主权独立（紧张度 +5%）。`, 'danger');
            app.saveState({ immediate: true });
            app.refreshHeader();
            showToast(`已解除与【${ov.name}】的宗主关系（紧张度 +5%）`, 'warning', 4200);
            renderPageDiplomacy(container, app);
        });
    });

    // Add buttons
    const addPairs = [
        ['#hoi4m-dip-add-overlord', () => dip.overlords.push({ id: uid('ovl'), name: '新宗主国', controlLevel: CONTROL_LEVELS[0], note: '' })],
        ['[data-add-dip="atWar"]', () => dip.atWar.push({ id: uid('dip'), name: '交战国名', note: '' })],
        ['[data-add-dip="rivals"]', () => dip.rivals.push({ id: uid('dip'), name: '竞争对手名', note: '' })],
        ['[data-add-dip="allies"]', () => dip.allies.push({ id: uid('dip'), name: '盟友国名', note: '' })],
        ['#hoi4m-dip-add-org', () => dip.organizations.push({ id: uid('org'), name: '新国际组织', role: '成员国', status: 'active', note: '' })],
        ['#hoi4m-dip-add-sanc', () => dip.sanctions.push({ id: uid('sanc'), direction: 'imposed', target: '目标国', content: '', note: '' })],
        ['#hoi4m-dip-add-treaty', () => dip.treaties.push({ id: uid('trt'), name: '新条约/军贸协议', partners: '', type: '条约', note: '' })],
    ];
    for (const [sel, fn] of addPairs) {
        container.querySelector(sel)?.addEventListener('click', () => {
            fn();
            app.saveState();
            renderPageDiplomacy(container, app);
        });
    }

    // Inline edits
    container.querySelectorAll('[data-arr]').forEach((el) => {
        el.addEventListener('change', () => {
            const list = dip[el.dataset.arr];
            const item = list?.[Number(el.dataset.idx)];
            if (!item) return;
            item[el.dataset.k] = el.value;
            app.saveState();
        });
    });

    // Deletes
    container.querySelectorAll('[data-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const list = dip[btn.dataset.del];
            if (!Array.isArray(list)) return;
            list.splice(Number(btn.dataset.idx), 1);
            app.saveState();
            renderPageDiplomacy(container, app);
        });
    });
}

function renderControlOptions(current) {
    const cur = current || CONTROL_LEVELS[0];
    const list = CONTROL_LEVELS.includes(cur) ? CONTROL_LEVELS : [cur, ...CONTROL_LEVELS];
    return list.map((lv) => `<option value="${escapeHtml(lv)}" ${lv === cur ? 'selected' : ''}>${escapeHtml(lv)}</option>`).join('');
}

function renderCountrySection(title, key, list, icon, accent) {
    return `
        <section class="hoi4m-card" style="border-left:3px solid ${accent};">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid ${icon}" style="color:${accent};"></i> ${title}（${list.length}）</h3>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-add-dip="${key}">+ 添加</button>
            </div>
            <div class="hoi4m-list">
                ${list.map((c, i) => `
                    <div class="hoi4m-subcard" style="padding:8px 10px;">
                        <div class="hoi4m-row-item" style="flex-wrap:wrap;gap:6px;">
                            <input class="hoi4m-input hoi4m-w-sm" data-arr="${key}" data-idx="${i}" data-k="name" value="${escapeHtml(c.name)}" placeholder="国家名" />
                            <input class="hoi4m-input hoi4m-flex-1" data-arr="${key}" data-idx="${i}" data-k="note" value="${escapeHtml(c.note || '')}" placeholder="关系说明" />
                            <div class="hoi4m-inline-group" style="flex-wrap:wrap;gap:4px;">
                                ${key === 'atWar' ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-ok" data-dip-act="peace:${key}:${i}">停战议和</button>` : ''}
                                ${key === 'rivals' ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" data-dip-act="ally:${key}:${i}">结盟改善</button>` : ''}
                                ${key !== 'atWar' ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-dip-act="treaty:${key}:${i}">条约/军贸</button>` : ''}
                                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-warning" data-dip-act="sanction:${key}:${i}">制裁禁运</button>
                                ${key === 'allies' ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-dip-act="rival:${key}:${i}">列为对手</button>` : ''}
                                ${key !== 'atWar' ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-danger" data-dip-act="war:${key}:${i}">宣战</button>` : ''}
                                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" data-dip-act="spy:${key}:${i}" title="预置间谍渗透行动"><i class="fa-solid fa-user-secret"></i> 派间谍</button>
                                <button type="button" class="hoi4m-icon-btn" data-del="${key}" data-idx="${i}" title="移除">✕</button>
                            </div>
                        </div>
                    </div>
                `).join('') || '<p class="hoi4m-muted">暂无</p>'}
            </div>
        </section>
    `;
}
