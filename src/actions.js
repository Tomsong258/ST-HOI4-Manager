/**
 * ST-HOI4-Manager - High-level AI workflows (init country, turn update, focus tree generation)
 */

import { callLLM, parseJsonFromLLM } from './api.js';
import { CABINET_ROLES } from './constants.js';
import { advanceDays, applySocialRiftChange, recomputeFocusAvailability } from './engine.js';
import { buildCompactStateSummary, syncStateToLorebook } from './lorebook.js';
import { buildFocusTreePrompts, buildInitCountryPrompts, buildTurnUpdatePrompts } from './prompts.js';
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

export async function initializeCountryFromAI(app) {
    const state = app.state;
    const countryName = String(state.settings?.countryName || '').trim();
    if (!countryName) throw new Error('请先在设置页填写想扮演的国家名称');
    const scenarioDate = String(state.settings?.scenarioDate || '2026-01-01').trim();
    const chatContextText = getRecentChatContext(state.settings?.contextMessages ?? 10);

    const { systemPrompt, userPrompt } = buildInitCountryPrompts({
        countryName,
        scenarioDate,
        defconLevel: state.settings?.defconLevel || 5,
        extraPrompt: state.settings?.extraPrompt || '',
        chatContextText,
    });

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
            allies: mapDip(parsed.diplomacy.allies),
            rivals: mapDip(parsed.diplomacy.rivals),
            atWar: mapDip(parsed.diplomacy.atWar),
        };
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

    // Cabinet (always 6 fixed roles)
    const rawCab = Array.isArray(parsed.cabinet) ? parsed.cabinet : [];
    state.cabinet = CABINET_ROLES.map((role) => {
        const m = rawCab.find((c) => c.roleKey === role.key || c.roleTitle === role.title);
        return {
            roleKey: role.key,
            roleTitle: role.title,
            name: m?.name || '',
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

    // Current Focus seed (linked to Page 4)
    if (parsed.currentFocus && parsed.currentFocus.title) {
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

    const { systemPrompt, userPrompt } = buildTurnUpdatePrompts({
        stateSummaryMarkdown: buildCompactStateSummary(state),
        chatContextText,
        defconLevel: state.settings?.defconLevel || 5,
    });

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

    if (parsed.economyPatch) {
        const ep = parsed.economyPatch;
        state.economy.civilianFactories = Math.max(0, toNumber(state.economy.civilianFactories, 0) + toNumber(ep.civilianFactoriesDelta, 0));
        state.economy.militaryFactories = Math.max(0, toNumber(state.economy.militaryFactories, 0) + toNumber(ep.militaryFactoriesDelta, 0));
        if (ep.economyState) state.economy.economyState = ep.economyState;
        if (ep.gdp) state.economy.gdp = ep.gdp;
        if (ep.notes) state.economy.notes = ep.notes;
    }

    if (parsed.diplomacyPatch) {
        const dp = parsed.diplomacyPatch;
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

    // DEFCON suggestion (optional)
    if (parsed.defconSuggestion >= 1 && parsed.defconSuggestion <= 5) {
        state.settings.defconLevel = Math.round(parsed.defconSuggestion);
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
    const { systemPrompt, userPrompt } = buildFocusTreePrompts({ state, hidden, reason });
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

    createSnapshot(state, hidden ? '生成隐藏国策树前' : '重绘国策树前');

    if (hidden) {
        state.focusTree.hiddenNodes = mapped;
        state.focusTree.hiddenTreeUnlocked = true;
        state.focusTree.hiddenTreeName = parsed.treeName || '隐藏危机路线';
        if (reason) state.focusTree.hiddenTreeReason = reason;
        state.focusTree.activeTree = 'hidden';
        state.focusTree.activeFocusId = null;
        addHistoryLog(state, `解锁并生成隐藏国策树【${state.focusTree.hiddenTreeName}】`, 'danger');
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
