/**
 * ST-HOI4-Manager - Structured prompt templates for initialization, turn updates, and focus trees
 */

import { DEFCON_LEVELS } from './constants.js';

export function buildInitCountryPrompts({ countryName, scenarioDate, defconLevel, extraPrompt, chatContextText }) {
    const defcon = DEFCON_LEVELS[defconLevel] || DEFCON_LEVELS[5];
    const systemPrompt = `你是《钢铁雄心4》风格大战略角色扮演的国家级数据库与情报总参谋。
你的任务是根据剧本时间与国家真实情况，输出严格合法的 JSON 对象（不要输出 Markdown 解释、不要输出多余文字）。

【工厂数量参考基准（非常关键）】
- 工厂数与“现实工业生产力”强挂钩，而不单纯看名义 GDP：
  - 例：2026 年中国约 民用工厂 900 座、军用工厂 100 座（战时可通过法令快速将民工军事化）；
  - 美国名义 GDP 高于中国，但实体制造业规模较弱，工厂总数约中国一半（如民工 ~430、军工 ~70）；
  - 日本及主要欧盟强国约中国的 1/5 ~ 1/10；
  - 欠发达或农业/古代国家请大幅下调，保持逻辑合理。

【工业水平（严格从以下 5 档中选一）】
- 1档 · 前工业/农业社会
- 2档 · 工业化初期
- 3档 · 工业化国家
- 4档 · 工业强国
- 5档 · 工业超级大国

【经济状态（严格从以下 5 档中选一）】
- 1档 · 经济崩溃
- 2档 · 严重衰退
- 3档 · 停滞下行
- 4档 · 稳健增长
- 5档 · 经济腾飞

【军事素质参考】乌合之众 / 基础训练 / 训练有素 / 精锐之师 / 百战老兵
【装备水平（按所在国家的时代划分，严格从以下档位选一）】
- 古代 / 冷兵器时代
- 前现代 / 火器时代
- 一战 / 工业化时代
- 二战 / 机械化时代
- 冷战时代部队（如越/巴/朝）
- 信息化时代部队（如日/韩/俄/欧）
- 无人化时代部队（如中/美）
- 太空 / 科幻时代部队

【能力解锁判断】
- 对欠发达国家或古代剧本，请将 unlocks.space.unlocked / unlocks.nukes.unlocked / unlocks.mio.unlocked 设为 false 并写明 reason。

【现行国家法令枚举（请严格使用英文 key）】
- laws.conscription（征兵法案）：volunteer | limited | extensive | service | scraping
- laws.economyMob（经济动员）：civilian | early | partial | war | total
- laws.trade（贸易法案）：free | export | limited | closed

【情报机构等级参考（1–5 级）】
- 1=初创草台班子（35%）、2=常规情报局（50%）、3=成熟秘密机关（65%）、4=大国级情报巨头（80%）、5=顶级全域暗战中枢（92%）。

【军工巨头与国策数量要求】
- mios（军工巨头）：请务必生成 **5 个** 贴合该国背景的专属军工巨头（尽量覆盖陆战装甲、海军舰艇、航空战机、导弹/航天、电子雷达等不同领域）。
- 国策：开局填表**只需生成 1 个正在进行中的 currentFocus**（完整约 40 个节点的国策树会在国策树页面单独生成）。`;

    const userPrompt = `请为以下国家生成开局完整状态 JSON：
- 国家：${countryName}
- 剧本时间：${scenarioDate}
- 当前 DEFCON 档位：${defcon.code} ${defcon.label}（${defcon.short}）
${extraPrompt ? `- 玩家补充设定：${extraPrompt}` : ''}
${chatContextText ? `- 参考聊天上下文：\n${chatContextText}` : ''}

必须严格按如下 JSON 结构返回（所有字段必填，中文填写）：
{
  "overview": {
    "countryName": "国家正式名",
    "date": "${scenarioDate}",
    "leader": "当前最高领导人",
    "government": "政体描述",
    "rulingParty": "执政党/派系",
    "ideology": "意识形态",
    "stability": 65,
    "warSupport": 45,
    "politicalPower": 50,
    "nationalSpirits": [
      { "name": "国家精神名（请务必生成 3~5 个贴合该国国情的核心国家精神，涵盖优势与结构性短板）", "effect": "具体数值/剧情影响", "type": "pos|neg|mixed" }
    ]
  },
  "laws": {
    "conscription": "volunteer|limited|extensive|service|scraping",
    "economyMob": "civilian|early|partial|war|total",
    "trade": "free|export|limited|closed"
  },
  "economy": {
    "gdp": "如 19.5 万亿美元",
    "gdpNote": "补充说明",
    "civilianFactories": 900,
    "militaryFactories": 100,
    "industrialLevel": "如 5档 · 工业超级大国",
    "economyState": "如 4档 · 稳健增长",
    "growthRate": "如 +4.8%",
    "debtRatio": "如 政府债务占 GDP 85%",
    "notes": "经济与贸易结构简介"
  },
  "military": {
    "branches": [
      { "type": "army", "name": "陆军集团军群/战区", "composition": "部队与武器配置", "personnel": "兵力规模", "training": "训练有素", "equipmentLevel": "无人化时代部队（如中/美）", "notes": "" },
      { "type": "navy", "name": "海军舰队", "composition": "...", "personnel": "...", "training": "...", "equipmentLevel": "...", "notes": "" },
      { "type": "air", "name": "空军编队", "composition": "...", "personnel": "...", "training": "...", "equipmentLevel": "...", "notes": "" },
      { "type": "space", "name": "太空军", "composition": "无则填无", "personnel": "无", "training": "基础训练", "equipmentLevel": "无", "notes": "" }
    ],
    "advancedWeapons": [
      { "name": "如 东风-17D区域拒止系统", "desc": "战略作用描述" }
    ],
    "nukes": {
      "status": "已部署|待部署|无核国家（0）",
      "warheads": 0,
      "sanctioned": false,
      "sanctionNote": ""
    }
  },
  "research": {
    "totalSlots": 5,
    "speedBonusPct": 0,
    "active": [
      { "name": "正在研究的科技", "category": "军工/工业/信息/能源/航空", "totalDays": 120, "progressDays": 15, "desc": "效果" }
    ],
    "completed": [
      { "name": "代表性已掌握科技", "category": "综合", "completedDate": "${scenarioDate}", "effect": "说明" }
    ]
  },
  "espionage": {
    "agencyName": "如 CIA / 摩萨德 / 国家安全部",
    "agencyLevel": 3,
    "availableSpies": 2,
    "focus": "当前工作重心",
    "enemyActions": "敌国对本国的渗透或情报行动"
  },
  "diplomacy": {
    "worldTension": 35,
    "allies": [{ "name": "盟友国", "note": "关系说明" }],
    "rivals": [{ "name": "竞争对手", "note": "摩擦点" }],
    "atWar": [],
    "organizations": [{ "name": "如 联合国安理会 / 北约 / 金砖国家", "role": "常任理事国/成员国", "note": "" }],
    "sanctions": [{ "direction": "imposed|received", "target": "对象国家/联盟", "content": "芯片/能源/金融制裁内容" }],
    "treaties": [{ "name": "条约/军火贸易/租借法案名", "partners": "缔约国", "note": "条款简述" }]
  },
  "issues": [
    { "title": "问题标题", "desc": "成因与影响", "severity": "low|medium|high" }
  ],
  "cabinet": [
    { "roleKey": "prime_minister", "roleTitle": "国家总理", "name": "姓名", "positiveTrait": "正面特质", "negativeTrait": "负面特质", "notes": "" },
    { "roleKey": "foreign", "roleTitle": "外交部长", "name": "姓名", "positiveTrait": "正面特质", "negativeTrait": "负面特质", "notes": "" },
    { "roleKey": "interior", "roleTitle": "内政宣传部长", "name": "姓名", "positiveTrait": "正面特质", "negativeTrait": "负面特质", "notes": "" },
    { "roleKey": "military", "roleTitle": "国防部长", "name": "姓名", "positiveTrait": "正面特质", "negativeTrait": "负面特质", "notes": "" },
    { "roleKey": "economy", "roleTitle": "经济部长", "name": "姓名", "positiveTrait": "正面特质", "negativeTrait": "负面特质", "notes": "" },
    { "roleKey": "industry", "roleTitle": "工业部长", "name": "姓名", "positiveTrait": "正面特质", "negativeTrait": "负面特质", "notes": "" },
    { "roleKey": "army_chief", "roleTitle": "陆军总司令", "name": "姓名", "specialTrait": "专属军事特性，如 装甲先锋：+20%装甲兵攻击与防御", "positiveTrait": "正面特质", "negativeTrait": "负面特质", "notes": "" },
    { "roleKey": "navy_chief", "roleTitle": "海军总司令", "name": "姓名", "specialTrait": "专属军事特性，如 决战学说：+15%主力舰攻击与索敌", "positiveTrait": "正面特质", "negativeTrait": "负面特质", "notes": "" },
    { "roleKey": "air_chief", "roleTitle": "空军总司令", "name": "姓名", "specialTrait": "专属军事特性，如 演习爱好者：每天+0.5三军经验 / 作战理论家：+30%军事理论研究速度", "positiveTrait": "正面特质", "negativeTrait": "负面特质", "notes": "" }
  ],
  "mios": [
    {
      "name": "专属军工巨头名称（请务必生成 5 个不同领域的军工巨头，如 通用汽车 / 洛克希德 / 北方工业 / 三菱 / 苏霍伊）",
      "specialty": "主营领域（如 装甲车辆/战斗机/舰艇/导弹/电子雷达）",
      "level": 1,
      "xp": 0,
      "funds": 100,
      "talents": [
        { "name": "极致流水线降本增效", "branch": "量产线", "effect": "产量 +20%", "unlocked": false, "costLevel": 2 },
        { "name": "精工重甲实验室", "branch": "质量线", "effect": "穿深与护甲 +15%", "unlocked": false, "costLevel": 2 },
        { "name": "军民协同供应链", "branch": "通用", "effect": "科研速度 +8%", "unlocked": false, "costLevel": 3 }
      ]
    }
  ],
  "currentFocus": {
    "title": "当前正在进行中的国策名称（开局仅生成这 1 个）",
    "branch": "economy|military|tech|politics",
    "desc": "国策简介",
    "effect": "完成后效果",
    "days": 70,
    "progressDays": 10
  },
  "unlocks": {
    "mio": { "unlocked": true, "reason": "" },
    "nukes": { "unlocked": true, "reason": "" },
    "space": { "unlocked": true, "reason": "" }
  }
}`;

    return { systemPrompt, userPrompt };
}

export function buildTurnUpdatePrompts({ stateSummaryMarkdown, chatContextText, defconLevel }) {
    const defcon = DEFCON_LEVELS[defconLevel] || DEFCON_LEVELS[5];
    const systemPrompt = `你是大战略角色扮演的“回合结算与状态追踪器”。
请严格遵循以下规则：
1. 【基准锁定】你必须以【当前国家状态摘要】（上一轮已写入世界书的全部既有数据）作为唯一基准进行增量推演，绝不可无视、遗忘或擅自推翻既有数值与设定。
2. 【增量更新】仅根据【最近聊天记录】中新发生的剧情事实，输出发生变化的状态字段（Delta / 新增 / 移除）；聊天未提及的模块一律填 0、null 或空数组，保持原样。
3. 【本地硬公式协作】工厂占用、国策剩余天数、科研进度、建造进度、军工产量与巨头经验会由本地程序按 daysPassed 硬公式自动结算，你只需要判断 daysPassed 与剧情/叙事导致的变化！
4. 【剧变触发】若聊天中发生重大危机（如遭遇核打击、政变、重大战争爆发等），可将 triggerHiddenFocus 设为 true 并说明原因。
5. 严格返回合法 JSON 对象，不要附加任何说明文字。`;

    const userPrompt = `【当前 DEFCON 档位与推演准则】
${defcon.prompt}

【当前国家状态摘要（来自上一轮已保存的世界书基准数据）】
${stateSummaryMarkdown}

【最近聊天记录】
${chatContextText || '（暂无新消息）'}

请返回如下 JSON（无变化的数组/字段可填 null 或空数组，不要编造未发生的剧变）：
{
  "daysPassed": 7,
  "dayReason": "简要说明为何推进这些天",
  "summary": "本回合关键变化一句话总结",
  "overviewPatch": {
    "leader": null,
    "stabilityDelta": 0,
    "warSupportDelta": 0,
    "politicalPowerDelta": 0,
    "addSpirits": [],
    "removeSpiritNames": []
  },
  "economyPatch": {
    "civilianFactoriesDelta": 0,
    "militaryFactoriesDelta": 0,
    "economyState": null,
    "gdp": null,
    "notes": null
  },
  "diplomacyPatch": {
    "addAllies": [],
    "addRivals": [],
    "addAtWar": [],
    "removeNames": []
  },
  "nukesPatch": {
    "status": null,
    "warheadsDelta": 0,
    "sanctioned": null,
    "sanctionNote": null
  },
  "espionagePatch": {
    "enemyActions": null,
    "focus": null
  },
  "newIssues": [
    { "title": "新国内问题", "desc": "描述", "severity": "low|medium|high" }
  ],
  "resolvedIssueTitles": [],
  "socialRiftDelta": 0,
  "defconSuggestion": null,
  "triggerHiddenFocus": false,
  "hiddenFocusReason": ""
}`;

    return { systemPrompt, userPrompt };
}

export function buildFocusTreePrompts({ state, hidden = false, reason = '' }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const ideology = state.overview?.ideology || '';
    const extraPrompt = String(state.settings?.extraPrompt || '').trim();
    const issues = (state.issues || []).map((i) => i.title).join('、') || '无';
    const spiritsBrief = (state.overview?.nationalSpirits || []).map((s) => `${s.name}(${s.effect || ''})`).join('；') || '无';
    const ecoBrief = `工业水平：${state.economy?.industrialLevel || '未知'}｜经济状态：${state.economy?.economyState || '未知'}｜民工 ${state.economy?.civilianFactories ?? 0} / 军工 ${state.economy?.militaryFactories ?? 0}`;
    const lawBrief = `征兵=${state.laws?.conscription || 'volunteer'} / 经济动员=${state.laws?.economyMob || 'civilian'} / 贸易=${state.laws?.trade || 'export'}`;
    const nukeBrief = `${state.military?.nukes?.status || '未知'}（${state.military?.nukes?.warheads ?? 0} 枚）`;
    const dipBrief = `紧张度 ${state.diplomacy?.worldTension ?? 25}%；盟友：${(state.diplomacy?.allies || []).map((x) => x.name).join('、') || '无'}；对手：${(state.diplomacy?.rivals || []).map((x) => x.name).join('、') || '无'}；交战：${(state.diplomacy?.atWar || []).map((x) => x.name).join('、') || '无'}；组织：${(state.diplomacy?.organizations || []).map((x) => x.name).join('、') || '无'}；制裁：${(state.diplomacy?.sanctions || []).map((x) => `${x.direction === 'imposed' ? '发起' : '遭受'}${x.target}`).join('、') || '无'}`;

    const activeTreeList = state.focusTree?.activeTree === 'hidden' ? (state.focusTree?.hiddenNodes || []) : (state.focusTree?.nodes || []);
    const activeFocus = activeTreeList.find((n) => n.id === state.focusTree?.activeFocusId) || null;
    const activeFocusBrief = activeFocus
        ? `${activeFocus.title}（${activeFocus.branch || 'main'}｜剩余 ${Math.max(0, Math.round((activeFocus.days || 70) - (activeFocus.progressDays || 0)))} / ${activeFocus.days || 70} 天｜效果：${activeFocus.effect || activeFocus.desc || '无'}）`
        : '无';
    const doneFocusesBrief = activeTreeList.filter((n) => n.status === 'completed').map((n) => n.title).join('、') || '无';

    const systemPrompt = `你是《钢铁雄心4》原版级国策树总设计师。请为指定国家设计结构恢弘、分支齐全、极具策略深度的国策树 JSON。
严格要求：
- 仅返回合法 JSON 对象，不含任何 Markdown 或解释文字。
- 普通主国策树请参考钢4原版完整架构，**生成约 40 个国策节点（36~44 个）**，全面覆盖以下分支：
  - 民生与经济线 (economy，约 8 个)：经济修复/基础设施/工业化扩建/财政金融改革/贸易与资源战略/能源转型
  - 军事与国防线 (military，约 9 个)：陆军整编/装甲与火炮/海军远洋/空军制空/导弹防空/兵役动员与军工改革
  - 科技与未来线 (tech，约 6 个)：科研投入/半导体与 AI/材料革命/核能与航天工程
  - 政治变革线 (politics，约 8 个)：执政巩固/党派博弈/反腐提效/意识形态转向或宪政改革（内含关键冲突国策！）
  - 外交与最终互斥路线 (final，约 8~10 个)：至少 **3 条彼此互斥的最终战略路线**（每条含 2~3 个递进国策，使用 exclusiveIds 相互排斥！）
- 至少 **4~5 个**通往最终路线的关键国策(isCritical: true)务必设置 criticalEvent（处理需花费 PP，否则加剧社会撕裂度直至爆发内战）。
- 所有 prereqIds 与 exclusiveIds 必须引用本次返回的节点 id。
- 坐标 (x, y) 按 5 大列分区错开避免重叠（x 范围 80~2100，y 范围 60~1060，建议横向间距 >= 220，纵向间距 >= 120）。
- 若页面 3 存在“正在进行中的国策”，请在本次国策树中承接并保留该国策作为起点之一（尽量匹配其名称与进度）。`;

    const userPrompt = hidden
        ? `请为【${country}】（${date}，当前意识形态：${ideology}）生成一套**隐藏国策树**。
触发原因：${reason || '发生剧烈政局变化或极端外部打击（如核打击/政变）'}
- 当前正在进行中的国策：${activeFocusBrief}
${extraPrompt ? `- 玩家补充设定：${extraPrompt}` : ''}
要求：生成 10~14 个节点，branch 使用 "hidden" 或 "final"，体现极端/危机/破局路线。

JSON 格式：
{
  "treeName": "隐藏国策树名称",
  "nodes": [
    {
      "id": "h1",
      "branch": "hidden",
      "title": "国策名",
      "desc": "背景描述",
      "effect": "完成效果",
      "days": 56,
      "prereqIds": [],
      "exclusiveIds": [],
      "isCritical": false,
      "criticalEvent": null,
      "x": 520,
      "y": 70
    }
  ]
}`
        : `请为【${country}】（${date}，当前政体/执政党/意识形态：${state.overview?.government || ''} / ${state.overview?.rulingParty || ''} / ${ideology}，当前主要问题：${issues}）生成一套**约 40 个节点的完整国策树**。
当前基准数据参考：
- 正在进行中的国策（页面 3）：${activeFocusBrief}
- 已完成的国策：${doneFocusesBrief}
${extraPrompt ? `- 玩家补充设定：${extraPrompt}\n` : ''}- 核心国家精神：${spiritsBrief}
- 经济与工厂：${ecoBrief}
- 现行法令：${lawBrief}
- 核武：${nukeBrief}
- 外交与紧张度：${dipBrief}
注意全面覆盖民生经济(economy)、军事国防(military)、科技未来(tech)、政治变革(politics)与至少 3 条互斥最终路线(final)，总计约 40 个节点。

JSON 格式：
{
  "nodes": [
    {
      "id": "eco_1",
      "branch": "economy|military|tech|politics|final",
      "title": "国策名",
      "desc": "描述",
      "effect": "完成效果",
      "days": 70,
      "prereqIds": [],
      "exclusiveIds": [],
      "isCritical": false,
      "criticalEvent": {
        "title": "反对派反扑事件名",
        "desc": "事件说明",
        "ppCost": 75,
        "riftIncrease": 25
      },
      "x": 160,
      "y": 70
    }
  ]
}`;

    return { systemPrompt, userPrompt };
}

export function buildEquipmentPrompts({ state, scope = 'all', category = 'infantry' }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const indLevel = state.economy?.industrialLevel || '';
    const eqEra = (state.military?.branches || [])
        .map((b) => `${b.name}：${b.equipmentLevel || '未知'}`)
        .join('；') || '按国家时代水平判断';
    const scopeDesc = scope === 'all'
        ? '请为步兵武器(infantry)、坦克装甲(tank)、海军舰艇(navy)、航空飞行器(aircraft)四个类别各设计 4 套专属主力装备。'
        : `请仅为类别 "${category}" 设计 1~2 套符合该国国情的主力装备。`;

    const systemPrompt = `你是《钢铁雄心4》风格的国防装备总设计师。
请根据国家的时代背景、工业水平与军事科技特征，设计贴合现实或剧本设定的主力装备图纸（严格返回合法 JSON 对象，不要附加解释文字）。
- 每个图纸包含 4 个自定义模块（如主武器/装甲/动力/航电等），模块名和描述要贴合该国工业特色与命名习惯。
- 若该国是内陆国，海军舰艇可设计为内河巡逻艇/湖防艇或标注轻型舰艇；若为古代/近代剧本，请使用对应时代的装备体系。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
工业水平：${indLevel}
各军种时代参考：${eqEra}
生成范围：${scopeDesc}

严格按以下 JSON 格式返回：
{
  "blueprints": [
    {
      "name": "符合该国命名风格的型号名",
      "category": "infantry|tank|navy|aircraft",
      "modules": [
        { "slot": "主武器", "name": "模块名称", "desc": "性能与特点描述" },
        { "slot": "防护/装甲", "name": "模块名称", "desc": "性能与特点描述" },
        { "slot": "动力系统", "name": "模块名称", "desc": "性能与特点描述" },
        { "slot": "观瞄/电子", "name": "模块名称", "desc": "性能与特点描述" }
      ],
      "stats": {
        "attack": 30,
        "defense": 22,
        "armor": 40,
        "piercing": 35,
        "icCost": 45,
        "productionSpeed": 18
      },
      "notes": "设计定位与优缺点简述"
    }
  ]
}`;

    return { systemPrompt, userPrompt };
}

export function buildMegaprojectsPrompts({ state }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const gdp = state.economy?.gdp || '未知';
    const civ = state.economy?.civilianFactories ?? 0;
    const indLevel = state.economy?.industrialLevel || '';
    const issues = (state.issues || []).map((i) => i.title).join('、') || '无';

    const systemPrompt = `你是大战略国家发展规划委员会首席顾问。
请根据指定国家的地理条件、剧本时代、工业实力、民用工厂总数与当前面临的问题，策划 4~5 个具有鲜明国家特色与史诗感的“国家级超级工程”立项方案。
严格返回合法 JSON 对象，不要附加任何多余文字。
- civFactories（占用民工数）必须与该国可用民工总量匹配（例如：普通工程占总民工 10%~25%，终极奇观工程可占 50%~110% 造成战略取舍；古代或弱国请按小规模设计）。
- totalDays（工期天数）建议在 180~1440 天之间。
- buff 写清楚竣工后的具体国家增益效果。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
GDP：${gdp}｜工业水平：${indLevel}｜可用民用工厂总量：${civ}
当前国内问题：${issues}

请严格按以下 JSON 格式返回：
{
  "proposals": [
    {
      "name": "超级工程名称（贴合本国地理与时代）",
      "type": "megaproject",
      "civFactories": 180,
      "ppCost": 120,
      "totalDays": 450,
      "buff": "竣工后具体国家增益 Buff",
      "notes": "立项背景与战略意义简述"
    }
  ]
}`;

    return { systemPrompt, userPrompt };
}

export function buildSpaceProgramPrompts({ state }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const gdp = state.economy?.gdp || '未知';
    const indLevel = state.economy?.industrialLevel || '未知';
    const defcon = state.settings?.defconLevel || 5;

    const systemPrompt = `你是国家级航天工程总设计师（熟悉 NASA Artemis、CNSA 探月/天宫、SpaceX Starship、ESA、Roscosmos 等真实航天体系）。
请根据指定国家的剧本时间、国力与工业水平，设计一套贴合现实（或剧本设定）的完整太空计划 JSON，严格返回合法 JSON 对象，不要附加解释文字。
- 包含：航天机构名称、航天常驻占用民工数(civFactories)、在轨卫星总数(satellitesInOrbit)、是否与盟友共享实时情报(shareIntelWithAllies)、运载火箭(2~3款)、探测器/载人飞船(2~3款)、航天基础设施(发射场/空间站/深空测控网/低轨星座 2~4 项)、当前/规划发射任务(2~3项)、以及已达成的太空里程碑 key。
- 注意：satellitesInOrbit 参考现实（如美国 2026 年含星链在轨超 10000 颗、中国约 1000~2000 颗、欧/俄/日约几十到数百颗）。
- 若该国是航天弱国，请缩减为探空火箭、合作发射卫星或小型遥感卫星计划；若为超级大国，请给出完整的重型可复用火箭、载人登月、火星探测与巨型星座规划。
- milestones 只能从以下 key 选择：satellite, crewed_orbit, eva, space_station, constellation, lunar_sample, crewed_lunar, lunar_outpost, mars_landing, mars_sample, asteroid, crewed_mars, deep_space。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
GDP：${gdp}｜工业水平：${indLevel}｜DEFCON：${defcon}

请严格按以下 JSON 格式返回：
{
  "agencyName": "如 国家航天局 / NASA / ESA",
  "civFactories": 35,
  "satellitesInOrbit": 1200,
  "shareIntelWithAllies": false,
  "rockets": [
    {
      "name": "火箭型号",
      "fuelType": "液氧甲烷 / 液氧液氢 / 液氧煤油 / 固体",
      "payloadTons": 100,
      "gtoPayloadTons": 35,
      "reusability": "一次性|一级回收|完全可复用",
      "costPerLaunch": "如 低 / 中 / 高 或具体金额",
      "reliability": 94,
      "status": "现役|试飞验证中|研发中",
      "desc": "发动机与构型说明"
    }
  ],
  "probes": [
    {
      "name": "探测器或飞船名称",
      "type": "环绕器|着陆/采样返回|巡视车|载人飞船|空间望远镜|通信中继",
      "massTons": 8,
      "powerSource": "太阳能帆板 / 同位素核电池 (RTG) / 空间核反应堆",
      "instruments": "科学载荷与核心仪器",
      "desc": "任务定位"
    }
  ],
  "facilities": [
    {
      "name": "发射场/空间站/测控网/星座名称",
      "type": "发射场|空间站|测控网|卫星星座",
      "location": "地理或轨道位置",
      "capacity": "运力/规模/常驻人数",
      "status": "现役|扩建中|在建",
      "effect": "对国家科研/军事/经济的增益"
    }
  ],
  "missions": [
    {
      "name": "任务名称",
      "target": "LEO|月球轨道|月球南极|火星|小行星|木星冰卫|金星",
      "phase": "方案论证|火箭总装|待发射窗口|发射入轨|巡航探测|长期驻留",
      "launchSite": "对应发射场名",
      "crewCount": 0,
      "totalDays": 180,
      "progressDays": 20,
      "status": "active|planned",
      "rewardType": "research_bonus|outpost",
      "rewardValue": 6,
      "rewardNote": "任务成果与战略意义"
    }
  ],
  "milestones": ["satellite", "crewed_orbit"]
}`;

    return { systemPrompt, userPrompt };
}

export function buildSpecialProjectsPrompts({ state }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const indLevel = state.economy?.industrialLevel || '未知';
    const defcon = state.settings?.defconLevel || 5;

    const systemPrompt = `你是《钢铁雄心4：诸神黄昏（Götterdämmerung）》风格的秘密科研与奇迹武器总规划师。
请根据目标国家的剧本时代、工业水平与地缘需求，设计 2~4 位首席科学家与 **8 项** 跨代际/改变战局的备用“特殊计划（Special Projects）”供玩家挑选（尽量均衡覆盖 nuclear / aero / land_sea / cyber_ai 四大实验设施领域）。
严格返回合法 JSON 对象，不要附加解释文字。
- facilityType 只能取：nuclear | aero | land_sea | cyber_ai
- riskLevel 只能取：低 | 中 | 高 | 极高
- 若为二战/冷战剧本，可给出核裂变、弹道导弹、喷气飞翼、超重坦克、核潜艇等；若为现代/近未来剧本，可给出实用化可控核聚变、高能激光防空矩阵、量子破译超算、战略自主 AI、天基动能武器、高超音速核鱼雷等。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
工业水平：${indLevel}｜DEFCON：${defcon}

请严格按以下 JSON 格式返回：
{
  "scientists": [
    {
      "name": "首席科学家姓名（贴合该国背景）",
      "field": "nuclear|aero|land_sea|cyber_ai",
      "positiveTrait": "正面特质，如 理论天才：突破效率 +20%",
      "negativeTrait": "负面特质，如 激进派：原型事故风险上升",
      "speedBonusPct": 15,
      "riskBonusPct": 10
    }
  ],
  "projects": [
    {
      "name": "特殊计划名称",
      "facilityType": "nuclear|aero|land_sea|cyber_ai",
      "breakthroughCost": 20,
      "totalDays": 240,
      "riskLevel": "高",
      "desc": "技术构想与战略定位",
      "effect": "定型列装后的重大加成或威慑效果",
      "prototypeNote": "进入原型试制阶段时可能触发的事故/泄密/震动事件构想"
    }
  ]
}`;

    return { systemPrompt, userPrompt };
}

export function buildDecisionsPrompts({ state }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const extraPrompt = String(state.settings?.extraPrompt || '').trim();
    const issues = (state.issues || []).map((i) => i.title).join('、') || '无';
    const rift = Math.round(state.focusTree?.socialRift || 0);
    const existingDecisions = (state.decisions || [])
        .map((d) => `- [${d.category}] ${d.title}（${d.status === 'active' ? '读条执行中' : '可选'}｜${d.ppCost} PP）`)
        .join('\n') || '- 无';

    const systemPrompt = `你是《钢铁雄心4》国家决议（Decisions）设计师。
请结合目标国家当前剧本时间、社会撕裂度、面临的国内问题以及**页面 10 中已有的决议清单**，设计 4~5 条可供玩家花费政治点数（PP）读条执行的专属国家决议。
严格要求：
- 不要与下方“当前已有决议”重复或雷同，应补充具有国家特色与当前局势针对性的新决议！
- 严格返回合法 JSON 对象，不要附加解释文字。
- category 只能取：economy | industry | military | domestic | diplomacy`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
社会撕裂度：${rift}%
当前国内问题：${issues}
${extraPrompt ? `玩家补充设定：${extraPrompt}\n` : ''}
【页面 10 当前已有决议（请避免重复）】
${existingDecisions}

请严格按以下 JSON 格式返回：
{
  "decisions": [
    {
      "category": "economy|industry|military|domestic|diplomacy",
      "title": "决议标题",
      "desc": "决议背景与执行内容",
      "ppCost": 50,
      "durationDays": 30,
      "cooldownDays": 90,
      "effectText": "执行效果简述",
      "effects": {
        "civilianFactoriesDelta": 0,
        "militaryFactoriesDelta": 0,
        "stabilityDelta": 3,
        "warSupportDelta": 0,
        "socialRiftDelta": -5,
        "tensionDelta": 0,
        "breakthroughDelta": 0,
        "spiesDelta": 0,
        "addLog": "执行后的简短历史日志"
      }
    }
  ]
}`;

    return { systemPrompt, userPrompt };
}

export function buildWorldNewsPrompts({ state, chatContextText }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const defcon = DEFCON_LEVELS[state.settings?.defconLevel] || DEFCON_LEVELS[5];
    const recentLogs = (state.historyLog || []).slice(0, 8).map((l) => `- [${l.date}] ${l.text}`).join('\n') || '- 暂无';

    const systemPrompt = `你是《钢铁雄心4》风格的“全球新闻头条社”主编。
请根据当前国家局势、近期历史日志与最新聊天记录，撰写 1 篇充满大战略历史沉浸感与新闻腔调的头版快讯（风格类似《纽约时报》/《新华社》/《路透社》战时号外）。
严格返回合法 JSON 对象，不要附加解释文字。`;

    const userPrompt = `当前焦点国家：${country}
日期：${date}
当前态势：${defcon.code} ${defcon.label}
全球紧张度：${state.diplomacy?.worldTension ?? 25}%

【近期国家事件日志】
${recentLogs}

【最新聊天片段】
${chatContextText || '（暂无）'}

请严格按以下 JSON 格式返回：
{
  "headline": "极具张力的头版大标题",
  "source": "如 路透社 / 新华社 / 环球战略电讯",
  "subhead": "一句话导语",
  "body": "120~240 字新闻正文，结合上述真实进展",
  "reactions": "各国/国际市场简要反应（1~2 句）",
  "category": "综合|军事|外交|经济|科技|危机"
}`;

    return { systemPrompt, userPrompt };
}

export function buildAcquisitionsPrompts({ state }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const allies = (state.diplomacy?.allies || []).map((x) => x.name).join('、') || '暂无';
    const rivals = (state.diplomacy?.rivals || []).map((x) => x.name).join('、') || '暂无';
    const anomaly = Boolean(state.acquisitions?.anomalyEnabled);
    const currency = state.acquisitions?.currencyName || '亿日元';
    const extraPrompt = String(state.settings?.extraPrompt || '').trim();

    const systemPrompt = `你是大战略全球资本、情报与组织收购顾问。
请根据当前国家、剧本时间、盟友、竞争对手与玩家补充背景要求，生成 **15 家** 贴合现实（或剧本设定）的可收购/不可收购目标组织清单 JSON。
严格返回合法 JSON 对象，不要附加解释文字。
- type 只能取：investment | civilian_mfg | defense_mfg | mining_energy | media | underworld | pmc | space | research | charity${anomaly ? ' | anomaly' : ''}
- origin 只能取：domestic（本国资产）| ally（盟友国资产）| neutral（中立国资产）| rival（竞争国资产）| overlord（宗主国资产）
- 优先生成 10~12 家 domestic 或 ally 资产（供玩家收购），再附上 3~5 家 rival / overlord / neutral 资产作为国际格局对照！
- 组织覆盖尽量丰富（银行投资、民用实业、军工制造、矿产能源、媒体电视台、涉黑组织、私人佣兵、太空探索、科研机构、慈善机构${anomaly ? '，且必须包含 2 家类似 SCP基金会/脑叶公司/联邦控制局 的异常收容和控制机构' : ''}）。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
结算货币单位：${currency}
盟友：${allies}
竞争对手：${rivals}
世界是否存在异常/灵能现象：${anomaly ? '是（必须包含 anomaly 异常收容与控制机构）' : '否'}
${extraPrompt ? `玩家补充背景要求：${extraPrompt}\n` : ''}
严格按以下 JSON 格式返回：
{
  "market": [
    {
      "name": "真实或贴合剧本的组织名（如 三井住友银行 / 三菱重工 / 宇树科技 / NHK / 瓦格纳 / SpaceX）",
      "type": "investment|civilian_mfg|defense_mfg|mining_energy|media|underworld|pmc|space|research|charity${anomaly ? '|anomaly' : ''}",
      "country": "所属国家名",
      "origin": "domestic|ally|neutral|rival|overlord",
      "ppCost": 60,
      "cashCost": 80,
      "monthlyCashIncome": 15,
      "leaderName": "负责人姓名/代号",
      "buff": "提供的具体国家/个人加成（资金/工厂建造速度/研究速度/太空运力/军事情报/合法性/PP/海外军事行动）",
      "desc": "机构背景与影响力简述"
    }
  ]
}`;

    return { systemPrompt, userPrompt };
}

export function buildCabinetPoolPrompts({ state }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const ruling = state.overview?.rulingParty || '现执政党';
    const currentNames = (state.cabinet || []).map((c) => `${c.roleTitle}:${c.name || '空缺'}`).join('、');

    const systemPrompt = `你是《钢铁雄心4》风格的政治人物与军事将领数据库策划师。
请为目标国家生成 9~12 位来自**其他党派、在野派系、军方不同派系或技术官僚集团**的“备用内阁与三军统帅人才”，供玩家花费 150 政治点数进行任免替换。
严格返回合法 JSON 对象，不要附加解释文字。
- roleKey 只能取：prime_minister | foreign | interior | military | economy | industry | army_chief | navy_chief | air_chief
- 对 army_chief / navy_chief / air_chief 请务必填写极具钢4特色的 specialTrait（如“装甲先锋：+20%装甲兵攻击与防御”“作战理论家：+30%军事理论研究速度”“演习爱好者：每天+0.5三军经验”）。
- 尽量避免与现任内阁重名。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
当前执政党/派系：${ruling}
现任内阁成员：${currentNames}

严格按以下 JSON 格式返回：
{
  "candidates": [
    {
      "roleKey": "prime_minister|foreign|interior|military|economy|industry|army_chief|navy_chief|air_chief",
      "name": "备选人物姓名",
      "party": "所属党派或派系（如 反对党/保守派/改革派/军方鹰派/技术官僚）",
      "specialTrait": "三军统帅专属特性（文官可留空）",
      "positiveTrait": "正面特质",
      "negativeTrait": "负面特质"
    }
  ]
}`;

    return { systemPrompt, userPrompt };
}

export function buildTechTreePrompts({ state }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const extraPrompt = String(state.settings?.extraPrompt || '').trim();
    const indLevel = state.economy?.industrialLevel || '';
    const existingTree = (state.techTree?.nodes || [])
        .map((n) => {
            const st = n.status === 'completed' ? '已解锁' : n.status === 'active' ? '研发中' : n.status === 'available' ? '可研发' : '未解锁';
            return `- [${n.branch}｜第${n.tier}代｜${st}] ${n.title}`;
        })
        .join('\n') || '- 无';
    const page3Active = (state.research?.active || []).map((r) => r.name).join('、') || '无';
    const page3Done = (state.research?.completed || []).slice(0, 12).map((r) => r.name).join('、') || '无';

    const systemPrompt = `你是《钢铁雄心4》科技树设计师。请为目标国家按剧本时代定制一套 **10 大线性科技分支** 的科技树 JSON（每分支 4~5 个节点，代数 tier 从 1 到 5 递增，后一代 prereqId 指向前一代 id）。
严格返回合法 JSON 对象，不要附加解释文字。
- branch 只能取：army | navy | air | electronics | industry | materials | nuclear | missile | space | doctrine
- 注意：核理论与能源(nuclear)为民用能源分支，导弹与突防工程(missile)为军用导弹分支；材料科学(materials，含常温超导材料)与工业与建筑(industry，含精准医疗与分子制造与生态巨城)独立分开。
- 请充分参考下方“页面 5 现有科技树节点”与玩家补充设定，保留合理的已完成进度并贴合本国特色进行定制升级或扩写。
- 可为海陆空节点填写 unlocksPart（联动装备设计），为前沿节点填写 unlocksSpecial（联动特殊计划）。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
工业水平：${indLevel}
${extraPrompt ? `玩家补充设定：${extraPrompt}\n` : ''}
【页面 3 科研参考】
- 正在研究：${page3Active}
- 已掌握代表科技：${page3Done}

【页面 5 当前已有科技树节点（共 ${(state.techTree?.nodes || []).length} 个）】
${existingTree}

严格按以下 JSON 格式返回：
{
  "nodes": [
    {
      "id": "army_1",
      "branch": "army|navy|air|electronics|industry|materials|nuclear|missile|space|doctrine",
      "tier": 1,
      "title": "科技名称",
      "days": 80,
      "status": "completed|available|locked",
      "prereqId": null,
      "effect": "效果描述",
      "unlocksPart": "解锁装备部件（可选）",
      "researchBonusPct": 0,
      "spaceBonusPct": 0,
      "unlocksSpecial": null
    }
  ]
}`;

    return { systemPrompt, userPrompt };
}

export function buildMiosPrompts({ state }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const indLevel = state.economy?.industrialLevel || '';
    const extraPrompt = String(state.settings?.extraPrompt || '').trim();
    const existingMios = (state.mios || [])
        .map((m) => `- ${m.name}（主营：${m.specialty || '综合'}｜Lv.${m.level || 1}）`)
        .join('\n') || '- 暂无';

    const systemPrompt = `你是《钢铁雄心4》军工复合体与国防企业（MIO）设计师。
请参考下方“当前已存在的军工巨头”清单与玩家补充设定，为目标国家设计 **5 个不重复** 的新专属军工巨头及各自天赋树 JSON（尽量补足陆战装甲、海军舰艇、航空战机、导弹/航天、电子雷达、轻武器等空白领域）。
严格返回合法 JSON 对象，不要附加解释文字。
- 每个巨头设计 4 个天赋节点，体现“量产降本线（如 产量 +20%）”vs“精工质量线（如 穿深与护甲 +15%）”vs“科研协同线（如 科研速度 +8%）”的培养分歧！`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
工业水平：${indLevel}
${extraPrompt ? `玩家补充设定：${extraPrompt}\n` : ''}
【当前已存在的军工巨头（请避免重复并补足空白领域）】
${existingMios}

严格按以下 JSON 格式返回：
{
  "mios": [
    {
      "name": "专属军工巨头名称（如 通用汽车 / 洛克希德 / 北方工业 / 三菱重工 / 苏霍伊）",
      "specialty": "主营领域（如 装甲车辆/战斗机/舰艇/导弹/电子雷达）",
      "level": 1,
      "xp": 0,
      "funds": 100,
      "talents": [
        { "name": "极致流水线降本增效", "branch": "量产线", "effect": "产量 +20%", "unlocked": false, "costLevel": 2 },
        { "name": "规模化总装优化", "branch": "量产线", "effect": "产量 +12%", "unlocked": false, "costLevel": 3 },
        { "name": "精工重甲实验室", "branch": "质量线", "effect": "穿深与护甲 +15%", "unlocked": false, "costLevel": 2 },
        { "name": "军民协同科研链", "branch": "科研线", "effect": "科研速度 +8%", "unlocked": false, "costLevel": 3 }
      ]
    }
  ]
}`;

    return { systemPrompt, userPrompt };
}

/**
 * Resolve custom prompt overrides saved by the player (supports optional placeholders).
 */
export function resolvePromptWithOverride(defaultPrompts, override, vars = {}) {
    if (!override || (!override.systemPrompt?.trim() && !override.userPrompt?.trim())) {
        return defaultPrompts;
    }
    const replaceVars = (str) => {
        if (!str) return '';
        return String(str).replace(/\{\{(\w+)\}\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
    };
    return {
        systemPrompt: override.systemPrompt?.trim() ? replaceVars(override.systemPrompt) : defaultPrompts.systemPrompt,
        userPrompt: override.userPrompt?.trim() ? replaceVars(override.userPrompt) : defaultPrompts.userPrompt,
    };
}
