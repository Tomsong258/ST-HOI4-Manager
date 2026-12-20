/**
 * ST-HOI4-Manager - High-level AI workflows (init country, turn update, focus tree generation)
 */

import { callLLM, parseJsonFromLLM } from './api.js';
import { CABINET_ROLES } from './constants.js';
import {
    advanceDays,
    applySocialRiftChange,
    computeUnitCombatStats,
    getEquipmentEraBaselineStats,
    recomputeFocusAvailability,
    syncDefconWithTension,
    syncUnitTrainingLabel,
} from './engine.js';
import { buildCompactStateSummary, readCharacterLorebookInfo, syncStateToLorebook } from './lorebook.js';
import {
    buildAcquisitionsPrompts,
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
    formatWorldLoreBlock,
    resolvePromptWithOverride,
    withWorldLore,
} from './prompts.js';
import { addHistoryLog, createSnapshot, getSTContext, saveChatState } from './state.js';
import { clamp, toNumber, uid } from './utils/dom.js';

export function getRecentChatContext(count = 10) {
    const n = Math.max(0, Math.round(toNumber(count, 10)));
    if (n <= 0) return '';
    const ctx = getSTContext();
    const chat = ctx?.chat;
    if (!Array.isArray(chat) || chat.length === 0) return '';
    return chat
        .slice(-n)
        .map((m) => {
            const who = m.is_user ? (m.name || '玩家') : (m.name || 'AI');
            const text = String(m.mes || '').replace(/\s+/g, ' ').trim();
            return `[${who}] ${text.slice(0, 900)}`;
        })
        .join('\n');
}

async function getWorldLoreText(state) {
    if (!state?.settings?.includeCharLorebook) return '';
    try {
        const info = await readCharacterLorebookInfo(state);
        return info?.text || '';
    } catch {
        return '';
    }
}

function finalizePrompts(defaults, override, vars, worldLoreText) {
    const withLore = withWorldLore(defaults, worldLoreText);
    const resolved = resolvePromptWithOverride(withLore, override, {
        ...vars,
        WORLD_LORE: formatWorldLoreBlock(worldLoreText),
    });
    // Guardrail: if custom override omitted {{WORLD_LORE}} while the lorebook switch is ON, prepend it cleanly
    if (worldLoreText && override?.userPrompt?.trim() && !override.userPrompt.includes('{{WORLD_LORE}}') && !resolved.userPrompt.includes('当前角色卡 / 异世界设定世界书')) {
        return withWorldLore(resolved, worldLoreText);
    }
    return resolved;
}

export async function initializeCountryFromAI(app) {
    const state = app.state;
    const countryName = String(state.settings?.countryName || '').trim();
    if (!countryName) throw new Error('请先在设置页填写想扮演的国家名称');
    const scenarioDate = String(state.settings?.scenarioDate || '2026-01-01').trim();
    const chatContextText = getRecentChatContext(state.settings?.contextMessages ?? 10);
    const worldLoreText = await getWorldLoreText(state);

    const defaults = buildInitCountryPrompts({
        countryName,
        scenarioDate,
        defconLevel: state.settings?.defconLevel || 5,
        extraPrompt: state.settings?.extraPrompt || '',
        chatContextText,
        worldLoreText,
    });
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.init, {
        COUNTRY: countryName,
        DATE: scenarioDate,
        DEFCON: state.settings?.defconLevel || 5,
        EXTRA: state.settings?.extraPrompt || '',
        CHAT: chatContextText,
    }, worldLoreText);

    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);

    if (state.initialized) {
        createSnapshot(state, `重填前备份 (${state.overview?.countryName || countryName})`);
    }

    // Apply overview
    if (parsed.overview) {
        const ov = parsed.overview;
        state.overview = {
            countryName: ov.countryName || countryName,
            date: ov.date || scenarioDate,
            leader: ov.leader || '',
            government: ov.government || '',
            rulingParty: ov.rulingParty || '',
            ideology: ov.ideology || '',
            stability: clamp(ov.stability ?? 60, 0, 100),
            warSupport: clamp(ov.warSupport ?? 40, 0, 100),
            politicalPower: toNumber(ov.politicalPower, 50),
            dailyPP: Math.max(0, toNumber(ov.dailyPP, 1.5)),
            nationalSpirits: Array.isArray(ov.nationalSpirits)
                ? ov.nationalSpirits.map((s) => ({
                    id: uid('sp'),
                    name: s.name || '未命名精神',
                    effect: s.effect || '',
                    type: s.type || 'mixed',
                }))
                : [],
        };
        state.settings.scenarioDate = state.overview.date;
    }

    // Laws
    if (parsed.laws && typeof parsed.laws === 'object') {
        const validCons = new Set(['volunteer', 'limited', 'extensive', 'service', 'scraping']);
        const validEcon = new Set(['civilian', 'early', 'partial', 'war', 'total']);
        const validTrade = new Set(['free', 'export', 'limited', 'closed']);
        state.laws = {
            conscription: validCons.has(parsed.laws.conscription) ? parsed.laws.conscription : (state.laws?.conscription || 'volunteer'),
            economyMob: validEcon.has(parsed.laws.economyMob) ? parsed.laws.economyMob : (state.laws?.economyMob || 'civilian'),
            trade: validTrade.has(parsed.laws.trade) ? parsed.laws.trade : (state.laws?.trade || 'export'),
        };
    }

    // Economy
    if (parsed.economy) {
        const ec = parsed.economy;
        state.economy = {
            gdp: ec.gdp || '',
            gdpNote: ec.gdpNote || '',
            civilianFactories: Math.max(0, Math.round(toNumber(ec.civilianFactories, 10))),
            militaryFactories: Math.max(0, Math.round(toNumber(ec.militaryFactories, 2))),
            industrialLevel: ec.industrialLevel || '3档 · 工业化国家',
            economyState: ec.economyState || '4档 · 稳健增长',
            growthRate: ec.growthRate || '',
            debtRatio: ec.debtRatio || '',
            notes: ec.notes || '',
        };
    }

    // Military
    if (parsed.military) {
        const mil = parsed.military;
        state.military = {
            branches: Array.isArray(mil.branches) && mil.branches.length
                ? mil.branches.map((b) => ({
                    id: uid('br'),
                    type: b.type || 'custom',
                    name: b.name || '部队',
                    composition: b.composition || '',
                    personnel: b.personnel || '',
                    training: b.training || '基础训练',
                    equipmentLevel: b.equipmentLevel || '冷战时代部队（如越/巴/朝）',
                    notes: b.notes || '',
                }))
                : state.military.branches,
            advancedWeapons: Array.isArray(mil.advancedWeapons)
                ? mil.advancedWeapons.map((w) => ({ id: uid('aw'), name: w.name || '', desc: w.desc || '' }))
                : [],
            nukes: {
                status: mil.nukes?.status || '无核国家（0）',
                warheads: Math.max(0, Math.round(toNumber(mil.nukes?.warheads, 0))),
                sanctioned: Boolean(mil.nukes?.sanctioned),
                sanctionNote: mil.nukes?.sanctionNote || '',
            },
        };
    }

    // Research
    if (parsed.research) {
        state.research = {
            totalSlots: Math.max(1, Math.round(toNumber(parsed.research.totalSlots, 4))),
            speedBonusPct: toNumber(parsed.research.speedBonusPct, 0),
            active: Array.isArray(parsed.research.active)
                ? parsed.research.active.map((r) => ({
                    id: uid('res'),
                    name: r.name || '研究项目',
                    category: r.category || '综合',
                    totalDays: Math.max(1, Math.round(toNumber(r.totalDays, 120))),
                    progressDays: Math.max(0, toNumber(r.progressDays, 0)),
                    mioId: '',
                    desc: r.desc || '',
                }))
                : [],
            completed: Array.isArray(parsed.research.completed)
                ? parsed.research.completed.map((r) => ({
                    id: uid('tech'),
                    name: r.name || '',
                    category: r.category || '综合',
                    completedDate: r.completedDate || state.overview.date,
                    effect: r.effect || '',
                }))
                : [],
        };
    }

    // Espionage
    if (parsed.espionage) {
        state.espionage = {
            ...state.espionage,
            agencyName: parsed.espionage.agencyName || '国家情报局',
            agencyLevel: clamp(Math.round(toNumber(parsed.espionage.agencyLevel, 1)), 1, 5),
            availableSpies: Math.max(0, Math.round(toNumber(parsed.espionage.availableSpies, 1))),
            focus: parsed.espionage.focus || '反间谍与情报搜集',
            enemyActions: parsed.espionage.enemyActions || '暂无明显敌对行动',
        };
    }

    // Diplomacy
    if (parsed.diplomacy) {
        const mapDip = (arr) => Array.isArray(arr) ? arr.map((x) => ({
            id: uid('dip'),
            name: typeof x === 'string' ? x : (x.name || ''),
            note: typeof x === 'string' ? '' : (x.note || ''),
        })).filter((x) => x.name) : [];
        state.diplomacy = {
            ...state.diplomacy,
            worldTension: parsed.diplomacy.worldTension !== undefined
                ? clamp(toNumber(parsed.diplomacy.worldTension, 25), 0, 100)
                : (state.diplomacy?.worldTension ?? 25),
            overlords: Array.isArray(parsed.diplomacy.overlords)
                ? parsed.diplomacy.overlords.map((x) => ({
                    id: uid('ovl'),
                    name: typeof x === 'string' ? x : (x?.name || ''),
                    controlLevel: typeof x === 'string' ? '驻军/安保条约' : (x?.controlLevel || '驻军/安保条约'),
                    note: typeof x === 'string' ? '' : (x?.note || ''),
                })).filter((x) => x.name)
                : (state.diplomacy?.overlords || []),
            allies: mapDip(parsed.diplomacy.allies),
            rivals: mapDip(parsed.diplomacy.rivals),
            atWar: mapDip(parsed.diplomacy.atWar),
            organizations: Array.isArray(parsed.diplomacy.organizations)
                ? parsed.diplomacy.organizations.map((o) => ({
                    id: uid('org'),
                    name: o?.name || '',
                    role: o?.role || '成员国',
                    status: 'active',
                    note: o?.note || '',
                })).filter((o) => o.name)
                : (state.diplomacy?.organizations || []),
            sanctions: Array.isArray(parsed.diplomacy.sanctions)
                ? parsed.diplomacy.sanctions.map((sc) => ({
                    id: uid('sanc'),
                    direction: sc?.direction === 'received' ? 'received' : 'imposed',
                    target: sc?.target || '',
                    content: sc?.content || '',
                    note: sc?.note || '',
                })).filter((sc) => sc.target)
                : (state.diplomacy?.sanctions || []),
            treaties: Array.isArray(parsed.diplomacy.treaties)
                ? parsed.diplomacy.treaties.map((tr) => ({
                    id: uid('trt'),
                    name: tr?.name || '',
                    partners: tr?.partners || '',
                    type: tr?.type || '条约',
                    note: tr?.note || '',
                })).filter((tr) => tr.name)
                : (state.diplomacy?.treaties || []),
        };
        syncDefconWithTension(state);
    }

    // Issues
    if (Array.isArray(parsed.issues)) {
        state.issues = parsed.issues.map((i) => ({
            id: uid('iss'),
            title: i.title || '国内问题',
            desc: i.desc || '',
            severity: i.severity || 'medium',
        }));
    }

    // Cabinet (always 9 fixed roles: 6 ministers + 3 service chiefs)
    const rawCab = Array.isArray(parsed.cabinet) ? parsed.cabinet : [];
    state.cabinet = CABINET_ROLES.map((role) => {
        const m = rawCab.find(
            (c) => c.roleKey === role.key
                || c.roleTitle === role.title
                || (role.key === 'military' && c.roleTitle === '军事部长'),
        );
        return {
            roleKey: role.key,
            roleTitle: role.title,
            name: m?.name || '',
            specialTrait: m?.specialTrait || '',
            positiveTrait: m?.positiveTrait || '',
            negativeTrait: m?.negativeTrait || '',
            notes: m?.notes || '',
        };
    });

    // MIOs
    if (Array.isArray(parsed.mios)) {
        state.mios = parsed.mios.map((m) => ({
            id: uid('mio'),
            name: m.name || '军工巨头',
            specialty: m.specialty || '综合军工',
            level: Math.max(1, Math.round(toNumber(m.level, 1))),
            xp: Math.max(0, toNumber(m.xp, 0)),
            xpToNext: 100,
            funds: Math.max(0, toNumber(m.funds, 100)),
            boundTo: m.boundTo || '',
            talents: Array.isArray(m.talents) && m.talents.length
                ? m.talents.map((t) => ({
                    id: uid('tal'),
                    name: t.name || '天赋',
                    branch: t.branch || '通用',
                    effect: t.effect || '',
                    unlocked: Boolean(t.unlocked),
                    costLevel: Math.max(1, Math.round(toNumber(t.costLevel, 2))),
                }))
                : [
                    { id: uid('tal'), name: '极致流水线降本增效', branch: '量产线', effect: '产量 +20%', unlocked: false, costLevel: 2 },
                    { id: uid('tal'), name: '精工重甲实验室', branch: '质量线', effect: '穿深与护甲 +15%', unlocked: false, costLevel: 2 },
                ],
        }));
    }

    // Focus Tree (prefer full parsed.focusTree.nodes; gracefully fall back to single currentFocus seed)
    const rawTreeNodes = Array.isArray(parsed.focusTree?.nodes) ? parsed.focusTree.nodes : [];
    if (rawTreeNodes.length > 0) {
        const mappedTree = rawTreeNodes.map((n, idx) => ({
            id: String(n.id || `f_${idx + 1}`),
            tree: 'main',
            branch: n.branch || 'economy',
            title: n.title || `国策 ${idx + 1}`,
            desc: n.desc || '',
            effect: n.effect || '',
            days: Math.max(7, Math.round(toNumber(n.days, 70))),
            progressDays: Math.max(0, toNumber(n.progressDays, 0)),
            status: n.status === 'completed' ? 'completed' : 'locked',
            prereqIds: Array.isArray(n.prereqIds) ? n.prereqIds.map(String) : [],
            exclusiveIds: Array.isArray(n.exclusiveIds) ? n.exclusiveIds.map(String) : [],
            isCritical: Boolean(n.isCritical),
            criticalEvent: n.isCritical && n.criticalEvent
                ? {
                    title: n.criticalEvent.title || `${n.title}：反对派反扑`,
                    desc: n.criticalEvent.desc || '需要花费政治点数平息反对势力。',
                    ppCost: Math.max(0, Math.round(toNumber(n.criticalEvent.ppCost, 75))),
                    riftIncrease: Math.max(0, Math.round(toNumber(n.criticalEvent.riftIncrease, 25))),
                    resolved: false,
                }
                : null,
            x: toNumber(n.x, 120 + (idx % 5) * 230),
            y: toNumber(n.y, 70 + Math.floor(idx / 5) * 140),
        }));
        const validIds = new Set(mappedTree.map((n) => n.id));
        for (const node of mappedTree) {
            node.prereqIds = node.prereqIds.filter((id) => id !== node.id && validIds.has(id));
            node.exclusiveIds = node.exclusiveIds.filter((id) => id !== node.id && validIds.has(id));
        }
        state.focusTree.nodes = mappedTree;
        state.focusTree.activeTree = 'main';
        const reqActive = parsed.focusTree?.activeFocusId ? String(parsed.focusTree.activeFocusId) : null;
        if (reqActive && validIds.has(reqActive)) {
            state.focusTree.activeFocusId = reqActive;
        } else if (parsed.currentFocus?.title) {
            const match = mappedTree.find((n) => n.title === parsed.currentFocus.title);
            state.focusTree.activeFocusId = match ? match.id : (mappedTree.find((n) => n.prereqIds.length === 0)?.id || null);
        } else {
            state.focusTree.activeFocusId = mappedTree.find((n) => n.prereqIds.length === 0)?.id || null;
        }
        recomputeFocusAvailability(state);
    } else if (parsed.currentFocus && parsed.currentFocus.title) {
        const cf = parsed.currentFocus;
        const focusId = uid('foc');
        const seedNode = {
            id: focusId,
            tree: 'main',
            branch: cf.branch || 'economy',
            title: cf.title,
            desc: cf.desc || '',
            effect: cf.effect || '',
            days: Math.max(7, Math.round(toNumber(cf.days, 70))),
            progressDays: Math.max(0, toNumber(cf.progressDays, 0)),
            status: 'active',
            prereqIds: [],
            exclusiveIds: [],
            isCritical: false,
            criticalEvent: null,
            x: 240,
            y: 90,
        };
        if (!Array.isArray(state.focusTree.nodes) || state.focusTree.nodes.length === 0) {
            state.focusTree.nodes = [seedNode];
        } else {
            state.focusTree.nodes.unshift(seedNode);
        }
        state.focusTree.activeTree = 'main';
        state.focusTree.activeFocusId = focusId;
        recomputeFocusAvailability(state);
    }

    // Tech Tree (linked immediately with Page 3 research slots!)
    if (parsed.techTree && Array.isArray(parsed.techTree.nodes) && parsed.techTree.nodes.length > 0) {
        applyParsedTechTree(state, parsed.techTree);
    }

    // Unlocks (MIO / Nukes / Space)
    if (parsed.unlocks) {
        for (const k of ['mio', 'nukes', 'space']) {
            if (parsed.unlocks[k] !== undefined) {
                state.unlocks[k] = {
                    unlocked: Boolean(parsed.unlocks[k].unlocked),
                    forceUnlocked: Boolean(state.unlocks[k]?.forceUnlocked),
                    reason: parsed.unlocks[k].reason || '',
                };
            }
        }
        state.space.unlocked = state.unlocks.space.unlocked;
        state.space.lockReason = state.unlocks.space.reason || '';
    }

    state.initialized = true;
    state.settings.turnsSinceUpdate = 0;
    state.settings.lastUpdatedAt = new Date().toISOString();
    addHistoryLog(state, `AI 完成【${state.overview.countryName}】(${state.overview.date}) 开局档案初始化。`, 'init');
    createSnapshot(state, `开局档案 (${state.overview.countryName} ${state.overview.date})`);

    saveChatState(state, { immediate: true });
    let loreResult = { skipped: true };
    if (state.settings.enabled) {
        loreResult = await syncStateToLorebook(state);
    }
    return { state, loreResult };
}

export async function runTurnUpdateFromAI(app, { silent = false } = {}) {
    const state = app.state;
    const chatContextText = getRecentChatContext(state.settings?.contextMessages ?? 10);
    if (!chatContextText) {
        if (!silent) throw new Error('当前聊天没有可分析的消息记录');
        return { skipped: true };
    }

    const stateSummaryMarkdown = buildCompactStateSummary(state);
    const worldLoreText = await getWorldLoreText(state);
    const defaults = buildTurnUpdatePrompts({
        stateSummaryMarkdown,
        chatContextText,
        defconLevel: state.settings?.defconLevel || 5,
        worldLoreText,
    });
    const turnOverride = state.customPrompts?.turn;
    let { systemPrompt, userPrompt } = finalizePrompts(defaults, turnOverride, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
        DEFCON: state.settings?.defconLevel || 5,
        STATE: stateSummaryMarkdown,
        CHAT: chatContextText,
    }, worldLoreText);
    // Guardrail: if a custom turn prompt removed {{STATE}} or {{CHAT}}, always append them so turn 2+ stays grounded
    if (turnOverride?.userPrompt?.trim()) {
        if (!turnOverride.userPrompt.includes('{{STATE}}') && !userPrompt.includes(stateSummaryMarkdown.slice(0, 24))) {
            userPrompt += `\n\n【当前国家状态摘要（来自上一轮已保存的世界书基准数据）】\n${stateSummaryMarkdown}`;
        }
        if (!turnOverride.userPrompt.includes('{{CHAT}}') && !userPrompt.includes(chatContextText.slice(0, 24))) {
            userPrompt += `\n\n【最近聊天记录】\n${chatContextText}`;
        }
    }

    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);

    createSnapshot(state, `自动结算前 (${state.overview?.date || ''})`);

    // 1. Local deterministic hard-formula advancement based on AI-estimated days
    const daysPassed = Math.max(0, Math.round(toNumber(parsed.daysPassed, 0)));
    const advSummary = advanceDays(state, daysPassed);

    // 2. Apply narrative patches from AI
    if (parsed.overviewPatch) {
        const op = parsed.overviewPatch;
        if (op.leader) state.overview.leader = op.leader;
        state.overview.stability = clamp(toNumber(state.overview.stability, 50) + toNumber(op.stabilityDelta, 0), 0, 100);
        state.overview.warSupport = clamp(toNumber(state.overview.warSupport, 50) + toNumber(op.warSupportDelta, 0), 0, 100);
        state.overview.politicalPower = Number((toNumber(state.overview.politicalPower, 0) + toNumber(op.politicalPowerDelta, 0)).toFixed(1));
        if (op.dailyPP !== null && op.dailyPP !== undefined && Number.isFinite(Number(op.dailyPP))) {
            state.overview.dailyPP = Math.max(0, Number(Number(op.dailyPP).toFixed(2)));
        }
        if (Array.isArray(op.addSpirits)) {
            for (const s of op.addSpirits) {
                if (!s?.name) continue;
                state.overview.nationalSpirits.push({ id: uid('sp'), name: s.name, effect: s.effect || '', type: s.type || 'mixed' });
            }
        }
        if (Array.isArray(op.removeSpiritNames) && op.removeSpiritNames.length) {
            state.overview.nationalSpirits = state.overview.nationalSpirits.filter((s) => !op.removeSpiritNames.includes(s.name));
        }
    }

    if (parsed.lawsPatch && typeof parsed.lawsPatch === 'object') {
        const lp = parsed.lawsPatch;
        const validCons = new Set(['volunteer', 'limited', 'extensive', 'service', 'scraping']);
        const validEcon = new Set(['civilian', 'early', 'partial', 'war', 'total']);
        const validTrade = new Set(['free', 'export', 'limited', 'closed']);
        if (!state.laws) state.laws = { conscription: 'volunteer', economyMob: 'civilian', trade: 'export' };
        if (lp.conscription && validCons.has(lp.conscription)) state.laws.conscription = lp.conscription;
        if (lp.economyMob && validEcon.has(lp.economyMob)) state.laws.economyMob = lp.economyMob;
        if (lp.trade && validTrade.has(lp.trade)) state.laws.trade = lp.trade;
    }

    if (parsed.economyPatch) {
        const ep = parsed.economyPatch;
        state.economy.civilianFactories = Math.max(0, toNumber(state.economy.civilianFactories, 0) + toNumber(ep.civilianFactoriesDelta, 0));
        state.economy.militaryFactories = Math.max(0, toNumber(state.economy.militaryFactories, 0) + toNumber(ep.militaryFactoriesDelta, 0));
        if (ep.economyState) state.economy.economyState = ep.economyState;
        if (ep.gdp) state.economy.gdp = ep.gdp;
        if (ep.growthRate) state.economy.growthRate = ep.growthRate;
        if (ep.debtRatio) state.economy.debtRatio = ep.debtRatio;
        if (ep.notes) state.economy.notes = ep.notes;
        if (toNumber(ep.cashDelta, 0) !== 0 && state.acquisitions) {
            state.acquisitions.cash = Number((toNumber(state.acquisitions.cash, 0) + toNumber(ep.cashDelta, 0)).toFixed(2));
        }
    }

    if (parsed.militaryPatch && typeof parsed.militaryPatch === 'object') {
        const mp = parsed.militaryPatch;
        if (!Array.isArray(state.military.advancedWeapons)) state.military.advancedWeapons = [];
        if (Array.isArray(mp.advancedWeaponsAdd)) {
            for (const w of mp.advancedWeaponsAdd) {
                if (!w?.name || state.military.advancedWeapons.some((x) => x.name === w.name)) continue;
                state.military.advancedWeapons.push({ id: uid('aw'), name: w.name, desc: w.desc || '' });
            }
        }
        if (mp.notes) {
            addHistoryLog(state, `军事动态：${mp.notes}`, 'military');
        }
    }

    if (parsed.diplomacyPatch) {
        const dp = parsed.diplomacyPatch;
        if (!Array.isArray(state.diplomacy.overlords)) state.diplomacy.overlords = [];
        if (!Array.isArray(state.diplomacy.organizations)) state.diplomacy.organizations = [];
        if (!Array.isArray(state.diplomacy.sanctions)) state.diplomacy.sanctions = [];
        if (!Array.isArray(state.diplomacy.treaties)) state.diplomacy.treaties = [];
        if (toNumber(dp.worldTensionDelta, 0) !== 0) {
            state.diplomacy.worldTension = clamp(toNumber(state.diplomacy.worldTension, 25) + toNumber(dp.worldTensionDelta, 0), 0, 100);
        }
        if (Array.isArray(dp.removeOverlordNames) && dp.removeOverlordNames.length) {
            const ovRm = new Set(dp.removeOverlordNames);
            state.diplomacy.overlords = state.diplomacy.overlords.filter((x) => !ovRm.has(x.name));
        }
        if (Array.isArray(dp.addOverlords)) {
            for (const item of dp.addOverlords) {
                const name = typeof item === 'string' ? item : item?.name;
                if (!name || state.diplomacy.overlords.some((x) => x.name === name)) continue;
                state.diplomacy.overlords.push({
                    id: uid('ovl'),
                    name,
                    controlLevel: typeof item === 'string' ? '驻军/安保条约' : (item.controlLevel || '驻军/安保条约'),
                    note: typeof item === 'string' ? '' : (item.note || ''),
                });
            }
        }
        const removeSet = new Set(Array.isArray(dp.removeNames) ? dp.removeNames : []);
        const applyList = (key, addArr) => {
            if (removeSet.size) state.diplomacy[key] = state.diplomacy[key].filter((x) => !removeSet.has(x.name));
            if (Array.isArray(addArr)) {
                for (const item of addArr) {
                    const name = typeof item === 'string' ? item : item?.name;
                    if (!name || state.diplomacy[key].some((x) => x.name === name)) continue;
                    state.diplomacy[key].push({ id: uid('dip'), name, note: typeof item === 'string' ? '' : (item.note || '') });
                }
            }
        };
        applyList('allies', dp.addAllies);
        applyList('rivals', dp.addRivals);
        applyList('atWar', dp.addAtWar);
        if (Array.isArray(dp.removeOrganizationNames) && dp.removeOrganizationNames.length) {
            const orgRm = new Set(dp.removeOrganizationNames);
            state.diplomacy.organizations = state.diplomacy.organizations.filter((o) => !orgRm.has(o.name));
        }
        if (Array.isArray(dp.addOrganizations)) {
            for (const o of dp.addOrganizations) {
                if (!o?.name || state.diplomacy.organizations.some((x) => x.name === o.name)) continue;
                state.diplomacy.organizations.push({ id: uid('org'), name: o.name, role: o.role || '成员国', status: 'active', note: o.note || '' });
            }
        }
        if (Array.isArray(dp.removeSanctionTargets) && dp.removeSanctionTargets.length) {
            const sancRm = new Set(dp.removeSanctionTargets);
            state.diplomacy.sanctions = state.diplomacy.sanctions.filter((sc) => !sancRm.has(sc.target));
        }
        if (Array.isArray(dp.addSanctions)) {
            for (const sc of dp.addSanctions) {
                if (!sc?.target) continue;
                state.diplomacy.sanctions.push({
                    id: uid('sanc'),
                    direction: sc.direction === 'received' ? 'received' : 'imposed',
                    target: sc.target,
                    content: sc.content || '',
                    note: sc.note || '',
                });
            }
        }
        if (Array.isArray(dp.removeTreatyNames) && dp.removeTreatyNames.length) {
            const trRm = new Set(dp.removeTreatyNames);
            state.diplomacy.treaties = state.diplomacy.treaties.filter((tr) => !trRm.has(tr.name));
        }
        if (Array.isArray(dp.addTreaties)) {
            for (const tr of dp.addTreaties) {
                if (!tr?.name) continue;
                state.diplomacy.treaties.push({
                    id: uid('trt'),
                    name: tr.name,
                    partners: tr.partners || '',
                    type: tr.type || '条约',
                    note: tr.note || '',
                });
            }
        }
    }

    if (toNumber(parsed.breakthroughDelta, 0) !== 0 && state.specialProjects) {
        state.specialProjects.breakthroughPoints = Math.max(
            0,
            Number((toNumber(state.specialProjects.breakthroughPoints, 0) + toNumber(parsed.breakthroughDelta, 0)).toFixed(1)),
        );
    }

    if (parsed.specialPrototypeOutcome && typeof parsed.specialPrototypeOutcome === 'object' && parsed.specialPrototypeOutcome.outcome) {
        const spo = parsed.specialPrototypeOutcome;
        const proj = (state.specialProjects?.projects || []).find((p) => p.name === spo.projectName);
        if (proj) {
            proj.prototypeNote = spo.outcome;
        }
        addHistoryLog(state, `特殊计划原型动态【${spo.projectName || '绝密项目'}】：${spo.outcome}`, 'warning');
        advSummary.alerts.push({
            type: 'warning',
            code: 'special_prototype_event',
            title: `特殊计划原型事件：${spo.projectName || '绝密项目'}`,
            message: spo.outcome,
        });
    }

    if (parsed.nukesPatch) {
        const np = parsed.nukesPatch;
        if (np.status) state.military.nukes.status = np.status;
        if (np.warheadsDelta) state.military.nukes.warheads = Math.max(0, toNumber(state.military.nukes.warheads, 0) + toNumber(np.warheadsDelta, 0));
        if (typeof np.sanctioned === 'boolean') state.military.nukes.sanctioned = np.sanctioned;
        if (np.sanctionNote) state.military.nukes.sanctionNote = np.sanctionNote;
    }

    if (parsed.espionagePatch) {
        if (parsed.espionagePatch.enemyActions) state.espionage.enemyActions = parsed.espionagePatch.enemyActions;
        if (parsed.espionagePatch.focus) state.espionage.focus = parsed.espionagePatch.focus;
        if (toNumber(parsed.espionagePatch.availableSpiesDelta, 0) !== 0) {
            state.espionage.availableSpies = Math.max(0, Math.round(toNumber(state.espionage.availableSpies, 0) + toNumber(parsed.espionagePatch.availableSpiesDelta, 0)));
        }
    }

    if (parsed.spacePatch && toNumber(parsed.spacePatch.satellitesDelta, 0) !== 0 && state.space) {
        state.space.satellitesInOrbit = Math.max(0, Math.round(toNumber(state.space.satellitesInOrbit, 0) + toNumber(parsed.spacePatch.satellitesDelta, 0)));
    }

    if (Array.isArray(parsed.newIssues)) {
        for (const iss of parsed.newIssues) {
            if (!iss?.title) continue;
            if (!state.issues.some((x) => x.title === iss.title)) {
                state.issues.push({ id: uid('iss'), title: iss.title, desc: iss.desc || '', severity: iss.severity || 'medium' });
            }
        }
    }
    if (Array.isArray(parsed.resolvedIssueTitles) && parsed.resolvedIssueTitles.length) {
        state.issues = state.issues.filter((i) => !parsed.resolvedIssueTitles.includes(i.title));
    }

    // Social rift alerts
    if (toNumber(parsed.socialRiftDelta, 0) !== 0) {
        const riftAlerts = applySocialRiftChange(state, parsed.socialRiftDelta);
        advSummary.alerts.push(...riftAlerts);
    }

    // DEFCON suggestion (respects autoDefconByTension when tension changes)
    const tensionChanged = toNumber(parsed.diplomacyPatch?.worldTensionDelta, 0) !== 0;
    if (state.settings?.autoDefconByTension !== false && tensionChanged) {
        syncDefconWithTension(state);
    } else if (parsed.defconSuggestion >= 1 && parsed.defconSuggestion <= 5) {
        state.settings.defconLevel = Math.round(parsed.defconSuggestion);
    } else {
        syncDefconWithTension(state);
    }

    // Hidden focus tree trigger hint
    if (parsed.triggerHiddenFocus) {
        state.focusTree.hiddenTreeUnlocked = true;
        state.focusTree.hiddenTreeReason = parsed.hiddenFocusReason || '发生剧烈政局变化';
        advSummary.alerts.push({
            type: 'danger',
            code: 'hidden_focus_unlocked',
            title: '隐藏国策树触发条件达成！',
            message: `原因：${state.focusTree.hiddenTreeReason}。请前往“国策树”页面生成或切换隐藏国策树。`,
        });
        addHistoryLog(state, `隐藏国策树触发条件达成：${state.focusTree.hiddenTreeReason}`, 'danger');
    }

    if (parsed.newsHeadline && typeof parsed.newsHeadline === 'object' && parsed.newsHeadline.headline) {
        if (!Array.isArray(state.worldNews)) state.worldNews = [];
        const nh = parsed.newsHeadline;
        state.worldNews.unshift({
            id: uid('news'),
            date: state.overview?.date || state.settings?.scenarioDate || '',
            headline: nh.headline,
            source: nh.source || '环球战略电讯',
            subhead: nh.subhead || '',
            body: nh.body || '',
            reactions: nh.reactions || '',
            category: nh.category || '综合',
            pinned: false,
        });
    }

    if (parsed.summary) {
        addHistoryLog(state, `回合更新(+${daysPassed}天)：${parsed.summary}`, 'turn');
    }

    state.settings.turnsSinceUpdate = 0;
    state.settings.lastUpdatedAt = new Date().toISOString();
    saveChatState(state, { immediate: true });

    let loreResult = { skipped: true };
    if (state.settings.enabled) {
        loreResult = await syncStateToLorebook(state);
    }

    return { daysPassed, dayReason: parsed.dayReason || '', summary: parsed.summary || '', advSummary, loreResult };
}

export async function generateFocusTreeFromAI(app, { hidden = false, reason = '' } = {}) {
    const state = app.state;
    const defaults = buildFocusTreePrompts({ state, hidden, reason });
    const tabKey = hidden ? 'hiddenFocus' : 'focus';
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.[tabKey], {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
        REASON: reason || '',
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    if (!Array.isArray(parsed.nodes) || parsed.nodes.length === 0) {
        throw new Error('AI 未返回有效的国策节点数组');
    }

    const mapped = parsed.nodes.map((n, idx) => ({
        id: String(n.id || `${hidden ? 'h' : 'f'}_${idx + 1}`),
        tree: hidden ? 'hidden' : 'main',
        branch: n.branch || (hidden ? 'hidden' : 'economy'),
        title: n.title || `国策 ${idx + 1}`,
        desc: n.desc || '',
        effect: n.effect || '',
        days: Math.max(7, Math.round(toNumber(n.days, 70))),
        progressDays: 0,
        status: 'locked',
        prereqIds: Array.isArray(n.prereqIds) ? n.prereqIds.map(String) : [],
        exclusiveIds: Array.isArray(n.exclusiveIds) ? n.exclusiveIds.map(String) : [],
        isCritical: Boolean(n.isCritical),
        criticalEvent: n.isCritical && n.criticalEvent
            ? {
                title: n.criticalEvent.title || `${n.title}：反对派反扑`,
                desc: n.criticalEvent.desc || '需要花费政治点数平息反对势力。',
                ppCost: Math.max(0, Math.round(toNumber(n.criticalEvent.ppCost, 75))),
                riftIncrease: Math.max(0, Math.round(toNumber(n.criticalEvent.riftIncrease, 25))),
                resolved: false,
            }
            : null,
        x: toNumber(n.x, 120 + (idx % 5) * 230),
        y: toNumber(n.y, 70 + Math.floor(idx / 5) * 140),
    }));

    // Sanitize dangling prereqIds / exclusiveIds so SVG links and availability never break
    const validIds = new Set(mapped.map((n) => n.id));
    for (const node of mapped) {
        node.prereqIds = node.prereqIds.filter((id) => id !== node.id && validIds.has(id));
        node.exclusiveIds = node.exclusiveIds.filter((id) => id !== node.id && validIds.has(id));
    }

    createSnapshot(state, hidden ? '生成隐藏国策树前' : '重绘国策树前');

    if (hidden) {
        // Keep main focus tree & all completed main-tree bonuses untouched!
        const preservedMainDone = (state.focusTree.nodes || []).filter((n) => n.status === 'completed').length;
        state.focusTree.hiddenNodes = mapped;
        state.focusTree.hiddenTreeUnlocked = true;
        state.focusTree.hiddenTreeName = parsed.treeName || '隐藏危机路线';
        if (reason) state.focusTree.hiddenTreeReason = reason;
        state.focusTree.activeTree = 'hidden';
        state.focusTree.activeFocusId = null;
        addHistoryLog(state, `解锁隐藏危机补充国策【${state.focusTree.hiddenTreeName}】（新增 ${mapped.length} 个危机节点，保留主线已完成 ${preservedMainDone} 项加成）`, 'danger');
    } else {
        state.focusTree.nodes = mapped;
        state.focusTree.activeTree = 'main';
        state.focusTree.activeFocusId = null;
        addHistoryLog(state, `生成/重绘主国策树（共 ${mapped.length} 个节点）`, 'focus');
    }

    recomputeFocusAvailability(state);
    saveChatState(state, { immediate: true });
    if (state.settings.enabled) {
        try { await syncStateToLorebook(state); } catch { /* ignore */ }
    }
    return mapped;
}

export async function generateEquipmentFromAI(app, { scope = 'all', category = 'infantry' } = {}) {
    const state = app.state;
    const defaults = buildEquipmentPrompts({ state, scope, category });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.equipment, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
        CATEGORY: category,
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    const list = Array.isArray(parsed.blueprints) ? parsed.blueprints : [];
    if (list.length === 0) throw new Error('AI 未返回有效的装备图纸数组');

    const validCats = new Set(['infantry', 'tank', 'navy', 'aircraft']);
    const added = list.map((bp, i) => ({
        id: uid('bp'),
        name: bp.name || `AI 设计装备 ${i + 1}`,
        category: validCats.has(bp.category) ? bp.category : category,
        modules: Array.isArray(bp.modules) && bp.modules.length
            ? bp.modules.map((m) => ({
                slot: m.slot || '模块',
                name: m.name || '',
                desc: m.desc || '',
            }))
            : [{ slot: '核心', name: '', desc: '' }],
        stats: {
            attack: toNumber(bp.stats?.attack, 25),
            defense: toNumber(bp.stats?.defense, 20),
            armor: toNumber(bp.stats?.armor, 20),
            piercing: toNumber(bp.stats?.piercing, 20),
            icCost: Math.max(1, toNumber(bp.stats?.icCost, 40)),
            productionSpeed: Math.max(0.5, toNumber(bp.stats?.productionSpeed, 15)),
        },
        notes: bp.notes || '',
    }));

    if (!Array.isArray(state.designer.blueprints)) state.designer.blueprints = [];
    state.designer.blueprints.unshift(...added);
    addHistoryLog(state, `AI 设计了 ${added.length} 套装备图纸（${added.map((x) => x.name).join('、')}）`, 'tech');
    saveChatState(state, { immediate: true });
    if (state.settings.enabled) {
        try { await syncStateToLorebook(state); } catch { /* ignore */ }
    }
    return added;
}

export async function generateMegaprojectsFromAI(app) {
    const state = app.state;
    const defaults = buildMegaprojectsPrompts({ state });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.megaprojects, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    const list = Array.isArray(parsed.proposals) ? parsed.proposals : [];
    if (list.length === 0) throw new Error('AI 未返回有效的超级工程提案');

    const proposals = list.map((p, i) => ({
        id: uid('mprop'),
        name: p.name || `超级工程提案 ${i + 1}`,
        type: 'megaproject',
        civFactories: Math.max(1, Math.round(toNumber(p.civFactories, 100))),
        ppCost: Math.max(0, Math.round(toNumber(p.ppCost, 100))),
        totalDays: Math.max(30, Math.round(toNumber(p.totalDays, 360))),
        buff: p.buff || '',
        notes: p.notes || '',
    }));

    state.industry.megaprojectProposals = proposals;
    addHistoryLog(state, `AI 策划了 ${proposals.length} 个国家级超级工程立项方案`, 'industry');
    saveChatState(state, { immediate: true });
    return proposals;
}

export async function generateSpaceProgramFromAI(app) {
    const state = app.state;
    const defaults = buildSpaceProgramPrompts({ state });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.space, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
        DEFCON: state.settings?.defconLevel || 5,
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);

    const sp = state.space;
    if (parsed.agencyName) sp.agencyName = parsed.agencyName;
    if (parsed.civFactories !== undefined) sp.civFactories = Math.max(0, Math.round(toNumber(parsed.civFactories, 0)));
    if (parsed.satellitesInOrbit !== undefined) sp.satellitesInOrbit = Math.max(0, Math.round(toNumber(parsed.satellitesInOrbit, 0)));
    if (typeof parsed.shareIntelWithAllies === 'boolean') sp.shareIntelWithAllies = parsed.shareIntelWithAllies;

    const rockets = Array.isArray(parsed.rockets)
        ? parsed.rockets.map((r, i) => ({
            id: uid('rk'),
            name: r.name || `运载火箭 ${i + 1}`,
            fuelType: r.fuelType || '液氧煤油',
            payloadTons: Math.max(0, toNumber(r.payloadTons, 10)),
            gtoPayloadTons: Math.max(0, toNumber(r.gtoPayloadTons, 0)),
            reusability: r.reusability || '一次性',
            costPerLaunch: r.costPerLaunch || '',
            reliability: clamp(toNumber(r.reliability, 92), 1, 100),
            status: r.status || '现役',
            desc: r.desc || '',
        }))
        : [];
    const probes = Array.isArray(parsed.probes)
        ? parsed.probes.map((p, i) => ({
            id: uid('pb'),
            name: p.name || `探测器 ${i + 1}`,
            type: p.type || '环绕器',
            massTons: Math.max(0, toNumber(p.massTons, 2)),
            powerSource: p.powerSource || '太阳能帆板',
            instruments: p.instruments || '',
            desc: p.desc || '',
        }))
        : [];
    const facilities = Array.isArray(parsed.facilities)
        ? parsed.facilities.map((f, i) => ({
            id: uid('fac'),
            name: f.name || `航天设施 ${i + 1}`,
            type: f.type || '发射场',
            location: f.location || '',
            capacity: f.capacity || '',
            status: f.status || '现役',
            effect: f.effect || '',
        }))
        : [];
    const missions = Array.isArray(parsed.missions)
        ? parsed.missions.map((m, i) => ({
            id: uid('ms'),
            name: m.name || `发射任务 ${i + 1}`,
            rocketId: rockets[0]?.id || '',
            probeId: probes[0]?.id || '',
            target: m.target || '月球南极',
            phase: m.phase || '方案论证',
            launchSite: m.launchSite || facilities.find((f) => f.type === '发射场')?.name || '',
            crewCount: Math.max(0, Math.round(toNumber(m.crewCount, 0))),
            goal: m.rewardNote || '',
            totalDays: Math.max(7, Math.round(toNumber(m.totalDays, 120))),
            progressDays: Math.max(0, toNumber(m.progressDays, 0)),
            status: m.status === 'active' ? 'active' : 'planned',
            rewardType: m.rewardType === 'outpost' ? 'outpost' : 'research_bonus',
            rewardValue: Math.max(1, toNumber(m.rewardValue, 5)),
            rewardNote: m.rewardNote || '',
        }))
        : [];

    if (rockets.length) sp.rockets = rockets;
    if (probes.length) sp.probes = probes;
    if (facilities.length) sp.facilities = facilities;
    if (missions.length) sp.missions = missions;
    if (Array.isArray(parsed.milestones)) sp.milestones = parsed.milestones.map(String);

    sp.unlocked = true;
    addHistoryLog(state, `AI 生成了【${sp.agencyName || state.overview?.countryName}】专属太空计划（火箭 ${rockets.length} / 航天器 ${probes.length} / 设施 ${facilities.length} / 任务 ${missions.length}）`, 'space');
    saveChatState(state, { immediate: true });
    if (state.settings.enabled) {
        try { await syncStateToLorebook(state); } catch { /* ignore */ }
    }
    return { rockets, probes, facilities, missions };
}

export async function generateSpecialProjectsFromAI(app) {
    const state = app.state;
    const defaults = buildSpecialProjectsPrompts({ state });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.special, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
        DEFCON: state.settings?.defconLevel || 5,
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    const sp = state.specialProjects;
    if (!Array.isArray(sp.scientists)) sp.scientists = [];
    if (!Array.isArray(sp.projects)) sp.projects = [];

    const validFields = new Set(['nuclear', 'aero', 'land_sea', 'cyber_ai']);
    const addedSci = Array.isArray(parsed.scientists)
        ? parsed.scientists.map((s, i) => ({
            id: uid('sci'),
            name: s.name || `首席科学家 ${i + 1}`,
            field: validFields.has(s.field) ? s.field : 'nuclear',
            positiveTrait: s.positiveTrait || '',
            negativeTrait: s.negativeTrait || '',
            speedBonusPct: toNumber(s.speedBonusPct, 10),
            riskBonusPct: toNumber(s.riskBonusPct, 0),
        }))
        : [];
    const addedProj = Array.isArray(parsed.projects)
        ? parsed.projects.map((p, i) => ({
            id: uid('spj'),
            name: p.name || `特殊计划 ${i + 1}`,
            facilityType: validFields.has(p.facilityType) ? p.facilityType : 'nuclear',
            phase: 'theory',
            breakthroughCost: Math.max(0, Math.round(toNumber(p.breakthroughCost, 20))),
            totalDays: Math.max(30, Math.round(toNumber(p.totalDays, 240))),
            progressDays: 0,
            riskLevel: p.riskLevel || '中',
            status: 'available',
            desc: p.desc || '',
            effect: p.effect || '',
            prototypeNote: p.prototypeNote || '',
            deployedToArmaments: false,
        }))
        : [];

    if (!addedSci.length && !addedProj.length) throw new Error('AI 未返回有效的科学家或特殊计划');
    sp.scientists.unshift(...addedSci);
    sp.projects.unshift(...addedProj);
    addHistoryLog(state, `AI 规划了 ${addedProj.length} 项特殊计划与 ${addedSci.length} 位首席科学家`, 'special');
    saveChatState(state, { immediate: true });
    if (state.settings.enabled) {
        try { await syncStateToLorebook(state); } catch { /* ignore */ }
    }
    return { scientists: addedSci, projects: addedProj };
}

export async function generateDecisionsFromAI(app) {
    const state = app.state;
    const defaults = buildDecisionsPrompts({ state });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.decisions, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    const list = Array.isArray(parsed.decisions) ? parsed.decisions : [];
    if (!list.length) throw new Error('AI 未返回有效的国家决议');

    const validCats = new Set(['economy', 'industry', 'military', 'domestic', 'diplomacy']);
    const added = list.map((d, i) => ({
        id: uid('dec'),
        category: validCats.has(d.category) ? d.category : 'domestic',
        title: d.title || `专属决议 ${i + 1}`,
        desc: d.desc || '',
        ppCost: Math.max(0, Math.round(toNumber(d.ppCost, 50))),
        durationDays: Math.max(1, Math.round(toNumber(d.durationDays, 30))),
        progressDays: 0,
        status: 'available',
        cooldownDays: Math.max(0, Math.round(toNumber(d.cooldownDays, 90))),
        remainingCooldown: 0,
        effectText: d.effectText || '',
        effects: d.effects || {},
        custom: true,
    }));

    if (!Array.isArray(state.decisions)) state.decisions = [];
    state.decisions.unshift(...added);
    addHistoryLog(state, `AI 新增了 ${added.length} 项国家专属决议`, 'decision');
    saveChatState(state, { immediate: true });
    return added;
}

export async function generateWorldNewsFromAI(app) {
    const state = app.state;
    const chatContextText = getRecentChatContext(state.settings?.contextMessages ?? 10);
    const defaults = buildWorldNewsPrompts({ state, chatContextText });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.news, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
        DEFCON: state.settings?.defconLevel || 5,
        CHAT: chatContextText,
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    if (!parsed.headline) throw new Error('AI 未返回有效的新闻标题');

    const article = {
        id: uid('news'),
        date: state.overview?.date || state.settings?.scenarioDate || '2026-01-01',
        headline: parsed.headline,
        source: parsed.source || '环球战略电讯',
        subhead: parsed.subhead || '',
        body: parsed.body || '',
        reactions: parsed.reactions || '',
        category: parsed.category || '综合',
        pinned: false,
    };
    if (!Array.isArray(state.worldNews)) state.worldNews = [];
    state.worldNews.unshift(article);
    saveChatState(state, { immediate: true });
    if (state.settings.enabled) {
        try { await syncStateToLorebook(state); } catch { /* ignore */ }
    }
    return article;
}

export async function generateAcquisitionsFromAI(app) {
    const state = app.state;
    const defaults = buildAcquisitionsPrompts({ state });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.acquisitions, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    const list = Array.isArray(parsed.market) ? parsed.market : [];
    if (!list.length) throw new Error('AI 未返回有效的组织清单');

    const validOrigins = new Set(['domestic', 'ally', 'neutral', 'rival', 'at_war', 'overlord']);
    const added = list.map((o, i) => ({
        id: uid('orgm'),
        name: o.name || `目标组织 ${i + 1}`,
        type: o.type || 'investment',
        country: o.country || '',
        origin: validOrigins.has(o.origin) ? o.origin : 'domestic',
        ppCost: Math.max(5, Math.round(toNumber(o.ppCost, 60))),
        cashCost: Math.max(5, Math.round(toNumber(o.cashCost, 80))),
        monthlyCashIncome: Math.max(0, toNumber(o.monthlyCashIncome, toNumber(o.dailyCashIncome, 0) * 30)),
        leaderName: o.leaderName || '',
        buff: o.buff || '',
        desc: o.desc || '',
    }));

    if (!state.acquisitions) state.acquisitions = { currencyName: '亿日元', cash: 100, cashPerPP: 1, anomalyEnabled: false, owned: [], market: [] };
    if (!Array.isArray(state.acquisitions.market)) state.acquisitions.market = [];
    state.acquisitions.market.unshift(...added);
    addHistoryLog(state, `AI 梳理了 ${added.length} 家全球可参考收购组织清单`, 'decision');
    saveChatState(state, { immediate: true });
    return added;
}

export async function generateCabinetPoolFromAI(app) {
    const state = app.state;
    const defaults = buildCabinetPoolPrompts({ state });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.cabinetPool, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    const list = Array.isArray(parsed.candidates) ? parsed.candidates : [];
    if (!list.length) throw new Error('AI 未返回有效的备选人才数组');

    const roleMap = new Map(CABINET_ROLES.map((r) => [r.key, r]));
    const added = list.map((c, i) => {
        const meta = roleMap.get(c.roleKey) || CABINET_ROLES[i % CABINET_ROLES.length];
        return {
            id: uid('cand'),
            roleKey: meta.key,
            roleTitle: meta.title,
            name: c.name || `备选人 ${i + 1}`,
            party: c.party || '在野派系',
            specialTrait: c.specialTrait || '',
            positiveTrait: c.positiveTrait || '',
            negativeTrait: c.negativeTrait || '',
            notes: c.notes || '',
        };
    });

    if (!Array.isArray(state.cabinetPool)) state.cabinetPool = [];
    state.cabinetPool.unshift(...added);
    addHistoryLog(state, `AI 生成了 ${added.length} 位其他党派/派系内阁与统帅备选人才`, 'info');
    saveChatState(state, { immediate: true });
    return added;
}

function applyParsedTechTree(state, parsed) {
    const fallbackColors = ['#c45b4b', '#3b7cc4', '#5ea1d4', '#4d9c8e', '#d4a63a', '#2ea8a0', '#e0b341', '#d96b27', '#8f6bc9', '#6ca86a'];
    const rawBranches = Array.isArray(parsed.branches) && parsed.branches.length > 0
        ? parsed.branches.map((b, i) => ({
            key: String(b.key || `b${i + 1}`),
            label: b.label || `科技分支 ${i + 1}`,
            icon: b.icon || 'fa-microchip',
            color: b.color || fallbackColors[i % fallbackColors.length],
            designerCat: b.designerCat || '',
        }))
        : null;

    const branchKeys = rawBranches ? new Set(rawBranches.map((b) => b.key)) : null;
    const rawNodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
    const nodes = rawNodes.map((n, i) => {
        const br = branchKeys ? (branchKeys.has(String(n.branch)) ? String(n.branch) : rawBranches[0].key) : String(n.branch || 'army');
        const brMeta = rawBranches?.find((b) => b.key === br);
        const days = Math.max(14, Math.round(toNumber(n.days, 80)));
        return {
            id: String(n.id || `tech_${i + 1}`),
            branch: br,
            tier: Math.max(1, Math.round(toNumber(n.tier, 1))),
            title: n.title || `科技 ${i + 1}`,
            days,
            progressDays: n.status === 'completed' ? days : (n.status === 'active' ? Math.min(days - 1, Math.max(0, toNumber(n.progressDays, 0))) : 0),
            status: n.status === 'completed' ? 'completed' : n.status === 'active' ? 'active' : 'locked',
            prereqId: n.prereqId ? String(n.prereqId) : null,
            effect: n.effect || '',
            unlocksPart: n.unlocksPart || '',
            designerCat: n.designerCat || brMeta?.designerCat || (br === 'navy' ? 'navy' : br === 'air' ? 'aircraft' : br === 'army' ? 'tank' : ''),
            researchBonusPct: toNumber(n.researchBonusPct, 0),
            spaceBonusPct: toNumber(n.spaceBonusPct, 0),
            unlocksSpecial: n.unlocksSpecial || null,
            mioId: '',
        };
    });

    const byId = new Map(nodes.map((x) => [x.id, x]));
    for (const node of nodes) {
        if (node.prereqId && !byId.has(node.prereqId)) node.prereqId = null;
        if (node.status === 'completed' || node.status === 'active') continue;
        const pre = node.prereqId ? byId.get(node.prereqId) : null;
        node.status = !node.prereqId || (pre && pre.status === 'completed') ? 'available' : 'locked';
    }

    state.techTree = {
        branches: rawBranches,
        nodes,
    };
    return nodes;
}

export async function generateTechTreeFromAI(app) {
    const state = app.state;
    const defaults = buildTechTreePrompts({ state });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.techtree, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    if (!Array.isArray(parsed.nodes) || !parsed.nodes.length) {
        throw new Error('AI 未返回有效的科技树节点');
    }

    const nodes = applyParsedTechTree(state, parsed);
    addHistoryLog(state, `AI 按当前时代生成了科技树（${(state.techTree.branches || []).length || 10} 分支 / ${nodes.length} 节点）`, 'tech');
    saveChatState(state, { immediate: true });
    if (state.settings.enabled) {
        try { await syncStateToLorebook(state); } catch { /* ignore */ }
    }
    return nodes;
}

export async function extendTechTreeFromAI(app) {
    const state = app.state;
    const defaults = buildExtendTechTreePrompts({ state });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.techtreeExtend, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    const list = Array.isArray(parsed.nodes) ? parsed.nodes : [];
    if (!list.length) throw new Error('AI 未返回新的拓展科技节点');

    if (!state.techTree) state.techTree = { branches: null, nodes: [] };
    const existingIds = new Set(state.techTree.nodes.map((x) => x.id));
    // Two-pass ID remapping & prereq validation so out-of-order JSON arrays preserve links
    const idMap = new Map();
    const staged = list.map((n, i) => {
        const rawId = String(n.id || uid('tech_ext'));
        let finalId = rawId;
        if (existingIds.has(finalId)) finalId = uid(`${rawId}_x`);
        existingIds.add(finalId);
        idMap.set(rawId, finalId);
        return { raw: n, idx: i, finalId };
    });
    const added = staged.map(({ raw: n, idx: i, finalId }) => {
        const br = String(n.branch || 'army');
        const brMeta = (state.techTree.branches || []).find((b) => b.key === br);
        const rawPre = n.prereqId ? String(n.prereqId) : null;
        const mappedPre = rawPre ? (idMap.get(rawPre) || rawPre) : null;
        const prereq = mappedPre && mappedPre !== finalId && existingIds.has(mappedPre) ? mappedPre : null;
        return {
            id: finalId,
            branch: br,
            tier: Math.max(1, Math.round(toNumber(n.tier, 6))),
            title: n.title || `拓展科技 ${i + 1}`,
            days: Math.max(30, Math.round(toNumber(n.days, 180))),
            progressDays: 0,
            status: 'locked',
            prereqId: prereq,
            effect: n.effect || '',
            unlocksPart: n.unlocksPart || '',
            designerCat: n.designerCat || brMeta?.designerCat || (br === 'navy' ? 'navy' : br === 'air' ? 'aircraft' : br === 'army' ? 'tank' : ''),
            researchBonusPct: toNumber(n.researchBonusPct, 0),
            spaceBonusPct: toNumber(n.spaceBonusPct, 0),
            unlocksSpecial: n.unlocksSpecial || null,
            mioId: '',
        };
    });
    state.techTree.nodes.push(...added);
    const byId = new Map(state.techTree.nodes.map((x) => [x.id, x]));
    for (const node of added) {
        const pre = node.prereqId ? byId.get(node.prereqId) : null;
        node.status = !node.prereqId || (pre && pre.status === 'completed') ? 'available' : 'locked';
    }
    const maxTier = added.reduce((mx, x) => Math.max(mx, x.tier), 0);
    addHistoryLog(state, `AI 拓展科技树新增 ${added.length} 个节点（最高延伸至第 ${maxTier} 代）`, 'tech');
    saveChatState(state, { immediate: true });
    if (state.settings.enabled) {
        try { await syncStateToLorebook(state); } catch { /* ignore */ }
    }
    return { added, maxTier };
}

export async function generateMiosFromAI(app) {
    const state = app.state;
    const defaults = buildMiosPrompts({ state });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.mios, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    const list = Array.isArray(parsed.mios) ? parsed.mios : [];
    if (!list.length) throw new Error('AI 未返回有效的军工巨头数组');

    if (!Array.isArray(state.mios)) state.mios = [];
    const existingNames = new Set(state.mios.map((m) => String(m.name || '').trim().toLowerCase()));
    const added = [];
    for (const m of list) {
        const name = String(m?.name || '').trim();
        if (!name || existingNames.has(name.toLowerCase())) continue;
        existingNames.add(name.toLowerCase());
        added.push({
            id: uid('mio'),
            name,
            specialty: m.specialty || '综合军工',
            level: Math.max(1, Math.round(toNumber(m.level, 1))),
            xp: Math.max(0, toNumber(m.xp, 0)),
            xpToNext: 100,
            funds: Math.max(0, toNumber(m.funds, 100)),
            boundTo: m.boundTo || '',
            talents: Array.isArray(m.talents) && m.talents.length
                ? m.talents.map((t) => ({
                    id: uid('tal'),
                    name: t.name || '天赋',
                    branch: t.branch || '通用',
                    effect: t.effect || '',
                    unlocked: Boolean(t.unlocked),
                    costLevel: Math.max(1, Math.round(toNumber(t.costLevel, 2))),
                }))
                : [
                    { id: uid('tal'), name: '极致流水线降本增效', branch: '量产线', effect: '产量 +20%', unlocked: false, costLevel: 2 },
                    { id: uid('tal'), name: '精工重甲实验室', branch: '质量线', effect: '穿深与护甲 +15%', unlocked: false, costLevel: 2 },
                ],
        });
    }
    if (!added.length) throw new Error('AI 返回的军工巨头与现有清单全部重复，未新增');
    state.mios.push(...added);
    addHistoryLog(state, `AI 设计并新增了 ${added.length} 个军工巨头（${added.map((x) => x.name).join('、')}）`, 'industry');
    saveChatState(state, { immediate: true });
    if (state.settings.enabled) {
        try { await syncStateToLorebook(state); } catch { /* ignore */ }
    }
    return added;
}

export async function generateWarfareTheaterFromAI(app) {
    const state = app.state;
    const defaults = buildWarfareGeneratePrompts({ state });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.warfare, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
        DEFCON: state.settings?.defconLevel || 5,
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    if (!Array.isArray(parsed.units) || parsed.units.length === 0) {
        throw new Error('AI 未返回有效的兵牌单位数组');
    }

    const validOwners = new Set(['self', 'ally', 'overlord', 'rival', 'enemy', 'neutral']);
    const validTerrains = new Set(['plains', 'forest', 'mountain', 'desert', 'urban', 'sea']);
    const validFactions = new Set(['self', 'ally', 'overlord', 'rival', 'enemy']);
    const validTypes = new Set(['army', 'navy', 'air', 'space']);
    const validOrders = new Set(['garrison', 'attack', 'defend', 'flank', 'air_sup', 'blockade', 'support', 'train']);
    const bps = state.designer?.blueprints || [];

    const regions = Array.isArray(parsed.regions)
        ? parsed.regions.map((r, i) => ({
            id: String(r?.id || uid(`reg_${i}`)),
            name: r?.name || `战区 ${i + 1}`,
            owner: validOwners.has(r?.owner) ? r.owner : 'neutral',
            terrain: validTerrains.has(r?.terrain) ? r.terrain : 'plains',
            points: String(r?.points || '').trim(),
            labelX: clamp(toNumber(r?.labelX, 200 + (i % 4) * 200), 40, 960),
            labelY: clamp(toNumber(r?.labelY, 150 + Math.floor(i / 4) * 180), 30, 570),
            customColor: r?.customColor ? String(r.customColor) : '',
            opacity: r?.opacity !== undefined ? clamp(toNumber(r.opacity, 0.68), 0.15, 1) : undefined,
        })).filter((r) => r.points)
        : [];

    const validCats = new Set(['infantry', 'tank', 'navy', 'aircraft']);
    const feqIdMap = new Map();
    const foreignEquipment = Array.isArray(parsed.foreignEquipment)
        ? parsed.foreignEquipment
            .filter((item) => item && item.name)
            .map((item, i) => {
                const rawId = String(item.id || `feq_${i}`);
                const newId = uid('feq');
                feqIdMap.set(rawId, newId);
                const cat = validCats.has(item.category) ? item.category : 'infantry';
                const fac = validFactions.has(item.faction) && item.faction !== 'self' ? item.faction : 'rival';
                return {
                    id: newId,
                    country: String(item.country || '外军').trim(),
                    faction: fac,
                    category: cat,
                    role: String(item.role || '').trim(),
                    name: String(item.name).trim(),
                    era: String(item.era || '').trim(),
                    stats: {
                        attack: Math.max(0, Math.round(toNumber(item.stats?.attack, 24))),
                        defense: Math.max(0, Math.round(toNumber(item.stats?.defense, 20))),
                        armor: Math.max(0, Math.round(toNumber(item.stats?.armor, 18))),
                        piercing: Math.max(0, Math.round(toNumber(item.stats?.piercing, 18))),
                    },
                    notes: String(item.notes || '').trim(),
                };
            })
        : [];
    const feqById = new Map(foreignEquipment.map((f) => [f.id, f]));

    const markers = Array.isArray(parsed.markers)
        ? parsed.markers.map((m) => ({
            id: uid('mk'),
            name: m?.name || '据点',
            type: ['capital', 'port', 'base', 'chokepoint'].includes(m?.type) ? m.type : 'base',
            x: clamp(toNumber(m?.x, 500), 20, 980),
            y: clamp(toNumber(m?.y, 300), 20, 580),
        }))
        : [];

    const units = parsed.units.map((u, i) => {
        const type = validTypes.has(u?.type) ? u.type : 'army';
        const faction = validFactions.has(u?.faction) ? u.faction : 'self';
        const rawSlots = Array.isArray(u?.equipmentSlots) && u.equipmentSlots.length
            ? u.equipmentSlots
            : (type === 'army'
                ? [
                    { category: 'infantry', slotKey: 'small_arms', label: '步兵轻武器', blueprintId: '', required: 1200, equipped: 1050 },
                    { category: 'tank', slotKey: 'mbt', label: '主战坦克', blueprintId: '', required: 160, equipped: 140 },
                    { category: 'tank', slotKey: 'ifv', label: '步战车 / 装甲车', blueprintId: '', required: 240, equipped: 210 },
                    { category: 'infantry', slotKey: 'artillery', label: '火炮与火箭炮', blueprintId: '', required: 160, equipped: 145 },
                    { category: 'tank', slotKey: 'aa', label: '野战防空系统', blueprintId: '', required: 60, equipped: 52 },
                    { category: 'aircraft', slotKey: 'drone', label: '无人机 / 侦察支援', blueprintId: '', required: 40, equipped: 34 },
                ]
                : (type === 'navy'
                    ? [
                        { category: 'navy', slotKey: 'capital', label: '主力舰 / 航母两栖', blueprintId: '', required: 3, equipped: 3 },
                        { category: 'navy', slotKey: 'escort', label: '驱逐舰 / 护卫舰', blueprintId: '', required: 10, equipped: 9 },
                        { category: 'navy', slotKey: 'sub', label: '潜艇 / 反潜编队', blueprintId: '', required: 5, equipped: 4 },
                    ]
                    : [{ category: 'aircraft', slotKey: 'fighter', label: '主力作战飞机', blueprintId: '', required: 60, equipped: 52 }]));

        const countryStr = String(u?.country || (faction === 'self' ? (state.overview?.countryName || '本国') : '外军')).trim();
        const equipmentSlots = rawSlots.map((sl) => {
            const cat = validCats.has(sl?.category) ? sl.category : (type === 'navy' ? 'navy' : type === 'army' ? 'infantry' : 'aircraft');
            const validBp = sl?.blueprintId && bps.some((b) => b.id === sl.blueprintId)
                ? sl.blueprintId
                : (faction === 'self' ? (bps.find((b) => b.category === cat)?.id || '') : '');
            const mappedFeqId = sl?.foreignEquipId && feqIdMap.has(String(sl.foreignEquipId))
                ? feqIdMap.get(String(sl.foreignEquipId))
                : '';
            const validFeq = !validBp && faction !== 'self'
                ? (mappedFeqId || foreignEquipment.find((f) => f.country === countryStr && f.category === cat)?.id || '')
                : '';
            const linkedBp = validBp ? bps.find((b) => b.id === validBp) : null;
            const linkedFeq = validFeq ? feqById.get(validFeq) : null;
            const req = Math.max(1, Math.round(toNumber(sl?.required, cat === 'navy' ? 8 : cat === 'aircraft' ? 48 : cat === 'tank' ? 160 : 1000)));
            const eq = clamp(Math.round(toNumber(sl?.equipped, Math.round(req * 0.9))), 0, req);
            return {
                category: cat,
                slotKey: String(sl?.slotKey || '').trim(),
                label: sl?.label || ({ infantry: '步兵武器', tank: '坦克装甲', navy: '海军舰艇', aircraft: '航空飞机' }[cat]),
                equipmentName: String(sl?.equipmentName || linkedFeq?.name || linkedBp?.name || '').trim(),
                blueprintId: validBp,
                foreignEquipId: validFeq,
                required: req,
                equipped: eq,
            };
        });

        const baseStats = u?.baseStats && (toNumber(u.baseStats.attack) > 0 || toNumber(u.baseStats.defense) > 0)
            ? {
                attack: Math.max(1, Math.round(toNumber(u.baseStats.attack, 30))),
                defense: Math.max(1, Math.round(toNumber(u.baseStats.defense, 25))),
                armor: Math.max(0, Math.round(toNumber(u.baseStats.armor, 20))),
                piercing: Math.max(0, Math.round(toNumber(u.baseStats.piercing, 20))),
            }
            : getEquipmentEraBaselineStats(u?.equipmentLevel || '', type);

        const unit = {
            id: uid('unit'),
            name: u?.name || `部队 ${i + 1}`,
            code: String(u?.code || (type === 'army' ? `A${i + 1}` : type === 'navy' ? `N${i + 1}` : `F${i + 1}`)).slice(0, 8),
            country: u?.country || (faction === 'self' ? (state.overview?.countryName || '本国') : '外军'),
            faction,
            type,
            personnel: u?.personnel || '',
            training: u?.training || '训练有素',
            trainingPct: clamp(Math.round(toNumber(u?.trainingPct, 70)), 0, 100),
            morale: clamp(Math.round(toNumber(u?.morale, 80)), 0, 100),
            strengthPct: clamp(Math.round(toNumber(u?.strengthPct, 100)), 1, 100),
            equipmentLevel: u?.equipmentLevel || '',
            order: validOrders.has(u?.order) ? u.order : 'garrison',
            targetUnitId: '',
            targetX: null,
            targetY: null,
            targetDesc: u?.targetDesc || '',
            x: clamp(toNumber(u?.x, 120 + (i % 6) * 140), 36, 964),
            y: clamp(toNumber(u?.y, 100 + Math.floor(i / 6) * 120), 36, 564),
            notes: u?.notes || '',
            equipmentSlots,
            baseStats,
        };
        if (u?.trainingPct === undefined) syncUnitTrainingLabel(unit);
        return unit;
    });

    createSnapshot(state, 'AI 生成战区地图与兵牌前');
    state.warfare = {
        ...state.warfare,
        mapTitle: parsed.mapTitle || '当前战区态势图',
        mapWidth: 1000,
        mapHeight: 600,
        regions,
        markers,
        units,
        foreignEquipment,
    };

    const selfCnt = units.filter((x) => x.faction === 'self').length;
    const otherCnt = units.length - selfCnt;
    addHistoryLog(state, `AI 生成战区地图【${state.warfare.mapTitle}】与兵牌（我方 ${selfCnt} 支 / 外军 ${otherCnt} 支 / 区域 ${regions.length} 个 / 外军装备 ${foreignEquipment.length} 型）。`, 'military');
    saveChatState(state, { immediate: true });
    if (state.settings?.enabled) {
        try { await syncStateToLorebook(state); } catch { /* ignore */ }
    }
    return { units, regions, markers, foreignEquipment };
}

export async function resolveWarfareBattleFromAI(app) {
    const state = app.state;
    const units = state.warfare?.units || [];
    if (units.length === 0) {
        throw new Error('当前战区尚无任何单位，请先生成编制或手动添加兵牌');
    }

    const byId = new Map(units.map((u) => [u.id, u]));
    const unitSummaries = units.map((u) => {
        const st = computeUnitCombatStats(u, state);
        const targetUnit = u.targetUnitId ? byId.get(u.targetUnitId) : null;
        const warnTxt = st.warnings.length ? `｜⚠惩罚：${st.warnings.join('、')}` : '｜状态良好';
        const equipBrief = (u.equipmentSlots || [])
            .map((sl) => `${sl.equipmentName || sl.label}(${sl.equipped}/${sl.required})`)
            .slice(0, 6)
            .join('、');
        return `- id="${u.id}" [${u.faction}/${u.type}] ${u.country}·${u.name}(${u.code})｜位置(${Math.round(u.x)},${Math.round(u.y)})｜指令:${u.order}${targetUnit ? `→目标:${targetUnit.name}` : (u.targetDesc ? `→${u.targetDesc}` : '')}｜战力:${st.combatPower}(攻${st.attack}/防${st.defense}/甲${st.armor}/穿${st.piercing})｜齐装:${st.equipFillPct}% 训练:${st.trainingPct}% 士气:${st.morale} 满编:${st.strengthPct}%${st.satBonusPct ? ` 天基+${st.satBonusPct}%` : ''}${equipBrief ? `｜装备:${equipBrief}` : ''}${warnTxt}`;
    }).join('\n');

    const chatContextText = getRecentChatContext(state.settings?.contextMessages ?? 10);
    const defaults = buildWarfareBattlePrompts({ state, unitSummaries, chatContextText });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.warfareBattle, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
        UNITS: unitSummaries,
        CHAT: chatContextText,
    }, worldLoreText);

    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);

    createSnapshot(state, '战局推演前');

    const validOrders = new Set(['garrison', 'attack', 'defend', 'flank', 'air_sup', 'blockade', 'support', 'train']);
    if (Array.isArray(parsed.unitUpdates)) {
        for (const upd of parsed.unitUpdates) {
            const unit = units.find((x) => x.id === upd.unitId || x.name === upd.name);
            if (!unit) continue;
            if (toNumber(upd.strengthDelta, 0) !== 0) {
                unit.strengthPct = clamp(Math.round(toNumber(unit.strengthPct, 100) + toNumber(upd.strengthDelta, 0)), 1, 100);
            }
            if (toNumber(upd.moraleDelta, 0) !== 0) {
                unit.morale = clamp(Math.round(toNumber(unit.morale, 80) + toNumber(upd.moraleDelta, 0)), 0, 100);
            }
            const lossPct = clamp(toNumber(upd.equipLossPct, 0), 0, 80);
            if (lossPct > 0 && Array.isArray(unit.equipmentSlots)) {
                for (const sl of unit.equipmentSlots) {
                    const loss = Math.round(toNumber(sl.equipped, 0) * (lossPct / 100));
                    sl.equipped = Math.max(0, Math.round(toNumber(sl.equipped, 0)) - loss);
                }
            }
            if (upd.newOrder && validOrders.has(upd.newOrder)) unit.order = upd.newOrder;
            if (upd.x !== null && upd.x !== undefined && Number.isFinite(Number(upd.x))) unit.x = clamp(Number(upd.x), 36, 964);
            if (upd.y !== null && upd.y !== undefined && Number.isFinite(Number(upd.y))) unit.y = clamp(Number(upd.y), 36, 564);
            if (upd.note) unit.notes = upd.note;
        }
    }

    const validOwners = new Set(['self', 'ally', 'overlord', 'rival', 'enemy', 'neutral']);
    if (Array.isArray(parsed.regionUpdates)) {
        for (const ru of parsed.regionUpdates) {
            const reg = (state.warfare.regions || []).find((r) => r.name === ru.regionName);
            if (reg && validOwners.has(ru.newOwner)) reg.owner = ru.newOwner;
        }
    }

    if (toNumber(parsed.worldTensionDelta, 0) !== 0) {
        state.diplomacy.worldTension = clamp(toNumber(state.diplomacy.worldTension, 25) + toNumber(parsed.worldTensionDelta, 0), 0, 100);
        syncDefconWithTension(state);
    }
    if (toNumber(parsed.stabilityDelta, 0) !== 0) {
        state.overview.stability = clamp(toNumber(state.overview.stability, 50) + toNumber(parsed.stabilityDelta, 0), 0, 100);
    }
    if (toNumber(parsed.warSupportDelta, 0) !== 0) {
        state.overview.warSupport = clamp(toNumber(state.overview.warSupport, 50) + toNumber(parsed.warSupportDelta, 0), 0, 100);
    }

    const report = {
        id: uid('btl'),
        date: state.overview?.date || state.settings?.scenarioDate || '',
        title: parsed.title || '战区交战推演报告',
        outcome: parsed.outcome || 'stalemate',
        summary: parsed.summary || '',
    };
    if (!Array.isArray(state.warfare.battleLog)) state.warfare.battleLog = [];
    state.warfare.battleLog.unshift(report);
    if (state.warfare.battleLog.length > 20) state.warfare.battleLog = state.warfare.battleLog.slice(0, 20);

    if (parsed.newsHeadline && typeof parsed.newsHeadline === 'object' && parsed.newsHeadline.headline) {
        if (!Array.isArray(state.worldNews)) state.worldNews = [];
        const nh = parsed.newsHeadline;
        state.worldNews.unshift({
            id: uid('news'),
            date: report.date,
            headline: nh.headline,
            source: nh.source || '战地快讯',
            subhead: nh.subhead || '',
            body: nh.body || '',
            reactions: nh.reactions || '',
            category: nh.category || '军事',
            pinned: false,
        });
    }

    addHistoryLog(state, `战局推演【${report.title}】：${report.summary.slice(0, 120)}`, 'military');
    saveChatState(state, { immediate: true });
    if (state.settings?.enabled) {
        try { await syncStateToLorebook(state); } catch { /* ignore */ }
    }
    return report;
}

export async function generateCivilianBuildingsFromAI(app) {
    const state = app.state;
    const defaults = buildCivilianBuildingsPrompts({ state });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.civilianBuildings, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    const list = Array.isArray(parsed.buildings) ? parsed.buildings : [];
    if (!list.length) throw new Error('AI 未返回有效的常规民用建筑列表');

    const mapped = list.map((b, i) => ({
        name: b.name || `时代建筑 ${i + 1}`,
        type: 'civilian',
        civFactories: Math.max(1, Math.round(toNumber(b.civFactories, 12))),
        ppCost: 0,
        totalDays: Math.max(15, Math.round(toNumber(b.totalDays, 120))),
        buff: b.buff || '',
        rewardCivDelta: Math.round(toNumber(b.rewardCivDelta, 0)),
        rewardMilDelta: Math.round(toNumber(b.rewardMilDelta, 0)),
        rewardStabilityDelta: Math.round(toNumber(b.rewardStabilityDelta, 0)),
    }));
    state.industry.civilianBuildingPresets = mapped;
    addHistoryLog(state, `AI 按当前时代生成了 ${mapped.length} 项常规民用建筑扩建方案`, 'industry');
    saveChatState(state, { immediate: true });
    return mapped;
}

export async function generateEspionageFromAI(app) {
    const state = app.state;
    const defaults = buildEspionagePrompts({ state });
    const worldLoreText = await getWorldLoreText(state);
    const { systemPrompt, userPrompt } = finalizePrompts(defaults, state.customPrompts?.espionage, {
        COUNTRY: state.overview?.countryName || state.settings?.countryName || '',
        DATE: state.overview?.date || state.settings?.scenarioDate || '',
        DEFCON: state.settings?.defconLevel || 5,
    }, worldLoreText);
    const raw = await callLLM({
        apiConfig: app.globalSettings.api,
        systemPrompt,
        userPrompt,
        expectJson: true,
    });
    const parsed = parseJsonFromLLM(raw);
    if (!state.espionage) state.espionage = {};
    if (parsed.self && typeof parsed.self === 'object') {
        const sf = parsed.self;
        if (sf.agencyName) state.espionage.agencyName = sf.agencyName;
        if (sf.agencyLevel !== undefined) state.espionage.agencyLevel = clamp(Math.round(toNumber(sf.agencyLevel, 1)), 1, 5);
        if (sf.availableSpies !== undefined) state.espionage.availableSpies = Math.max(0, Math.round(toNumber(sf.availableSpies, 1)));
        if (sf.focus) state.espionage.focus = sf.focus;
        if (sf.enemyActions) state.espionage.enemyActions = sf.enemyActions;
    }
    const list = Array.isArray(parsed.foreignAgencies) ? parsed.foreignAgencies : [];
    state.espionage.foreignAgencies = list
        .filter((fa) => fa?.country)
        .map((fa) => ({
            id: uid('fag'),
            country: fa.country,
            relation: fa.relation || '在场国',
            agencyName: fa.agencyName || '情报局',
            level: clamp(Math.round(toNumber(fa.level, 3)), 1, 5),
            note: fa.note || '',
        }));

    addHistoryLog(state, `AI 设计了情报体系【${state.espionage.agencyName || '本国'} Lv.${state.espionage.agencyLevel || 1}】及 ${state.espionage.foreignAgencies.length} 个在场国家情报机构`, 'espionage');
    saveChatState(state, { immediate: true });
    if (state.settings?.enabled) {
        try { await syncStateToLorebook(state); } catch { /* ignore */ }
    }
    return { self: parsed.self, foreignAgencies: state.espionage.foreignAgencies };
}
