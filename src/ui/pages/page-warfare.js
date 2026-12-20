/**
 * Page 5: Warfare & Theater Command Panel (inserted between Diplomacy and Focus Tree)
 * Features:
 * - Interactive SVG tactical map (pan/zoom, terrain polygons, landmarks, order arrows)
 * - Region editor toolkit: freehand Brush drawing (with live preview & RDP simplification),
 *   vertex drag/add/delete, region body drag, color/opacity/terrain/owner inspector
 * - Draggable HOI4/NATO-style counters for self, allies/overlords, rivals, and enemies
 * - Multi-slot HOI4 equipment loadouts linked to Page 8 blueprints & AI-authored foreignEquipment
 * - Local hard-formula unit stats: training -> morale/combat penalty, equipment fill penalty
 * - Equipment stockpile fed by military production lines + one-click resupply
 * - AI theater generation (balanced full rival/enemy forces + wartime allied mobilization) & AI battle resolution
 */

import { generateWarfareTheaterFromAI, resolveWarfareBattleFromAI } from '../../actions.js';
import {
    TERRAIN_META,
    TRAINING_COMBAT_MODS,
    TRAINING_LEVELS,
    WARFARE_FACTIONS,
    WARFARE_ORDERS,
    WARFARE_UNIT_TYPES,
} from '../../constants.js';
import {
    advanceDays,
    buildDefaultSelfUnitsFromDomestic,
    computeUnitCombatStats,
    getSatelliteIntelTier,
    resupplySelfUnitsFromStockpile,
    syncUnitTrainingLabel,
} from '../../engine.js';
import { buildWarfareBattlePrompts, buildWarfareGeneratePrompts } from '../../prompts.js';
import { addHistoryLog } from '../../state.js';
import { clamp, escapeHtml, showToast, toNumber, uid } from '../../utils/dom.js';

const viewState = {
    x: 0,
    y: 0,
    scale: 1,
    selectedUnitId: null,
    selectedRegionId: null,
    mapTool: 'select', // 'select' | 'region_edit' | 'region_brush'
    brushMode: 'replace', // 'replace' | 'new'
    inspectorTab: 'unit', // 'unit' | 'region'
    factionFilter: 'all',
    promptTab: 'gen', // 'gen' | 'battle'
    feqOpen: false,
};

function ensureWarfareState(state) {
    if (!state.warfare || typeof state.warfare !== 'object') {
        state.warfare = {
            mapTitle: '当前战区态势图',
            mapWidth: 1000,
            mapHeight: 600,
            regions: [],
            markers: [],
            stockpile: { infantry: 0, tank: 0, navy: 0, aircraft: 0 },
            units: [],
            foreignEquipment: [],
            battleLog: [],
        };
    }
    for (const k of ['regions', 'markers', 'units', 'foreignEquipment', 'battleLog']) {
        if (!Array.isArray(state.warfare[k])) state.warfare[k] = [];
    }
    if (!state.warfare.stockpile || typeof state.warfare.stockpile !== 'object') {
        state.warfare.stockpile = { infantry: 0, tank: 0, navy: 0, aircraft: 0 };
    }
}

/* ==================== Polygon & Brush Geometry Helpers ==================== */

function parsePoints(str) {
    if (!str) return [];
    const tokens = String(str).trim().split(/[\s]+/);
    const out = [];
    for (const tok of tokens) {
        const parts = tok.split(',');
        if (parts.length !== 2) continue;
        const x = Number(parts[0]);
        const y = Number(parts[1]);
        if (Number.isFinite(x) && Number.isFinite(y)) out.push({ x, y });
    }
    return out;
}

function formatPoints(pts) {
    return pts.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(' ');
}

function perpDistance(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq, 0, 1);
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function rdpSimplify(pts, epsilon) {
    if (pts.length <= 3) return pts;
    let maxDist = 0;
    let maxIdx = 0;
    const end = pts.length - 1;
    for (let i = 1; i < end; i++) {
        const d = perpDistance(pts[i], pts[0], pts[end]);
        if (d > maxDist) {
            maxDist = d;
            maxIdx = i;
        }
    }
    if (maxDist > epsilon) {
        const left = rdpSimplify(pts.slice(0, maxIdx + 1), epsilon);
        const right = rdpSimplify(pts.slice(maxIdx), epsilon);
        return left.slice(0, -1).concat(right);
    }
    return [pts[0], pts[end]];
}

function simplifyClosedPolygon(rawPts, epsilon = 10, maxPts = 40) {
    if (rawPts.length < 3) return rawPts;
    const filtered = [rawPts[0]];
    for (let i = 1; i < rawPts.length; i++) {
        const last = filtered[filtered.length - 1];
        if (Math.hypot(rawPts[i].x - last.x, rawPts[i].y - last.y) >= 6) {
            filtered.push(rawPts[i]);
        }
    }
    if (filtered.length < 3) return rawPts.slice(0, 3);
    // Close loop temporarily for RDP
    let eps = epsilon;
    let simplified = rdpSimplify([...filtered, filtered[0]], eps).slice(0, -1);
    while (simplified.length > maxPts && eps < 45) {
        eps += 4;
        simplified = rdpSimplify([...filtered, filtered[0]], eps).slice(0, -1);
    }
    return simplified.length >= 3 ? simplified : filtered.slice(0, Math.min(8, filtered.length));
}

function computeCentroid(pts) {
    if (!pts.length) return { x: 500, y: 300 };
    let area = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const cross = a.x * b.y - b.x * a.y;
        area += cross;
        cx += (a.x + b.x) * cross;
        cy += (a.y + b.y) * cross;
    }
    if (Math.abs(area) < 1e-3) {
        const sx = pts.reduce((s, p) => s + p.x, 0);
        const sy = pts.reduce((s, p) => s + p.y, 0);
        return { x: Math.round(sx / pts.length), y: Math.round(sy / pts.length) };
    }
    area *= 0.5;
    return {
        x: Math.round(cx / (6 * area)),
        y: Math.round(cy / (6 * area)),
    };
}

function shiftPoints(pts, dx, dy, mapW, mapH) {
    return pts.map((p) => ({
        x: clamp(p.x + dx, 0, mapW),
        y: clamp(p.y + dy, 0, mapH),
    }));
}

const EQUIP_CAT_LABELS = {
    infantry: '步兵武器',
    tank: '坦克装甲',
    navy: '海军舰艇',
    aircraft: '航空飞机',
};

export function renderPageWarfare(container, app) {
    const state = app.state;
    ensureWarfareState(state);
    const wf = state.warfare;
    const units = wf.units;
    const regions = wf.regions;
    const markers = wf.markers;
    const feqList = wf.foreignEquipment;
    const selectedUnit = units.find((u) => u.id === viewState.selectedUnitId) || null;
    const selectedRegion = regions.find((r) => r.id === viewState.selectedRegionId) || null;
    const mapW = toNumber(wf.mapWidth, 1000);
    const mapH = toNumber(wf.mapHeight, 600);

    if (viewState.mapTool !== 'select' && !selectedRegion && regions.length > 0) {
        viewState.selectedRegionId = regions[0].id;
    }
    const activeRegion = regions.find((r) => r.id === viewState.selectedRegionId) || null;
    const showRegionInspector = viewState.inspectorTab === 'region' || (viewState.mapTool !== 'select' && activeRegion && viewState.inspectorTab !== 'unit');

    const selfCnt = units.filter((u) => u.faction === 'self').length;
    const allyCnt = units.filter((u) => u.faction === 'ally' || u.faction === 'overlord').length;
    const rivalCnt = units.filter((u) => u.faction === 'rival').length;
    const enemyCnt = units.filter((u) => u.faction === 'enemy').length;
    const penaltyCnt = units.filter((u) => u.faction === 'self' && computeUnitCombatStats(u, state).warnings.length > 0).length;
    const isWarTime = (state.diplomacy?.atWar || []).length > 0 || Number(state.settings?.defconLevel || 5) <= 2;

    const commanders = (state.cabinet || []).filter((c) => ['army_chief', 'navy_chief', 'air_chief'].includes(c.roleKey));
    const satTier = (state.space?.unlocked || state.space?.forceUnlocked)
        ? getSatelliteIntelTier(state.space.satellitesInOrbit || 0, Boolean(state.space.shareIntelWithAllies))
        : null;

    const filteredUnits = units.filter((u) => {
        if (viewState.factionFilter === 'all') return true;
        if (viewState.factionFilter === 'friendly') return u.faction === 'ally' || u.faction === 'overlord';
        return u.faction === viewState.factionFilter;
    });

    const svgModeClass = viewState.mapTool === 'region_brush'
        ? 'is-brush-mode'
        : (viewState.mapTool === 'region_edit' ? 'is-region-edit' : '');

    // Group foreign equipment by country
    const feqByCountry = new Map();
    for (const item of feqList) {
        const key = item.country || '外军';
        if (!feqByCountry.has(key)) feqByCountry.set(key, []);
        feqByCountry.get(key).push(item);
    }

    container.innerHTML = `
        <div class="hoi4m-page-head hoi4m-flex-between">
            <div>
                <h2><i class="fa-solid fa-crosshairs"></i> 交战面板与战区指挥 <span class="hoi4m-badge hoi4m-badge-accent">${escapeHtml(wf.mapTitle || '当前战区态势图')}</span></h2>
                <p class="hoi4m-muted">联动页面 3 军事力量/三军统帅与页面 8 装备设计；竞争国与敌国生成全军主力，${isWarTime ? '当前处于战争/高度战备，盟友全国参战' : '和平时期盟友部分前出'}。支持画笔绘制与顶点编辑区域。</p>
            </div>
            <div class="hoi4m-inline-group" style="flex-wrap:wrap;">
                <span class="hoi4m-badge ${isWarTime ? 'hoi4m-badge-danger' : ''}">${isWarTime ? '⚔ 战时全军参战' : '🕊 和平对峙'}</span>
                <span class="hoi4m-badge hoi4m-badge-ok">我方 ${selfCnt}</span>
                <span class="hoi4m-badge" style="background:#1c3d5e;">盟/宗 ${allyCnt}</span>
                <span class="hoi4m-badge hoi4m-badge-lock">竞争 ${rivalCnt}</span>
                <span class="hoi4m-badge hoi4m-badge-danger">敌对 ${enemyCnt}</span>
                ${feqList.length ? `<span class="hoi4m-badge hoi4m-badge-accent">外军装备 ${feqList.length}</span>` : ''}
                ${penaltyCnt ? `<span class="hoi4m-badge hoi4m-badge-danger">⚠ ${penaltyCnt} 支受惩罚</span>` : ''}
            </div>
        </div>

        <!-- 快捷操作栏 -->
        <section class="hoi4m-card" style="padding:10px 12px;">
            <div class="hoi4m-inline-group" style="flex-wrap:wrap;gap:8px;">
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-wf-ai-gen">
                    <i class="fa-solid fa-wand-magic-sparkles"></i> AI 生成战区地图与兵牌
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-accent" id="hoi4m-wf-ai-battle">
                    <i class="fa-solid fa-fire"></i> AI 推演当前战局
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-quick-self" title="不调用 AI，直接根据页面 3 军种与页面 8 图纸生成我方 4/4/4 全槽编制">
                    <i class="fa-solid fa-sitemap"></i> 按页面 3 生成我方编制 (4/4/4)
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-add-unit">+ 手动新增单位</button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-add-region">
                    <i class="fa-solid fa-paintbrush"></i> + 画笔新建区域
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-ok" id="hoi4m-wf-resupply-all">
                    <i class="fa-solid fa-boxes-stacked"></i> 一键从库存补装我军
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-adv15">+15 天整训/产装</button>
            </div>
        </section>

        <!-- 三军统帅 + 军备库存 + 天基协同 -->
        <div class="hoi4m-grid-2">
            <section class="hoi4m-card" style="padding:10px 12px;">
                <div class="hoi4m-card-head" style="margin-bottom:6px;">
                    <strong><i class="fa-solid fa-boxes-stacked"></i> 军备库存（自动接收军工产线产出）</strong>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-go-ind">前往工业产线</button>
                </div>
                <div class="hoi4m-grid-4">
                    ${[
                        ['infantry', '步兵武器'],
                        ['tank', '坦克装甲'],
                        ['navy', '海军舰艇'],
                        ['aircraft', '航空飞机'],
                    ].map(([k, label]) => `
                        <div class="hoi4m-field">
                            <label>${label}</label>
                            <input type="number" min="0" class="hoi4m-input" data-wf-stock="${k}" value="${escapeHtml(Math.round(toNumber(wf.stockpile[k], 0)))}" />
                        </div>
                    `).join('')}
                </div>
            </section>

            <section class="hoi4m-card" style="padding:10px 12px;">
                <div class="hoi4m-card-head" style="margin-bottom:6px;">
                    <strong><i class="fa-solid fa-star"></i> 三军统帅特性与天基情报协同</strong>
                    ${satTier ? `<span class="hoi4m-badge hoi4m-badge-ok">天基战力 +${satTier.militaryBonusPct}%</span>` : '<span class="hoi4m-badge">天基未解锁</span>'}
                </div>
                <div class="hoi4m-list" style="gap:4px;">
                    ${commanders.map((c) => `
                        <div style="font-size:12px;">
                            <strong style="color:var(--hoi4m-accent);">${escapeHtml(c.roleTitle)}</strong>：${escapeHtml(c.name || '空缺')}
                            ${c.specialTrait ? `<span class="hoi4m-badge hoi4m-badge-accent">${escapeHtml(c.specialTrait)}</span>` : '<span class="hoi4m-muted">（暂无专属特性）</span>'}
                        </div>
                    `).join('')}
                </div>
            </section>
        </div>

        <!-- 主体：交互式战术 SVG 地图 + 右侧指挥/区域检视器 -->
        <div class="hoi4m-warfare-layout">
            <div class="hoi4m-warfare-canvas-wrap" id="hoi4m-wf-viewport">
                <div class="hoi4m-focus-toolbar" style="flex-wrap:wrap;gap:5px;">
                    <button type="button" class="hoi4m-wf-tool-btn ${viewState.mapTool === 'select' ? 'is-active' : ''}" data-wf-tool="select" title="拖拽兵牌与平移地图">
                        <i class="fa-solid fa-hand"></i> 指挥兵牌
                    </button>
                    <button type="button" class="hoi4m-wf-tool-btn ${viewState.mapTool === 'region_edit' ? 'is-active' : ''}" data-wf-tool="region_edit" title="选中区域、拖拽移动区域、拖拽顶点或点中点增删顶点">
                        <i class="fa-solid fa-draw-polygon"></i> 编辑区域
                    </button>
                    <button type="button" class="hoi4m-wf-tool-btn ${viewState.mapTool === 'region_brush' ? 'is-active' : ''}" data-wf-tool="region_brush" title="按住左键自由勾勒区域轮廓">
                        <i class="fa-solid fa-paintbrush"></i> 画笔绘制
                    </button>
                    ${viewState.mapTool === 'region_brush' ? `
                        <button type="button" class="hoi4m-wf-tool-btn ${viewState.brushMode === 'replace' ? 'is-active' : ''}" data-wf-brushmode="replace" title="重绘当前选中区域的形状">重绘选中</button>
                        <button type="button" class="hoi4m-wf-tool-btn ${viewState.brushMode === 'new' ? 'is-active' : ''}" data-wf-brushmode="new" title="画笔勾勒直接创建新区域">画新区域</button>
                    ` : ''}
                    <span style="width:1px;height:14px;background:rgba(255,255,255,0.16);margin:0 2px;"></span>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-zoom-in">＋</button>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-zoom-out">－</button>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-reset-view">重置</button>
                    <span class="hoi4m-muted" id="hoi4m-wf-zoom-pct">${Math.round(viewState.scale * 100)}%</span>
                    <span class="hoi4m-wf-legend">
                        <i style="background:#3f9d5f"></i>我方
                        <i style="background:#4e8bc9"></i>盟友
                        <i style="background:#a876c4"></i>宗主
                        <i style="background:#d98a2b"></i>竞争
                        <i style="background:#c93838"></i>敌对
                    </span>
                </div>
                <svg id="hoi4m-wf-svg" class="hoi4m-warfare-svg ${svgModeClass}" width="100%" height="100%" viewBox="0 0 ${mapW} ${mapH}">
                    <defs>
                        <marker id="hoi4m-wf-arrow" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
                            <path d="M0,0 L9,4.5 L0,9 Z" fill="#f6cf6c"></path>
                        </marker>
                        <pattern id="hoi4m-wf-grid" width="50" height="50" patternUnits="userSpaceOnUse">
                            <path d="M 50 0 L 0 0 0 50" fill="none" stroke="rgba(160,190,220,0.08)" stroke-width="1"></path>
                        </pattern>
                    </defs>
                    <g id="hoi4m-wf-world" transform="translate(${viewState.x},${viewState.y}) scale(${viewState.scale})">
                        <rect x="0" y="0" width="${mapW}" height="${mapH}" fill="#0d1722"></rect>
                        <rect x="0" y="0" width="${mapW}" height="${mapH}" fill="url(#hoi4m-wf-grid)"></rect>
                        ${renderRegionsSvg(regions, activeRegion?.id, viewState.mapTool)}
                        ${renderMarkersSvg(markers)}
                        ${renderOrderArrowsSvg(units, viewState.mapTool !== 'select')}
                        ${units.map((u) => renderCounterSvg(u, state, selectedUnit?.id === u.id, viewState.mapTool !== 'select')).join('')}
                        ${viewState.mapTool === 'region_edit' && activeRegion ? renderRegionEditHandlesSvg(activeRegion, viewState.scale) : ''}
                        <polygon id="hoi4m-wf-brush-preview" points="" fill="rgba(246,207,108,0.22)" stroke="#f6cf6c" stroke-width="2.4" stroke-dasharray="6,4" pointer-events="none" style="display:none;"></polygon>
                    </g>
                </svg>
                ${viewState.mapTool === 'region_brush'
                    ? `<div class="hoi4m-wf-brush-hint">🖌 画笔模式（${viewState.brushMode === 'new' || !activeRegion ? '新建区域' : `重绘「${escapeHtml(activeRegion.name)}」`}）：在地图上按住左键自由勾勒轮廓，松开自动闭合</div>`
                    : (viewState.mapTool === 'region_edit'
                        ? `<div class="hoi4m-wf-brush-hint">⬡ 编辑模式：点击选中区域 · 拖拽区域整体平移 · 拖动黄点改形状 · 点绿点插顶点 · 右键黄点删顶点</div>`
                        : '')}
                ${units.length === 0 && viewState.mapTool === 'select' ? '<div class="hoi4m-focus-empty">暂无战区兵牌，点击上方“AI 生成战区地图与兵牌”或“按页面 3 生成我方编制 (4/4/4)”。</div>' : ''}
            </div>

            <aside class="hoi4m-warfare-inspector">
                <div class="hoi4m-tabs" style="padding:6px 8px 0;border-bottom:1px solid rgba(255,255,255,0.08);">
                    <button type="button" class="hoi4m-tab ${!showRegionInspector ? 'is-active' : ''}" data-wf-itab="unit">兵牌检视</button>
                    <button type="button" class="hoi4m-tab ${showRegionInspector ? 'is-active' : ''}" data-wf-itab="region">区域编辑 (${regions.length})</button>
                </div>
                ${showRegionInspector
                    ? renderRegionInspector(activeRegion, regions, viewState)
                    : (selectedUnit
                        ? renderUnitInspector(selectedUnit, state)
                        : '<div class="hoi4m-muted" style="padding:12px;">点击地图上或下方列表中的任意兵牌，查看其硬公式战力、多槽位装备配装、缺装惩罚与训练/士气修正，并下达作战指令。</div>')}
            </aside>
        </div>

        <!-- 部队编制总表 -->
        <section class="hoi4m-card">
            <div class="hoi4m-card-head">
                <h3><i class="fa-solid fa-list-check"></i> 战区编制与指令总表（${filteredUnits.length} / ${units.length}）</h3>
                <div class="hoi4m-tabs">
                    ${[
                        ['all', `全部 (${units.length})`],
                        ['self', `我方 (${selfCnt})`],
                        ['friendly', `盟友/宗主 (${allyCnt})`],
                        ['rival', `竞争国 (${rivalCnt})`],
                        ['enemy', `敌对 (${enemyCnt})`],
                    ].map(([k, lbl]) => `<button type="button" class="hoi4m-tab ${viewState.factionFilter === k ? 'is-active' : ''}" data-wf-filter="${k}">${lbl}</button>`).join('')}
                </div>
            </div>
            <div class="hoi4m-list" style="max-height:320px;overflow-y:auto;">
                ${filteredUnits.map((u) => {
                    const fm = WARFARE_FACTIONS[u.faction] || WARFARE_FACTIONS.neutral;
                    const tm = WARFARE_UNIT_TYPES[u.type] || WARFARE_UNIT_TYPES.army;
                    const st = computeUnitCombatStats(u, state);
                    const ord = WARFARE_ORDERS.find((o) => o.key === u.order) || WARFARE_ORDERS[0];
                    const isSel = selectedUnit?.id === u.id;
                    const slotCnt = (u.equipmentSlots || []).length;
                    return `
                    <div class="hoi4m-row-item hoi4m-wf-roster-row ${isSel ? 'is-selected' : ''}" data-wf-select="${escapeHtml(u.id)}" style="border-left:3px solid ${fm.color};cursor:pointer;">
                        <span class="hoi4m-badge" style="background:${fm.color};color:#fff;">${fm.label}</span>
                        <span class="hoi4m-badge">${tm.short}</span>
                        <strong style="min-width:150px;">${escapeHtml(u.country)} · ${escapeHtml(u.name)}</strong>
                        <span class="hoi4m-muted">[${escapeHtml(u.code)}]</span>
                        <span class="hoi4m-badge hoi4m-badge-accent">战力 ${st.combatPower}</span>
                        <span class="hoi4m-badge ${st.equipFillPct < 90 ? 'hoi4m-badge-danger' : 'hoi4m-badge-ok'}">齐装 ${st.equipFillPct}% (${slotCnt}槽)</span>
                        <span class="hoi4m-badge ${st.trainingPct < 60 ? 'hoi4m-badge-danger' : ''}">训练 ${st.trainingPct}%</span>
                        <span class="hoi4m-badge ${st.morale < 60 ? 'hoi4m-badge-danger' : ''}">士气 ${st.morale}</span>
                        <span class="hoi4m-badge" style="border:1px solid ${ord.color};">${escapeHtml(ord.label)}</span>
                        ${st.warnings.length ? `<span class="hoi4m-text-danger" style="font-size:11.5px;">⚠ ${escapeHtml(st.warnings[0])}</span>` : ''}
                        <button type="button" class="hoi4m-icon-btn" style="margin-left:auto;" data-wf-del="${escapeHtml(u.id)}" title="删除该单位">✕</button>
                    </div>`;
                }).join('') || '<p class="hoi4m-muted">当前筛选下暂无单位。</p>'}
            </div>
        </section>

        <!-- 外军专属装备图鉴（AI 编撰） -->
        <section class="hoi4m-card">
            <details class="hoi4m-details" id="hoi4m-wf-feq-details" ${viewState.feqOpen ? 'open' : ''}>
                <summary>
                    <i class="fa-solid fa-shield-halved"></i> 外军专属武器装备图鉴（AI 编撰 · 共 ${feqList.length} 型 / ${feqByCountry.size} 国）
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-add-feq" style="margin-left:10px;">+ 新增外军装备</button>
                </summary>
                <div style="margin-top:10px;display:flex;flex-direction:column;gap:10px;">
                    ${feqList.length === 0
                        ? '<p class="hoi4m-muted">暂无外军装备图鉴。点击“AI 生成战区地图与兵牌”时，AI 会自动为盟友、宗主国、竞争国与交战国编撰符合时代与军工体系的专属武器。</p>'
                        : [...feqByCountry.entries()].map(([cName, items]) => {
                            const fm = WARFARE_FACTIONS[items[0]?.faction] || WARFARE_FACTIONS.rival;
                            return `
                            <div class="hoi4m-subcard" style="padding:8px 10px;">
                                <div class="hoi4m-flex-between" style="margin-bottom:6px;align-items:center;">
                                    <strong><span class="hoi4m-badge" style="background:${fm.color};color:#fff;">${fm.label}</span> ${escapeHtml(cName)}（${items.length} 型）</strong>
                                </div>
                                <div class="hoi4m-grid-2" style="gap:6px;">
                                    ${items.map((item) => {
                                        const idx = feqList.indexOf(item);
                                        return `
                                        <div class="hoi4m-wf-feq-card">
                                            <div class="hoi4m-flex-between" style="align-items:center;gap:6px;">
                                                <input class="hoi4m-input" style="font-weight:600;padding:3px 6px;" data-wf-feq="${idx}:name" value="${escapeHtml(item.name)}" placeholder="装备型号" />
                                                <button type="button" class="hoi4m-icon-btn" data-wf-feq-del="${idx}" title="删除该装备">✕</button>
                                            </div>
                                            <div class="hoi4m-inline-group" style="gap:4px;flex-wrap:wrap;">
                                                <select class="hoi4m-select" style="width:94px;padding:2px 4px;font-size:11.5px;" data-wf-feq="${idx}:category">
                                                    ${Object.entries(EQUIP_CAT_LABELS).map(([ck, cl]) => `<option value="${ck}" ${item.category === ck ? 'selected' : ''}>${cl}</option>`).join('')}
                                                </select>
                                                <input class="hoi4m-input" style="flex:1;min-width:75px;padding:2px 5px;font-size:11.5px;" data-wf-feq="${idx}:role" value="${escapeHtml(item.role || '')}" placeholder="定位(如 主战坦克)" />
                                                <input class="hoi4m-input" style="width:90px;padding:2px 5px;font-size:11.5px;" data-wf-feq="${idx}:era" value="${escapeHtml(item.era || '')}" placeholder="时代" />
                                            </div>
                                            <div class="hoi4m-grid-4" style="gap:4px;">
                                                <input type="number" class="hoi4m-input" style="padding:2px 4px;font-size:11px;" data-wf-feq="${idx}:stats.attack" value="${escapeHtml(item.stats?.attack ?? 20)}" title="攻击" />
                                                <input type="number" class="hoi4m-input" style="padding:2px 4px;font-size:11px;" data-wf-feq="${idx}:stats.defense" value="${escapeHtml(item.stats?.defense ?? 18)}" title="防御" />
                                                <input type="number" class="hoi4m-input" style="padding:2px 4px;font-size:11px;" data-wf-feq="${idx}:stats.armor" value="${escapeHtml(item.stats?.armor ?? 15)}" title="装甲" />
                                                <input type="number" class="hoi4m-input" style="padding:2px 4px;font-size:11px;" data-wf-feq="${idx}:stats.piercing" value="${escapeHtml(item.stats?.piercing ?? 15)}" title="穿甲" />
                                            </div>
                                            <input class="hoi4m-input" style="padding:2px 5px;font-size:11px;" data-wf-feq="${idx}:notes" value="${escapeHtml(item.notes || '')}" placeholder="特点/备注" />
                                        </div>`;
                                    }).join('')}
                                </div>
                            </div>`;
                        }).join('')}
                </div>
            </details>
        </section>

        <!-- 战报与可编辑提示词 -->
        <div class="hoi4m-grid-2">
            <section class="hoi4m-card">
                <h3><i class="fa-solid fa-scroll"></i> 战局推演战报（${wf.battleLog.length}）</h3>
                <div class="hoi4m-list" style="max-height:220px;overflow-y:auto;">
                    ${wf.battleLog.map((b, i) => `
                        <div class="hoi4m-subcard" style="padding:8px 10px;">
                            <div class="hoi4m-flex-between" style="align-items:center;">
                                <strong>[${escapeHtml(b.date)}] ${escapeHtml(b.title)}</strong>
                                <div class="hoi4m-inline-group">
                                    <span class="hoi4m-badge ${b.outcome === 'victory' || b.outcome === 'advantage' ? 'hoi4m-badge-ok' : b.outcome === 'defeat' || b.outcome === 'setback' ? 'hoi4m-badge-danger' : 'hoi4m-badge-accent'}">${escapeHtml(outcomeLabel(b.outcome))}</span>
                                    <button type="button" class="hoi4m-icon-btn" data-wf-del-log="${i}">✕</button>
                                </div>
                            </div>
                            <p class="hoi4m-muted" style="margin:2px 0 0;font-size:12px;">${escapeHtml(b.summary)}</p>
                        </div>
                    `).join('') || '<p class="hoi4m-muted">尚未进行战局推演，下达指令后点击“AI 推演当前战局”。</p>'}
                </div>
            </section>

            <section class="hoi4m-card">
                <details class="hoi4m-details">
                    <summary><i class="fa-solid fa-code"></i> 查看 / 自定义交战面板提示词</summary>
                    <div class="hoi4m-tabs" style="margin:8px 0 6px;">
                        <button type="button" class="hoi4m-tab ${viewState.promptTab === 'gen' ? 'is-active' : ''}" data-wf-ptab="gen">生成地图与兵牌 ${state.customPrompts?.warfare ? '★' : ''}</button>
                        <button type="button" class="hoi4m-tab ${viewState.promptTab === 'battle' ? 'is-active' : ''}" data-wf-ptab="battle">战局推演裁决 ${state.customPrompts?.warfareBattle ? '★' : ''}</button>
                    </div>
                    <div class="hoi4m-inline-group" style="margin-bottom:6px;">
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-wf-save-prompt">保存自定义</button>
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-reset-prompt">恢复默认</button>
                    </div>
                    <textarea class="hoi4m-textarea hoi4m-prompt-editor" id="hoi4m-wf-prompt-sys" rows="5"></textarea>
                    <textarea class="hoi4m-textarea hoi4m-prompt-editor" id="hoi4m-wf-prompt-user" rows="7" style="margin-top:6px;"></textarea>
                </details>
            </section>
        </div>
    `;

    // ==================== Bind inline prompt editor ====================
    const promptKey = viewState.promptTab === 'battle' ? 'warfareBattle' : 'warfare';
    const buildCurDefaultPrompt = () => {
        if (viewState.promptTab === 'battle') {
            const unitSummaries = units.map((u) => {
                const st = computeUnitCombatStats(u, state);
                return `- [${u.faction}/${u.type}] ${u.country}·${u.name} 战力:${st.combatPower} 齐装:${st.equipFillPct}% 训练:${st.trainingPct}% 士气:${st.morale}`;
            }).join('\n') || '（暂无单位）';
            return buildWarfareBattlePrompts({ state, unitSummaries, chatContextText: '' });
        }
        return buildWarfareGeneratePrompts({ state });
    };
    const refreshWfPrompt = () => {
        const ov = state.customPrompts?.[promptKey];
        const def = buildCurDefaultPrompt();
        const sysEl = container.querySelector('#hoi4m-wf-prompt-sys');
        const usrEl = container.querySelector('#hoi4m-wf-prompt-user');
        if (sysEl) sysEl.value = ov?.systemPrompt?.trim() ? ov.systemPrompt : def.systemPrompt;
        if (usrEl) usrEl.value = ov?.userPrompt?.trim() ? ov.userPrompt : def.userPrompt;
    };
    refreshWfPrompt();

    container.querySelectorAll('[data-wf-ptab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            viewState.promptTab = btn.dataset.wfPtab;
            renderPageWarfare(container, app);
        });
    });
    container.querySelector('#hoi4m-wf-save-prompt')?.addEventListener('click', () => {
        if (!state.customPrompts) state.customPrompts = {};
        state.customPrompts[promptKey] = {
            systemPrompt: container.querySelector('#hoi4m-wf-prompt-sys')?.value || '',
            userPrompt: container.querySelector('#hoi4m-wf-prompt-user')?.value || '',
        };
        app.saveState({ immediate: true });
        showToast('已保存自定义提示词', 'success');
        const tabBtn = container.querySelector(`[data-wf-ptab="${viewState.promptTab}"]`);
        if (tabBtn && !tabBtn.textContent.includes('★')) tabBtn.textContent = `${tabBtn.textContent.trim()} ★`;
    });
    container.querySelector('#hoi4m-wf-reset-prompt')?.addEventListener('click', () => {
        if (state.customPrompts) delete state.customPrompts[promptKey];
        app.saveState({ immediate: true });
        refreshWfPrompt();
        const tabBtn = container.querySelector(`[data-wf-ptab="${viewState.promptTab}"]`);
        if (tabBtn) tabBtn.textContent = tabBtn.textContent.replace(/\s*★$/, '');
        showToast('已恢复默认提示词', 'info');
    });

    // ==================== Map tool & Inspector tabs ====================
    container.querySelectorAll('[data-wf-tool]').forEach((btn) => {
        btn.addEventListener('click', () => {
            viewState.mapTool = btn.dataset.wfTool;
            viewState.inspectorTab = viewState.mapTool === 'select' ? 'unit' : 'region';
            renderPageWarfare(container, app);
        });
    });
    container.querySelectorAll('[data-wf-brushmode]').forEach((btn) => {
        btn.addEventListener('click', () => {
            viewState.brushMode = btn.dataset.wfBrushmode;
            renderPageWarfare(container, app);
        });
    });
    container.querySelectorAll('[data-wf-itab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            viewState.inspectorTab = btn.dataset.wfItab;
            renderPageWarfare(container, app);
        });
    });

    // ==================== Top action buttons ====================
    container.querySelector('#hoi4m-wf-ai-gen')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 生成地图与全军兵牌...';
        try {
            const res = await generateWarfareTheaterFromAI(app);
            viewState.selectedUnitId = res.units[0]?.id || null;
            viewState.selectedRegionId = res.regions[0]?.id || null;
            viewState.mapTool = 'select';
            viewState.inspectorTab = 'unit';
            showToast(`已生成【${wf.mapTitle}】：${res.units.length} 支单位 / ${res.regions.length} 区域 / ${res.foreignEquipment?.length || 0} 型外军装备`, 'success', 5000);
            app.refreshHeader();
            renderPageWarfare(container, app);
        } catch (err) {
            showToast(`生成战区失败：${err.message}`, 'error', 5200);
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-wf-ai-battle')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> 推演战局中...';
        try {
            const report = await resolveWarfareBattleFromAI(app);
            showToast(`战报已生成：【${report.title}】`, 'success', 4800);
            app.refreshHeader();
            renderPageWarfare(container, app);
        } catch (err) {
            showToast(`战局推演失败：${err.message}`, 'error', 5200);
            btn.disabled = false;
            btn.innerHTML = old;
        }
    });

    container.querySelector('#hoi4m-wf-quick-self')?.addEventListener('click', () => {
        const generated = buildDefaultSelfUnitsFromDomestic(state);
        const keepForeign = wf.units.filter((u) => u.faction !== 'self');
        wf.units = [...generated, ...keepForeign];
        if (!wf.regions.length) {
            wf.regions = [
                { id: uid('reg'), name: `${state.overview?.countryName || '我方'}本土防区`, owner: 'self', terrain: 'plains', points: '60,70 430,70 450,530 60,530', labelX: 240, labelY: 105 },
                { id: uid('reg'), name: '前沿争议海域', owner: 'neutral', terrain: 'sea', points: '430,70 620,70 620,530 450,530', labelX: 525, labelY: 105 },
                { id: uid('reg'), name: '对岸战区', owner: 'rival', terrain: 'mountain', points: '620,70 940,70 940,530 620,530', labelX: 780, labelY: 105 },
            ];
        }
        viewState.selectedUnitId = generated[0]?.id || null;
        viewState.inspectorTab = 'unit';
        addHistoryLog(state, `按页面 3 军事力量与页面 8 装备设计生成我方 ${generated.length} 支全槽标准编制。`, 'military');
        app.saveState({ immediate: true });
        showToast(`已生成我方 ${generated.length} 支编制（含多槽装备，已自动匹配页面 8 图纸）`, 'success');
        renderPageWarfare(container, app);
    });

    container.querySelector('#hoi4m-wf-add-unit')?.addEventListener('click', () => {
        const bps = state.designer?.blueprints || [];
        const u = {
            id: uid('unit'),
            name: '新建作战单位',
            code: 'NEW',
            country: state.overview?.countryName || '本国',
            faction: 'self',
            type: 'army',
            personnel: '5万人',
            training: '训练有素',
            trainingPct: 70,
            morale: 80,
            strengthPct: 100,
            equipmentLevel: '',
            order: 'garrison',
            targetUnitId: '',
            targetX: null,
            targetY: null,
            targetDesc: '',
            x: 260,
            y: 300,
            notes: '',
            equipmentSlots: [
                { category: 'infantry', slotKey: 'small_arms', label: '步兵轻武器', equipmentName: bps.find((b) => b.category === 'infantry')?.name || '', blueprintId: bps.find((b) => b.category === 'infantry')?.id || '', foreignEquipId: '', required: 1000, equipped: 850 },
                { category: 'tank', slotKey: 'mbt', label: '主战坦克', equipmentName: bps.find((b) => b.category === 'tank')?.name || '', blueprintId: bps.find((b) => b.category === 'tank')?.id || '', foreignEquipId: '', required: 120, equipped: 100 },
                { category: 'infantry', slotKey: 'artillery', label: '火炮与火箭炮', equipmentName: '', blueprintId: '', foreignEquipId: '', required: 140, equipped: 120 },
            ],
            baseStats: { attack: 28, defense: 24, armor: 20, piercing: 20 },
        };
        wf.units.push(u);
        viewState.selectedUnitId = u.id;
        viewState.mapTool = 'select';
        viewState.inspectorTab = 'unit';
        app.saveState({ immediate: true });
        renderPageWarfare(container, app);
    });

    container.querySelector('#hoi4m-wf-add-region')?.addEventListener('click', () => {
        const reg = {
            id: uid('reg'),
            name: `新区域 ${wf.regions.length + 1}`,
            owner: 'neutral',
            terrain: 'plains',
            points: '400,220 560,220 560,360 400,360',
            labelX: 480,
            labelY: 290,
            customColor: '',
            opacity: 0.68,
        };
        wf.regions.push(reg);
        viewState.selectedRegionId = reg.id;
        viewState.mapTool = 'region_brush';
        viewState.brushMode = 'replace';
        viewState.inspectorTab = 'region';
        app.saveState({ immediate: true });
        showToast('已创建并选中新区域：直接用画笔在地图勾勒轮廓，或切换到“编辑区域”拖动顶点', 'info', 4500);
        renderPageWarfare(container, app);
    });

    container.querySelector('#hoi4m-wf-resupply-all')?.addEventListener('click', () => {
        const res = resupplySelfUnitsFromStockpile(state);
        if (res.suppliedCount <= 0) {
            showToast('无可补装缺口，或军备库存不足', 'info');
            return;
        }
        addHistoryLog(state, `军备补给：向我军补装 ${res.details.join('、')}。`, 'military');
        app.saveState({ immediate: true });
        showToast(`补装完成：${res.details.join('、')}`, 'success');
        renderPageWarfare(container, app);
    });

    container.querySelector('#hoi4m-wf-adv15')?.addEventListener('click', () => {
        const s = advanceDays(state, 15);
        app.saveState({ immediate: true });
        app.refreshHeader();
        showToast(`已推进 15 天 → ${s.newDate}${s.producedItems?.length ? `｜产出：${s.producedItems.slice(0, 3).join('、')}` : ''}`, 'success', 4200);
        renderPageWarfare(container, app);
    });

    container.querySelector('#hoi4m-wf-go-ind')?.addEventListener('click', () => app.navigate('industry'));

    // Stockpile manual edits
    container.querySelectorAll('[data-wf-stock]').forEach((el) => {
        el.addEventListener('change', () => {
            wf.stockpile[el.dataset.wfStock] = Math.max(0, Math.round(toNumber(el.value, 0)));
            app.saveState();
        });
    });

    // Faction filter tabs
    container.querySelectorAll('[data-wf-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
            viewState.factionFilter = btn.dataset.wfFilter;
            renderPageWarfare(container, app);
        });
    });

    // Roster select / delete
    container.querySelectorAll('[data-wf-select]').forEach((row) => {
        row.addEventListener('click', (e) => {
            if (e.target.closest('[data-wf-del]')) return;
            viewState.selectedUnitId = row.dataset.wfSelect;
            viewState.inspectorTab = 'unit';
            renderPageWarfare(container, app);
        });
    });
    container.querySelectorAll('[data-wf-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.wfDel;
            wf.units = wf.units.filter((u) => u.id !== id);
            for (const other of wf.units) {
                if (other.targetUnitId === id) other.targetUnitId = '';
            }
            if (viewState.selectedUnitId === id) viewState.selectedUnitId = null;
            app.saveState({ immediate: true });
            renderPageWarfare(container, app);
        });
    });
    container.querySelectorAll('[data-wf-del-log]').forEach((btn) => {
        btn.addEventListener('click', () => {
            wf.battleLog.splice(Number(btn.dataset.wfDelLog), 1);
            app.saveState();
            renderPageWarfare(container, app);
        });
    });

    // Foreign equipment catalog bindings
    container.querySelector('#hoi4m-wf-feq-details')?.addEventListener('toggle', (e) => {
        viewState.feqOpen = e.currentTarget.open;
    });
    container.querySelector('#hoi4m-wf-add-feq')?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        viewState.feqOpen = true;
        const firstRival = state.diplomacy?.rivals?.[0]?.name || state.diplomacy?.atWar?.[0]?.name || '外军国家';
        wf.foreignEquipment.push({
            id: uid('feq'),
            country: firstRival,
            faction: (state.diplomacy?.atWar || []).length ? 'enemy' : 'rival',
            category: 'tank',
            role: '主战坦克',
            name: '新建外军装备',
            era: '',
            stats: { attack: 28, defense: 24, armor: 30, piercing: 28 },
            notes: '',
        });
        app.saveState({ immediate: true });
        renderPageWarfare(container, app);
    });
    container.querySelectorAll('[data-wf-feq]').forEach((el) => {
        el.addEventListener('change', () => {
            const [idxStr, field] = el.dataset.wfFeq.split(':');
            const item = wf.foreignEquipment[Number(idxStr)];
            if (!item) return;
            if (field.startsWith('stats.')) {
                const sk = field.split('.')[1];
                if (!item.stats) item.stats = { attack: 20, defense: 18, armor: 15, piercing: 15 };
                item.stats[sk] = Math.max(0, Math.round(toNumber(el.value, 0)));
            } else {
                item[field] = el.value;
            }
            app.saveState();
        });
    });
    container.querySelectorAll('[data-wf-feq-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.wfFeqDel);
            const removed = wf.foreignEquipment[idx];
            if (!removed) return;
            wf.foreignEquipment.splice(idx, 1);
            for (const u of wf.units) {
                for (const sl of (u.equipmentSlots || [])) {
                    if (sl.foreignEquipId === removed.id) sl.foreignEquipId = '';
                }
            }
            viewState.feqOpen = true;
            app.saveState({ immediate: true });
            renderPageWarfare(container, app);
        });
    });

    // ==================== Region Inspector bindings ====================
    if (showRegionInspector) {
        container.querySelector('#hoi4m-wfr-select')?.addEventListener('change', (e) => {
            viewState.selectedRegionId = e.target.value;
            renderPageWarfare(container, app);
        });
        container.querySelector('#hoi4m-wfr-new')?.addEventListener('click', () => {
            const reg = {
                id: uid('reg'),
                name: `新区域 ${wf.regions.length + 1}`,
                owner: 'neutral',
                terrain: 'plains',
                points: '400,220 560,220 560,360 400,360',
                labelX: 480,
                labelY: 290,
                customColor: '',
                opacity: 0.68,
            };
            wf.regions.push(reg);
            viewState.selectedRegionId = reg.id;
            viewState.mapTool = 'region_brush';
            viewState.brushMode = 'replace';
            app.saveState({ immediate: true });
            renderPageWarfare(container, app);
        });
        if (activeRegion) {
            container.querySelectorAll('[data-wfr]').forEach((el) => {
                el.addEventListener('change', () => {
                    const k = el.dataset.wfr;
                    if (k === 'opacity') {
                        activeRegion.opacity = clamp(toNumber(el.value, 0.68), 0.15, 1);
                    } else if (k === 'labelX' || k === 'labelY') {
                        activeRegion[k] = Math.round(toNumber(el.value, 200));
                    } else {
                        activeRegion[k] = el.value;
                    }
                    app.saveState();
                    renderPageWarfare(container, app);
                });
            });
            container.querySelector('#hoi4m-wfr-clear-color')?.addEventListener('click', () => {
                activeRegion.customColor = '';
                app.saveState();
                renderPageWarfare(container, app);
            });
            container.querySelector('#hoi4m-wfr-brush')?.addEventListener('click', () => {
                viewState.mapTool = 'region_brush';
                viewState.brushMode = 'replace';
                renderPageWarfare(container, app);
            });
            container.querySelector('#hoi4m-wfr-vertex')?.addEventListener('click', () => {
                viewState.mapTool = 'region_edit';
                renderPageWarfare(container, app);
            });
            container.querySelector('#hoi4m-wfr-simplify')?.addEventListener('click', () => {
                const pts = parsePoints(activeRegion.points);
                if (pts.length <= 4) {
                    showToast('当前顶点数已足够精简', 'info');
                    return;
                }
                const simp = simplifyClosedPolygon(pts, 18, Math.max(4, Math.floor(pts.length * 0.65)));
                activeRegion.points = formatPoints(simp);
                const c = computeCentroid(simp);
                activeRegion.labelX = c.x;
                activeRegion.labelY = c.y;
                app.saveState();
                showToast(`已简化轮廓：${pts.length} → ${simp.length} 个顶点`, 'success');
                renderPageWarfare(container, app);
            });
            container.querySelector('#hoi4m-wfr-center-label')?.addEventListener('click', () => {
                const c = computeCentroid(parsePoints(activeRegion.points));
                activeRegion.labelX = c.x;
                activeRegion.labelY = c.y;
                app.saveState();
                renderPageWarfare(container, app);
            });
            container.querySelector('#hoi4m-wfr-layer-down')?.addEventListener('click', () => {
                const i = wf.regions.findIndex((r) => r.id === activeRegion.id);
                if (i > 0) {
                    const [moved] = wf.regions.splice(i, 1);
                    wf.regions.unshift(moved);
                    app.saveState();
                    renderPageWarfare(container, app);
                }
            });
            container.querySelector('#hoi4m-wfr-layer-up')?.addEventListener('click', () => {
                const i = wf.regions.findIndex((r) => r.id === activeRegion.id);
                if (i >= 0 && i < wf.regions.length - 1) {
                    const [moved] = wf.regions.splice(i, 1);
                    wf.regions.push(moved);
                    app.saveState();
                    renderPageWarfare(container, app);
                }
            });
            container.querySelector('#hoi4m-wfr-del')?.addEventListener('click', () => {
                wf.regions = wf.regions.filter((r) => r.id !== activeRegion.id);
                viewState.selectedRegionId = wf.regions[0]?.id || null;
                app.saveState({ immediate: true });
                renderPageWarfare(container, app);
            });
        }
    }

    // ==================== Unit Inspector bindings ====================
    if (!showRegionInspector && selectedUnit) {
        container.querySelectorAll('[data-wfi]').forEach((el) => {
            el.addEventListener('change', () => {
                const k = el.dataset.wfi;
                if (k.startsWith('baseStats.')) {
                    const sk = k.split('.')[1];
                    if (!selectedUnit.baseStats) selectedUnit.baseStats = { attack: 20, defense: 18, armor: 15, piercing: 15 };
                    selectedUnit.baseStats[sk] = Math.max(0, Math.round(toNumber(el.value, 0)));
                } else if (el.dataset.num) {
                    selectedUnit[k] = clamp(Math.round(toNumber(el.value, 0)), 0, 100);
                    if (k === 'trainingPct') syncUnitTrainingLabel(selectedUnit);
                } else {
                    selectedUnit[k] = el.value;
                    if (k === 'training') {
                        const meta = TRAINING_COMBAT_MODS[el.value];
                        if (meta) selectedUnit.trainingPct = meta.pct;
                    }
                }
                app.saveState();
                renderPageWarfare(container, app);
            });
        });

        container.querySelector('#hoi4m-wf-add-slot')?.addEventListener('click', () => {
            if (!Array.isArray(selectedUnit.equipmentSlots)) selectedUnit.equipmentSlots = [];
            const defCat = selectedUnit.type === 'navy' ? 'navy' : selectedUnit.type === 'army' ? 'infantry' : 'aircraft';
            selectedUnit.equipmentSlots.push({
                category: defCat,
                slotKey: 'custom',
                label: '支援/附加装备',
                equipmentName: '',
                blueprintId: '',
                foreignEquipId: '',
                required: defCat === 'navy' ? 4 : defCat === 'aircraft' ? 24 : 100,
                equipped: defCat === 'navy' ? 4 : defCat === 'aircraft' ? 20 : 90,
            });
            app.saveState({ immediate: true });
            renderPageWarfare(container, app);
        });

        container.querySelectorAll('[data-wfslot]').forEach((el) => {
            el.addEventListener('change', () => {
                const [idxStr, k] = el.dataset.wfslot.split(':');
                const sl = selectedUnit.equipmentSlots?.[Number(idxStr)];
                if (!sl) return;
                if (k === 'linkRef') {
                    const val = el.value || '';
                    if (val.startsWith('bp:')) {
                        const id = val.slice(3);
                        const bp = (state.designer?.blueprints || []).find((b) => b.id === id);
                        sl.blueprintId = id;
                        sl.foreignEquipId = '';
                        if (bp?.name) sl.equipmentName = bp.name;
                    } else if (val.startsWith('feq:')) {
                        const id = val.slice(4);
                        const feq = wf.foreignEquipment.find((f) => f.id === id);
                        sl.foreignEquipId = id;
                        sl.blueprintId = '';
                        if (feq?.name) sl.equipmentName = feq.name;
                    } else {
                        sl.blueprintId = '';
                        sl.foreignEquipId = '';
                    }
                } else {
                    sl[k] = (k === 'required' || k === 'equipped') ? Math.max(0, Math.round(toNumber(el.value, 0))) : el.value;
                }
                app.saveState();
                renderPageWarfare(container, app);
            });
        });

        container.querySelectorAll('[data-wfslot-del]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const idx = Number(btn.dataset.wfslotDel);
                selectedUnit.equipmentSlots.splice(idx, 1);
                app.saveState({ immediate: true });
                renderPageWarfare(container, app);
            });
        });

        container.querySelectorAll('[data-wfslot-fill]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const sl = selectedUnit.equipmentSlots?.[Number(btn.dataset.wfslotFill)];
                if (!sl) return;
                const cat = sl.category;
                const need = Math.max(0, Math.round(toNumber(sl.required, 0)) - Math.round(toNumber(sl.equipped, 0)));
                const avail = Math.max(0, Math.round(toNumber(wf.stockpile[cat], 0)));
                const move = Math.min(need, avail);
                if (move <= 0) {
                    showToast(need <= 0 ? '该槽位已满编' : `库存中的该类装备不足（当前 ${avail}）`, 'info');
                    return;
                }
                sl.equipped = Math.round(toNumber(sl.equipped, 0)) + move;
                wf.stockpile[cat] = avail - move;
                app.saveState({ immediate: true });
                showToast(`已从库存补装 +${move}`, 'success');
                renderPageWarfare(container, app);
            });
        });

        container.querySelector('#hoi4m-wfi-del')?.addEventListener('click', () => {
            const delId = selectedUnit.id;
            wf.units = wf.units.filter((u) => u.id !== delId);
            for (const other of wf.units) {
                if (other.targetUnitId === delId) other.targetUnitId = '';
            }
            viewState.selectedUnitId = null;
            app.saveState({ immediate: true });
            renderPageWarfare(container, app);
        });
    }

    // ==================== SVG Pan / Zoom / Drag Counters / Region Edit / Brush ====================
    const svg = container.querySelector('#hoi4m-wf-svg');
    const world = container.querySelector('#hoi4m-wf-world');
    const brushPreview = container.querySelector('#hoi4m-wf-brush-preview');
    const applyTransform = () => {
        if (world) world.setAttribute('transform', `translate(${viewState.x},${viewState.y}) scale(${viewState.scale})`);
        const pctEl = container.querySelector('#hoi4m-wf-zoom-pct');
        if (pctEl) pctEl.textContent = `${Math.round(viewState.scale * 100)}%`;
    };

    container.querySelector('#hoi4m-wf-zoom-in')?.addEventListener('click', () => {
        viewState.scale = clamp(viewState.scale + 0.15, 0.5, 2.4);
        renderPageWarfare(container, app);
    });
    container.querySelector('#hoi4m-wf-zoom-out')?.addEventListener('click', () => {
        viewState.scale = clamp(viewState.scale - 0.15, 0.5, 2.4);
        renderPageWarfare(container, app);
    });
    container.querySelector('#hoi4m-wf-reset-view')?.addEventListener('click', () => {
        viewState.x = 0;
        viewState.y = 0;
        viewState.scale = 1;
        renderPageWarfare(container, app);
    });

    svg?.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.12 : -0.12;
        viewState.scale = clamp(viewState.scale + delta, 0.5, 2.4);
        applyTransform();
    }, { passive: false });

    const toSvgCoords = (clientX, clientY) => {
        const pt = svg.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const ctm = svg.getScreenCTM();
        if (!ctm) return { x: 0, y: 0 };
        const p = pt.matrixTransform(ctm.inverse());
        return {
            x: (p.x - viewState.x) / viewState.scale,
            y: (p.y - viewState.y) / viewState.scale,
        };
    };

    // Right-click vertex handle to delete vertex
    svg?.addEventListener('contextmenu', (e) => {
        if (viewState.mapTool !== 'region_edit') return;
        const vtx = e.target.closest('[data-vertex-idx]');
        if (!vtx || !activeRegion) return;
        e.preventDefault();
        e.stopPropagation();
        const pts = parsePoints(activeRegion.points);
        if (pts.length <= 3) {
            showToast('多边形至少需要保留 3 个顶点', 'warning');
            return;
        }
        pts.splice(Number(vtx.dataset.vertexIdx), 1);
        activeRegion.points = formatPoints(pts);
        app.saveState();
        renderPageWarfare(container, app);
    });

    svg?.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;

        // ---- Mode 1: Freehand Brush Draw ----
        if (viewState.mapTool === 'region_brush') {
            e.preventDefault();
            e.stopPropagation();
            const rawPts = [];
            const pushPt = (clientX, clientY) => {
                const p = toSvgCoords(clientX, clientY);
                const clamped = { x: clamp(p.x, 0, mapW), y: clamp(p.y, 0, mapH) };
                const prev = rawPts[rawPts.length - 1];
                if (!prev || Math.hypot(clamped.x - prev.x, clamped.y - prev.y) >= 4) {
                    rawPts.push(clamped);
                }
            };
            pushPt(e.clientX, e.clientY);
            if (brushPreview) {
                brushPreview.style.display = '';
                brushPreview.setAttribute('points', formatPoints(rawPts));
            }
            const onMove = (ev) => {
                pushPt(ev.clientX, ev.clientY);
                if (brushPreview) brushPreview.setAttribute('points', formatPoints(rawPts));
            };
            const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                if (brushPreview) brushPreview.style.display = 'none';
                if (rawPts.length < 3) return;
                const simplified = simplifyClosedPolygon(rawPts, 9, 44);
                const centroid = computeCentroid(simplified);
                if (viewState.brushMode === 'new' || !activeRegion) {
                    const reg = {
                        id: uid('reg'),
                        name: `新区域 ${wf.regions.length + 1}`,
                        owner: 'neutral',
                        terrain: 'plains',
                        points: formatPoints(simplified),
                        labelX: centroid.x,
                        labelY: centroid.y,
                        customColor: '',
                        opacity: 0.68,
                    };
                    wf.regions.push(reg);
                    viewState.selectedRegionId = reg.id;
                    viewState.brushMode = 'replace';
                    showToast(`已绘制新区域「${reg.name}」（${simplified.length} 顶点）`, 'success');
                } else {
                    activeRegion.points = formatPoints(simplified);
                    activeRegion.labelX = centroid.x;
                    activeRegion.labelY = centroid.y;
                    showToast(`已重绘「${activeRegion.name}」轮廓（${simplified.length} 顶点）`, 'success');
                }
                viewState.inspectorTab = 'region';
                app.saveState({ immediate: true });
                renderPageWarfare(container, app);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
            return;
        }

        // ---- Mode 2: Region Vertex & Body Editing ----
        if (viewState.mapTool === 'region_edit') {
            // 2a. Insert vertex on midpoint click
            const mid = e.target.closest('[data-midpoint-idx]');
            if (mid && activeRegion) {
                e.stopPropagation();
                const idx = Number(mid.dataset.midpointIdx);
                const pts = parsePoints(activeRegion.points);
                const a = pts[idx];
                const b = pts[(idx + 1) % pts.length];
                if (a && b) {
                    pts.splice(idx + 1, 0, { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) });
                    activeRegion.points = formatPoints(pts);
                    app.saveState();
                    renderPageWarfare(container, app);
                }
                return;
            }

            // 2b. Drag vertex handle
            const vtx = e.target.closest('[data-vertex-idx]');
            if (vtx && activeRegion) {
                e.stopPropagation();
                const idx = Number(vtx.dataset.vertexIdx);
                const pts = parsePoints(activeRegion.points);
                const polyEl = svg.querySelector(`[data-region-poly="${activeRegion.id}"]`);
                const onMove = (ev) => {
                    const cur = toSvgCoords(ev.clientX, ev.clientY);
                    pts[idx] = { x: clamp(Math.round(cur.x), 0, mapW), y: clamp(Math.round(cur.y), 0, mapH) };
                    vtx.setAttribute('cx', pts[idx].x);
                    vtx.setAttribute('cy', pts[idx].y);
                    if (polyEl) polyEl.setAttribute('points', formatPoints(pts));
                };
                const onUp = () => {
                    window.removeEventListener('mousemove', onMove);
                    window.removeEventListener('mouseup', onUp);
                    activeRegion.points = formatPoints(pts);
                    app.saveState();
                    renderPageWarfare(container, app);
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
                return;
            }

            // 2c. Select or drag region polygon body
            const regEl = e.target.closest('[data-region-id]');
            if (regEl) {
                e.stopPropagation();
                const regId = regEl.dataset.regionId;
                const reg = regions.find((r) => r.id === regId);
                if (!reg) return;
                const wasSelected = viewState.selectedRegionId === regId;
                viewState.selectedRegionId = regId;
                viewState.inspectorTab = 'region';
                if (!wasSelected) {
                    renderPageWarfare(container, app);
                    return;
                }
                const start = toSvgCoords(e.clientX, e.clientY);
                const origPts = parsePoints(reg.points);
                const origLx = toNumber(reg.labelX, 200);
                const origLy = toNumber(reg.labelY, 150);
                const polyEl = svg.querySelector(`[data-region-poly="${regId}"]`);
                const labelEl = svg.querySelector(`[data-region-label="${regId}"]`);
                let moved = false;
                const onMove = (ev) => {
                    const cur = toSvgCoords(ev.clientX, ev.clientY);
                    const dx = cur.x - start.x;
                    const dy = cur.y - start.y;
                    if (Math.hypot(dx, dy) > 3) moved = true;
                    const shifted = shiftPoints(origPts, dx, dy, mapW, mapH);
                    if (polyEl) polyEl.setAttribute('points', formatPoints(shifted));
                    if (labelEl) {
                        labelEl.setAttribute('x', Math.round(clamp(origLx + dx, 15, mapW - 15)));
                        labelEl.setAttribute('y', Math.round(clamp(origLy + dy, 15, mapH - 15)));
                    }
                    reg.points = formatPoints(shifted);
                    reg.labelX = Math.round(clamp(origLx + dx, 15, mapW - 15));
                    reg.labelY = Math.round(clamp(origLy + dy, 15, mapH - 15));
                };
                const onUp = () => {
                    window.removeEventListener('mousemove', onMove);
                    window.removeEventListener('mouseup', onUp);
                    if (moved) app.saveState();
                    renderPageWarfare(container, app);
                };
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
                return;
            }
        }

        // ---- Mode 3: Unit Counter Drag ----
        const counterEl = e.target.closest('[data-unit-id]');
        if (counterEl && viewState.mapTool === 'select') {
            const unitId = counterEl.dataset.unitId;
            const unit = units.find((u) => u.id === unitId);
            if (!unit) return;
            e.stopPropagation();
            const start = toSvgCoords(e.clientX, e.clientY);
            const ox = start.x - toNumber(unit.x, 200);
            const oy = start.y - toNumber(unit.y, 200);
            let moved = false;
            const onMove = (ev) => {
                const cur = toSvgCoords(ev.clientX, ev.clientY);
                const nx = clamp(cur.x - ox, 36, mapW - 36);
                const ny = clamp(cur.y - oy, 26, mapH - 26);
                if (Math.hypot(nx - unit.x, ny - unit.y) > 3) moved = true;
                unit.x = Math.round(nx);
                unit.y = Math.round(ny);
                counterEl.setAttribute('transform', `translate(${unit.x - 36},${unit.y - 22})`);
            };
            const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
                viewState.selectedUnitId = unit.id;
                viewState.inspectorTab = 'unit';
                if (moved) app.saveState();
                renderPageWarfare(container, app);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
            return;
        }

        // Canvas pan fallback
        const startX = e.clientX;
        const startY = e.clientY;
        const ox = viewState.x;
        const oy = viewState.y;
        const onMove = (ev) => {
            viewState.x = ox + (ev.clientX - startX);
            viewState.y = oy + (ev.clientY - startY);
            applyTransform();
        };
        const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
    });
}

function renderRegionsSvg(regions, selectedRegionId, mapTool) {
    return regions.map((r) => {
        const tm = TERRAIN_META[r.terrain] || TERRAIN_META.plains;
        const fm = WARFARE_FACTIONS[r.owner] || WARFARE_FACTIONS.neutral;
        const isSea = r.terrain === 'sea';
        const isSel = mapTool !== 'select' && r.id === selectedRegionId;
        const fill = r.customColor || (isSea ? tm.fill : fm.bg);
        const opacity = r.opacity !== undefined ? clamp(toNumber(r.opacity, 0.68), 0.15, 1) : (isSea ? 0.72 : 0.65);
        return `
            <g class="hoi4m-wf-region ${isSel ? 'is-selected' : ''}" data-region-id="${escapeHtml(r.id)}" style="cursor:${mapTool === 'region_edit' ? 'pointer' : 'default'};">
                <polygon data-region-poly="${escapeHtml(r.id)}" points="${escapeHtml(r.points)}" fill="${escapeHtml(fill)}" fill-opacity="${opacity}" stroke="${fm.color}" stroke-width="1.6" stroke-dasharray="${isSea ? '6,4' : 'none'}"></polygon>
                <text data-region-label="${escapeHtml(r.id)}" x="${toNumber(r.labelX, 200)}" y="${toNumber(r.labelY, 150)}" text-anchor="middle" fill="rgba(235,242,250,0.78)" font-size="12" font-weight="600" pointer-events="none">${escapeHtml(r.name)}</text>
            </g>`;
    }).join('');
}

function renderRegionEditHandlesSvg(region, scale) {
    const pts = parsePoints(region.points);
    if (!pts.length) return '';
    const vr = clamp(6 / scale, 3.5, 9);
    const mr = clamp(4.2 / scale, 2.5, 6.5);
    const sw = clamp(1.5 / scale, 0.8, 2.2);
    const midpoints = pts.map((a, i) => {
        const b = pts[(i + 1) % pts.length];
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        return `<circle class="hoi4m-wf-midpoint" data-midpoint-idx="${i}" cx="${mx}" cy="${my}" r="${mr}" fill="#38a169" stroke="#0d1722" stroke-width="${sw}"><title>点击插入新顶点</title></circle>`;
    }).join('');
    const vertices = pts.map((p, i) =>
        `<circle class="hoi4m-wf-vertex" data-vertex-idx="${i}" cx="${p.x}" cy="${p.y}" r="${vr}" fill="#f6cf6c" stroke="#0d1722" stroke-width="${sw}"><title>拖动调整顶点 / 右键删除</title></circle>`
    ).join('');
    return `<g class="hoi4m-wf-handles">${midpoints}${vertices}</g>`;
}

function renderMarkersSvg(markers) {
    const iconMap = { capital: '★', port: '⚓', base: '◆', chokepoint: '▲' };
    return markers.map((m) => `
        <g transform="translate(${toNumber(m.x, 500)},${toNumber(m.y, 300)})" pointer-events="none">
            <text x="0" y="4" text-anchor="middle" fill="#f6cf6c" font-size="12">${iconMap[m.type] || '◆'}</text>
            <text x="0" y="16" text-anchor="middle" fill="rgba(255,255,255,0.72)" font-size="10">${escapeHtml(m.name)}</text>
        </g>`).join('');
}

function renderOrderArrowsSvg(units, dimmed = false) {
    const byId = new Map(units.map((u) => [u.id, u]));
    return units.map((u) => {
        const target = u.targetUnitId ? byId.get(u.targetUnitId) : null;
        if (!target || target.id === u.id) return '';
        const ord = WARFARE_ORDERS.find((o) => o.key === u.order) || WARFARE_ORDERS[0];
        return `<line x1="${u.x}" y1="${u.y}" x2="${target.x}" y2="${target.y}" stroke="${ord.color}" stroke-width="2.2" stroke-dasharray="7,5" marker-end="url(#hoi4m-wf-arrow)" opacity="${dimmed ? 0.3 : 0.88}" pointer-events="none"></line>`;
    }).join('');
}

function renderCounterSvg(unit, state, isSelected, dimmed = false) {
    const fm = WARFARE_FACTIONS[unit.faction] || WARFARE_FACTIONS.neutral;
    const tm = WARFARE_UNIT_TYPES[unit.type] || WARFARE_UNIT_TYPES.army;
    const st = computeUnitCombatStats(unit, state);
    const barColor = st.strengthPct >= 75 ? '#58c47d' : st.strengthPct >= 45 ? '#d4a63a' : '#ff6b6b';
    const eqColor = st.equipFillPct >= 90 ? '#63b3ed' : st.equipFillPct >= 65 ? '#f6ad55' : '#ff6b6b';
    const warn = st.warnings.length > 0;
    const x = toNumber(unit.x, 200) - 36;
    const y = toNumber(unit.y, 200) - 22;

    return `
        <g class="hoi4m-wf-counter ${isSelected ? 'is-selected' : ''}" data-unit-id="${escapeHtml(unit.id)}" transform="translate(${x},${y})" opacity="${dimmed ? 0.42 : 1}" style="cursor:${dimmed ? 'inherit' : 'grab'};pointer-events:${dimmed ? 'none' : 'all'};">
            <rect width="72" height="44" rx="5" fill="${fm.bg}" stroke="${isSelected ? '#f6cf6c' : fm.border}" stroke-width="${isSelected ? 2.6 : 1.5}"></rect>
            <rect x="0" y="0" width="72" height="12" rx="4" fill="${fm.color}" fill-opacity="0.9"></rect>
            <text x="5" y="9.5" fill="#fff" font-size="9" font-weight="700">${tm.short} ${escapeHtml(unit.code)}</text>
            ${warn ? `<text x="65" y="10" text-anchor="end" fill="#ffe066" font-size="9.5" font-weight="800">!</text>` : ''}
            <text x="36" y="25" text-anchor="middle" fill="#f1f5f9" font-size="10.5" font-weight="700">战力 ${st.combatPower}</text>
            <rect x="5" y="31" width="62" height="3.5" rx="1.5" fill="rgba(0,0,0,0.45)"></rect>
            <rect x="5" y="31" width="${Math.max(2, Math.round(62 * (st.strengthPct / 100)))}" height="3.5" rx="1.5" fill="${barColor}"></rect>
            <rect x="5" y="37" width="62" height="3.5" rx="1.5" fill="rgba(0,0,0,0.45)"></rect>
            <rect x="5" y="37" width="${Math.max(2, Math.round(62 * (st.equipFillPct / 100)))}" height="3.5" rx="1.5" fill="${eqColor}"></rect>
        </g>
    `;
}

function renderRegionInspector(activeRegion, regions, vs) {
    if (!regions.length) {
        return `
            <div class="hoi4m-list" style="padding:12px;gap:8px;">
                <p class="hoi4m-muted">暂无地图区域。</p>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-primary" id="hoi4m-wfr-new">+ 画笔新建区域</button>
            </div>
        `;
    }
    const r = activeRegion || regions[0];
    const pts = parsePoints(r.points);
    const fm = WARFARE_FACTIONS[r.owner] || WARFARE_FACTIONS.neutral;
    const tm = TERRAIN_META[r.terrain] || TERRAIN_META.plains;
    const colorVal = r.customColor || (r.terrain === 'sea' ? tm.fill : fm.bg);

    return `
        <div class="hoi4m-list" style="padding:10px;gap:8px;">
            <div class="hoi4m-flex-between" style="align-items:center;">
                <strong style="font-size:12.5px;">选择区域</strong>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wfr-new">+ 新建</button>
            </div>
            <select class="hoi4m-select" id="hoi4m-wfr-select">
                ${regions.map((x) => `<option value="${escapeHtml(x.id)}" ${x.id === r.id ? 'selected' : ''}>${escapeHtml(x.name)} (${(WARFARE_FACTIONS[x.owner] || {}).label || x.owner})</option>`).join('')}
            </select>

            <div class="hoi4m-inline-group" style="gap:6px;flex-wrap:wrap;">
                <button type="button" class="hoi4m-btn hoi4m-btn-sm ${vs.mapTool === 'region_brush' && vs.brushMode === 'replace' ? 'hoi4m-btn-primary' : 'hoi4m-btn-secondary'}" id="hoi4m-wfr-brush">
                    <i class="fa-solid fa-paintbrush"></i> 画笔重绘轮廓
                </button>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm ${vs.mapTool === 'region_edit' ? 'hoi4m-btn-primary' : 'hoi4m-btn-secondary'}" id="hoi4m-wfr-vertex">
                    <i class="fa-solid fa-draw-polygon"></i> 顶点微调
                </button>
            </div>

            <div class="hoi4m-field"><label>区域名称</label><input class="hoi4m-input" data-wfr="name" value="${escapeHtml(r.name)}" /></div>
            <div class="hoi4m-grid-2">
                <div class="hoi4m-field">
                    <label>控制阵营</label>
                    <select class="hoi4m-select" data-wfr="owner">
                        ${Object.values(WARFARE_FACTIONS).map((f) => `<option value="${f.key}" ${r.owner === f.key ? 'selected' : ''}>${f.label}</option>`).join('')}
                    </select>
                </div>
                <div class="hoi4m-field">
                    <label>地形类型</label>
                    <select class="hoi4m-select" data-wfr="terrain">
                        ${Object.entries(TERRAIN_META).map(([tk, meta]) => `<option value="${tk}" ${r.terrain === tk ? 'selected' : ''}>${meta.label}</option>`).join('')}
                    </select>
                </div>
            </div>

            <div class="hoi4m-grid-2">
                <div class="hoi4m-field">
                    <label>自定义颜色</label>
                    <div class="hoi4m-inline-group" style="gap:4px;">
                        <input type="color" data-wfr="customColor" value="${escapeHtml(colorVal)}" style="width:36px;height:28px;border:none;background:none;padding:0;cursor:pointer;" />
                        <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wfr-clear-color" title="恢复按阵营/地形默认配色">默认</button>
                    </div>
                </div>
                <div class="hoi4m-field">
                    <label>填充透明度 (${Math.round(toNumber(r.opacity, 0.68) * 100)}%)</label>
                    <input type="range" min="0.15" max="1" step="0.05" data-wfr="opacity" value="${escapeHtml(toNumber(r.opacity, 0.68))}" />
                </div>
            </div>

            <div class="hoi4m-grid-2">
                <div class="hoi4m-field"><label>标签 X</label><input type="number" class="hoi4m-input" data-wfr="labelX" value="${escapeHtml(Math.round(toNumber(r.labelX, 200)))}" /></div>
                <div class="hoi4m-field"><label>标签 Y</label><input type="number" class="hoi4m-input" data-wfr="labelY" value="${escapeHtml(Math.round(toNumber(r.labelY, 150)))}" /></div>
            </div>

            <div class="hoi4m-subcard" style="padding:7px 8px;gap:5px;">
                <div class="hoi4m-muted" style="font-size:11.5px;">当前顶点数：<strong>${pts.length}</strong></div>
                <div class="hoi4m-inline-group" style="flex-wrap:wrap;gap:5px;">
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wfr-simplify">简化轮廓</button>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wfr-center-label">居中标签</button>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wfr-layer-down">底层</button>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wfr-layer-up">顶层</button>
                </div>
            </div>

            <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-danger" id="hoi4m-wfr-del">删除该区域</button>
        </div>
    `;
}

function renderUnitInspector(u, state) {
    const fm = WARFARE_FACTIONS[u.faction] || WARFARE_FACTIONS.neutral;
    const st = computeUnitCombatStats(u, state);
    const bps = state.designer?.blueprints || [];
    const feqList = state.warfare?.foreignEquipment || [];
    const sameCountryFeq = feqList.filter((f) => f.country === u.country);
    const otherFeq = feqList.filter((f) => f.country !== u.country);
    const others = (state.warfare?.units || []).filter((x) => x.id !== u.id);

    return `
        <div class="hoi4m-list" style="padding:10px;gap:8px;">
            <div class="hoi4m-flex-between" style="align-items:center;">
                <span class="hoi4m-badge" style="background:${fm.color};color:#fff;">${fm.label} · ${escapeHtml(u.country)}</span>
                <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-danger" id="hoi4m-wfi-del">删除</button>
            </div>
            <input class="hoi4m-input" data-wfi="name" value="${escapeHtml(u.name)}" placeholder="单位名称" />
            <div class="hoi4m-grid-2">
                <div class="hoi4m-field"><label>简称</label><input class="hoi4m-input" data-wfi="code" value="${escapeHtml(u.code)}" /></div>
                <div class="hoi4m-field"><label>所属国</label><input class="hoi4m-input" data-wfi="country" value="${escapeHtml(u.country)}" /></div>
                <div class="hoi4m-field">
                    <label>阵营</label>
                    <select class="hoi4m-select" data-wfi="faction">
                        ${Object.values(WARFARE_FACTIONS).filter((x) => x.key !== 'neutral').map((f) => `<option value="${f.key}" ${u.faction === f.key ? 'selected' : ''}>${f.label}</option>`).join('')}
                    </select>
                </div>
                <div class="hoi4m-field">
                    <label>军种</label>
                    <select class="hoi4m-select" data-wfi="type">
                        ${Object.values(WARFARE_UNIT_TYPES).map((t) => `<option value="${t.key}" ${u.type === t.key ? 'selected' : ''}>${t.label}</option>`).join('')}
                    </select>
                </div>
            </div>

            <!-- 硬公式战力计算板 -->
            <div class="hoi4m-subcard" style="border-color:${st.warnings.length ? 'rgba(201,56,56,0.7)' : 'rgba(63,157,95,0.6)'};">
                <div class="hoi4m-flex-between"><strong>综合有效战力：${st.combatPower}</strong><span class="hoi4m-muted">${st.totalMultPct}%</span></div>
                <div style="font-size:11.5px;display:flex;gap:8px;flex-wrap:wrap;">
                    <span>攻 <strong>${st.attack}</strong></span>
                    <span>防 <strong>${st.defense}</strong></span>
                    <span>甲 <strong>${st.armor}</strong></span>
                    <span>穿 <strong>${st.piercing}</strong></span>
                </div>
                <div style="font-size:11.5px;color:#cbd5e1;">
                    齐装 ${st.equipFillPct}%（${st.equipPenaltyPct}%）· 训练 ${st.trainingPct}%（${st.trainingModPct >= 0 ? '+' : ''}${st.trainingModPct}%）· 士气 ${st.morale}（${st.moraleModPct >= 0 ? '+' : ''}${st.moraleModPct}%）${st.satBonusPct ? ` · 天基 +${st.satBonusPct}%` : ''}
                </div>
                ${st.warnings.length ? `<div class="hoi4m-text-danger" style="font-size:11.5px;">⚠ ${escapeHtml(st.warnings.join('；'))}</div>` : '<div class="hoi4m-text-ok" style="font-size:11.5px;">✓ 编制满装、士气良好，无惩罚</div>'}
            </div>

            <!-- 作战指令 -->
            <div class="hoi4m-field">
                <label>作战指令</label>
                <select class="hoi4m-select" data-wfi="order">
                    ${WARFARE_ORDERS.map((o) => `<option value="${o.key}" ${u.order === o.key ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
                </select>
            </div>
            <div class="hoi4m-field">
                <label>指向目标单位（在地图绘制虚线箭头）</label>
                <select class="hoi4m-select" data-wfi="targetUnitId">
                    <option value="">无指向目标</option>
                    ${others.map((x) => `<option value="${escapeHtml(x.id)}" ${u.targetUnitId === x.id ? 'selected' : ''}>[${(WARFARE_FACTIONS[x.faction] || {}).label || ''}] ${escapeHtml(x.country)}·${escapeHtml(x.name)}</option>`).join('')}
                </select>
            </div>
            <div class="hoi4m-field"><label>指令/目标备注</label><input class="hoi4m-input" data-wfi="targetDesc" value="${escapeHtml(u.targetDesc || '')}" placeholder="如 夺取制海权 / 增援首都防线" /></div>

            <!-- 训练 / 士气 / 满编 -->
            <div class="hoi4m-grid-2">
                <div class="hoi4m-field">
                    <label>训练等级</label>
                    <select class="hoi4m-select" data-wfi="training">
                        ${TRAINING_LEVELS.map((lv) => `<option value="${escapeHtml(lv)}" ${u.training === lv ? 'selected' : ''}>${escapeHtml(lv)}</option>`).join('')}
                    </select>
                </div>
                <div class="hoi4m-field"><label>训练度 (%)</label><input type="number" min="0" max="100" class="hoi4m-input" data-wfi="trainingPct" data-num="1" value="${escapeHtml(Math.round(toNumber(u.trainingPct, 70)))}" /></div>
                <div class="hoi4m-field"><label>士气 (%)</label><input type="number" min="0" max="100" class="hoi4m-input" data-wfi="morale" data-num="1" value="${escapeHtml(Math.round(toNumber(u.morale, 80)))}" /></div>
                <div class="hoi4m-field"><label>人员满编 (%)</label><input type="number" min="1" max="100" class="hoi4m-input" data-wfi="strengthPct" data-num="1" value="${escapeHtml(Math.round(toNumber(u.strengthPct, 100)))}" /></div>
            </div>

            <!-- 多槽位武器装备（联动页面 8 图纸 & 外军装备图鉴） -->
            <div class="hoi4m-sub-section" style="margin-top:4px;padding-top:6px;">
                <div class="hoi4m-flex-between" style="align-items:center;">
                    <strong style="font-size:12px;">武器装备编制（${(u.equipmentSlots || []).length} 槽）</strong>
                    <button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-secondary" id="hoi4m-wf-add-slot">+ 装备槽</button>
                </div>
                ${(u.equipmentSlots || []).map((sl, si) => {
                    const pct = sl.required > 0 ? Math.min(100, Math.round((toNumber(sl.equipped, 0) / toNumber(sl.required, 1)) * 100)) : 100;
                    const curRef = sl.blueprintId ? `bp:${sl.blueprintId}` : (sl.foreignEquipId ? `feq:${sl.foreignEquipId}` : '');
                    const matchBps = bps.filter((b) => b.category === sl.category);
                    const bpOptions = (matchBps.length ? matchBps : bps).map((b) =>
                        `<option value="bp:${escapeHtml(b.id)}" ${curRef === `bp:${b.id}` ? 'selected' : ''}>[图纸] ${escapeHtml(b.name)} (攻${b.stats?.attack ?? 0}/防${b.stats?.defense ?? 0})</option>`
                    ).join('');
                    const selfFeqOpts = sameCountryFeq.map((f) =>
                        `<option value="feq:${escapeHtml(f.id)}" ${curRef === `feq:${f.id}` ? 'selected' : ''}>[${escapeHtml(f.country)}] ${escapeHtml(f.name)} (攻${f.stats?.attack ?? 0}/防${f.stats?.defense ?? 0})</option>`
                    ).join('');
                    const otherFeqOpts = otherFeq.map((f) =>
                        `<option value="feq:${escapeHtml(f.id)}" ${curRef === `feq:${f.id}` ? 'selected' : ''}>[${escapeHtml(f.country)}] ${escapeHtml(f.name)}</option>`
                    ).join('');
                    return `
                    <div class="hoi4m-subcard" style="margin-top:6px;padding:6px 8px;gap:5px;">
                        <div class="hoi4m-flex-between" style="align-items:center;gap:4px;">
                            <input class="hoi4m-input" style="font-size:11.5px;font-weight:600;padding:2px 5px;flex:1;" data-wfslot="${si}:label" value="${escapeHtml(sl.label)}" placeholder="槽位名" />
                            <span style="font-size:11px;" class="hoi4m-muted">${pct}%</span>
                            ${u.faction === 'self' ? `<button type="button" class="hoi4m-btn hoi4m-btn-sm hoi4m-btn-ok" data-wfslot-fill="${si}" style="padding:1px 5px;font-size:11px;">补装</button>` : ''}
                            <button type="button" class="hoi4m-icon-btn" data-wfslot-del="${si}" title="移除该装备槽">✕</button>
                        </div>
                        <input class="hoi4m-input" style="font-size:11.5px;padding:2px 5px;" data-wfslot="${si}:equipmentName" value="${escapeHtml(sl.equipmentName || '')}" placeholder="具体装备型号（如 99A主战坦克 / M1A2 SEPv3）" />
                        <div class="hoi4m-row-item" style="gap:4px;">
                            <select class="hoi4m-select" style="width:80px;font-size:11px;padding:2px 3px;" data-wfslot="${si}:category">
                                ${Object.entries(EQUIP_CAT_LABELS).map(([ck, cl]) => `<option value="${ck}" ${sl.category === ck ? 'selected' : ''}>${cl}</option>`).join('')}
                            </select>
                            <input type="number" min="0" class="hoi4m-input hoi4m-w-xs" data-wfslot="${si}:equipped" value="${escapeHtml(Math.round(toNumber(sl.equipped, 0)))}" title="已装备数量" />
                            <span>/</span>
                            <input type="number" min="1" class="hoi4m-input hoi4m-w-xs" data-wfslot="${si}:required" value="${escapeHtml(Math.round(toNumber(sl.required, 1)))}" title="满编需求数量" />
                        </div>
                        <select class="hoi4m-select" style="font-size:11.5px;" data-wfslot="${si}:linkRef">
                            <option value="">默认时代基准（未绑定数值来源）</option>
                            ${u.faction === 'self'
                                ? `${bpOptions ? `<optgroup label="页面 8 自研图纸">${bpOptions}</optgroup>` : ''}${selfFeqOpts || otherFeqOpts ? `<optgroup label="外军装备参考">${selfFeqOpts}${otherFeqOpts}</optgroup>` : ''}`
                                : `${selfFeqOpts ? `<optgroup label="${escapeHtml(u.country)}专属装备">${selfFeqOpts}</optgroup>` : ''}${otherFeqOpts ? `<optgroup label="其他国家装备">${otherFeqOpts}</optgroup>` : ''}${bpOptions ? `<optgroup label="我方图纸参考">${bpOptions}</optgroup>` : ''}`}
                        </select>
                        <div class="hoi4m-progress"><div class="hoi4m-progress-bar" style="width:${pct}%;background:${pct < 90 ? '#d96b27' : '#3f9d5f'}"></div></div>
                    </div>`;
                }).join('')}
            </div>

            <div class="hoi4m-sub-section" style="margin-top:4px;padding-top:6px;">
                <strong style="font-size:12px;">基准战力（无绑定图纸/外军装备时回退）</strong>
                <div class="hoi4m-grid-4" style="margin-top:4px;">
                    <div class="hoi4m-field"><label>攻</label><input type="number" class="hoi4m-input" data-wfi="baseStats.attack" value="${escapeHtml(u.baseStats?.attack ?? 20)}" /></div>
                    <div class="hoi4m-field"><label>防</label><input type="number" class="hoi4m-input" data-wfi="baseStats.defense" value="${escapeHtml(u.baseStats?.defense ?? 18)}" /></div>
                    <div class="hoi4m-field"><label>甲</label><input type="number" class="hoi4m-input" data-wfi="baseStats.armor" value="${escapeHtml(u.baseStats?.armor ?? 15)}" /></div>
                    <div class="hoi4m-field"><label>穿</label><input type="number" class="hoi4m-input" data-wfi="baseStats.piercing" value="${escapeHtml(u.baseStats?.piercing ?? 15)}" /></div>
                </div>
            </div>
        </div>
    `;
}

function outcomeLabel(outcome) {
    return {
        victory: '大胜',
        advantage: '占优',
        stalemate: '胶着',
        setback: '受挫',
        defeat: '失利',
    }[outcome] || outcome || '未知';
}
