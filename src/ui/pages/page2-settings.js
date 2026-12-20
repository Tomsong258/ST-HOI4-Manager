/**
 * Page 2: Settings, DEFCON Mode, AI Country Initialization, Lorebook Sync & Snapshots
 */

import { getRecentChatContext, initializeCountryFromAI, runTurnUpdateFromAI } from '../../actions.js';
import { DEFCON_LEVELS } from '../../constants.js';
import { advanceDays, getDefconFromTension, syncDefconWithTension } from '../../engine.js';
import { buildCompactStateSummary, readCharacterLorebookInfo, syncStateToLorebook } from '../../lorebook.js';
import {
    buildCabinetPoolPrompts,
    buildCivilianBuildingsPrompts,
    buildDecisionsPrompts,
    buildEquipmentPrompts,
    buildEspionagePrompts,
    buildExtendTechTreePrompts,
    buildFocusTreePrompts,
    buildInitCountryPrompts,
    buildMegaprojectsPrompts,
    buildMiosPrompts,
    buildSpaceProgramPrompts,
    buildSpecialProjectsPrompts,
    buildTechTreePrompts,
    buildTurnUpdatePrompts,
    buildWarfareBattlePrompts,
    buildWarfareGeneratePrompts,
    buildWorldNewsPrompts,
    withWorldLore,
} from '../../prompts.js';
import { createSnapshot, restoreSnapshot } from '../../state.js';
import { escapeHtml, showModal, showToast } from '../../utils/dom.js';

let activePromptTab = 'init';

export function renderPage2Settings(container, app) {
    const state = app.state;
    const s = state.settings;
    const currentDefcon = DEFCON_LEVELS[s.defconLevel] || DEFCON_LEVELS[5];
    const snaps = [...(state.snapshots || [])].reverse();

    container.innerHTML = `
        <div class="hoi4m-page-head">
            <h2><i class="fa-solid fa-sliders"></i> 国家初始化与世界书设置</h2>
            <p class="hoi4m-muted">输入要扮演的国家并发送格式提示词给 AI 自动填表；系统开关开启后，将以多条目结构化 Markdown 写入当前聊天的世界书，供主模型长期记忆。</p>
        </div>

        <div class="hoi4m-card">
            <h3><i class="fa-solid fa-flag"></i> 开局填表与世界书同步</h3>
            <div class="hoi4m-grid-2">
                <div class="hoi4m-field">
                    <label>想扮演的国家</label>
                    <input type="text" class="hoi4m-input" id="hoi4m-set-country" value="${escapeHtml(s.countryName)}" placeholder="例如：美利坚合众国 / 中华人民共和国 / 日本" />
                </div>
                <div class="hoi4m-field">
                    <label>剧本起始时间</label>
                    <input type="text" class="hoi4m-input" id="hoi4m-set-date" value="${escapeHtml(s.scenarioDate)}" placeholder="例如：2026-01-01" />
                </div>
                <div class="hoi4m-field hoi4m-span-2">
                    <label>补充背景要求（可选）</label>
                    <textarea class="hoi4m-textarea" id="hoi4m-set-extra" rows="2" placeholder="例如：采用架空时间线、某条约未签署、强调2025年真实数据锚点等">${escapeHtml(s.extraPrompt)}</textarea>
                </div>

                <div class="hoi4m-field">
                    <label>系统开关（写入聊天世界书）</label>
                    <label class="hoi4m-switch">
                        <input type="checkbox" id="hoi4m-set-enabled" ${s.enabled ? 'checked' : ''} />
                        <span>${s.enabled ? '已开启：填表/更新后自动同步至聊天世界书' : '已关闭：不向世界书注入任何条目'}</span>
                    </label>
                </div>

                <div class="hoi4m-field">
                    <label>世界书注入策略（防遗忘 vs 省 Token）</label>
                    <label class="hoi4m-switch">
                        <input type="checkbox" id="hoi4m-set-allconst" ${s.allConstant !== false ? 'checked' : ''} />
                        <span>${s.allConstant !== false ? '全部 7 条常驻（推荐：每轮推演必参考全部已填数据）' : '按关键词触发（省 Token：总览/国策/DEFCON 常驻，其余按词触发）'}</span>
                    </label>
                </div>

                <div class="hoi4m-field hoi4m-span-2">
                    <label>读取当前角色卡世界书（异世界 / 架空 / 奇幻 / 科幻剧本专用）</label>
                    <div class="hoi4m-inline-group" style="flex-wrap:wrap;gap:10px;align-items:center;">
                        <label class="hoi4m-switch" style="flex:1;min-width:260px;">
                            <input type="checkbox" id="hoi4m-set-charlore" ${s.includeCharLorebook ? 'checked' : ''} />
                            <span>${s.includeCharLorebook ? '已开启：调用 AI 时自动注入角色卡/聊天绑定的非 [HOI4] 世界书条目' : '已关闭：按现实地球/剧本上下文推演（异世界剧本建议开启）'}</span>
                        </label>
                        <div class="hoi4m-inline-group" style="gap:6px;align-items:center;">
                            <span class="hoi4m-muted" style="font-size:12px;">字符上限</span>
                            <input type="number" class="hoi4m-input" id="hoi4m-set-charlore-max" min="1000" max="32000" step="500" style="width:96px;" value="${escapeHtml(s.charLorebookMaxChars ?? 8000)}" />
                        </div>
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-btn-preview-charlore">
                            <i class="fa-solid fa-magnifying-glass"></i> 检测并预览角色卡世界书
                        </button>
                    </div>
                    <small class="hoi4m-muted">自动跳过本插件写入的 <code>[HOI4]</code> 条目与已禁用条目；优先级：常驻条目 → order 越小越优先。开启后会同步注入全部 18 个 AI 生成与推演提示词。</small>
                </div>

                <div class="hoi4m-field">
                    <label>发送上下文条目数（最近 N 条消息）</label>
                    <input type="number" class="hoi4m-input" id="hoi4m-set-ctx" min="0" max="100" value="${escapeHtml(s.contextMessages)}" />
                </div>

                <div class="hoi4m-field">
                    <label>自动更新间隔回合数（0 = 关闭自动触发）</label>
                    <input type="number" class="hoi4m-input" id="hoi4m-set-interval" min="0" max="100" value="${escapeHtml(s.autoUpdateInterval)}" />
                    <small class="hoi4m-muted">当前已累计 <strong>${s.turnsSinceUpdate || 0}</strong> 回合未结算（到达后将静默调 API 并按 AI 判断天数推进）。</small>
                </div>

                <div class="hoi4m-field">
                    <label>快捷推进天数（本地硬公式结算）</label>
                    <div class="hoi4m-inline-group">
                        <button type="button" class="hoi4m-btn hoi4m-btn-secondary" data-adv-days="1">+1 天</button>
                        <button type="button" class="hoi4m-btn hoi4m-btn-secondary" data-adv-days="7">+7 天</button>
                        <button type="button" class="hoi4m-btn hoi4m-btn-secondary" data-adv-days="30">+30 天</button>
                    </div>
                </div>
            </div>

            <div class="hoi4m-action-bar">
                <button type="button" class="hoi4m-btn hoi4m-btn-primary" id="hoi4m-btn-init-ai">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 初始化填表（页3国内+页4外交+页7科技树）
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-accent" id="hoi4m-btn-turn-update">
                    <i class="fa-solid fa-rotate"></i> 立即读取聊天并结算回合
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-secondary" id="hoi4m-btn-sync-lore">
                    <i class="fa-solid fa-book"></i> 手动同步世界书
                </button>
            </div>
        </div>

        <div class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-radiation"></i> 当前 AI 推演 DEFCON 戒备模式</h3>
                <div class="hoi4m-inline-group">
                    <span class="hoi4m-muted">全球紧张度：<strong>${Math.round(state.diplomacy?.worldTension ?? 0)}%</strong></span>
                    <label class="hoi4m-switch">
                        <input type="checkbox" id="hoi4m-set-autodefcon" ${s.autoDefconByTension !== false ? 'checked' : ''} />
                        <span>${s.autoDefconByTension !== false ? '自动随紧张度切换（点击档位可切回手动）' : '手动上帝模式'}</span>
                    </label>
                    <span class="hoi4m-badge" style="background:${currentDefcon.color}">${currentDefcon.code} ${currentDefcon.label}</span>
                </div>
            </div>
            <div class="hoi4m-muted" style="margin-bottom:8px;">自动切换阈值：0–20% → DEFCON 5｜21–40% → DEFCON 4｜41–60% → DEFCON 3｜61–80% → DEFCON 2｜81–100% → DEFCON 1（当前紧张度对应 <strong>DEFCON ${getDefconFromTension(state.diplomacy?.worldTension ?? 0)}</strong>）</div>
            <div class="hoi4m-defcon-grid">
                ${[5, 4, 3, 2, 1].map((lv) => {
                    const d = DEFCON_LEVELS[lv];
                    const active = Number(s.defconLevel) === lv;
                    return `
                        <button type="button" class="hoi4m-defcon-card ${active ? 'is-active' : ''}" data-defcon="${lv}" style="--defcon-color:${d.color}">
                            <div class="hoi4m-defcon-title">${d.code} · ${d.label}</div>
                            <div class="hoi4m-defcon-short">${escapeHtml(d.short)}</div>
                        </button>
                    `;
                }).join('')}
            </div>
            <div class="hoi4m-defcon-preview">
                <strong>当前注入世界书的 DEFCON 提示词：</strong>
                <p>${escapeHtml(currentDefcon.prompt)}</p>
            </div>
        </div>

        <div class="hoi4m-card">
            <details class="hoi4m-details" id="hoi4m-prompt-details" open>
                <summary><i class="fa-solid fa-code"></i> 查看 / 自定义发给 AI 的提示词（可直接修改）</summary>
                <div class="hoi4m-tabs" style="margin:10px 0 8px;">
                    ${renderPromptTab('init', '开局填表', state.customPrompts)}
                    ${renderPromptTab('turn', '回合结算', state.customPrompts)}
                    ${renderPromptTab('focus', '主国策树', state.customPrompts)}
                    ${renderPromptTab('hiddenFocus', '隐藏国策树', state.customPrompts)}
                    ${renderPromptTab('techtree', '科技树生成', state.customPrompts)}
                    ${renderPromptTab('techtreeExtend', '科技树拓展', state.customPrompts)}
                    ${renderPromptTab('equipment', '装备设计', state.customPrompts)}
                    ${renderPromptTab('civilianBuildings', '常规建筑', state.customPrompts)}
                    ${renderPromptTab('megaprojects', '超级工程', state.customPrompts)}
                    ${renderPromptTab('espionage', '情报机构', state.customPrompts)}
                    ${renderPromptTab('space', '太空计划', state.customPrompts)}
                    ${renderPromptTab('special', '特殊计划', state.customPrompts)}
                    ${renderPromptTab('decisions', '国家决议', state.customPrompts)}
                    ${renderPromptTab('news', '世界新闻', state.customPrompts)}
                    ${renderPromptTab('cabinetPool', '内阁备选', state.customPrompts)}
                    ${renderPromptTab('mios', '军工巨头', state.customPrompts)}
                    ${renderPromptTab('warfare', '战区兵牌', state.customPrompts)}
                    ${renderPromptTab('warfareBattle', '战局推演', state.customPrompts)}
                </div>
                <div class="hoi4m-prompt-box" id="hoi4m-prompt-preview-wrap">
                    <div class="hoi4m-card-head" style="margin-bottom:4px;">
                        <span class="hoi4m-muted"><strong>System Prompt：</strong><span id="hoi4m-prompt-override-badge"></span></span>
                        <div class="hoi4m-inline-group">
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-save-prompt">
                                <i class="fa-solid fa-floppy-disk"></i> 保存为自定义
                            </button>
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-reset-prompt">
                                <i class="fa-solid fa-rotate-left"></i> 恢复默认
                            </button>
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-copy-prompt">
                                <i class="fa-regular fa-copy"></i> 复制
                            </button>
                        </div>
                    </div>
                    <textarea class="hoi4m-textarea hoi4m-prompt-editor" id="hoi4m-prompt-sys" rows="8"></textarea>
                    <div class="hoi4m-muted" style="margin:8px 0 4px;"><strong>User Prompt：</strong>（保存自定义后，若保留 <code>{{COUNTRY}}</code>、<code>{{DATE}}</code>、<code>{{DEFCON}}</code>、<code>{{STATE}}</code>、<code>{{CHAT}}</code>、<code>{{WORLD_LORE}}</code> 占位符会在调用时自动替换；开启“读取角色卡世界书”但未写 <code>{{WORLD_LORE}}</code> 时也会自动前置注入）</div>
                    <textarea class="hoi4m-textarea hoi4m-prompt-editor" id="hoi4m-prompt-user" rows="12"></textarea>
                </div>
            </details>
        </div>

        <div class="hoi4m-grid-2">
            <div class="hoi4m-card">
                <div class="hoi4m-card-head">
                    <h3><i class="fa-solid fa-clock-rotate-left"></i> 存档快照（防 AI 改崩）</h3>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-btn-snap">新建快照</button>
                </div>
                <div class="hoi4m-snap-list">
                    ${snaps.length === 0 ? '<p class="hoi4m-muted">暂无快照</p>' : snaps.map((sn) => `
                        <div class="hoi4m-snap-item">
                            <div>
                                <strong>${escapeHtml(sn.label)}</strong>
                                <small class="hoi4m-muted">${escapeHtml(sn.date)} · ${new Date(sn.savedAt).toLocaleString('zh-CN')}</small>
                            </div>
                            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" data-restore-snap="${escapeHtml(sn.id)}">回滚</button>
                        </div>
                    `).join('')}
                </div>
            </div>

            <div class="hoi4m-card">
                <h3><i class="fa-solid fa-file-export"></i> 导入 / 导出 JSON 存档</h3>
                <p class="hoi4m-muted">每个聊天独立存档；也可导出本地备份或迁移至其他聊天。</p>
                <div class="hoi4m-action-bar">
                    <button type="button" class="hoi4m-btn hoi4m-btn-secondary" id="hoi4m-btn-export">
                        <i class="fa-solid fa-download"></i> 导出当前存档 JSON
                    </button>
                    <label class="hoi4m-btn hoi4m-btn-secondary" style="cursor:pointer;">
                        <i class="fa-solid fa-upload"></i> 导入 JSON
                        <input type="file" id="hoi4m-file-import" accept=".json,application/json" style="display:none;" />
                    </label>
                </div>
                ${s.lastUpdatedAt ? `<p class="hoi4m-muted" style="margin-top:8px;">最近更新：${new Date(s.lastUpdatedAt).toLocaleString('zh-CN')}</p>` : ''}
            </div>
        </div>
    `;

    const buildDefaultForTab = (tab) => {
        const chatContextText = getRecentChatContext(s.contextMessages ?? 10);
        if (tab === 'turn') {
            return buildTurnUpdatePrompts({
                stateSummaryMarkdown: buildCompactStateSummary(state),
                chatContextText,
                defconLevel: s.defconLevel || 5,
            });
        }
        if (tab === 'focus') return buildFocusTreePrompts({ state, hidden: false });
        if (tab === 'hiddenFocus') return buildFocusTreePrompts({ state, hidden: true, reason: state.focusTree?.hiddenTreeReason || '（示例：遭遇核打击或政变）' });
        if (tab === 'techtree') return buildTechTreePrompts({ state });
        if (tab === 'techtreeExtend') return buildExtendTechTreePrompts({ state });
        if (tab === 'equipment') return buildEquipmentPrompts({ state, scope: 'all' });
        if (tab === 'civilianBuildings') return buildCivilianBuildingsPrompts({ state });
        if (tab === 'megaprojects') return buildMegaprojectsPrompts({ state });
        if (tab === 'espionage') return buildEspionagePrompts({ state });
        if (tab === 'space') return buildSpaceProgramPrompts({ state });
        if (tab === 'special') return buildSpecialProjectsPrompts({ state });
        if (tab === 'decisions') return buildDecisionsPrompts({ state });
        if (tab === 'news') return buildWorldNewsPrompts({ state, chatContextText });
        if (tab === 'cabinetPool') return buildCabinetPoolPrompts({ state });
        if (tab === 'mios') return buildMiosPrompts({ state });
        if (tab === 'warfare') return buildWarfareGeneratePrompts({ state });
        if (tab === 'warfareBattle') return buildWarfareBattlePrompts({ state, unitSummaries: '（在交战面板点击推演时会注入实时硬公式战力）', chatContextText });
        return buildInitCountryPrompts({
            countryName: s.countryName || '（未填写国家名）',
            scenarioDate: s.scenarioDate || '2026-01-01',
            defconLevel: s.defconLevel || 5,
            extraPrompt: s.extraPrompt || '',
            chatContextText,
        });
    };

    let cachedCharLoreText = '';
    const loadCharLoreCache = async () => {
        if (!s.includeCharLorebook) {
            cachedCharLoreText = '';
            return null;
        }
        try {
            const info = await readCharacterLorebookInfo(state);
            cachedCharLoreText = info.text || '';
            return info;
        } catch {
            cachedCharLoreText = '';
            return null;
        }
    };

    const refreshPromptPreview = () => {
        if (!state.customPrompts) state.customPrompts = {};
        const override = state.customPrompts[activePromptTab];
        const hasOverride = Boolean(override && (override.systemPrompt?.trim() || override.userPrompt?.trim()));
        const rawBuilt = buildDefaultForTab(activePromptTab);
        const built = s.includeCharLorebook && cachedCharLoreText
            ? withWorldLore(rawBuilt, cachedCharLoreText)
            : rawBuilt;
        const sysEl = container.querySelector('#hoi4m-prompt-sys');
        const userEl = container.querySelector('#hoi4m-prompt-user');
        const badgeEl = container.querySelector('#hoi4m-prompt-override-badge');
        if (sysEl) sysEl.value = hasOverride ? (override.systemPrompt ?? built.systemPrompt) : built.systemPrompt;
        if (userEl) userEl.value = hasOverride ? (override.userPrompt ?? built.userPrompt) : built.userPrompt;
        if (badgeEl) {
            const baseBadge = hasOverride
                ? '<span class="hoi4m-badge hoi4m-badge-accent">已使用自定义提示词</span>'
                : '<span class="hoi4m-badge">当前为默认动态模板</span>';
            const loreBadge = s.includeCharLorebook
                ? (cachedCharLoreText
                    ? ' <span class="hoi4m-badge hoi4m-badge-accent">已注入角色卡世界书</span>'
                    : ' <span class="hoi4m-badge">世界书开关已开（未检测到条目或加载中）</span>')
                : '';
            badgeEl.innerHTML = baseBadge + loreBadge;
        }
    };
    refreshPromptPreview();
    if (s.includeCharLorebook) {
        loadCharLoreCache().then(() => {
            if (container.isConnected) refreshPromptPreview();
        });
    }

    container.querySelectorAll('[data-prompt-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            activePromptTab = btn.dataset.promptTab;
            container.querySelectorAll('[data-prompt-tab]').forEach((b) => b.classList.toggle('is-active', b === btn));
            refreshPromptPreview();
        });
    });

    container.querySelector('#hoi4m-save-prompt')?.addEventListener('click', () => {
        if (!state.customPrompts) state.customPrompts = {};
        const sysVal = container.querySelector('#hoi4m-prompt-sys')?.value || '';
        const userVal = container.querySelector('#hoi4m-prompt-user')?.value || '';
        state.customPrompts[activePromptTab] = { systemPrompt: sysVal, userPrompt: userVal };
        app.saveState({ immediate: true });
        renderPage2Settings(container, app);
        showToast('已保存当前标签页的自定义提示词', 'success');
    });

    container.querySelector('#hoi4m-reset-prompt')?.addEventListener('click', () => {
        if (state.customPrompts && state.customPrompts[activePromptTab]) {
            delete state.customPrompts[activePromptTab];
            app.saveState({ immediate: true });
        }
        renderPage2Settings(container, app);
        showToast('已恢复默认提示词模板', 'info');
    });

    container.querySelector('#hoi4m-copy-prompt')?.addEventListener('click', async () => {
        const sys = container.querySelector('#hoi4m-prompt-sys')?.value || '';
        const usr = container.querySelector('#hoi4m-prompt-user')?.value || '';
        const text = `=== SYSTEM PROMPT ===\n${sys}\n\n=== USER PROMPT ===\n${usr}`;
        try {
            await navigator.clipboard.writeText(text);
            showToast('已复制当前提示词到剪贴板', 'success');
        } catch {
            showToast('复制失败，请手动选中复制', 'warning');
        }
    });

    const bindSetting = (id, fn) => {
        container.querySelector(id)?.addEventListener('change', (e) => {
            fn(e.target);
            app.saveState();
            app.refreshHeader();
            refreshPromptPreview();
        });
    };
    bindSetting('#hoi4m-set-country', (el) => { s.countryName = el.value.trim(); });
    bindSetting('#hoi4m-set-date', (el) => { s.scenarioDate = el.value.trim() || '2026-01-01'; });
    bindSetting('#hoi4m-set-extra', (el) => { s.extraPrompt = el.value; });
    bindSetting('#hoi4m-set-enabled', (el) => {
        s.enabled = el.checked;
        el.nextElementSibling.textContent = s.enabled ? '已开启：填表/更新后自动同步至聊天世界书' : '已关闭：不向世界书注入任何条目';
    });
    bindSetting('#hoi4m-set-allconst', (el) => {
        s.allConstant = el.checked;
        el.nextElementSibling.textContent = s.allConstant
            ? '全部 7 条常驻（推荐：每轮推演必参考全部已填数据）'
            : '按关键词触发（省 Token：总览/国策/DEFCON 常驻，其余按词触发）';
    });
    container.querySelector('#hoi4m-set-charlore')?.addEventListener('change', async (e) => {
        s.includeCharLorebook = e.target.checked;
        e.target.nextElementSibling.textContent = s.includeCharLorebook
            ? '已开启：调用 AI 时自动注入角色卡/聊天绑定的非 [HOI4] 世界书条目'
            : '已关闭：按现实地球/剧本上下文推演（异世界剧本建议开启）';
        app.saveState({ immediate: true });
        await loadCharLoreCache();
        if (container.isConnected) refreshPromptPreview();
        if (s.includeCharLorebook) {
            showToast(cachedCharLoreText ? '已开启角色卡世界书注入并加载条目' : '已开启，但当前角色卡/聊天暂未检测到非 [HOI4] 世界书条目', cachedCharLoreText ? 'success' : 'warning');
        } else {
            showToast('已关闭角色卡世界书注入', 'info');
        }
    });
    container.querySelector('#hoi4m-set-charlore-max')?.addEventListener('change', async (e) => {
        const clamped = Math.min(32000, Math.max(1000, Math.round(Number(e.target.value) || 8000)));
        s.charLorebookMaxChars = clamped;
        e.target.value = clamped;
        app.saveState();
        if (s.includeCharLorebook) {
            await loadCharLoreCache();
            if (container.isConnected) refreshPromptPreview();
        }
    });
    container.querySelector('#hoi4m-btn-preview-charlore')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 读取中...';
        try {
            const info = await readCharacterLorebookInfo(state);
            if (!info.bookNames.length) {
                showToast('当前角色卡和聊天未绑定任何世界书', 'warning');
                return;
            }
            if (!info.entryCount || !info.text) {
                showToast(`已检测到世界书「${info.bookNames.join('、')}」，但没有可用的非 [HOI4] 已启用条目`, 'warning');
                return;
            }
            if (s.includeCharLorebook) {
                cachedCharLoreText = info.text;
                if (container.isConnected) refreshPromptPreview();
            }
            await showModal({
                title: `角色卡世界书预览（${info.bookNames.join('、')}）`,
                bodyHtml: `
                    <p class="hoi4m-muted" style="margin-bottom:8px;">
                        检测到世界书：<strong>${escapeHtml(info.bookNames.join('、'))}</strong>｜
                        共 <strong>${info.entryCount}</strong> 条可用设定，本次注入 <strong>${info.includedCount ?? info.entryCount}</strong> 条，
                        约 <strong>${info.charCount}</strong> 字${info.truncated ? '（<span style="color:#f59e0b;">已按上限截断</span>）' : ''}。
                    </p>
                    <pre style="max-height:55vh;overflow:auto;white-space:pre-wrap;word-break:break-word;background:rgba(0,0,0,0.28);padding:10px;border-radius:6px;font-size:12px;line-height:1.5;border:1px solid rgba(255,255,255,0.12);">${escapeHtml(info.text)}</pre>
                `,
                buttons: [{ label: '关闭', value: true, variant: 'secondary' }],
            });
        } catch (err) {
            showToast(`读取角色卡世界书失败：${err.message}`, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });
    bindSetting('#hoi4m-set-ctx', (el) => { s.contextMessages = Math.max(0, Number(el.value) || 0); });
    bindSetting('#hoi4m-set-interval', (el) => { s.autoUpdateInterval = Math.max(0, Number(el.value) || 0); });

    container.querySelector('#hoi4m-set-autodefcon')?.addEventListener('change', (e) => {
        s.autoDefconByTension = e.target.checked;
        if (s.autoDefconByTension) {
            const res = syncDefconWithTension(state);
            showToast(res.changed ? `已开启自动切换：当前紧张度对应 DEFCON ${res.level}` : `已开启自动随紧张度切换（当前 DEFCON ${res.level}）`, 'info');
        } else {
            showToast('已切换为手动 DEFCON 模式', 'info');
        }
        app.saveState({ immediate: true });
        app.refreshHeader();
        renderPage2Settings(container, app);
    });

    container.querySelectorAll('[data-defcon]').forEach((btn) => {
        btn.addEventListener('click', () => {
            s.defconLevel = Number(btn.getAttribute('data-defcon'));
            if (s.autoDefconByTension) {
                s.autoDefconByTension = false;
                showToast(`已切回手动模式并设为 ${DEFCON_LEVELS[s.defconLevel].code} · ${DEFCON_LEVELS[s.defconLevel].label}`, 'info');
            } else {
                showToast(`已切换至 ${DEFCON_LEVELS[s.defconLevel].code} · ${DEFCON_LEVELS[s.defconLevel].label}`, 'info');
            }
            app.saveState({ immediate: true });
            app.refreshHeader();
            renderPage2Settings(container, app);
        });
    });

    container.querySelectorAll('[data-adv-days]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const days = Number(btn.getAttribute('data-adv-days'));
            const summary = advanceDays(state, days);
            app.saveState({ immediate: true });
            app.refreshHeader();
            app.handleAlerts(summary.alerts);
            showToast(`已推进 ${days} 天 → ${summary.newDate}${summary.events.length ? '｜' + summary.events.slice(0, 2).join('、') : ''}`, 'success', 4200);
            renderPage2Settings(container, app);
        });
    });

    container.querySelector('#hoi4m-btn-init-ai')?.addEventListener('click', async (e) => {
        s.countryName = container.querySelector('#hoi4m-set-country').value.trim();
        s.scenarioDate = container.querySelector('#hoi4m-set-date').value.trim() || '2026-01-01';
        s.extraPrompt = container.querySelector('#hoi4m-set-extra').value;
        app.saveState({ immediate: true });
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> AI 正在填表...';
        try {
            const { loreResult } = await initializeCountryFromAI(app);
            app.refreshHeader();
            showToast(
                loreResult.skipped
                    ? `已完成【${state.overview.countryName}】填表（系统开关关闭，未写入世界书）`
                    : `填表完成并同步至世界书「${loreResult.bookName}」(${loreResult.totalEntries} 条)`,
                'success',
                4800,
            );
            app.navigate('domestic');
        } catch (err) {
            showToast(`初始化失败：${err.message}`, 'error', 5200);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-btn-turn-update')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 正在结算...';
        try {
            const res = await runTurnUpdateFromAI(app, { silent: false });
            app.refreshHeader();
            app.handleAlerts(res.advSummary?.alerts || []);
            showToast(`已结算 +${res.daysPassed} 天：${res.summary || '状态已更新'}`, 'success', 4800);
            renderPage2Settings(container, app);
        } catch (err) {
            showToast(`回合结算失败：${err.message}`, 'error', 5200);
        } finally {
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-btn-sync-lore')?.addEventListener('click', async () => {
        try {
            const res = await syncStateToLorebook(state);
            if (res.skipped) showToast(res.reason, 'warning');
            else showToast(`已同步至世界书「${res.bookName}」（新建 ${res.createdCount} / 更新 ${res.updatedCount}）`, 'success');
        } catch (err) {
            showToast(`同步失败：${err.message}`, 'error');
        }
    });

    container.querySelector('#hoi4m-btn-snap')?.addEventListener('click', () => {
        createSnapshot(state, `手动快照 (${state.overview?.date || ''})`);
        app.saveState({ immediate: true });
        renderPage2Settings(container, app);
        showToast('已创建存档快照', 'success');
    });

    container.querySelectorAll('[data-restore-snap]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const ok = await showModal({
                title: '确认回滚快照',
                bodyHtml: '<p>将当前国家状态恢复至所选快照，未保存的更改将被覆盖。</p>',
                buttons: [
                    { label: '取消', value: false, variant: 'secondary' },
                    { label: '确认回滚', value: true, variant: 'danger' },
                ],
            });
            if (!ok) return;
            const restored = restoreSnapshot(state, btn.getAttribute('data-restore-snap'));
            if (restored) {
                app.replaceState(restored);
                showToast('已回滚至所选快照', 'success');
                renderPage2Settings(container, app);
            }
        });
    });

    container.querySelector('#hoi4m-btn-export')?.addEventListener('click', () => {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `HOI4_${(state.overview?.countryName || 'save').replace(/\s+/g, '_')}_${state.overview?.date || ''}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('已导出 JSON 存档', 'success');
    });

    container.querySelector('#hoi4m-file-import')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const json = JSON.parse(text);
            app.replaceState(json);
            showToast('已导入存档 JSON', 'success');
            renderPage2Settings(container, app);
        } catch (err) {
            showToast(`导入失败：${err.message}`, 'error');
        }
    });
}

function renderPromptTab(key, label, customPrompts) {
    const isCustom = Boolean(customPrompts?.[key] && (customPrompts[key].systemPrompt?.trim() || customPrompts[key].userPrompt?.trim()));
    return `<button type="button" class="hoi4m-tab ${activePromptTab === key ? 'is-active' : ''}" data-prompt-tab="${key}">${label}${isCustom ? ' ★' : ''}</button>`;
}
