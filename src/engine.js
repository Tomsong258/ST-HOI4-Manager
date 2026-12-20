/**
 * ST-HOI4-Manager - Deterministic local hard-formula engine
 * Handles factory balance, day advancement, focus/research/construction/production/space progress,
 * MIO XP/level-up, and social rift / civil war thresholds.
 */

import { AGENCY_LEVEL_DEFS, TRAINING_COMBAT_MODS } from './constants.js';
import { addDaysToDate, clamp, toNumber, uid } from './utils/dom.js';
import { addHistoryLog } from './state.js';

export function getFactoryUsage(state) {
    const totalCiv = Math.max(0, toNumber(state.economy?.civilianFactories, 0));
    const totalMil = Math.max(0, toNumber(state.economy?.militaryFactories, 0));

    const projectCiv = (state.industry?.civilianProjects || [])
        .filter((p) => p.status === 'active')
        .reduce((sum, p) => sum + Math.max(0, toNumber(p.civFactories, 0)), 0);

    const intelCiv = state.espionage?.upgradeProgress?.active
        ? Math.max(0, toNumber(state.espionage.upgradeProgress.civFactories, 0))
        : 0;

    const specialCiv = (state.specialProjects?.facilities || [])
        .filter((f) => f.status === 'building')
        .reduce((sum, f) => sum + Math.max(0, toNumber(f.civFactories, 0)), 0);

    const spaceCiv = (state.space?.unlocked || state.space?.forceUnlocked)
        ? Math.max(0, toNumber(state.space?.civFactories, 0))
        : 0;

    const usedCiv = projectCiv + intelCiv + specialCiv + spaceCiv;
    const freeCiv = totalCiv - usedCiv;

    const usedMil = (state.industry?.militaryLines || [])
        .filter((l) => l.status === 'active')
        .reduce((sum, l) => sum + Math.max(0, toNumber(l.milFactories, 0)), 0);
    const freeMil = totalMil - usedMil;

    return { totalCiv, projectCiv, intelCiv, specialCiv, spaceCiv, usedCiv, freeCiv, totalMil, usedMil, freeMil };
}

export function getSatelliteIntelTier(count, shareWithAllies = false) {
    const n = Math.max(0, Math.round(toNumber(count, 0)));
    const allyText = shareWithAllies ? '（已开启实时共享：盟友海陆空军同步获得加成）' : '';
    if (n >= 10000) {
        return { level: 6, label: '天基全域透明化', intelBonusPct: 50, militaryBonusPct: 35, desc: `地球上任何国家的大规模军事调动均无法瞒过本国情报部门；军队协同与精确打击达到巅峰${allyText}` };
    }
    if (n >= 5000) {
        return { level: 5, label: '全天候太空情报网', intelBonusPct: 35, militaryBonusPct: 25, desc: `敌国大规模部队集结难以隐匿，间谍情报与预警能力大幅提升${allyText}` };
    }
    if (n >= 1000) {
        return { level: 4, label: '准实时全球态势感知', intelBonusPct: 25, militaryBonusPct: 18, desc: `高频卫星重访监控全球热点，显著降低被突袭风险${allyText}` };
    }
    if (n >= 100) {
        return { level: 3, label: '全球重点监控网', intelBonusPct: 15, militaryBonusPct: 10, desc: `覆盖主要战区与海域的侦察、导航与中继通信支持${allyText}` };
    }
    if (n >= 10) {
        return { level: 2, label: '区域侦察与通信', intelBonusPct: 5, militaryBonusPct: 5, desc: `具备周边区域卫星侦察与基础军队协同能力${allyText}` };
    }
    return { level: 1, label: '基础/空白', intelBonusPct: 0, militaryBonusPct: 0, desc: '仅具备极有限的气象/通信支持，情报加成微弱' };
}

export function getCurrentFocusNode(state) {
    const ft = state.focusTree || {};
    const list = ft.activeTree === 'hidden' ? (ft.hiddenNodes || []) : (ft.nodes || []);
    return list.find((n) => n.id === ft.activeFocusId) || null;
}

export function getActiveFocusList(state) {
    return state.focusTree?.activeTree === 'hidden'
        ? (state.focusTree.hiddenNodes || [])
        : (state.focusTree.nodes || []);
}

export function recomputeFocusAvailability(state) {
    const nodes = getActiveFocusList(state);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const lockedByCivilWar = state.focusTree?.civilWar?.status === 'lost';

    for (const node of nodes) {
        if (node.status === 'completed' || node.status === 'bypassed') continue;
        if (lockedByCivilWar) {
            node.status = 'locked';
            continue;
        }
        if (state.focusTree.activeFocusId === node.id) {
            node.status = 'active';
            continue;
        }
        const prereqs = Array.isArray(node.prereqIds) ? node.prereqIds : [];
        const prereqOk = prereqs.length === 0 || prereqs.every((pid) => {
            const p = byId.get(pid);
            return p && (p.status === 'completed' || p.status === 'bypassed');
        });
        const exclOk = !(Array.isArray(node.exclusiveIds) && node.exclusiveIds.some((eid) => {
            const e = byId.get(eid);
            return e && (e.status === 'completed' || e.status === 'active');
        }));
        node.status = prereqOk && exclOk ? 'available' : 'locked';
    }
}

export function getSpecialFacilityBonuses(state) {
    const activeCount = (state.specialProjects?.facilities || []).filter((f) => f.status === 'active').length;
    return {
        activeCount,
        researchSpeedBonusPct: activeCount * 10,
        extraResearchSlots: Math.floor(activeCount / 2),
    };
}

export function getEffectiveTotalResearchSlots(state) {
    const base = Math.max(1, toNumber(state.research?.totalSlots, 4));
    const fac = getSpecialFacilityBonuses(state);
    return base + fac.extraResearchSlots;
}

export function getTotalResearchSpeedBonus(state) {
    const base = toNumber(state.research?.speedBonusPct, 0);
    const space = toNumber(state.space?.researchBonusPct, 0);
    const fac = getSpecialFacilityBonuses(state).researchSpeedBonusPct;
    return base + space + fac;
}

/**
 * Aggregates every active positive buff/bonus across all panels for the Domestic BUFF summary bar
 * and Lorebook synchronization. Completed main-tree focuses are always preserved even on hidden tree.
 */
export function collectCountryPositiveBuffs(state) {
    const categories = [];
    const pushCat = (key, label, icon, color, items) => {
        const clean = items.filter((x) => x && x.title);
        if (clean.length) categories.push({ key, label, icon, color, items: clean });
    };

    // 1. National spirits (pos & mixed)
    pushCat(
        'spirits',
        '国家精神',
        'fa-flag',
        '#3f9d5f',
        (state.overview?.nationalSpirits || [])
            .filter((s) => s.type !== 'neg')
            .map((s) => ({ title: s.name, effect: s.effect || (s.type === 'mixed' ? '复合精神（含正面效果）' : '正面精神') })),
    );

    // 2. Completed focuses (BOTH main & hidden trees preserved forever!)
    const doneMain = (state.focusTree?.nodes || []).filter((n) => n.status === 'completed');
    const doneHidden = (state.focusTree?.hiddenNodes || []).filter((n) => n.status === 'completed');
    pushCat(
        'focus',
        '已完成国策',
        'fa-diagram-project',
        '#d4a63a',
        [
            ...doneMain.map((n) => ({ title: `[主线] ${n.title}`, effect: n.effect || n.desc || '永久加成生效中' })),
            ...doneHidden.map((n) => ({ title: `[隐藏] ${n.title}`, effect: n.effect || n.desc || '永久加成生效中' })),
        ],
    );

    // 3. Tech tree completed nodes
    pushCat(
        'tech',
        '科技树解锁',
        'fa-microchip',
        '#4e8bc9',
        (state.techTree?.nodes || [])
            .filter((n) => n.status === 'completed')
            .map((n) => ({
                title: `${n.title}（第${n.tier || 1}代）`,
                effect: n.effect || (n.unlocksPart ? `解锁部件：${n.unlocksPart}` : '已解锁'),
            })),
    );

    // 4. Cabinet & service chiefs positive traits + special traits
    const cabItems = [];
    for (const c of state.cabinet || []) {
        if (!c.name) continue;
        if (c.specialTrait) {
            cabItems.push({ title: `${c.roleTitle} · ${c.name} ★`, effect: c.specialTrait });
        }
        if (c.positiveTrait) {
            cabItems.push({ title: `${c.roleTitle} · ${c.name}`, effect: c.positiveTrait });
        }
    }
    pushCat('cabinet', '内阁与统帅特质', 'fa-users', '#8e73c7', cabItems);

    // 5. MIO unlocked talents
    const mioItems = [];
    for (const m of state.mios || []) {
        for (const t of m.talents || []) {
            if (t.unlocked) {
                mioItems.push({ title: `${m.name} · ${t.name}`, effect: t.effect || t.branch || '已激活天赋' });
            }
        }
    }
    pushCat('mio', '军工巨头天赋', 'fa-gears', '#d98a2b', mioItems);

    // 6. Completed industry / megaproject buffs
    const indBuffs = (state.industry?.completedBuffs || []).map((b) => ({ title: '竣工工程增益', effect: b }));
    const seen = new Set(state.industry?.completedBuffs || []);
    for (const p of state.industry?.civilianProjects || []) {
        if (p.status === 'completed' && p.buff && !seen.has(p.buff)) {
            indBuffs.push({ title: p.name, effect: p.buff });
        }
    }
    pushCat('industry', '工程与超级工程', 'fa-city', '#5fa87c', indBuffs);

    // 7. Space program bonuses (research + satellite intel tier + outposts)
    const spaceItems = [];
    if (state.space?.unlocked || state.space?.forceUnlocked) {
        if (toNumber(state.space.researchBonusPct, 0) > 0) {
            spaceItems.push({ title: '太空科研体系', effect: `科研速度 +${state.space.researchBonusPct}%` });
        }
        const satCount = Math.max(0, Math.round(toNumber(state.space.satellitesInOrbit, 0)));
        if (satCount >= 10) {
            const st = getSatelliteIntelTier(satCount, Boolean(state.space.shareIntelWithAllies));
            spaceItems.push({
                title: `在轨卫星星座（${satCount} 颗 · ${st.label}）`,
                effect: `情报加成 +${st.intelBonusPct}% / 军队协同 +${st.militaryBonusPct}%${state.space.shareIntelWithAllies ? '（盟友实时共享）' : ''}`,
            });
        }
        for (const o of state.space.outposts || []) {
            spaceItems.push({ title: `前哨站：${o.name}`, effect: o.effect || '深空据点' });
        }
    }
    pushCat('space', '太空计划增益', 'fa-rocket', '#5a8fd6', spaceItems);

    // 8. Special projects & experimental facilities
    const spItems = [];
    const facBonus = getSpecialFacilityBonuses(state);
    if (facBonus.activeCount > 0) {
        spItems.push({
            title: `运行中实验设施（${facBonus.activeCount} 座）`,
            effect: `科研速度 +${facBonus.researchSpeedBonusPct}%${facBonus.extraResearchSlots > 0 ? ` / 额外科研槽 +${facBonus.extraResearchSlots}` : ''}`,
        });
    }
    for (const p of state.specialProjects?.projects || []) {
        if (p.status === 'completed') {
            spItems.push({ title: `定型计划：${p.name}`, effect: p.effect || p.desc || '已列装威慑' });
        }
    }
    pushCat('special', '特殊计划与设施', 'fa-atom', '#c96f8f', spItems);

    // 9. Owned / acquired organizations
    pushCat(
        'acquisitions',
        '已控股组织',
        'fa-briefcase',
        '#4d9c8e',
        (state.acquisitions?.owned || []).map((o) => ({
            title: `${o.name}${o.ownership === 'private' ? `（控制力 ${Math.round(o.controlPct || 35)}%）` : '（国家管辖）'}`,
            effect: o.buff || (toNumber(o.monthlyCashIncome, 0) > 0 ? `月收益 +${o.monthlyCashIncome}` : '组织掌控增益'),
        })),
    );

    const total = categories.reduce((sum, c) => sum + c.items.length, 0);
    return { total, categories };
}

export function getMioModifier(mio) {
    if (!mio) return { outputPct: 0, researchPct: 0, statsPct: 0 };
    const unlocked = (mio.talents || []).filter((t) => t.unlocked);
    let outputPct = 0;
    let researchPct = 0;
    let statsPct = 0;
    for (const t of unlocked) {
        const txt = `${t.name || ''} ${t.effect || ''}`;
        const pct = extractPct(txt);
        if (/产量|产能|效率|降本/.test(txt)) outputPct += pct || 10;
        if (/科研|研究|速度/.test(txt)) researchPct += pct || 8;
        if (/穿深|护甲|攻击|性能|精工|防御/.test(txt)) statsPct += pct || 10;
    }
    return { outputPct, researchPct, statsPct };
}

function extractPct(text) {
    const m = String(text).match(/[+＋]?\s*(\d+(?:\.\d+)?)\s*%/);
    return m ? Number(m[1]) : 0;
}

function grantMioXp(mio, xpGain, fundsGain, events) {
    if (!mio) return;
    mio.xp = toNumber(mio.xp, 0) + xpGain;
    mio.funds = toNumber(mio.funds, 0) + fundsGain;
    let threshold = Math.max(50, toNumber(mio.xpToNext, 100));
    while (mio.xp >= threshold) {
        mio.xp -= threshold;
        mio.level = toNumber(mio.level, 1) + 1;
        threshold = Math.round(100 + (mio.level - 1) * 60);
        mio.xpToNext = threshold;
        events.push(`军工巨头【${mio.name}】升至 Lv.${mio.level}，可解锁新天赋！`);
    }
}

export function applySocialRiftChange(state, delta) {
    const ft = state.focusTree;
    const prev = clamp(ft.socialRift, 0, 100);
    const next = clamp(prev + toNumber(delta, 0), 0, 100);
    ft.socialRift = next;

    const notifications = [];
    if (ft.civilWar?.status === 'won') {
        return notifications;
    }
    if (next >= 60 && prev < 60 && ft.civilWar?.status === 'none') {
        ft.riftWarningShown60 = true;
        notifications.push({
            type: 'warning',
            code: 'rift_60',
            title: '社会撕裂度警告 (≥60%)',
            message: '社会撕裂程度已达到高危区间！全国各地开始频繁出现罢工、罢课与军队拒绝执行命令现象。',
        });
        addHistoryLog(state, '社会撕裂度突破 60%，国内出现罢工与抗命潮。', 'warning');
    }
    if (next >= 100 && ft.civilWar?.status === 'none') {
        ft.civilWar = {
            status: 'active',
            note: '社会撕裂度达到 100%，全国全面爆发内战！',
        };
        notifications.push({
            type: 'danger',
            code: 'civil_war_start',
            title: '内战爆发 (100%)',
            message: '社会矛盾彻底总爆发，国家陷入内战！请在国策页判定内战结果（胜利后清算反对派，后续关键国策不再触发负面事件；失败则国策树锁死）。',
        });
        addHistoryLog(state, '社会撕裂度达到 100%，国内爆发全面内战！', 'danger');
    }
    return notifications;
}

export function getDefconFromTension(tension) {
    const t = clamp(toNumber(tension, 0), 0, 100);
    if (t <= 20) return 5;
    if (t <= 40) return 4;
    if (t <= 60) return 3;
    if (t <= 80) return 2;
    return 1;
}

export function syncDefconWithTension(state) {
    if (!state.settings?.autoDefconByTension) return { changed: false, level: state.settings?.defconLevel || 5 };
    const prev = Number(state.settings?.defconLevel) || 5;
    const next = getDefconFromTension(state.diplomacy?.worldTension ?? 0);
    if (next !== prev) {
        state.settings.defconLevel = next;
        addHistoryLog(state, `全球紧张度达到 ${Math.round(state.diplomacy?.worldTension ?? 0)}%，戒备等级自动切换为 DEFCON ${next}。`, next <= 2 ? 'danger' : 'warning');
        return { changed: true, prev, level: next };
    }
    return { changed: false, level: next };
}

export function getAgencyTier(level) {
    const lv = clamp(Math.round(toNumber(level, 1)), 1, 5);
    return AGENCY_LEVEL_DEFS[lv] || AGENCY_LEVEL_DEFS[1];
}

export function estimateEspionageSuccessPct(ownLevel, targetLevel = 3) {
    const own = getAgencyTier(ownLevel);
    const tgtLv = clamp(Math.round(toNumber(targetLevel, 3)), 1, 5);
    const diff = own.level - tgtLv;
    return clamp(own.baseSuccessPct + diff * 12, 5, 95);
}

export function recomputeTechAvailability(state) {
    const nodes = state.techTree?.nodes || [];
    const byId = new Map(nodes.map((n) => [n.id, n]));
    for (const node of nodes) {
        if (node.status === 'completed' || node.status === 'active') continue;
        const pre = node.prereqId ? byId.get(node.prereqId) : null;
        node.status = !node.prereqId || (pre && pre.status === 'completed') ? 'available' : 'locked';
    }
}

export function completeTechNode(state, node, summary = null) {
    if (!node || node.status === 'completed') return;
    node.status = 'completed';
    node.progressDays = Math.max(1, toNumber(node.days, 80));
    const date = state.overview?.date || state.settings?.scenarioDate || '';
    if (!Array.isArray(state.research.completed)) state.research.completed = [];
    if (!state.research.completed.some((t) => t.name === node.title)) {
        state.research.completed.unshift({
            id: node.id || uid('tech'),
            name: node.title,
            category: node.branch,
            completedDate: date,
            effect: node.effect || '',
        });
    }
    if (toNumber(node.researchBonusPct, 0) > 0) {
        state.research.speedBonusPct = toNumber(state.research.speedBonusPct, 0) + toNumber(node.researchBonusPct, 0);
    }
    if (toNumber(node.spaceBonusPct, 0) > 0) {
        state.space.researchBonusPct = toNumber(state.space.researchBonusPct, 0) + toNumber(node.spaceBonusPct, 0);
        state.space.unlocked = true;
    }
    if (node.unlocksSpecial?.name && state.specialProjects) {
        if (!Array.isArray(state.specialProjects.projects)) state.specialProjects.projects = [];
        if (!state.specialProjects.projects.some((p) => p.name === node.unlocksSpecial.name)) {
            state.specialProjects.projects.unshift({
                id: uid('spj'),
                name: node.unlocksSpecial.name,
                facilityType: node.unlocksSpecial.facilityType || 'nuclear',
                phase: 'theory',
                breakthroughCost: 15,
                totalDays: 240,
                progressDays: 0,
                riskLevel: node.unlocksSpecial.riskLevel || '高',
                status: 'available',
                desc: `由科技树【${node.title}】前置突破解锁`,
                effect: node.unlocksSpecial.effect || '',
                prototypeNote: `前沿原型测试阶段，可能引发震动全球的重大突破或事故`,
                deployedToArmaments: false,
            });
            state.specialProjects.breakthroughPoints = Number((toNumber(state.specialProjects.breakthroughPoints, 0) + 5).toFixed(1));
            addHistoryLog(state, `科技【${node.title}】解锁了新的特殊计划备选：【${node.unlocksSpecial.name}】（突破点 +5）`, 'special');
            summary?.events?.push(`解锁特殊计划：【${node.unlocksSpecial.name}】`);
        }
    }
    recomputeTechAvailability(state);
    addHistoryLog(state, `科技树完成研发：【${node.title}】${node.effect ? '（' + node.effect + '）' : ''}`, 'tech');
    summary?.completedResearch?.push(node.title);
    summary?.events?.push(`科技完成：【${node.title}】`);
}

export function applyDecisionEffects(state, dec) {
    const ef = dec?.effects || {};
    const changed = [];
    if (ef.civilianFactoriesDelta) {
        const d = toNumber(ef.civilianFactoriesDelta, 0);
        state.economy.civilianFactories = Math.max(0, toNumber(state.economy.civilianFactories, 0) + d);
        changed.push(`民工 ${d >= 0 ? '+' : ''}${d}`);
    }
    if (ef.militaryFactoriesDelta) {
        const d = toNumber(ef.militaryFactoriesDelta, 0);
        state.economy.militaryFactories = Math.max(0, toNumber(state.economy.militaryFactories, 0) + d);
        changed.push(`军工 ${d >= 0 ? '+' : ''}${d}`);
    }
    if (ef.stabilityDelta) {
        const d = toNumber(ef.stabilityDelta, 0);
        state.overview.stability = clamp(toNumber(state.overview.stability, 50) + d, 0, 100);
        changed.push(`稳定度 ${d >= 0 ? '+' : ''}${d}%`);
    }
    if (ef.warSupportDelta) {
        const d = toNumber(ef.warSupportDelta, 0);
        state.overview.warSupport = clamp(toNumber(state.overview.warSupport, 50) + d, 0, 100);
        changed.push(`战争支持度 ${d >= 0 ? '+' : ''}${d}%`);
    }
    if (ef.tensionDelta) {
        const d = toNumber(ef.tensionDelta, 0);
        state.diplomacy.worldTension = clamp(toNumber(state.diplomacy.worldTension, 25) + d, 0, 100);
        changed.push(`全球紧张度 ${d >= 0 ? '+' : ''}${d}%`);
        const defRes = syncDefconWithTension(state);
        if (defRes.changed) changed.push(`自动切换 DEFCON ${defRes.level}`);
    }
    if (ef.breakthroughDelta && state.specialProjects) {
        const d = toNumber(ef.breakthroughDelta, 0);
        state.specialProjects.breakthroughPoints = Number((toNumber(state.specialProjects.breakthroughPoints, 0) + d).toFixed(1));
        changed.push(`突破点 ${d >= 0 ? '+' : ''}${d}`);
    }
    if (ef.spiesDelta) {
        const d = toNumber(ef.spiesDelta, 0);
        state.espionage.availableSpies = Math.max(0, toNumber(state.espionage.availableSpies, 0) + d);
        changed.push(`间谍 ${d >= 0 ? '+' : ''}${d}`);
    }
    if (ef.addSpirit?.name) {
        if (!Array.isArray(state.overview.nationalSpirits)) state.overview.nationalSpirits = [];
        state.overview.nationalSpirits.push({ id: uid('sp'), ...ef.addSpirit });
        changed.push(`新增精神【${ef.addSpirit.name}】`);
    }
    const alerts = ef.socialRiftDelta ? applySocialRiftChange(state, ef.socialRiftDelta) : [];
    if (ef.socialRiftDelta) {
        const d = toNumber(ef.socialRiftDelta, 0);
        changed.push(`撕裂度 ${d >= 0 ? '+' : ''}${d}%`);
    }
    return { changed, alerts };
}

export function getEffectiveDailyPP(state) {
    const base = Math.max(0, toNumber(state?.overview?.dailyPP, 1.5));
    const stabilityFactor = 0.5 + clamp(state?.overview?.stability, 0, 100) / 100;
    const effective = Number((base * stabilityFactor).toFixed(2));
    return { base, stabilityFactor: Number(stabilityFactor.toFixed(2)), effective };
}

export function advanceDays(state, rawDays) {
    const days = Math.max(0, Math.round(toNumber(rawDays, 0)));
    const summary = {
        days,
        oldDate: state.overview?.date || state.settings?.scenarioDate || '2026-01-01',
        newDate: state.overview?.date || state.settings?.scenarioDate || '2026-01-01',
        completedFocuses: [],
        completedResearch: [],
        completedProjects: [],
        producedItems: [],
        completedMissions: [],
        events: [],
        alerts: [],
    };
    if (days <= 0) return summary;

    // 1. Advance date & daily political power
    const newDate = addDaysToDate(summary.oldDate, days);
    state.overview.date = newDate;
    state.settings.scenarioDate = newDate;
    summary.newDate = newDate;

    const ppInfo = getEffectiveDailyPP(state);
    const ppGain = Number((days * ppInfo.effective).toFixed(1));
    state.overview.politicalPower = Number((toNumber(state.overview.politicalPower, 0) + ppGain).toFixed(1));
    summary.events.push(`政治点数 +${ppGain}（${ppInfo.effective}/天）`);

    // 2. Active National Focus
    const focus = getCurrentFocusNode(state);
    if (focus && state.focusTree?.civilWar?.status !== 'lost') {
        const total = Math.max(1, toNumber(focus.days, 70));
        focus.progressDays = toNumber(focus.progressDays, 0) + days;
        if (focus.progressDays >= total) {
            focus.progressDays = total;
            focus.status = 'completed';
            state.focusTree.activeFocusId = null;
            summary.completedFocuses.push(focus.title);
            summary.events.push(`国策完成：【${focus.title}】`);
            addHistoryLog(state, `完成国策【${focus.title}】${focus.effect ? '：' + focus.effect : ''}`, 'focus');

            // Critical focus negative event if civil war not won
            if (focus.isCritical && state.focusTree?.civilWar?.status !== 'won') {
                const ev = focus.criticalEvent || {};
                if (!ev.resolved) {
                    const pending = {
                        nodeId: focus.id,
                        title: ev.title || `${focus.title}：国内反对派反扑`,
                        desc: ev.desc || '关键国策触动了既得利益集团与极端势力，需消耗政治点数稳定局势，否则将加剧社会撕裂。',
                        ppCost: toNumber(ev.ppCost, 75),
                        riftIncrease: toNumber(ev.riftIncrease, 25),
                    };
                    state.focusTree.pendingEvent = pending;
                    summary.alerts.push({
                        type: 'warning',
                        code: 'critical_focus_event',
                        title: `关键国策事件：${pending.title}`,
                        message: `${pending.desc}（处理需 ${pending.ppCost} PP，否则社会撕裂度 +${pending.riftIncrease}%）`,
                    });
                    addHistoryLog(state, `触发关键国策负面事件：【${pending.title}】`, 'warning');
                }
            }
            recomputeFocusAvailability(state);
        }
    }

    // 3. Research slots
    const globalResBonus = getTotalResearchSpeedBonus(state);
    const activeRes = state.research?.active || [];
    const remainingRes = [];
    for (const r of activeRes) {
        const mio = (state.mios || []).find((m) => m.id === r.mioId);
        const mioMod = getMioModifier(mio);
        const speedMult = 1 + (globalResBonus + mioMod.researchPct) / 100;
        r.progressDays = toNumber(r.progressDays, 0) + days * speedMult;
        if (mio) {
            grantMioXp(mio, days * 0.6, days * 1.0, summary.events);
        }
        const total = Math.max(1, toNumber(r.totalDays, 120));
        if (r.progressDays >= total) {
            state.research.completed.unshift({
                id: r.id || uid('tech'),
                name: r.name,
                category: r.category || '综合',
                completedDate: newDate,
                effect: r.desc || '',
            });
            summary.completedResearch.push(r.name);
            summary.events.push(`科研完成：【${r.name}】`);
            addHistoryLog(state, `科研项目【${r.name}】研发完成。`, 'tech');
        } else {
            remainingRes.push(r);
        }
    }
    state.research.active = remainingRes;

    // 3.5 Tech Tree active nodes progression
    for (const node of (state.techTree?.nodes || [])) {
        if (node.status !== 'active') continue;
        const mio = (state.mios || []).find((m) => m.id === node.mioId);
        const mioMod = getMioModifier(mio);
        const speedMult = 1 + (globalResBonus + mioMod.researchPct) / 100;
        node.progressDays = toNumber(node.progressDays, 0) + days * speedMult;
        if (mio) {
            grantMioXp(mio, days * 0.6, days * 1.0, summary.events);
        }
        if (node.progressDays >= Math.max(1, toNumber(node.days, 80))) {
            completeTechNode(state, node, summary);
        }
    }

    // 4. Espionage agency upgrade (60 days, max Lv.5, +1 spy per level) & operations
    const up = state.espionage?.upgradeProgress;
    if (up?.active) {
        const effFactor = clamp(toNumber(up.civFactories, 0) / 10, 0.2, 5);
        up.progressDays = toNumber(up.progressDays, 0) + days * effFactor;
        if (up.progressDays >= Math.max(1, toNumber(up.totalDays, 60))) {
            const newLv = clamp(Math.max(toNumber(state.espionage.agencyLevel, 1), toNumber(up.targetLevel, 2)), 1, 5);
            state.espionage.agencyLevel = newLv;
            state.espionage.availableSpies = toNumber(state.espionage.availableSpies, 1) + 1;
            const tier = getAgencyTier(newLv);
            up.active = false;
            up.progressDays = 0;
            up.civFactories = 0;
            summary.events.push(`情报机构升级至 Lv.${newLv}「${tier.title}」（可用间谍 +1，基础成功率 ${tier.baseSuccessPct}%）`);
            addHistoryLog(state, `情报机构升级至 Lv.${newLv}「${tier.title}」（可用间谍 +1，解锁更高阶暗战任务）。`, 'espionage');
        }
    }
    for (const op of (state.espionage?.operations || [])) {
        if (op.status === 'active') {
            op.progressDays = toNumber(op.progressDays, 0) + days;
            if (op.totalDays > 0 && op.progressDays >= op.totalDays) {
                op.progressDays = op.totalDays;
                op.status = 'completed';
                summary.events.push(`间谍行动完成：【${op.target}】`);
                addHistoryLog(state, `间谍行动【${op.target} - ${op.type}】阶段性完成。`, 'espionage');
            }
        }
    }

    // 5. Civilian projects & megaprojects
    for (const p of (state.industry?.civilianProjects || [])) {
        if (p.status !== 'active') continue;
        p.progressDays = toNumber(p.progressDays, 0) + days;
        const total = Math.max(1, toNumber(p.totalDays, 180));
        if (p.progressDays >= total) {
            p.progressDays = total;
            p.status = 'completed';
            if (p.rewardCivDelta) {
                state.economy.civilianFactories = Math.max(0, toNumber(state.economy.civilianFactories, 0) + toNumber(p.rewardCivDelta, 0));
            }
            if (p.rewardMilDelta) {
                state.economy.militaryFactories = Math.max(0, toNumber(state.economy.militaryFactories, 0) + toNumber(p.rewardMilDelta, 0));
            }
            if (p.rewardStabilityDelta) {
                state.overview.stability = clamp(toNumber(state.overview.stability, 50) + toNumber(p.rewardStabilityDelta, 0), 0, 100);
            }
            if (p.buff) {
                if (!Array.isArray(state.industry.completedBuffs)) state.industry.completedBuffs = [];
                state.industry.completedBuffs.push(`${p.name}：${p.buff}`);
            }
            summary.completedProjects.push(p.name);
            summary.events.push(`工程竣工：【${p.name}】`);
            addHistoryLog(state, `${p.type === 'megaproject' ? '国家级超级工程' : '民用工程'}【${p.name}】竣工！`, 'industry');
        }
    }

    // 5.5 Special Projects: experimental facilities, breakthrough points & 3-phase projects
    const sp = state.specialProjects;
    if (sp) {
        let bpGain = 0;
        for (const fac of (sp.facilities || [])) {
            if (fac.status === 'building') {
                fac.progressDays = toNumber(fac.progressDays, 0) + days;
                if (fac.progressDays >= Math.max(1, toNumber(fac.totalDays, 120))) {
                    fac.progressDays = fac.totalDays;
                    fac.status = 'active';
                    summary.events.push(`实验设施建成：【${fac.name}】`);
                    addHistoryLog(state, `特殊计划实验设施【${fac.name}】建成投用！`, 'special');
                }
            } else if (fac.status === 'active') {
                const sci = (sp.scientists || []).find((x) => x.id === fac.scientistId);
                const sciBonus = sci ? (1 + toNumber(sci.speedBonusPct, 0) / 100) : 1;
                bpGain += days * Math.max(0.1, toNumber(fac.dailyBreakthrough, 0.35)) * sciBonus;
            }
        }
        if (bpGain > 0) {
            sp.breakthroughPoints = Number((toNumber(sp.breakthroughPoints, 0) + bpGain).toFixed(1));
        }
        for (const proj of (sp.projects || [])) {
            if (proj.status !== 'active') continue;
            const fac = (sp.facilities || []).find((f) => f.type === proj.facilityType && f.status === 'active');
            const sci = fac ? (sp.scientists || []).find((x) => x.id === fac.scientistId) : null;
            const mult = sci ? Math.max(0.3, 1 + toNumber(sci.speedBonusPct, 0) / 100) : 1;
            const prevPct = toNumber(proj.progressDays, 0) / Math.max(1, toNumber(proj.totalDays, 180));
            proj.progressDays = toNumber(proj.progressDays, 0) + days * mult;
            const nextPct = proj.progressDays / Math.max(1, toNumber(proj.totalDays, 180));
            if (prevPct < 0.5 && nextPct >= 0.5 && proj.phase === 'theory') {
                proj.phase = 'prototype';
                summary.events.push(`特殊计划进入原型试制：【${proj.name}】`);
                addHistoryLog(state, `特殊计划【${proj.name}】进入【原型试制】阶段！风险等级：${proj.riskLevel || '中'}（可由 AI 推演试车/泄密/事故等随机事件）`, 'special');
                summary.alerts.push({
                    type: 'warning',
                    code: 'special_prototype',
                    title: `特殊计划原型试制：${proj.name}`,
                    message: `已进入高风险原型验证阶段（风险：${proj.riskLevel || '中'}），后续剧情可由 AI 推演试验结果或意外事件。`,
                });
            }
            if (nextPct >= 1) {
                proj.progressDays = proj.totalDays;
                proj.phase = 'completed';
                proj.status = 'completed';
                summary.events.push(`特殊计划定型：【${proj.name}】`);
                addHistoryLog(state, `特殊计划【${proj.name}】定型列装！效果：${proj.effect || '重大技术突破'}`, 'special');
            }
        }
    }

    // 5.6 Active decisions progress (apply linked effects & remove only when progress bar finishes!) & cooldowns
    const remainingDecisions = [];
    for (const dec of (state.decisions || [])) {
        if (dec.status === 'active') {
            const total = Math.max(1, toNumber(dec.durationDays, 30));
            dec.progressDays = toNumber(dec.progressDays, 0) + days;
            if (dec.progressDays >= total) {
                const { changed, alerts } = applyDecisionEffects(state, dec);
                const detail = changed.length ? `（${changed.join('，')}）` : (dec.effectText ? `（${dec.effectText}）` : '');
                summary.events.push(`决议完成：【${dec.title}】${detail}`);
                summary.alerts.push(...alerts);
                addHistoryLog(state, `国家决议【${dec.title}】执行完成${detail}${dec.effects?.addLog ? '：' + dec.effects.addLog : ''}`, 'decision');
                // Do not push back -> decision disappears after progress bar completes
                continue;
            }
        } else if (toNumber(dec.remainingCooldown, 0) > 0) {
            dec.remainingCooldown = Math.max(0, Math.round(toNumber(dec.remainingCooldown, 0) - days));
        }
        remainingDecisions.push(dec);
    }
    state.decisions = remainingDecisions;

    // 6. Military production lines & MIO XP
    for (const line of (state.industry?.militaryLines || [])) {
        if (line.status !== 'active' || toNumber(line.milFactories, 0) <= 0) continue;
        const bp = (state.designer?.blueprints || []).find((b) => b.id === line.blueprintId);
        const mio = (state.mios || []).find((m) => m.id === line.mioId);
        const mioMod = getMioModifier(mio);
        const basePerFactoryDay = bp ? Math.max(0.01, toNumber(bp.stats?.productionSpeed, 10) / 30) : 0.25;
        const factoryMult = toNumber(line.milFactories, 0) * (1 + mioMod.outputPct / 100);
        const gained = factoryMult * basePerFactoryDay * days;
        line.unitProgress = toNumber(line.unitProgress, 0) + gained;
        const producedNow = Math.floor(line.unitProgress);
        if (producedNow > 0) {
            line.unitProgress -= producedNow;
            line.totalProduced = toNumber(line.totalProduced, 0) + producedNow;
            // Feed finished equipment directly into the warfare stockpile
            const cat = line.category || bp?.category || '';
            if (cat && state.warfare?.stockpile && cat in state.warfare.stockpile) {
                state.warfare.stockpile[cat] = toNumber(state.warfare.stockpile[cat], 0) + producedNow;
            }
            summary.producedItems.push(`${line.blueprintName || bp?.name || '装备'} ×${producedNow}`);
        }
        if (mio) {
            grantMioXp(mio, days * Math.max(0.5, toNumber(line.milFactories, 0) * 0.08), days * Math.max(1, toNumber(line.milFactories, 0) * 0.15), summary.events);
        }
    }

    // 6.5 Owned organizations: private control growth & daily cash income
    const acq = state.acquisitions;
    if (acq && Array.isArray(acq.owned)) {
        let cashGain = 0;
        for (const org of acq.owned) {
            if (org.ownership === 'private' && toNumber(org.controlPct, 35) < 100) {
                const prevCtrl = toNumber(org.controlPct, 35);
                const nextCtrl = clamp(prevCtrl + days * Math.max(0.1, toNumber(org.dailyControlGain, 0.6)), 0, 100);
                org.controlPct = Number(nextCtrl.toFixed(1));
                if (prevCtrl < 100 && nextCtrl >= 100) {
                    summary.events.push(`组织彻底掌控：【${org.name}】（控制力 100%）`);
                    addHistoryLog(state, `私人收购组织【${org.name}】的控制力达到 100%，负责人已彻底效忠！`, 'decision');
                }
            }
            const effFactor = org.ownership === 'state' ? 1 : (clamp(toNumber(org.controlPct, 35), 0, 100) / 100);
            const monthly = org.monthlyCashIncome !== undefined
                ? toNumber(org.monthlyCashIncome, 0)
                : toNumber(org.dailyCashIncome, 0) * 30;
            const inc = monthly * effFactor * (days / 30);
            if (inc > 0) cashGain += inc;
        }
        if (cashGain > 0) {
            acq.cash = Number((toNumber(acq.cash, 0) + cashGain).toFixed(2));
            summary.events.push(`组织现金分红 +${cashGain.toFixed(1)} ${acq.currencyName || '亿日元'}`);
        }
    }

    // 7. Space missions
    for (const m of (state.space?.missions || [])) {
        if (m.status !== 'active') continue;
        m.progressDays = toNumber(m.progressDays, 0) + days;
        if (m.progressDays >= Math.max(1, toNumber(m.totalDays, 90))) {
            m.progressDays = m.totalDays;
            m.status = 'completed';
            summary.completedMissions.push(m.name);
            if (m.rewardType === 'research_bonus') {
                const bonus = toNumber(m.rewardValue, 5);
                state.space.researchBonusPct = toNumber(state.space.researchBonusPct, 0) + bonus;
                summary.events.push(`太空任务完成：【${m.name}】（科研速度 +${bonus}%）`);
            } else if (m.rewardType === 'outpost') {
                state.space.outposts.push({
                    id: uid('outpost'),
                    name: `${m.target} 前哨站`,
                    body: m.target,
                    establishedDate: newDate,
                    effect: m.rewardNote || '提供地外科研与资源监测加成',
                });
                state.space.researchBonusPct = toNumber(state.space.researchBonusPct, 0) + 5;
                summary.events.push(`太空前哨站建成：【${m.target} 前哨站】（科研速度 +5%）`);
            } else {
                summary.events.push(`太空任务完成：【${m.name}】`);
            }
            addHistoryLog(state, `太空发射任务【${m.name}】成功完成。`, 'space');
        }
    }

    // 7.5 Warfare units daily training & morale recovery for units on 'train' or 'garrison' orders
    if (Array.isArray(state.warfare?.units) && days > 0) {
        for (const u of state.warfare.units) {
            if (u.faction !== 'self') continue;
            if (u.order === 'train') {
                u.trainingPct = clamp(toNumber(u.trainingPct, 60) + days * 0.45, 0, 100);
                u.morale = clamp(toNumber(u.morale, 70) + days * 0.6, 0, 100);
                u.strengthPct = clamp(toNumber(u.strengthPct, 100) + days * 0.35, 10, 100);
                syncUnitTrainingLabel(u);
            } else if (u.order === 'garrison' || u.order === 'defend') {
                const cap = (TRAINING_COMBAT_MODS[u.training] || TRAINING_COMBAT_MODS['基础训练']).moraleCap;
                if (toNumber(u.morale, 70) < cap) {
                    u.morale = clamp(toNumber(u.morale, 70) + days * 0.25, 0, cap);
                }
            }
        }
    }

    return summary;
}

export function syncUnitTrainingLabel(unit) {
    const pct = clamp(toNumber(unit?.trainingPct, 50), 0, 100);
    if (pct >= 94) unit.training = '百战老兵';
    else if (pct >= 80) unit.training = '精锐之师';
    else if (pct >= 60) unit.training = '训练有素';
    else if (pct >= 35) unit.training = '基础训练';
    else unit.training = '乌合之众';
    return unit.training;
}

export function getEquipmentEraBaselineStats(equipmentLevel = '', unitType = 'army') {
    const lvl = String(equipmentLevel || '');
    let tierMult = 1.0;
    if (/古代|冷兵器/.test(lvl)) tierMult = 0.28;
    else if (/前现代|火器/.test(lvl)) tierMult = 0.42;
    else if (/一战/.test(lvl)) tierMult = 0.56;
    else if (/二战/.test(lvl)) tierMult = 0.72;
    else if (/冷战/.test(lvl)) tierMult = 0.88;
    else if (/信息化/.test(lvl)) tierMult = 1.08;
    else if (/无人化/.test(lvl)) tierMult = 1.28;
    else if (/太空|科幻/.test(lvl)) tierMult = 1.55;

    const base = {
        army: { attack: 28, defense: 26, armor: 32, piercing: 30 },
        navy: { attack: 62, defense: 58, armor: 52, piercing: 60 },
        air: { attack: 55, defense: 36, armor: 16, piercing: 48 },
        space: { attack: 72, defense: 50, armor: 42, piercing: 75 },
    }[unitType] || { attack: 25, defense: 22, armor: 20, piercing: 20 };

    return {
        attack: Math.round(base.attack * tierMult),
        defense: Math.round(base.defense * tierMult),
        armor: Math.round(base.armor * tierMult),
        piercing: Math.round(base.piercing * tierMult),
    };
}

/**
 * Deterministic HOI4-style unit combat calculator:
 * - Base stats derive from linked Page 8 Equipment Blueprints (or unit baseStats / era baseline)
 * - Equipment fill penalty: missing weapons severely reduce combat effectiveness
 * - Training level penalty: low training lowers morale cap & combat power
 * - Morale penalty: low morale degrades combat power
 * - Satellite intel synergy bonus applies to self units
 */
export function computeUnitCombatStats(unit, state) {
    const blueprints = state?.designer?.blueprints || [];
    const foreignEquip = state?.warfare?.foreignEquipment || [];
    const slots = Array.isArray(unit?.equipmentSlots) ? unit.equipmentSlots : [];

    // 1. Base stats from linked blueprints or foreignEquipment (average weighted) or fallback baseStats
    let rawAtk = 0;
    let rawDef = 0;
    let rawArm = 0;
    let rawPrc = 0;
    let bpWeight = 0;
    let totalReq = 0;
    let totalEq = 0;

    for (const sl of slots) {
        const req = Math.max(0, Math.round(toNumber(sl.required, 0)));
        const eq = Math.max(0, Math.min(req, Math.round(toNumber(sl.equipped, 0))));
        totalReq += req;
        totalEq += eq;
        const bp = sl.blueprintId ? blueprints.find((b) => b.id === sl.blueprintId) : null;
        const feq = (!bp && sl.foreignEquipId) ? foreignEquip.find((f) => f.id === sl.foreignEquipId) : null;
        const eqSource = bp || feq;
        if (eqSource?.stats) {
            const w = Math.max(1, req > 0 ? 1 : 1);
            rawAtk += toNumber(eqSource.stats.attack, 0) * w;
            rawDef += toNumber(eqSource.stats.defense, 0) * w;
            rawArm += toNumber(eqSource.stats.armor, 0) * w;
            rawPrc += toNumber(eqSource.stats.piercing, 0) * w;
            bpWeight += w;
        }
    }

    const baseFallback = unit?.baseStats && (unit.baseStats.attack || unit.baseStats.defense)
        ? unit.baseStats
        : getEquipmentEraBaselineStats(unit?.equipmentLevel || '', unit?.type || 'army');

    const baseAttack = bpWeight > 0 ? rawAtk / bpWeight : toNumber(baseFallback.attack, 20);
    const baseDefense = bpWeight > 0 ? rawDef / bpWeight : toNumber(baseFallback.defense, 18);
    const baseArmor = bpWeight > 0 ? rawArm / bpWeight : toNumber(baseFallback.armor, 15);
    const basePiercing = bpWeight > 0 ? rawPrc / bpWeight : toNumber(baseFallback.piercing, 15);

    // 2. Equipment fulfillment ratio & penalty (0% -> -75%, 100% -> 0%)
    const equipFillPct = totalReq > 0 ? clamp(Math.round((totalEq / totalReq) * 100), 0, 100) : 100;
    const equipMult = totalReq > 0 ? clamp(0.25 + (totalEq / totalReq) * 0.75, 0.25, 1.0) : 1.0;
    const equipPenaltyPct = Math.round((equipMult - 1) * 100); // negative or 0

    // 3. Training modifier & morale penalty
    const trMeta = TRAINING_COMBAT_MODS[unit?.training] || TRAINING_COMBAT_MODS['基础训练'];
    const trainingPct = clamp(toNumber(unit?.trainingPct, trMeta.pct), 0, 100);
    const trainingMult = clamp(1 + (trainingPct - 70) * 0.0085, 0.65, 1.30);
    const trainingModPct = Math.round((trainingMult - 1) * 100);

    const morale = clamp(toNumber(unit?.morale, trMeta.moraleCap), 0, 100);
    const moraleMult = morale >= 70
        ? clamp(1 + (morale - 70) * 0.0033, 1.0, 1.10)
        : clamp(0.55 + (morale / 70) * 0.45, 0.55, 1.0);
    const moraleModPct = Math.round((moraleMult - 1) * 100);

    // 4. Unit strength factor
    const strengthPct = clamp(toNumber(unit?.strengthPct, 100), 1, 100);
    const strengthMult = clamp(0.3 + (strengthPct / 100) * 0.7, 0.3, 1.0);

    // 5. Satellite intel synergy bonus (for self units; also allies when shareIntelWithAllies is enabled!)
    let satBonusPct = 0;
    if (state?.space?.unlocked || state?.space?.forceUnlocked) {
        const satTier = getSatelliteIntelTier(state.space.satellitesInOrbit || 0, Boolean(state.space.shareIntelWithAllies));
        if (unit?.faction === 'self' || (unit?.faction === 'ally' && state.space.shareIntelWithAllies)) {
            satBonusPct = satTier.militaryBonusPct;
        }
    }
    const satMult = 1 + satBonusPct / 100;

    const totalMult = equipMult * trainingMult * moraleMult * strengthMult * satMult;
    const attack = Math.round(baseAttack * totalMult);
    const defense = Math.round(baseDefense * totalMult);
    const armor = Math.round(baseArmor * equipMult);
    const piercing = Math.round(basePiercing * equipMult);
    const combatPower = Math.round((attack * 0.45 + defense * 0.35 + armor * 0.1 + piercing * 0.1) * 10);

    const warnings = [];
    if (equipFillPct < 90) warnings.push(`缺装 ${100 - equipFillPct}%（战力 ${equipPenaltyPct}%）`);
    if (trainingPct < 60) warnings.push(`训练不足（战力 ${trainingModPct}%）`);
    if (morale < 60) warnings.push(`士气低落（战力 ${moraleModPct}%）`);
    if (strengthPct < 70) warnings.push(`建制受损（满编 ${Math.round(strengthPct)}%）`);

    return {
        attack,
        defense,
        armor,
        piercing,
        combatPower,
        equipFillPct,
        equipPenaltyPct,
        totalReq,
        totalEq,
        trainingPct: Math.round(trainingPct),
        trainingModPct,
        morale: Math.round(morale),
        moraleModPct,
        moraleCap: trMeta.moraleCap,
        strengthPct: Math.round(strengthPct),
        satBonusPct,
        totalMultPct: Math.round(totalMult * 100),
        warnings,
    };
}

/**
 * Generates baseline self units from Page 3 military branches and Page 8 blueprints:
 * 4 Army Groups, 4 Fleets, 4 Air Wings (+1 Space Squadron if non-'无').
 */
export function buildDefaultSelfUnitsFromDomestic(state) {
    const country = state.overview?.countryName || state.settings?.countryName || '本国';
    const branches = state.military?.branches || [];
    const bps = state.designer?.blueprints || [];
    const findBp = (cat, keywords = [], fallbackAny = true) => {
        if (keywords.length) {
            const re = new RegExp(keywords.join('|'), 'i');
            const byKw = bps.find((b) => (!cat || b.category === cat) && re.test(`${b.name || ''} ${b.notes || ''}`));
            if (byKw) return byKw;
            const anyKw = bps.find((b) => re.test(`${b.name || ''} ${b.notes || ''}`));
            if (anyKw) return anyKw;
        }
        if (fallbackAny && cat) {
            return bps.find((b) => b.category === cat) || null;
        }
        return null;
    };
    const findBranch = (type) => branches.find((b) => b.type === type) || branches[0] || {};

    const armyBr = findBranch('army');
    const navyBr = findBranch('navy');
    const airBr = findBranch('air');
    const spaceBr = branches.find((b) => b.type === 'space');

    const infBp = findBp('infantry', ['步枪', '枪', '单兵', '轻武器']);
    const artyBp = findBp('infantry', ['炮', '火箭', '榴弹', '迫击', '导弹']) || infBp;
    const tankBp = findBp('tank', ['坦克', '主战', 'MBT']);
    const ifvBp = findBp('tank', ['步战', '装甲', 'IFV', 'APC', '运兵']) || tankBp;
    const aaBp = findBp('tank', ['防空', 'SAM', '高炮', '拦截']) || findBp('aircraft', ['防空', '拦截'], false) || tankBp;
    const droneBp = findBp('aircraft', ['无人', '侦察', 'UAV', '电子战', '预警']) || findBp('aircraft');
    const navyCapBp = findBp('navy', ['航母', '两栖', '战列', '主力']);
    const navyEscBp = findBp('navy', ['驱逐', '护卫', '巡洋']) || navyCapBp;
    const navySubBp = findBp('navy', ['潜艇', '核潜', '潜']) || navyEscBp;
    const airFtrBp = findBp('aircraft', ['战斗', '制空', '歼', 'F-']);
    const airStkBp = findBp('aircraft', ['轰炸', '攻击', '强击', '打击']) || airFtrBp;
    const airSupBp = findBp('aircraft', ['预警', '加油', '运输', '侦察', '无人', '电子战']) || airFtrBp;

    const mkSlot = (category, slotKey, label, bp, required, eqRatio = 0.92) => ({
        category,
        slotKey,
        label,
        equipmentName: bp?.name || '',
        blueprintId: bp?.id || '',
        foreignEquipId: '',
        required,
        equipped: Math.round(required * eqRatio),
    });

    const makeUnit = (opts) => {
        const trMeta = TRAINING_COMBAT_MODS[opts.training] || TRAINING_COMBAT_MODS['基础训练'];
        return {
            id: uid('unit'),
            name: opts.name,
            code: opts.code,
            country,
            faction: 'self',
            type: opts.type,
            personnel: opts.personnel || '',
            training: opts.training || '基础训练',
            trainingPct: trMeta.pct,
            morale: trMeta.moraleCap,
            strengthPct: 100,
            equipmentLevel: opts.equipmentLevel || '',
            order: opts.order || 'garrison',
            targetUnitId: '',
            targetX: null,
            targetY: null,
            targetDesc: '',
            x: opts.x,
            y: opts.y,
            notes: opts.notes || '',
            equipmentSlots: opts.equipmentSlots,
            baseStats: getEquipmentEraBaselineStats(opts.equipmentLevel || '', opts.type),
        };
    };

    const units = [];
    const directions = ['北方', '东方', '南方', '西方'];
    for (let i = 0; i < 4; i++) {
        units.push(makeUnit({
            name: `${directions[i]}第${i + 1}集团军群`,
            code: `AG-${i + 1}`,
            type: 'army',
            training: armyBr.training || '训练有素',
            equipmentLevel: armyBr.equipmentLevel || '',
            personnel: armyBr.personnel ? `约 1/4（${armyBr.personnel}）` : '10万人',
            order: 'garrison',
            x: 240 + (i % 2) * 140,
            y: 190 + Math.floor(i / 2) * 160,
            equipmentSlots: [
                mkSlot('infantry', 'small_arms', '步兵轻武器', infBp, 1200, 0.94),
                mkSlot('tank', 'mbt', '主战坦克', tankBp, 160, 0.88),
                mkSlot('tank', 'ifv', '步战车 / 装甲车', ifvBp, 260, 0.86),
                mkSlot('infantry', 'artillery', '火炮与火箭炮', artyBp, 180, 0.9),
                mkSlot('tank', 'aa', '野战防空系统', aaBp, 60, 0.85),
                mkSlot('aircraft', 'drone', '无人机 / 侦察支援', droneBp, 48, 0.82),
            ],
        }));
    }
    const fleetNames = ['第1远洋主力舰队', '第2北海/北洋舰队', '第3近海防御舰队', '第4潜艇巡弋编队'];
    for (let i = 0; i < 4; i++) {
        units.push(makeUnit({
            name: fleetNames[i],
            code: `FL-${i + 1}`,
            type: 'navy',
            training: navyBr.training || '训练有素',
            equipmentLevel: navyBr.equipmentLevel || '',
            personnel: navyBr.personnel ? `约 1/4（${navyBr.personnel}）` : '主力舰艇编队',
            order: i === 0 ? 'blockade' : 'garrison',
            x: 470 + (i % 2) * 90,
            y: 150 + Math.floor(i / 2) * 180,
            equipmentSlots: [
                mkSlot('navy', 'capital', '主力舰 / 航母两栖', navyCapBp, 3, 1.0),
                mkSlot('navy', 'escort', '驱逐舰 / 护卫舰', navyEscBp, 10, 0.9),
                mkSlot('navy', 'sub', '潜艇 / 反潜编队', navySubBp, 5, 0.8),
                mkSlot('aircraft', 'naval_air', '舰载机 / 海航支援', airFtrBp, 28, 0.86),
            ],
        }));
    }
    const airNames = ['第1制空战斗机大队', '第2远程打击航空大队', '第3战术支援航空大队', '第4预警侦察航空大队'];
    for (let i = 0; i < 4; i++) {
        units.push(makeUnit({
            name: airNames[i],
            code: `AW-${i + 1}`,
            type: 'air',
            training: airBr.training || '训练有素',
            equipmentLevel: airBr.equipmentLevel || '',
            personnel: airBr.personnel ? `约 1/4（${airBr.personnel}）` : '战机中队',
            order: i === 0 ? 'air_sup' : 'garrison',
            x: 310 + (i % 2) * 150,
            y: 120 + Math.floor(i / 2) * 280,
            equipmentSlots: [
                mkSlot('aircraft', 'fighter', '制空 / 多用途战机', airFtrBp, 54, 0.92),
                mkSlot('aircraft', 'strike', '对地 / 对海打击机', airStkBp, 28, 0.86),
                mkSlot('aircraft', 'awacs', '预警 / 电子战 / 无人机', airSupBp, 14, 0.85),
            ],
        }));
    }
    if (spaceBr && spaceBr.composition && spaceBr.composition.trim() !== '无' && spaceBr.equipmentLevel !== '无') {
        units.push(makeUnit({
            name: '天基联合支援编队',
            code: 'SP-1',
            type: 'space',
            training: spaceBr.training || '精锐之师',
            equipmentLevel: spaceBr.equipmentLevel || '',
            personnel: spaceBr.personnel || '天基态势组',
            order: 'support',
            x: 380,
            y: 70,
            equipmentSlots: [
                mkSlot('aircraft', 'sat_recon', '天基侦察与通信载荷', airSupBp, 18, 1.0),
                mkSlot('aircraft', 'orbital_ops', '轨道反导 / 支援飞行器', droneBp, 8, 0.9),
            ],
        }));
    }
    return units;
}

export function resupplySelfUnitsFromStockpile(state) {
    if (!state.warfare?.stockpile || !Array.isArray(state.warfare?.units)) return { suppliedCount: 0, details: [] };
    let suppliedCount = 0;
    const detailMap = {};
    for (const u of state.warfare.units) {
        if (u.faction !== 'self') continue;
        for (const sl of (u.equipmentSlots || [])) {
            const cat = sl.category;
            if (!cat || !(cat in state.warfare.stockpile)) continue;
            const need = Math.max(0, Math.round(toNumber(sl.required, 0)) - Math.round(toNumber(sl.equipped, 0)));
            const avail = Math.max(0, Math.round(toNumber(state.warfare.stockpile[cat], 0)));
            const move = Math.min(need, avail);
            if (move > 0) {
                sl.equipped = Math.round(toNumber(sl.equipped, 0)) + move;
                state.warfare.stockpile[cat] = avail - move;
                suppliedCount += move;
                detailMap[cat] = (detailMap[cat] || 0) + move;
            }
        }
    }
    const labels = { infantry: '步兵武器', tank: '坦克装甲', navy: '海军舰艇', aircraft: '航空飞机' };
    const details = Object.entries(detailMap).map(([k, v]) => `${labels[k] || k} +${v}`);
    return { suppliedCount, details };
}
