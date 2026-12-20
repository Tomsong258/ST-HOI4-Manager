/**
 * ST-HOI4-Manager - State schema, per-chat persistence, and global settings
 */

import {
    CABINET_ROLES,
    DEFAULT_DECISIONS,
    DEFAULT_GLOBAL_SETTINGS,
    EXTENSION_ID,
    GLOBAL_SETTINGS_KEY,
    MAX_SNAPSHOTS,
    STORAGE_PREFIX,
} from './constants.js';
import { createDefaultTechTree } from './tech-tree-data.js';
import { deepClone, uid } from './utils/dom.js';

export function getSTContext() {
    try {
        if (typeof SillyTavern !== 'undefined' && typeof SillyTavern.getContext === 'function') {
            return SillyTavern.getContext();
        }
    } catch {
        // Fallback when running outside SillyTavern (e.g., local test)
    }
    return null;
}

export function createEmptyCabinet() {
    return CABINET_ROLES.map((role) => ({
        roleKey: role.key,
        roleTitle: role.title,
        name: '',
        positiveTrait: '',
        negativeTrait: '',
        notes: '',
    }));
}

export function createDefaultState() {
    return {
        version: 1,
        initialized: false,
        settings: {
            enabled: true, // 系统开关：是否写入/更新当前聊天世界书
            allConstant: true, // 世界书 7 个条目是否全部常驻（默认开，防止主模型遗漏状态）
            includeCharLorebook: false, // 是否读取当前角色卡/聊天世界书非 [HOI4] 条目并发送给 AI（异世界/架空剧本推荐开启）
            charLorebookMaxChars: 8000, // 注入角色卡世界书的最大字符数上限
            countryName: '',
            scenarioDate: '2026-01-01',
            extraPrompt: '',
            contextMessages: 10,
            autoUpdateInterval: 5, // 0 表示关闭自动更新
            defconLevel: 5, // 5 ~ 1
            autoDefconByTension: true, // 是否随全球紧张度自动切换 DEFCON 档位
            turnsSinceUpdate: 0,
            lastUpdatedAt: null,
        },
        overview: {
            countryName: '',
            date: '2026-01-01',
            leader: '',
            government: '',
            rulingParty: '',
            ideology: '',
            stability: 60, // 0-100
            warSupport: 40, // 0-100
            politicalPower: 50,
            dailyPP: 1.5, // 基础每日获取政治点数（受稳定度修正：50%=1.0x，100%=1.5x，0%=0.5x）
            nationalSpirits: [], // [{ id, name, effect, type: 'pos'|'neg'|'mixed' }]
        },
        laws: {
            conscription: 'volunteer',
            economyMob: 'civilian',
            trade: 'export',
        },
        economy: {
            gdp: '',
            gdpNote: '',
            civilianFactories: 0,
            militaryFactories: 0,
            industrialLevel: '3档 · 工业化国家',
            economyState: '4档 · 稳健增长',
            growthRate: '',
            debtRatio: '',
            notes: '',
        },
        military: {
            branches: [
                { id: uid('br'), type: 'army', name: '陆军集团军群', composition: '', personnel: '', training: '基础训练', equipmentLevel: '冷战时代部队（如越/巴/朝）', notes: '' },
                { id: uid('br'), type: 'navy', name: '海军舰队', composition: '', personnel: '', training: '基础训练', equipmentLevel: '冷战时代部队（如越/巴/朝）', notes: '' },
                { id: uid('br'), type: 'air', name: '空军编队', composition: '', personnel: '', training: '基础训练', equipmentLevel: '冷战时代部队（如越/巴/朝）', notes: '' },
                { id: uid('br'), type: 'space', name: '太空军', composition: '无', personnel: '无', training: '基础训练', equipmentLevel: '无', notes: '' },
            ],
            advancedWeapons: [], // [{ id, name, desc }]
            nukes: {
                status: '无核国家（0）', // '已部署' | '待部署' | '无核国家（0）'
                warheads: 0,
                sanctioned: false,
                sanctionNote: '',
            },
        },
        research: {
            totalSlots: 4,
            speedBonusPct: 0,
            active: [], // [{ id, name, category, totalDays, progressDays, mioId, desc }]
            completed: [], // [{ id, name, category, completedDate, effect }]
        },
        espionage: {
            agencyName: '',
            agencyLevel: 1, // 1-5
            availableSpies: 1,
            focus: '反间谍与情报搜集',
            enemyActions: '',
            upgradeProgress: {
                active: false,
                civFactories: 0,
                totalDays: 60,
                progressDays: 0,
                targetLevel: 2,
            },
            operations: [], // [{ id, target, type: 'steal_tech'|'recon'|'ideology'|'protect_vip'|'sabotage', spyCount, status, progressDays, totalDays, note }]
            foreignAgencies: [], // [{ id, country, relation, agencyName, level: 1-5, note }]
        },
        diplomacy: {
            worldTension: 25, // 0 - 100
            overlords: [], // [{ id, name, controlLevel, note }]
            allies: [], // [{ id, name, note }]
            rivals: [],
            atWar: [],
            organizations: [], // [{ id, name, role, status, note }]
            sanctions: [], // [{ id, target, direction: 'imposed'|'received', content, note }]
            treaties: [], // [{ id, name, partners, type, note }]
        },
        issues: [], // [{ id, title, desc, severity: 'low'|'medium'|'high' }]
        cabinet: createEmptyCabinet(),
        cabinetPool: [],
        // [{ id, roleKey, roleTitle, name, party, specialTrait, positiveTrait, negativeTrait, notes }]
        mios: [],
        // mio item: { id, name, specialty, level, xp, xpToNext, funds, boundTo, talents: [{ id, name, branch, effect, unlocked, costLevel }] }
        techTree: {
            branches: null, // Optional custom era branches [{ key, label, icon, color, designerCat }]
            nodes: createDefaultTechTree(),
            // [{ id, branch, tier, title, days, progressDays, status: 'locked'|'available'|'active'|'completed', prereqId, effect, unlocksPart, designerCat, researchBonusPct, spaceBonusPct, unlocksSpecial, mioId }]
        },
        focusTree: {
            activeTree: 'main', // 'main' | 'hidden'
            activeFocusId: null,
            socialRift: 0, // 0 - 100
            riftWarningShown60: false,
            civilWar: {
                status: 'none', // 'none' | 'active' | 'won' | 'lost'
                note: '',
            },
            hiddenTreeUnlocked: false,
            hiddenTreeReason: '',
            hiddenTreeName: '',
            nodes: [],
            // node: { id, tree: 'main'|'hidden', branch, title, desc, effect, days, progressDays, status: 'locked'|'available'|'active'|'completed'|'bypassed', prereqIds: [], exclusiveIds: [], isCritical: false, criticalEvent: { title, desc, ppCost, riftIncrease, resolved: false }, x, y }
            hiddenNodes: [],
            pendingEvent: null, // { nodeId, title, desc, ppCost, riftIncrease }
        },
        designer: {
            blueprints: [],
            // blueprint: { id, name, category: 'infantry'|'tank'|'navy'|'aircraft', modules: [{ slot, name, desc }], stats: { attack, defense, armor, piercing, icCost, productionSpeed }, notes }
        },
        warfare: {
            mapTitle: '当前战区态势图',
            mapWidth: 1000,
            mapHeight: 600,
            regions: [],
            // region: { id, name, owner: 'self'|'ally'|'overlord'|'rival'|'enemy'|'neutral', terrain: 'plains'|'forest'|'mountain'|'desert'|'urban'|'sea', points: 'x,y ...', labelX, labelY }
            markers: [],
            // marker: { id, name, type: 'capital'|'port'|'base'|'chokepoint', x, y }
            stockpile: {
                infantry: 0,
                tank: 0,
                navy: 0,
                aircraft: 0,
            },
            units: [],
            // unit: { id, name, code, country, faction: 'self'|'ally'|'overlord'|'rival'|'enemy', type: 'army'|'navy'|'air'|'space', personnel, training, trainingPct, morale, strengthPct, order, targetUnitId, targetX, targetY, targetDesc, x, y, notes, equipmentSlots: [{ category, slotKey, label, equipmentName, blueprintId, foreignEquipId, required, equipped }], baseStats: { attack, defense, armor, piercing } }
            foreignEquipment: [],
            // [{ id, country, faction, category: 'infantry'|'tank'|'navy'|'aircraft', role, name, era, stats: { attack, defense, armor, piercing }, notes }]
            battleLog: [],
            // [{ id, date, title, summary, outcome }]
        },
        industry: {
            civilianBuildingPresets: null, // Optional AI era-adapted regular civilian building presets
            megaprojectProposals: [], // AI-generated bespoke megaproject proposals
            civilianProjects: [],
            // { id, name, type: 'civilian'|'megaproject', civFactories, ppCost, totalDays, progressDays, status: 'active'|'completed', buff, notes }
            militaryLines: [],
            // { id, blueprintId, blueprintName, category, milFactories, mioId, dailyProgress, totalProduced, unitProgress, status: 'active'|'paused', notes }
            completedBuffs: [], // string[]
        },
        space: {
            agencyName: '',
            civFactories: 0, // 航天工程常驻占用民用工厂数（计入页面 9 民工占用）
            satellitesInOrbit: 0, // 在轨卫星总数（越多军队与间谍机关情报协同加成越高）
            shareIntelWithAllies: false, // 是否将天基情报实时共享给盟友海陆空军
            unlocked: false,
            forceUnlocked: false,
            lockReason: '',
            rockets: [], // [{ id, name, fuelType, payloadTons, gtoPayloadTons, reusability, costPerLaunch, reliability, status, desc }]
            probes: [], // [{ id, name, type, massTons, powerSource, instruments, desc }]
            facilities: [], // [{ id, name, type, location, capacity, status, effect }]
            missions: [], // [{ id, name, rocketId, probeId, target, phase, launchSite, crewCount, goal, totalDays, progressDays, status, rewardType, rewardValue, rewardNote }]
            milestones: [], // string[] keys from SPACE_MILESTONE_DEFS
            outposts: [], // [{ id, name, body, establishedDate, effect }]
            researchBonusPct: 0,
        },
        specialProjects: {
            breakthroughPoints: 10,
            facilities: [],
            // [{ id, name, type: 'nuclear'|'aero'|'land_sea'|'cyber_ai', status: 'planned'|'building'|'active', civFactories, totalDays, progressDays, scientistId, dailyBreakthrough }]
            scientists: [],
            // [{ id, name, field, positiveTrait, negativeTrait, speedBonusPct, riskBonusPct }]
            projects: [],
            // [{ id, name, facilityType, phase: 'theory'|'prototype'|'completed', breakthroughCost, totalDays, progressDays, riskLevel, status: 'available'|'active'|'completed', desc, effect, prototypeNote, deployedToArmaments: false }]
        },
        acquisitions: {
            currencyName: '亿日元',
            cash: 100, // 玩家个人掌握的现实资金
            cashPerPP: 1, // 1 单位现金 = 1 PP（可自定义，如 1 亿日元 ↔ 1 点 PP）
            anomalyEnabled: false, // 世界上是否存在异常或灵能现象（解锁异常收容和控制机构）
            owned: [],
            // { id, name, type, country, origin, ownership: 'state'|'private', controlPct, dailyControlGain, monthlyCashIncome, buff, leaderName, leaderTrustNote, notes }
            market: [],
            // { id, name, type, country, origin, ppCost, cashCost, monthlyCashIncome, buff, leaderName, desc }
        },
        decisions: deepClone(DEFAULT_DECISIONS),
        worldNews: [],
        // [{ id, date, headline, source, subhead, body, reactions, category, pinned }]
        unlocks: {
            mio: { unlocked: true, forceUnlocked: false, reason: '' },
            nukes: { unlocked: true, forceUnlocked: false, reason: '' },
            space: { unlocked: true, forceUnlocked: false, reason: '' },
        },
        customPrompts: {
            // Optional per-tab overrides: { [tabKey]: { systemPrompt: string, userPrompt: string } }
        },
        historyLog: [], // [{ id, date, text, type }]
        snapshots: [], // [{ id, label, savedAt, date, data }]
    };
}

export function normalizeState(raw) {
    const base = createDefaultState();
    if (!raw || typeof raw !== 'object') return base;
    const merged = deepMerge(base, raw);
    if (!Array.isArray(merged.cabinet) || merged.cabinet.length !== CABINET_ROLES.length) {
        const existing = Array.isArray(merged.cabinet) ? merged.cabinet : [];
        merged.cabinet = CABINET_ROLES.map((role) => {
            const match = existing.find(
                (c) => c.roleKey === role.key
                    || c.roleTitle === role.title
                    || (role.key === 'military' && c.roleTitle === '军事部长'),
            );
            return {
                roleKey: role.key,
                roleTitle: role.title,
                name: match?.name || '',
                positiveTrait: match?.positiveTrait || '',
                negativeTrait: match?.negativeTrait || '',
                specialTrait: match?.specialTrait || '',
                notes: match?.notes || '',
            };
        });
    } else {
        // Rename legacy '军事部长' -> '国防部长' in place
        const mil = merged.cabinet.find((c) => c.roleKey === 'military');
        if (mil && mil.roleTitle === '军事部长') mil.roleTitle = '国防部长';
    }
    if (!merged.focusTree.nodes) merged.focusTree.nodes = [];
    if (!merged.focusTree.hiddenNodes) merged.focusTree.hiddenNodes = [];
    if (!Array.isArray(merged.espionage.foreignAgencies)) merged.espionage.foreignAgencies = [];
    if (!merged.warfare || typeof merged.warfare !== 'object') merged.warfare = createDefaultState().warfare;
    if (!Array.isArray(merged.warfare.regions)) merged.warfare.regions = [];
    if (!Array.isArray(merged.warfare.markers)) merged.warfare.markers = [];
    if (!Array.isArray(merged.warfare.units)) merged.warfare.units = [];
    if (!Array.isArray(merged.warfare.foreignEquipment)) merged.warfare.foreignEquipment = [];
    if (!Array.isArray(merged.warfare.battleLog)) merged.warfare.battleLog = [];
    if (!merged.warfare.stockpile || typeof merged.warfare.stockpile !== 'object') {
        merged.warfare.stockpile = { infantry: 0, tank: 0, navy: 0, aircraft: 0 };
    }
    if (!Array.isArray(merged.snapshots)) merged.snapshots = [];
    if (!Array.isArray(merged.historyLog)) merged.historyLog = [];
    return merged;
}

function deepMerge(target, source) {
    if (Array.isArray(source)) return deepClone(source);
    if (source && typeof source === 'object') {
        const out = { ...target };
        for (const key of Object.keys(source)) {
            if (source[key] === undefined) continue;
            if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key]) && target?.[key] && typeof target[key] === 'object' && !Array.isArray(target[key])) {
                out[key] = deepMerge(target[key], source[key]);
            } else {
                out[key] = deepClone(source[key]);
            }
        }
        return out;
    }
    return source ?? target;
}

export function getActiveChatKey() {
    const ctx = getSTContext();
    if (ctx?.chatId) return String(ctx.chatId);
    if (ctx?.groupId) return `group_${ctx.groupId}`;
    return 'default_local_chat';
}

export function loadGlobalSettings() {
    const ctx = getSTContext();
    let stored = ctx?.extensionSettings?.[EXTENSION_ID];
    if (!stored) {
        try {
            const txt = localStorage.getItem(GLOBAL_SETTINGS_KEY);
            if (txt) stored = JSON.parse(txt);
        } catch {
            // ignore
        }
    }
    return deepMerge(deepClone(DEFAULT_GLOBAL_SETTINGS), stored || {});
}

export function saveGlobalSettings(settings) {
    const ctx = getSTContext();
    if (ctx?.extensionSettings) {
        ctx.extensionSettings[EXTENSION_ID] = deepClone(settings);
        if (typeof ctx.saveSettingsDebounced === 'function') {
            ctx.saveSettingsDebounced();
        }
    }
    try {
        localStorage.setItem(GLOBAL_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
        // ignore quota errors
    }
}

export function loadChatState() {
    const ctx = getSTContext();
    const meta = ctx?.chatMetadata || ctx?.chat_metadata;
    if (meta && meta[EXTENSION_ID]) {
        return normalizeState(meta[EXTENSION_ID]);
    }
    try {
        const txt = localStorage.getItem(STORAGE_PREFIX + getActiveChatKey());
        if (txt) return normalizeState(JSON.parse(txt));
    } catch {
        // ignore
    }
    return createDefaultState();
}

let saveTimer = null;
export function saveChatState(state, { immediate = false } = {}) {
    const key = STORAGE_PREFIX + getActiveChatKey();
    const persist = () => {
        const ctx = getSTContext();
        const meta = ctx?.chatMetadata || ctx?.chat_metadata;
        const copy = deepClone(state);
        // Keep snapshots bounded so chat metadata stays light
        if (Array.isArray(copy.snapshots) && copy.snapshots.length > MAX_SNAPSHOTS) {
            copy.snapshots = copy.snapshots.slice(-MAX_SNAPSHOTS);
        }
        if (meta) {
            meta[EXTENSION_ID] = copy;
            if (typeof ctx.saveMetadata === 'function') {
                Promise.resolve(ctx.saveMetadata()).catch(() => {});
            } else if (typeof ctx.saveChat === 'function') {
                Promise.resolve(ctx.saveChat()).catch(() => {});
            }
        }
        try {
            localStorage.setItem(key, JSON.stringify(copy));
        } catch {
            // ignore quota errors
        }
    };
    if (immediate) {
        clearTimeout(saveTimer);
        persist();
        return;
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 250);
}

export function createSnapshot(state, label = '手动快照') {
    const { snapshots: _ignore, ...dataWithoutSnapshots } = state;
    const snap = {
        id: uid('snap'),
        label,
        savedAt: new Date().toISOString(),
        date: state.overview?.date || state.settings?.scenarioDate || '',
        data: deepClone(dataWithoutSnapshots),
    };
    if (!Array.isArray(state.snapshots)) state.snapshots = [];
    state.snapshots.push(snap);
    if (state.snapshots.length > MAX_SNAPSHOTS) {
        state.snapshots = state.snapshots.slice(-MAX_SNAPSHOTS);
    }
    return snap;
}

export function restoreSnapshot(state, snapshotId) {
    const snap = (state.snapshots || []).find((s) => s.id === snapshotId);
    if (!snap) return null;
    const keepSnapshots = deepClone(state.snapshots);
    const restored = normalizeState(snap.data);
    restored.snapshots = keepSnapshots;
    return restored;
}

export function addHistoryLog(state, text, type = 'info') {
    if (!text) return;
    if (!Array.isArray(state.historyLog)) state.historyLog = [];
    state.historyLog.unshift({
        id: uid('log'),
        date: state.overview?.date || '',
        text,
        type,
    });
    if (state.historyLog.length > 60) {
        state.historyLog = state.historyLog.slice(0, 60);
    }
}
