/**
 * ST-HOI4-Manager - SillyTavern Chat Lorebook multi-entry Markdown sync
 */

import {
    CONSCRIPTION_LAWS,
    DEFCON_LEVELS,
    ECONOMY_MOBILIZATION_LAWS,
    ESPIONAGE_OPERATION_TYPES,
    LOREBOOK_ENTRY_KEYS,
    LOREBOOK_ENTRY_PREFIX,
    ORGANIZATION_TYPES,
    SPACE_MILESTONE_DEFS,
    TRADE_LAWS,
} from './constants.js';
import { collectCountryPositiveBuffs, computeUnitCombatStats, estimateEspionageSuccessPct, getAgencyTier, getEffectiveDailyPP, getEffectiveTotalResearchSlots, getFactoryUsage, getCurrentFocusNode, getSatelliteIntelTier, getSpecialFacilityBonuses, getTotalResearchSpeedBonus } from './engine.js';
import { getSTContext } from './state.js';

function sanitizeName(name) {
    return String(name || 'chat').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 48);
}

function buildLorebookSections(state) {
    const defcon = DEFCON_LEVELS[state.settings?.defconLevel] || DEFCON_LEVELS[5];
    const allConstant = state.settings?.allConstant !== false;
    const ov = state.overview || {};
    const ec = state.economy || {};
    const usage = getFactoryUsage(state);
    const activeFocus = getCurrentFocusNode(state);
    const spirits = (ov.nationalSpirits || []).map((s) => `- ${s.name}[${s.type === 'pos' ? '正面' : s.type === 'neg' ? '负面' : '复合'}]${s.effect ? `：${s.effect}` : ''}`).join('\n') || '- 无';
    const overlords = (state.diplomacy?.overlords || []).map((x) => `${x.name}[${x.controlLevel || '宗主'}]${x.note ? `（${x.note}）` : ''}`).join('；') || '无（独立自主）';
    const allies = (state.diplomacy?.allies || []).map((x) => `${x.name}${x.note ? `（${x.note}）` : ''}`).join('；') || '无';
    const rivals = (state.diplomacy?.rivals || []).map((x) => `${x.name}${x.note ? `（${x.note}）` : ''}`).join('；') || '无';
    const atWar = (state.diplomacy?.atWar || []).map((x) => `${x.name}${x.note ? `（${x.note}）` : ''}`).join('；') || '无';

    const branchesMd = (state.military?.branches || [])
        .map((b) => `- **${b.name}**（兵力：${b.personnel || '未知'}｜素质：${b.training || '未知'}｜装备：${b.equipmentLevel || '未知'}）\n  - 配置：${b.composition || '无'}${b.notes ? `\n  - 备注：${b.notes}` : ''}`)
        .join('\n') || '- 无';
    const advMd = (state.military?.advancedWeapons || [])
        .map((w) => `- ${w.name}${w.desc ? `：${w.desc}` : ''}`)
        .join('\n') || '- 无';
    const bpMd = (state.designer?.blueprints || [])
        .map((bp) => `- **${bp.name}** [${bp.category}]：${(bp.modules || []).map((m) => `${m.slot}=${m.name}`).join(' / ')}`)
        .join('\n') || '- 暂无自定义装备图纸';
    const warfareUnits = state.warfare?.units || [];
    const warfareRegions = state.warfare?.regions || [];
    const warfareRegionLine = warfareRegions.length
        ? `- 战区【${state.warfare?.mapTitle || '当前战区'}】区域控制：${warfareRegions.map((r) => `${r.name}[${r.owner}]`).join('、')}\n`
        : '';
    const spk = state.warfare?.stockpile || {};
    const feqList = state.warfare?.foreignEquipment || [];
    const feqLine = feqList.length
        ? `- 外军已知装备型号：${[...new Set(feqList.map((f) => `${f.country}[${f.name}]`))].slice(0, 24).join('、')}\n`
        : '';
    const stockpileLine = `- 军备库存：步兵武器 ${Math.round(spk.infantry || 0)}｜坦克装甲 ${Math.round(spk.tank || 0)}｜海军舰艇 ${Math.round(spk.navy || 0)}｜航空飞机 ${Math.round(spk.aircraft || 0)}\n`;
    const warfareMd = warfareUnits.length
        ? `${warfareRegionLine}${stockpileLine}${feqLine}${warfareUnits.slice(0, 60).map((u) => {
            const st = computeUnitCombatStats(u, state);
            const warn = st.warnings.length ? ` ⚠${st.warnings.join('/')}` : '';
            const eqNames = (u.equipmentSlots || []).map((s) => s.equipmentName).filter(Boolean).slice(0, 4).join('/');
            return `- [${u.faction}/${u.type}] ${u.country}·**${u.name}**(${u.code})｜战力 ${st.combatPower}｜齐装 ${st.equipFillPct}% / 训练 ${st.trainingPct}% / 士气 ${st.morale}${eqNames ? `｜配装:${eqNames}` : ''}｜指令:${u.order}${u.targetDesc ? `(${u.targetDesc})` : ''}${warn}`;
        }).join('\n')}`
        : `${warfareRegionLine}${stockpileLine}${feqLine}- 尚未生成战区兵牌`;
    const latestBattle = state.warfare?.battleLog?.[0];
    const battleMd = latestBattle ? `- 最近战报 [${latestBattle.date}] **${latestBattle.title}**（${latestBattle.outcome}）：${latestBattle.summary}` : '';

    const activeTech = (state.research?.active || [])
        .map((t) => `- ${t.name}（${Math.round(t.progressDays || 0)}/${t.totalDays} 天）${t.desc ? `：${t.desc}` : ''}`)
        .join('\n');
    const treeActive = (state.techTree?.nodes || [])
        .filter((n) => n.status === 'active')
        .map((n) => `- [科技树] ${n.title}（${Math.round(n.progressDays || 0)}/${n.days} 天）`)
        .join('\n');
    const activeResearchBlock = [activeTech, treeActive].filter(Boolean).join('\n') || '- 无';
    const treeDone = (state.techTree?.nodes || [])
        .filter((n) => n.status === 'completed')
        .map((n) => n.title)
        .join('、') || '无';
    const doneTech = (state.research?.completed || []).slice(0, 12).map((t) => t.name).join('、') || '无';
    const agencyTier = getAgencyTier(state.espionage?.agencyLevel || 1);
    const unlockedOps = ESPIONAGE_OPERATION_TYPES.filter((t) => t.minLevel <= agencyTier.level).map((t) => t.key).join('、');
    const opsMd = (state.espionage?.operations || [])
        .map((o) => {
            const pct = estimateEspionageSuccessPct(agencyTier.level, o.targetLevel ?? 3);
            return `- ${o.target}(难度Lv.${o.targetLevel ?? 3})｜${o.type}｜成功率约 ${pct}%｜${o.status === 'completed' ? '已完成' : '执行中'}（${o.note || ''}）`;
        })
        .join('\n') || '- 无';
    const foreignAgMd = (state.espionage?.foreignAgencies || [])
        .map((fa) => `- **${fa.country}** [${fa.relation || '在场'}]：${fa.agencyName || '未命名机构'}（Lv.${fa.level || 1}）${fa.note ? `｜${fa.note}` : ''}`)
        .join('\n') || '- 无';
    const cabinetMd = (state.cabinet || [])
        .map((c) => `- **${c.roleTitle}**：${c.name || '空缺'}${c.specialTrait ? `（★${c.specialTrait}）` : ''}（+${c.positiveTrait || '无'} / -${c.negativeTrait || '无'}）`)
        .join('\n');
    const acq = state.acquisitions || {};
    const ownedOrgsMd = (acq.owned || [])
        .map((o) => {
            const tLabel = ORGANIZATION_TYPES.find((t) => t.key === o.type)?.label || o.type || '综合组织';
            const owner = o.ownership === 'state' ? '国家管辖(间接听命)' : `玩家私人控股(控制力 ${Math.round(o.controlPct || 35)}%)`;
            return `- **${o.name}** [${tLabel}｜${owner}]${o.leaderName ? ` 负责人:${o.leaderName}` : ''}：${o.buff || ''}`;
        })
        .join('\n') || '- 无';
    const mioMd = (state.mios || [])
        .map((m) => {
            const unlocked = (m.talents || []).filter((t) => t.unlocked).map((t) => `${t.name}(${t.effect})`).join('、') || '无';
            return `- **${m.name}** Lv.${m.level || 1}（${m.specialty || '综合'}｜绑定：${m.boundTo || '未绑定'}）｜已解锁天赋：${unlocked}`;
        })
        .join('\n') || '- 无';

    const projMd = (state.industry?.civilianProjects || [])
        .map((p) => `- [${p.type === 'megaproject' ? '超级工程' : '民用'}] **${p.name}**（民工 ${p.civFactories}｜${p.status === 'completed' ? '已竣工' : `${Math.round(p.progressDays || 0)}/${p.totalDays} 天`}）${p.buff ? `｜Buff：${p.buff}` : ''}`)
        .join('\n') || '- 无';
    const linesMd = (state.industry?.militaryLines || [])
        .map((l) => `- **${l.blueprintName || '未命名'}**（军工 ${l.milFactories}｜累计产出 ${l.totalProduced || 0}｜${l.status === 'active' ? '生产中' : '暂停'}）`)
        .join('\n') || '- 无';
    const buffsMd = (state.industry?.completedBuffs || []).map((b) => `- ${b}`).join('\n') || '- 无';

    const issuesMd = (state.issues || [])
        .map((i) => `- **${i.title}** [${i.severity || 'medium'}]：${i.desc || ''}`)
        .join('\n') || '- 无';
    const cw = state.focusTree?.civilWar || { status: 'none' };
    const cwLabel = { none: '无', active: '内战进行中', won: '内战已胜（后续关键国策免负面事件）', lost: '内战失败（国策锁死）' }[cw.status] || '无';
    const activeTreeNodes = state.focusTree?.activeTree === 'hidden' ? (state.focusTree?.hiddenNodes || []) : (state.focusTree?.nodes || []);
    const doneMainFocuses = (state.focusTree?.nodes || []).filter((n) => n.status === 'completed');
    const doneHiddenFocuses = (state.focusTree?.hiddenNodes || []).filter((n) => n.status === 'completed');
    const doneFocuses = [
        ...doneMainFocuses.map((n) => `[主线]${n.title}${n.effect ? `(${n.effect})` : ''}`),
        ...doneHiddenFocuses.map((n) => `[隐藏]${n.title}${n.effect ? `(${n.effect})` : ''}`),
    ].join('、') || '无';
    const availFocuses = activeTreeNodes
        .filter((n) => n.status === 'available')
        .slice(0, 8)
        .map((n) => n.title)
        .join('、') || '无';
    const buffStats = collectCountryPositiveBuffs(state);
    const ppDaily = getEffectiveDailyPP(state);
    const buffSummaryLine = buffStats.total
        ? `${buffStats.total} 项生效（${buffStats.categories.map((c) => `${c.label}:${c.items.length}`).join(' / ')}）`
        : '暂无';

    const msLabels = (state.space?.milestones || [])
        .map((k) => SPACE_MILESTONE_DEFS.find((d) => d.key === k)?.label || k)
        .join('、') || '无';
    const satTier = getSatelliteIntelTier(state.space?.satellitesInOrbit || 0, Boolean(state.space?.shareIntelWithAllies));
    const spaceMd = state.space?.unlocked || state.space?.forceUnlocked
        ? `- 航天机构：${state.space.agencyName || '未命名'}｜航天占用民工：${state.space.civFactories || 0} 座｜太空科研加成：+${state.space.researchBonusPct || 0}%\n- 在轨卫星数：**${state.space.satellitesInOrbit || 0} 颗**（${satTier.label}｜情报加成 +${satTier.intelBonusPct}% / 军队协同 +${satTier.militaryBonusPct}%）：${satTier.desc}\n- 盟友实时天基情报共享：${state.space.shareIntelWithAllies ? '已开启（盟友海陆空军同步获得加成）' : '未开启'}\n- 已达成里程碑：${msLabels}\n### 运载火箭\n${(state.space.rockets || []).map((r) => `- ${r.name}（${r.fuelType || ''}｜LEO ${r.payloadTons || '?'}吨${r.gtoPayloadTons ? `/GTO ${r.gtoPayloadTons}吨` : ''}｜${r.reusability || ''}｜${r.status || '现役'}）`).join('\n') || '- 无'}\n### 探测器与飞船\n${(state.space.probes || []).map((p) => `- ${p.name} [${p.type || ''}]（${p.powerSource || ''}｜载荷：${p.instruments || '无'}）`).join('\n') || '- 无'}\n### 发射场、空间站与星座设施\n${(state.space.facilities || []).map((f) => `- ${f.name} [${f.type || ''}]（${f.location || ''}｜${f.capacity || ''}｜${f.status || ''}）：${f.effect || ''}`).join('\n') || '- 无'}\n### 发射任务\n${(state.space.missions || []).map((m) => `- ${m.name} → ${m.target} [${m.phase || ''}]（${m.crewCount > 0 ? `载人${m.crewCount}人｜` : ''}${m.status === 'completed' ? '已完成' : `${Math.round(m.progressDays || 0)}/${m.totalDays} 天`}）`).join('\n') || '- 无'}\n### 外星前哨站\n${(state.space.outposts || []).map((o) => `- ${o.name}：${o.effect}`).join('\n') || '- 无'}`
        : `当前未解锁（${state.space?.lockReason || '工业/科技水平不足'}）`;

    const logMd = (state.historyLog || []).slice(0, 10).map((l) => `- [${l.date}] ${l.text}`).join('\n') || '- 暂无';
    const consLaw = CONSCRIPTION_LAWS.find((x) => x.key === state.laws?.conscription)?.label || '志愿兵制';
    const econLaw = ECONOMY_MOBILIZATION_LAWS.find((x) => x.key === state.laws?.economyMob)?.label || '民用经济';
    const tradeLaw = TRADE_LAWS.find((x) => x.key === state.laws?.trade)?.label || '出口导向';
    const orgsMd = (state.diplomacy?.organizations || []).map((o) => `${o.name}(${o.role || '成员'})`).join('；') || '无';
    const sancMd = (state.diplomacy?.sanctions || []).map((s) => `[${s.direction === 'imposed' ? '发起' : '被制裁'}]${s.target}:${s.content || ''}`).join('；') || '无';
    const trtMd = (state.diplomacy?.treaties || []).map((t) => `${t.name}(${t.partners || ''})`).join('；') || '无';
    const activeDecMd = (state.decisions || [])
        .filter((d) => d.status === 'active')
        .map((d) => `- **${d.title}**（进度 ${Math.round(d.progressDays || 0)}/${d.durationDays || 30} 天）${d.effectText ? `：${d.effectText}` : ''}`)
        .join('\n') || '- 无';
    const spFacMd = (state.specialProjects?.facilities || []).map((f) => `- ${f.name} [${f.status === 'active' ? '运行中' : f.status === 'building' ? `建设中 ${Math.round(f.progressDays || 0)}/${f.totalDays}天` : '规划'}]`).join('\n') || '- 无';
    const spProjMd = (state.specialProjects?.projects || []).filter((p) => p.status !== 'available').map((p) => `- **${p.name}** [${p.phase === 'completed' ? '已定型' : p.phase === 'prototype' ? '原型试制(请AI视情推演试验/事故/泄密事件!)' : '理论立项'}]：${p.effect || p.desc || ''}${p.phase === 'prototype' && p.prototypeNote ? `｜原型风险提示：${p.prototypeNote}` : ''}`).join('\n') || '- 无';
    const newsMd = (state.worldNews || []).slice(0, 3).map((n) => `- [${n.date}]《${n.headline}》(${n.source})`).join('\n') || '- 暂无';

    return [
        {
            comment: LOREBOOK_ENTRY_KEYS.defcon,
            keys: ['DEFCON', '战备', '核战', '国际局势', '间谍'],
            constant: true,
            order: 90,
            content: `# 全球态势与 ${defcon.code}（${defcon.label}）\n请严格按照以下世界氛围与行动准则进行推演：\n\n${defcon.prompt}`,
        },
        {
            comment: LOREBOOK_ENTRY_KEYS.overview,
            keys: [ov.countryName || '国家', '总览', '外交', '盟友', '政体', '领导人'],
            constant: true,
            order: 91,
            content: `# 国家总览：${ov.countryName || state.settings?.countryName || '未命名'}\n- 剧本时间：${ov.date || state.settings?.scenarioDate}\n- 领导人：${ov.leader || '未知'}｜政体：${ov.government || '未知'}\n- 执政派系与意识形态：${ov.rulingParty || '未知'} / ${ov.ideology || '未知'}\n- 稳定度：${ov.stability}%｜战争支持度：${ov.warSupport}%｜政治点数 (PP)：${ov.politicalPower}（基础 +${ppDaily.base}/天，稳定度修正 ×${ppDaily.stabilityFactor} → 实际 +${ppDaily.effective}/天）\n- 现行法令：征兵【${consLaw}】｜经济动员【${econLaw}】｜贸易【${tradeLaw}】\n- 全球紧张度：${state.diplomacy?.worldTension ?? 25}%\n- 国家正面 BUFF 统计：${buffSummaryLine}\n\n## 核心国家精神\n${spirits}\n\n## 外交状态、国际组织与条约\n- 宗主国：${overlords}\n- 盟友：${allies}\n- 竞争对手：${rivals}\n- 交战国：${atWar}\n- 国际组织：${orgsMd}\n- 制裁与禁运：${sancMd}\n- 外交条约/军贸：${trtMd}`,
        },
        {
            comment: LOREBOOK_ENTRY_KEYS.economy,
            keys: ['经济', 'GDP', '财政', '预算', '工厂', '民工', '军工', '工业', '超级工程', '建设', '产能', '通胀', '债务', '贸易', '收购', '控股', '资金', '公司'],
            constant: allConstant,
            order: 92,
            content: `# 经济、工业与超级工程\n- GDP：${ec.gdp || '未知'}${ec.gdpNote ? `（${ec.gdpNote}）` : ''}｜增速：${ec.growthRate || '未知'}｜${ec.debtRatio || ''}\n- 工业水平：${ec.industrialLevel || '未知'}｜经济状态：${ec.economyState || '未知'}\n- 民用工厂：总 ${usage.totalCiv}（占用 ${usage.usedCiv} / 空闲 ${usage.freeCiv}）\n- 军用工厂：总 ${usage.totalMil}（占用 ${usage.usedMil} / 空闲 ${usage.freeMil}）\n${ec.notes ? `- 备注：${ec.notes}\n` : ''}\n## 民用建设与超级工程\n${projMd}\n\n## 军工生产线\n${linesMd}\n\n## 已生效工程 Buff\n${buffsMd}\n\n## 私人资金与已收购/控股组织\n- 玩家可用资金：${acq.cash ?? 0} ${acq.currencyName || '亿日元'}｜汇率：${acq.cashPerPP || 1} ${acq.currencyName || '亿日元'} ↔ 1 PP\n- 世界异常/灵能现象：${acq.anomalyEnabled ? '存在（已解锁异常收容和控制机构）' : '无'}\n${ownedOrgsMd}`,
        },
        {
            comment: LOREBOOK_ENTRY_KEYS.military,
            keys: ['军事', '军队', '陆军', '海军', '空军', '太空军', '战区', '舰队', '集团军', '兵牌', '前线', '防线', '补给', '缺装', '士气', '导弹', '核武', '核弹', '装备', '战争', '打仗', '进攻', '防空', '增兵', '演习'],
            constant: allConstant,
            order: 93,
            content: `# 军事力量、装备与核武储备\n## 各军种编制\n${branchesMd}\n\n## 高级军备\n${advMd}\n\n## 核武储备\n- 状态：${state.military?.nukes?.status || '未知'}｜弹头数：${state.military?.nukes?.warheads ?? 0}\n- 制裁状态：${state.military?.nukes?.sanctioned ? `遭到严厉国际制裁（${state.military.nukes.sanctionNote || '核扩散'}）` : '无'}\n\n## 自定义装备图纸\n${bpMd}\n\n## 战区态势与兵牌编制（交战面板）\n${warfareMd}${battleMd ? `\n${battleMd}` : ''}`,
        },
        {
            comment: LOREBOOK_ENTRY_KEYS.research,
            keys: ['科研', '科技', '研发', '间谍', '情报', '渗透', '特工', '内阁', '部长', '总理', '会议', '军工巨头', 'CIO', 'CIA', '摩萨德', '国安'],
            constant: allConstant,
            order: 94,
            content: `# 科研、情报、特殊计划与内阁巨头\n## 科研项目（科研槽 ${getEffectiveTotalResearchSlots(state)}［基础 ${state.research?.totalSlots || 0} + 实验设施 ${getSpecialFacilityBonuses(state).extraResearchSlots}］｜总科研加成 +${getTotalResearchSpeedBonus(state)}%）\n${activeResearchBlock}\n- 科技树已解锁：${treeDone}\n- 已掌握代表科技：${doneTech}\n\n## 特殊计划 (Special Projects｜突破点 ${state.specialProjects?.breakthroughPoints ?? 0})\n${spFacMd}\n${spProjMd}\n\n## 情报与间谍\n- 情报机构：${state.espionage?.agencyName || '未命名'}（Lv.${agencyTier.level}「${agencyTier.title}」｜基础成功率 ${agencyTier.baseSuccessPct}%｜可用间谍 ${state.espionage?.availableSpies || 0}）\n- 已解锁任务：${unlockedOps}（低等级机构对抗高等级大国成功率会大幅压制）\n- 工作重心：${state.espionage?.focus || '无'}\n- 敌国行动：${state.espionage?.enemyActions || '无'}\n${opsMd}\n### 在场国家情报机构与等级\n${foreignAgMd}\n\n## 内阁成员\n${cabinetMd}\n\n## 军工巨头 (MIO)\n${mioMd}`,
        },
        {
            comment: LOREBOOK_ENTRY_KEYS.focus,
            keys: ['国策', '社会撕裂', '内战', '问题', '政治', '抗议', '罢工', '决议', '法令', '动员', '维稳'],
            constant: true,
            order: 95,
            content: `# 国策路线、社会撕裂与国内问题\n- 当前国策树：${state.focusTree?.activeTree === 'hidden' ? `隐藏路线（${state.focusTree?.hiddenTreeName || '未命名'}）` : '常规主线'}\n- 正在推进国策：${activeFocus ? `${activeFocus.title}（剩余 ${Math.max(0, Math.round((activeFocus.days || 70) - (activeFocus.progressDays || 0)))} 天）` : '无'}\n- 当前可选待点国策：${availFocuses}\n- 社会撕裂度：${Math.round(state.focusTree?.socialRift || 0)}%｜内战状态：${cwLabel}\n- 已完成国策：${doneFocuses}\n${state.focusTree?.pendingEvent ? `- 待处理关键事件：${state.focusTree.pendingEvent.title}（需 ${state.focusTree.pendingEvent.ppCost} PP）\n` : ''}\n## 正在执行的国家决议\n${activeDecMd}\n\n## 国内面临的问题\n${issuesMd}`,
        },
        {
            comment: LOREBOOK_ENTRY_KEYS.space,
            keys: ['太空', '航天', '火箭', '探测器', '卫星', '发射', '轨道', '月球', '火星', '前哨站', '历史', '事件'],
            constant: allConstant,
            order: 96,
            content: `# 太空计划、全球头条与历史日志\n${spaceMd}\n\n## 最新全球新闻头条\n${newsMd}\n\n## 近期历史事件日志\n${logMd}`,
        },
    ];
}

export function buildCompactStateSummary(state) {
    return buildLorebookSections(state)
        .filter((s) => !s.comment.includes('DEFCON'))
        .map((s) => s.content)
        .join('\n\n---\n\n');
}

async function resolveWorldInfoModule() {
    const ctx = getSTContext();
    if (ctx && typeof ctx.loadWorldInfo === 'function' && typeof ctx.saveWorldInfo === 'function') {
        return {
            loadWorldInfo: ctx.loadWorldInfo.bind(ctx),
            saveWorldInfo: ctx.saveWorldInfo.bind(ctx),
            createNewWorldInfo: ctx.createNewWorldInfo ? ctx.createNewWorldInfo.bind(ctx) : null,
            updateWorldInfoList: ctx.updateWorldInfoList ? ctx.updateWorldInfoList.bind(ctx) : null,
            ctx,
        };
    }
    try {
        // Fallback for older SillyTavern builds where helpers live in world-info.js
        const wi = await import('../../../../world-info.js');
        if (wi?.loadWorldInfo && wi?.saveWorldInfo) {
            return {
                loadWorldInfo: wi.loadWorldInfo,
                saveWorldInfo: wi.saveWorldInfo,
                createNewWorldInfo: wi.createNewWorldInfo || null,
                updateWorldInfoList: wi.updateWorldInfoList || null,
                ctx,
            };
        }
    } catch {
        // ignore and fallback to HTTP API below
    }
    return { loadWorldInfo: null, saveWorldInfo: null, createNewWorldInfo: null, updateWorldInfoList: null, ctx };
}

async function ensureChatLorebookName(wi) {
    const ctx = wi.ctx;
    if (!ctx) throw new Error('未检测到 SillyTavern 环境，无法写入聊天世界书。');
    const meta = ctx.chatMetadata || ctx.chat_metadata;
    if (!meta) throw new Error('当前未打开聊天会话，无法绑定聊天世界书。');

    let bookName = meta.world_info;
    if (bookName && typeof bookName === 'string') {
        return bookName;
    }

    const base = sanitizeName(ctx.chatId || ctx.name2 || 'HOI4_Chat');
    bookName = `HOI4_${base}`;
    if (wi.createNewWorldInfo) {
        try {
            await wi.createNewWorldInfo(bookName, { interactive: false });
        } catch {
            // may already exist
        }
    } else {
        await httpSaveWorldInfo(bookName, { entries: {} }, ctx);
    }
    meta.world_info = bookName;
    if (typeof ctx.saveMetadata === 'function') {
        await ctx.saveMetadata();
    } else if (typeof ctx.saveChat === 'function') {
        await ctx.saveChat();
    }
    if (wi.updateWorldInfoList) {
        try { await wi.updateWorldInfoList(); } catch { /* ignore */ }
    }
    return bookName;
}

async function httpLoadWorldInfo(bookName, ctx) {
    const headers = ctx?.getRequestHeaders ? ctx.getRequestHeaders() : { 'Content-Type': 'application/json' };
    const res = await fetch('/api/worldinfo/get', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: bookName }),
    });
    if (!res.ok) throw new Error(`读取世界书失败 (${res.status})`);
    return res.json();
}

async function httpSaveWorldInfo(bookName, data, ctx) {
    const headers = ctx?.getRequestHeaders ? ctx.getRequestHeaders() : { 'Content-Type': 'application/json' };
    const res = await fetch('/api/worldinfo/edit', {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: bookName, data }),
    });
    if (!res.ok) throw new Error(`保存世界书失败 (${res.status})`);
    return true;
}

function makeSTEntry(uid, section) {
    return {
        uid,
        key: section.keys,
        keysecondary: [],
        comment: section.comment,
        content: section.content,
        constant: Boolean(section.constant),
        vectorized: false,
        selective: false,
        selectiveLogic: 0,
        addMemo: true,
        order: section.order || 90,
        position: 0, // before char defs
        disable: false,
        excludeRecursion: true,
        preventRecursion: true,
        delayUntilRecursion: false,
        probability: 100,
        useProbability: true,
        depth: 4,
        group: '',
        groupOverride: false,
        groupWeight: 100,
        scanDepth: null,
        caseSensitive: null,
        matchWholeWords: null,
        useGroupScoring: null,
        automationId: '',
        role: null,
        sticky: 0,
        cooldown: 0,
        delay: 0,
        displayIndex: uid,
    };
}

export async function syncStateToLorebook(state) {
    if (!state.settings?.enabled) {
        return { skipped: true, reason: '系统开关已关闭，未写入世界书。' };
    }
    const wi = await resolveWorldInfoModule();
    const bookName = await ensureChatLorebookName(wi);

    let data = wi.loadWorldInfo
        ? await wi.loadWorldInfo(bookName)
        : await httpLoadWorldInfo(bookName, wi.ctx);

    if (!data || typeof data !== 'object') {
        data = { entries: {} };
    }
    if (!data.entries || typeof data.entries !== 'object') {
        data.entries = {};
    }

    const entries = data.entries;
    const sections = buildLorebookSections(state);
    const existingKeys = Object.keys(entries).map((k) => Number(k)).filter((n) => Number.isFinite(n));
    let nextUid = existingKeys.length ? Math.max(...existingKeys) + 1 : 0;

    let updatedCount = 0;
    let createdCount = 0;

    for (const sec of sections) {
        const foundUid = Object.keys(entries).find((k) => entries[k]?.comment === sec.comment);
        if (foundUid !== undefined) {
            const old = entries[foundUid];
            entries[foundUid] = {
                ...old,
                key: sec.keys,
                content: sec.content,
                constant: Boolean(sec.constant),
                selective: Boolean(old?.keysecondary?.length),
                order: sec.order,
                disable: false,
            };
            updatedCount++;
        } else {
            const id = nextUid++;
            entries[id] = makeSTEntry(id, sec);
            createdCount++;
        }
    }

    if (wi.saveWorldInfo) {
        await wi.saveWorldInfo(bookName, data, true);
    } else {
        await httpSaveWorldInfo(bookName, data, wi.ctx);
    }

    return {
        skipped: false,
        bookName,
        createdCount,
        updatedCount,
        totalEntries: sections.length,
        prefix: LOREBOOK_ENTRY_PREFIX,
    };
}

/**
 * Reads non-[HOI4] entries from the active character card's lorebook (and chat lorebook, if bound)
 * so AI generation prompts can accurately follow fantasy, sci-fi, or alternate-history worldbuilding.
 */
export async function readCharacterLorebookInfo(state) {
    const ctx = getSTContext();
    if (!ctx) {
        return { bookNames: [], entryCount: 0, charCount: 0, truncated: false, text: '' };
    }

    const bookSet = new Set();
    // 1. Character card bound worldbook (canonical SillyTavern field)
    const ch = (ctx.characters && ctx.characterId !== undefined) ? ctx.characters[ctx.characterId] : null;
    const charBook = ch?.data?.extensions?.world || ch?.world;
    if (charBook && typeof charBook === 'string' && charBook.trim()) {
        bookSet.add(charBook.trim());
    }
    // 2. Active chat bound worldbook (excluding our own [HOI4] entries below)
    const meta = ctx.chatMetadata || ctx.chat_metadata;
    if (meta?.world_info && typeof meta.world_info === 'string' && meta.world_info.trim()) {
        bookSet.add(meta.world_info.trim());
    }

    const bookNames = [...bookSet];
    if (!bookNames.length) {
        return { bookNames: [], entryCount: 0, charCount: 0, truncated: false, text: '' };
    }

    const wi = await resolveWorldInfoModule();
    const collected = [];

    for (const name of bookNames) {
        let data = null;
        try {
            data = wi.loadWorldInfo
                ? await wi.loadWorldInfo(name)
                : await httpLoadWorldInfo(name, wi.ctx);
        } catch {
            continue;
        }
        const entries = data?.entries;
        if (!entries || typeof entries !== 'object') continue;

        for (const raw of Object.values(entries)) {
            if (!raw || raw.disable) continue;
            const comment = String(raw.comment || '').trim();
            // Skip our own auto-synced [HOI4] entries to prevent duplication/echoing
            if (comment.startsWith(LOREBOOK_ENTRY_PREFIX)) continue;
            const content = String(raw.content || '').trim();
            if (!content) continue;
            const keyLabel = Array.isArray(raw.key) && raw.key.length ? raw.key.slice(0, 4).join('/') : '';
            const title = comment || keyLabel || '设定条目';
            collected.push({
                bookName: name,
                title,
                content,
                constant: Boolean(raw.constant),
                order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : 100,
            });
        }
    }

    // Prioritize constant entries, then lower order numbers
    collected.sort((a, b) => (b.constant ? 1 : 0) - (a.constant ? 1 : 0) || a.order - b.order);

    const maxChars = Math.min(32000, Math.max(1000, Number(state?.settings?.charLorebookMaxChars) || 8000));
    let out = '';
    let includedCount = 0;
    let truncated = false;

    for (const item of collected) {
        const block = `### [${item.bookName}] ${item.title}\n${item.content}\n`;
        if (out.length + block.length > maxChars) {
            const remain = maxChars - out.length;
            if (remain > 120) {
                out += block.slice(0, remain);
                includedCount++;
            }
            truncated = true;
            break;
        }
        out += block + '\n';
        includedCount++;
    }

    const totalChars = collected.reduce((sum, x) => sum + x.content.length, 0);
    if (truncated) {
        out += `\n（注：世界书原文共 ${collected.length} 条 / ${totalChars} 字，已按上限 ${maxChars} 字截断，保留前 ${includedCount} 条核心设定）`;
    }

    return {
        bookNames,
        entryCount: collected.length,
        includedCount,
        charCount: totalChars,
        truncated,
        text: out.trim(),
    };
}
