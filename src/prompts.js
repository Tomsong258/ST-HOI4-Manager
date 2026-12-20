/**
 * ST-HOI4-Manager - Structured prompt templates for initialization, turn updates, and focus trees
 */

import { DEFCON_LEVELS } from './constants.js';

export function formatWorldLoreBlock(worldLoreText) {
    const clean = String(worldLoreText || '').trim();
    if (!clean) return '';
    return `【当前角色卡 / 异世界设定世界书（请严格遵循其中地理、历史、种族、魔法/科技法则与势力设定）】\n${clean}`;
}

export function withWorldLore(prompts, worldLoreText = '') {
    const block = formatWorldLoreBlock(worldLoreText);
    if (!block) return prompts;
    const rule = '\n\n【世界书优先原则】已附带当前角色卡/异世界设定世界书，若与现实地球常识冲突，请一律以世界书中的地理、历史、种族、科技/魔法体系与势力设定为准！';
    return {
        systemPrompt: prompts.systemPrompt.includes('世界书优先原则') ? prompts.systemPrompt : `${prompts.systemPrompt}${rule}`,
        userPrompt: prompts.userPrompt.includes('当前角色卡 / 异世界设定世界书') ? prompts.userPrompt : `${block}\n\n${prompts.userPrompt}`,
    };
}

export function buildInitCountryPrompts({ countryName, scenarioDate, defconLevel, extraPrompt, chatContextText, worldLoreText = '' }) {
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
- 本国行动（如保护政要、镇压抵抗、提高某种意识形态支持率）难度默认 Lv.1。

【开局一次性生成范围与精细化要求（非常重要）】
本次开局填表请一次性完整生成以下 **3 大模块**，宁可详实也不要敷衍简略：
1. **页面 3「国内现状」**：
   - overview：写清执政联盟/意识形态特征，合理设置 dailyPP（基础每日政治点数获取：稳定强权/高效政府 2.0~3.0，常规稳定国家 1.2~2.0，分裂动荡/内阁僵局 0.5~1.2），并务必生成 **3~5 个量化国家精神**（写明具体增益/减益数值，如“工业产出 +18%、社会老龄化导致人口增速 -0.3%”）。
   - laws：按真实国情匹配英文 key。
   - economy：gdpNote 与 notes 需涵盖制造业占比、外贸结构、能源/芯片/矿产对外依存度、通胀与财政赤字压力。
   - military：各军种 composition 需给出具体编制与代表装备型号/数量级（如装甲旅/航母/驱逐舰/五代机中队/导弹旅规模），并写清 advancedWeapons 与 nukes。
   - research：与 techTree 保持呼应；completed 列出 3~6 项代表性已掌握科技。
   - espionage：匹配真实机构名与 1–5 级定位，写明具体工作重心与面临的敌方渗透威胁。
   - issues：列出 3~5 个具体结构性国内问题（含成因、影响与严重程度）。
   - cabinet：完整 9 人，尽量使用真实或高度拟真全名，notes 简述派系背景，**三位总司令务必写出量化 specialTrait**。
   - mios：**5 个**不同领域专属军工巨头，每个建议配置 **4 个天赋节点**（覆盖量产降本线 / 精工质量线 / 科研协同线）。
   - currentFocus：仅生成 **1 个**正在进行中的国策（含具体量化完成效果）。
2. **页面 4「国际外交」**：diplomacy（worldTension、overlords 宗主国、allies、rivals、atWar、organizations、sanctions、treaties；完全主权国家 overlords 留空数组 []，如受驻军/安保条约主导则填写 { name, controlLevel, note }）。尽量写实具体条约名、国际组织席位与制裁领域。
3. **页面 7「初版科技树」**：techTree（按当前剧本时代设计 **10 个科技分支 branches × 每类 5 代 nodes，共 50 个节点**；每个节点写出清晰的量化 effect，军工分支填 designerCat 与 unlocksPart；按国家现实科技水平合理标注 completed / active / available / locked）。

（完整约 40 个节点的国策树会在页面 6「国策树」单独生成。）`;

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
    "dailyPP": 1.5,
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
    "overlords": [],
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
  "techTree": {
    "branches": [
      { "key": "b1", "label": "分支中文名（按剧本时代设计 10 个分支）", "icon": "fa-microchip", "color": "#4d9c8e", "designerCat": "infantry|tank|navy|aircraft|" }
    ],
    "nodes": [
      { "id": "b1_1", "branch": "b1", "tier": 1, "title": "科技名", "days": 60, "status": "completed|active|available|locked", "prereqId": null, "effect": "简短效果", "unlocksPart": "装备部件(可选)" }
    ]
  },
  "unlocks": {
    "mio": { "unlocked": true, "reason": "" },
    "nukes": { "unlocked": true, "reason": "" },
    "space": { "unlocked": true, "reason": "" }
  }
}`;

    return withWorldLore({ systemPrompt, userPrompt }, worldLoreText);
}

export function buildTurnUpdatePrompts({ stateSummaryMarkdown, chatContextText, defconLevel, worldLoreText = '' }) {
    const defcon = DEFCON_LEVELS[defconLevel] || DEFCON_LEVELS[5];
    const systemPrompt = `你是大战略角色扮演的“回合结算与状态追踪器”。
请严格遵循以下规则：
1. 【基准锁定】你必须以【当前国家状态摘要】（上一轮已写入世界书的全部既有数据）作为唯一基准进行增量推演，绝不可无视、遗忘或擅自推翻既有数值与设定。
2. 【增量更新】仅根据【最近聊天记录】中新发生的剧情事实，输出发生变化的状态字段（Delta / 新增 / 移除）；聊天未提及的模块一律填 0、null 或空数组，保持原样。
3. 【全 14 页分工协作（勿重复结算本地硬公式）】
   - 本地硬公式自动按 daysPassed 结算：日期推进、**每日政治点数自然增长（daysPassed × dailyPP × 稳定度修正）**、页面 5 交战面板整训部队士气/训练恢复、页面 6 国策进度、页面 7 科技树进度与解锁、页面 3 临时科研与情报机构升级、页面 9 工业建造与军工产线产出（自动注入武器库存）及巨头经验、页面 10 太空任务进度、页面 11 实验设施与特殊计划进度、页面 12 决议读条完成效果、页面 13 组织月收益与私人控制力增长。
   - 由你根据剧情增量更新：页面 2（daysPassed/DEFCON 建议）、页面 3（概览/每日PP/精神/法令/工厂/GDP/增速/债务/新军备/核武/可用间谍/敌方行动/国内问题）、页面 4（全球紧张度/宗主国/盟友/对手/交战/国际组织/制裁/条约）、页面 5（重大战况可用交战面板专属“AI 推演当前战局”，或简单写入 summary）、页面 6（社会撕裂度/隐藏危机国策触发）、页面 10（突发大量发射或反卫星打击时的在轨卫星变动）、页面 11（突破点奖惩/原型试制事件）、页面 13（剧情导致的私人资金奖惩）、页面 14（世界新闻头版快讯）。
4. 【特殊计划原型推演】若状态摘要中有特殊计划处于“原型试制”阶段，请视剧情合理推演试验进展、突破、泄密或事故（写入 specialPrototypeOutcome）。
5. 【全球头条与剧变触发】若聊天中发生值得载入史册的重大事件，可填写 newsHeadline 生成一条头版新闻（否则填 null）；若发生核打击、政变、重大战争爆发等剧变，可将 triggerHiddenFocus 设为 true 并说明原因（隐藏国策仅作为约 10 个危机补充节点，不会作废已完成国策及其加成）。
6. 严格返回合法 JSON 对象，不要附加任何说明文字。`;

    const userPrompt = `【当前 DEFCON 档位与推演准则】
${defcon.prompt}

【当前国家状态摘要（来自上一轮已保存的世界书基准数据）】
${stateSummaryMarkdown}

【最近聊天记录】
${chatContextText || '（暂无新消息）'}

请返回如下 JSON（无变化的数组/字段可填 0、null 或空数组，不要编造未发生的剧变）：
{
  "daysPassed": 7,
  "dayReason": "简要说明为何推进这些天",
  "summary": "本回合关键变化一句话总结",
  "overviewPatch": {
    "leader": null,
    "stabilityDelta": 0,
    "warSupportDelta": 0,
    "politicalPowerDelta": 0,
    "dailyPP": null,
    "addSpirits": [],
    "removeSpiritNames": []
  },
  "lawsPatch": {
    "conscription": null,
    "economyMob": null,
    "trade": null
  },
  "economyPatch": {
    "civilianFactoriesDelta": 0,
    "militaryFactoriesDelta": 0,
    "economyState": null,
    "gdp": null,
    "growthRate": null,
    "debtRatio": null,
    "cashDelta": 0,
    "notes": null
  },
  "militaryPatch": {
    "advancedWeaponsAdd": [],
    "notes": null
  },
  "diplomacyPatch": {
    "worldTensionDelta": 0,
    "addOverlords": [],
    "removeOverlordNames": [],
    "addAllies": [],
    "addRivals": [],
    "addAtWar": [],
    "removeNames": [],
    "addOrganizations": [],
    "removeOrganizationNames": [],
    "addSanctions": [],
    "removeSanctionTargets": [],
    "addTreaties": [],
    "removeTreatyNames": []
  },
  "nukesPatch": {
    "status": null,
    "warheadsDelta": 0,
    "sanctioned": null,
    "sanctionNote": null
  },
  "espionagePatch": {
    "enemyActions": null,
    "focus": null,
    "availableSpiesDelta": 0
  },
  "spacePatch": {
    "satellitesDelta": 0
  },
  "breakthroughDelta": 0,
  "specialPrototypeOutcome": null,
  "newIssues": [
    { "title": "新国内问题", "desc": "描述", "severity": "low|medium|high" }
  ],
  "resolvedIssueTitles": [],
  "socialRiftDelta": 0,
  "defconSuggestion": null,
  "triggerHiddenFocus": false,
  "hiddenFocusReason": "",
  "newsHeadline": null
}
注：newsHeadline（仅重大事件填对象，否则填 null）：{ "headline": "标题", "source": "媒体名", "subhead": "导语", "body": "正文", "reactions": "国际反应", "category": "综合|军事|外交|经济|科技|危机" }。
注：lawsPatch 仅在剧情确实修法时填英文 key（conscription: volunteer|limited|extensive|service|scraping；economyMob: civilian|early|partial|war|total；trade: free|export|limited|closed），否则填 null。
注：militaryPatch.advancedWeaponsAdd 元素格式 { "name": "武器名", "desc": "战略作用" }；diplomacyPatch.addOrganizations 元素 { "name": "组织名", "role": "成员/常任", "note": "" }；addSanctions 元素 { "direction": "imposed|received", "target": "对象国", "content": "内容" }；addTreaties 元素 { "name": "条约名", "partners": "缔约国", "note": "" }。
注：specialPrototypeOutcome 仅在存在原型试制特殊计划且产生进展/事故时填 { "projectName": "项目名", "outcome": "试验/事故/泄密结果简述" }，否则填 null。`;

    return withWorldLore({ systemPrompt, userPrompt }, worldLoreText);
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
    const dipBrief = `紧张度 ${state.diplomacy?.worldTension ?? 25}%；宗主国：${(state.diplomacy?.overlords || []).map((x) => x.name).join('、') || '无'}；盟友：${(state.diplomacy?.allies || []).map((x) => x.name).join('、') || '无'}；对手：${(state.diplomacy?.rivals || []).map((x) => x.name).join('、') || '无'}；交战：${(state.diplomacy?.atWar || []).map((x) => x.name).join('、') || '无'}；组织：${(state.diplomacy?.organizations || []).map((x) => x.name).join('、') || '无'}；制裁：${(state.diplomacy?.sanctions || []).map((x) => `${x.direction === 'imposed' ? '发起' : '遭受'}${x.target}`).join('、') || '无'}`;

    const activeTreeList = state.focusTree?.activeTree === 'hidden' ? (state.focusTree?.hiddenNodes || []) : (state.focusTree?.nodes || []);
    const activeFocus = activeTreeList.find((n) => n.id === state.focusTree?.activeFocusId) || null;
    const activeFocusBrief = activeFocus
        ? `${activeFocus.title}（${activeFocus.branch || 'main'}｜剩余 ${Math.max(0, Math.round((activeFocus.days || 70) - (activeFocus.progressDays || 0)))} / ${activeFocus.days || 70} 天｜效果：${activeFocus.effect || activeFocus.desc || '无'}）`
        : '无';
    const mainDoneBrief = (state.focusTree?.nodes || [])
        .filter((n) => n.status === 'completed')
        .map((n) => `${n.title}${n.effect ? `（${n.effect}）` : ''}`)
        .join('、') || '无';
    const doneFocusesBrief = activeTreeList.filter((n) => n.status === 'completed').map((n) => n.title).join('、') || '无';

    const systemPrompt = hidden
        ? `你是《钢铁雄心4》危机国策补充设计师。请为指定国家设计一套**作为现有主国策树补充的隐藏危机国策树**（仅生成约 **10 个**，即 8~12 个节点）。
严格要求：
- 仅返回合法 JSON 对象，不含任何 Markdown 或解释文字。
- **既有主国策树中已完成的国策及其加成绝对不会作废！** 你只需围绕当前突发危机（核打击、政变、重大战争、经济崩盘等）设计约 10 个全新的应急/反击/复仇/破局国策节点作为补充，切勿重复已完成的国策。
- 所有 prereqIds 与 exclusiveIds 必须引用本次返回的节点 id。
- 坐标 (x, y) 合理错开避免重叠（x 范围 120~1180，y 范围 60~620）。`
        : `你是《钢铁雄心4》原版级国策树总设计师。请为指定国家设计结构恢弘、分支齐全、极具策略深度的国策树 JSON。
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
        ? `请为【${country}】（${date}，当前意识形态：${ideology}）生成一套**约 10 个危机国策的隐藏补充路线**。
触发原因：${reason || '发生剧烈政局变化或极端外部打击（如核打击/政变）'}
- **已完成的现有主线国策（全部保留且加成永久生效，绝不作废，请勿重复）**：${mainDoneBrief}
- 当前正在进行中的国策：${activeFocusBrief}
${extraPrompt ? `- 玩家补充设定：${extraPrompt}` : ''}
要求：仅生成 **约 10 个（8~12 个）** 危机补充节点，branch 使用 "hidden" 或 "final"，体现紧急响应、反击、清算、重建或极端转向。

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
        ? '请为步兵武器(infantry)、坦克装甲(tank)、海军舰艇(navy)、航空飞行器(aircraft)四个类别各设计 6 套专属主力装备（共 24 套）。'
        : `请仅为类别 "${category}" 设计 2~3 套符合该国国情的主力装备。`;

    const doneTechs = (state.techTree?.nodes || []).filter((n) => n.status === 'completed');
    const techRef = doneTechs.length
        ? doneTechs.map((n) => `- [${n.branch}｜第${n.tier}代] **${n.title}**${n.unlocksPart ? `｜解锁部件：${n.unlocksPart}` : ''}${n.effect ? `（${n.effect}）` : ''}`).join('\n')
        : '- 暂无已在页面 7 科技树完成研发的科技（请按国家时代水平合理设计）';
    const extraPrompt = String(state.settings?.extraPrompt || '').trim();

    const systemPrompt = `你是《钢铁雄心4》风格的国防装备总设计师。
请根据国家的时代背景、工业水平、**页面 7 已研发科技与解锁部件**以及军事科技特征，设计贴合现实或剧本设定的主力装备图纸（严格返回合法 JSON 对象，不要附加解释文字）。
- **数量要求**：全套生成时，步兵/装甲/海军/航空四个类别**各设计 6 套**（涵盖主力型号、轻型/低成本量产型、特化/改型/无人或支援型号，形成高低搭配！）。
- **科技联动要求**：优先将下方“页面 7 已研发的科技与解锁部件”融入对应图纸的 modules 模块设计与 stats 性能加成中！
- 每个图纸包含 4 个自定义模块（如主武器/防护装甲/动力系统/观瞄航电等），模块名、口径/动力参数与描述要高度写实、贴合该国军工命名习惯与作战学说。
- **数值量纲参考（现代剧本基准，古代/冷战/科幻请按时代等比缩放）**：
  - infantry（步兵武器）：attack 12~28、defense 10~24、armor 1~8、piercing 6~22、icCost 5~14、productionSpeed 60~140
  - tank（坦克装甲）：attack 30~58、defense 22~44、armor 55~110、piercing 48~98、icCost 40~80、productionSpeed 10~25
  - navy（海军舰艇）：attack 55~108、defense 50~98、armor 38~88、piercing 55~105、icCost 160~320、productionSpeed 1.5~4
  - aircraft（航空飞行器）：attack 48~88、defense 28~56、armor 10~30、piercing 40~82、icCost 80~160、productionSpeed 4~10
- 若该国是内陆国，海军舰艇可设计为内河巡逻艇/湖防艇或标注轻型舰艇；notes 请写出设计定位、优势环境与明确短板。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
工业水平：${indLevel}
各军种时代参考：${eqEra}
${extraPrompt ? `玩家补充设定：${extraPrompt}\n` : ''}生成范围：${scopeDesc}

【页面 7 已研发科技与解锁部件参考（请尽量融入模块与属性）】
${techRef}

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
请根据指定国家的地理条件、剧本时代、工业实力、民用工厂总数与当前面临的问题，策划 4~5 个具有鲜明国家特色、详实工程规模与史诗感的“国家级超级工程”立项方案。
严格返回合法 JSON 对象，不要附加任何多余文字。
- civFactories（占用民工数）必须与该国可用民工总量匹配（普通骨干工程占总民工 10%~25%，终极奇观工程可占 50%~110% 造成战略取舍；古代或弱国请按小规模设计）。
- totalDays（工期天数）建议在 180~1440 天之间。
- buff 必须写明**具体量化增益**（如工业产能 +12%、能源自给率 +35%、GDP 增速 +0.6%、科研速度 +8%、稳定度 +6% 等），notes 写清地理选址、核心技术难点与战略回报。`;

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
    const spaceTechDone = (state.techTree?.nodes || [])
        .filter((n) => n.status === 'completed' && (n.branch === 'space' || n.spaceBonusPct > 0))
        .map((n) => n.title)
        .join('、') || '无';

    const systemPrompt = `你是国家级航天工程总设计师（熟悉 NASA Artemis、CNSA 探月/天宫、SpaceX Starship、ESA、Roscosmos 等真实航天体系）。
请根据指定国家的剧本时间、国力与工业水平，设计一套贴合现实（或剧本设定）的详实太空计划 JSON，严格返回合法 JSON 对象，不要附加解释文字。
- 包含：航天机构名称、航天常驻占用民工数(civFactories)、在轨卫星总数(satellitesInOrbit)、是否与盟友共享实时情报(shareIntelWithAllies)、运载火箭(2~3款，写明发动机循环/推进剂/近地与同步轨道运力/回收方式/可靠性)、探测器与载人飞船(2~3款，写明科学载荷与能源)、航天基础设施(发射场/空间站/深空测控网/低轨星座 2~4 项)、当前/规划发射任务(2~3项)、以及已达成的太空里程碑 key。
- 注意：satellitesInOrbit 参考现实（如美国 2026 年含星链在轨超 10000 颗、中国约 1000~2000 颗、欧/俄/日约几十到数百颗）。
- 若该国是航天弱国，请缩减为探空火箭、合作发射卫星或小型遥感卫星计划；若为超级大国，请给出完整的重型可复用火箭、载人登月、火星探测与巨型星座规划。
- milestones 只能从以下 key 选择：satellite, crewed_orbit, eva, space_station, constellation, lunar_sample, crewed_lunar, lunar_outpost, mars_landing, mars_sample, asteroid, crewed_mars, deep_space。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
GDP：${gdp}｜工业水平：${indLevel}｜DEFCON：${defcon}
已解锁太空相关科技：${spaceTechDone}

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
    const existingSp = (state.specialProjects?.projects || [])
        .map((p) => `- [${p.facilityType}｜${p.status === 'completed' ? '已定型' : p.status === 'active' ? '进行中' : '备选'}] ${p.name}`)
        .join('\n') || '- 暂无';
    const existingSci = (state.specialProjects?.scientists || [])
        .map((s) => `${s.name}(${s.field})`).join('、') || '暂无';

    const systemPrompt = `你是《钢铁雄心4：诸神黄昏（Götterdämmerung）》风格的秘密科研与奇迹武器总规划师。
请根据目标国家的剧本时代、工业水平与地缘需求，设计 2~4 位首席科学家与 **8 项不重复** 的跨代际/改变战局的备用“特殊计划（Special Projects）”供玩家挑选（均衡覆盖 nuclear / aero / land_sea / cyber_ai 四大实验设施领域）。
严格返回合法 JSON 对象，不要附加解释文字。
- 切勿与下方“当前已有特殊计划/科学家”重复。
- facilityType 只能取：nuclear | aero | land_sea | cyber_ai；riskLevel 只能取：低 | 中 | 高 | 极高。
- effect 需写明具体战略威慑与数值加成；prototypeNote 务必写出贴合技术原理的**高画面感原型试车事故/泄密/国际震动情景**，供后续 AI 推演。
- 若为二战/冷战剧本，可给出核裂变、弹道导弹、喷气飞翼、超重坦克、核潜艇等；若为现代/近未来剧本，可给出实用化可控核聚变、高能激光防空矩阵、量子破译超算、战略自主 AI、天基动能武器、高超音速核鱼雷等。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
工业水平：${indLevel}｜DEFCON：${defcon}

【当前已有首席科学家（请避免重名）】
${existingSci}

【当前已有特殊计划（请避免重复）】
${existingSp}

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
请结合目标国家当前剧本时间、社会撕裂度、面临的国内问题以及**页面 12 中已有的决议清单**，设计 4~5 条可供玩家花费政治点数（PP）读条执行的专属国家决议。
严格要求：
- 不要与下方“当前已有决议”重复或雷同，应补充具有国家特色与当前局势针对性的新决议！
- 严格返回合法 JSON 对象，不要附加解释文字。
- category 只能取：economy | industry | military | domestic | diplomacy`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
社会撕裂度：${rift}%
当前国内问题：${issues}
${extraPrompt ? `玩家补充设定：${extraPrompt}\n` : ''}
【页面 12 当前已有决议（请避免重复）】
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
    const overlords = (state.diplomacy?.overlords || []).map((x) => x.name).filter(Boolean);
    const allies = (state.diplomacy?.allies || []).map((x) => x.name).filter(Boolean);
    const rivals = (state.diplomacy?.rivals || []).map((x) => x.name).filter(Boolean);
    const atWar = (state.diplomacy?.atWar || []).map((x) => x.name).filter(Boolean);
    const anomaly = Boolean(state.acquisitions?.anomalyEnabled);
    const currency = state.acquisitions?.currencyName || '亿日元';
    const extraPrompt = String(state.settings?.extraPrompt || '').trim();
    const typeCount = anomaly ? 11 : 10;

    const categoryExamples = [
        '- investment（收益投资类）：如 三井住友银行、三菱UFJ、高盛集团、黑石集团、中国工商银行、伯克希尔哈撒韦、淡马锡',
        '- civilian_mfg（民用实业制造类）：如 中国宇树科技、宁德时代、丰田汽车、特斯拉、西门子、索尼集团、台积电、空客民航',
        '- defense_mfg（军工制造类）：如 三菱重工、洛克希德·马丁、中国北方工业、莱茵金属、达索航空、BAE系统、通用动力',
        '- mining_energy（矿产与能源类）：如 中国稀土矿业集团、沙特阿美、埃克森美孚、必和必拓、国家电网、东京电力、俄气(Gazprom)',
        '- media（网络和电视台媒体机构）：如 日本广播协会(NHK)、BBC、CNN、新华社、路透社、富士电视台、X/Meta、字节跳动',
        '- underworld（涉黑犯罪组织）：如 山口组、西西里黑手党、墨西哥锡那罗亚集团、三合会、俄罗斯战斧帮（若古代/架空请按剧本对应）',
        '- pmc（私人佣兵集团）：如 瓦格纳佣兵集团、黑水/Academi、行政结果(EO)、红宝石安保、法国外籍军团外包体系',
        '- space（太空探索机构）：如 SpaceX、蓝色起源、中国航天科技集团、Rocket Lab、三菱重工宇宙部门、欧洲航天局(ESA)',
        '- research（科研机构）：如 中国科学院、MIT林肯实验室、日本理化学研究所(RIKEN)、德国马普学会、DARPA、贝尔实验室',
        '- charity（慈善机构）：如 国际红十字会、比尔及梅琳达·盖茨基金会、日本财团、无国界医生、慈济基金会',
        ...(anomaly ? ['- anomaly（异常收容和控制机构）：如 SCP基金会、脑叶公司(Lobotomy Corp)、美国联邦控制局(FBC)、全球超自然联盟(GOC)、破碎之神教会'] : []),
    ].join('\n');

    const systemPrompt = `你是大战略全球资本、情报与组织收购顾问。
请根据当前所有在场国家（本国、宗主国、盟友国、竞争国、交战国）、剧本时间与玩家补充背景要求，生成覆盖全面、贴合现实（或剧本设定）的目标组织清单 JSON。
严格返回合法 JSON 对象，不要附加解释文字。
- type 只能取：investment | civilian_mfg | defense_mfg | mining_energy | media | underworld | pmc | space | research | charity${anomaly ? ' | anomaly' : ''}（共 ${typeCount} 类）
- origin 只能取：domestic（本国资产）| ally（盟友/合作国资产）| neutral（中立国资产）| rival（竞争国资产）| at_war（交战国资产）| overlord（宗主国资产）
- **数量要求（非常重要）**：
  - **本国（${country}）**：以上 ${typeCount} 种类型中，**每种类型至少生成 2 个**机构（约 ${typeCount * 2} 个）！
  - **其他在场国家（宗主国、盟友国、竞争国、交战国）**：每个国家尽量覆盖全部类型各 **1~2 个**机构！
  - **总计生成约 50 家机构**（确保不重名，贴合各国真实企业/媒体/军工/黑帮/佣兵/科研/慈善${anomaly ? '/异常收容机构' : ''}背景）。
- **各类型参考示例（请根据剧本国家与时代灵活选用或仿写当地真实/合理机构）**：
${categoryExamples}
- 每条 desc 请保持简洁精炼（15~30 字），以确保完整返回全部 JSON 不被截断。`;

    const userPrompt = `【在场国家清单】
- 本国（domestic，每类型至少 2 个）：${country}
- 宗主国（overlord，若存在则各类型 1~2 个）：${overlords.join('、') || '暂无'}
- 盟友/合作国（ally，各类型 1~2 个）：${allies.join('、') || '暂无（可按剧本补充代表性盟友）'}
- 竞争国（rival，各类型 1~2 个）：${rivals.join('、') || '暂无（可按剧本补充代表性竞争国）'}
- 交战国（at_war，各类型 1~2 个）：${atWar.join('、') || '暂无'}
- 剧本时间：${date}｜结算货币单位：${currency}
- 世界是否存在异常/灵能现象：${anomaly ? '是（必须包含 anomaly 异常收容与控制机构，如 SCP基金会/脑叶公司/美国联邦控制局）' : '否'}
${extraPrompt ? `- 玩家补充背景要求：${extraPrompt}\n` : ''}
严格按以下 JSON 格式返回（总共约 50 家，保持字段简练）：
{
  "market": [
    {
      "name": "组织名",
      "type": "investment|civilian_mfg|defense_mfg|mining_energy|media|underworld|pmc|space|research|charity${anomaly ? '|anomaly' : ''}",
      "country": "所属国家名",
      "origin": "domestic|ally|neutral|rival|at_war|overlord",
      "ppCost": 60,
      "cashCost": 80,
      "monthlyCashIncome": 15,
      "leaderName": "负责人",
      "buff": "具体国家/个人加成",
      "desc": "简短备注说明"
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
    const existingPoolNames = (state.cabinetPool || []).map((c) => `${c.name}(${c.party || ''})`).join('、') || '暂无';

    const systemPrompt = `你是《钢铁雄心4》风格的政治人物与军事将领数据库策划师。
请为目标国家生成 9~12 位来自**其他党派、在野派系、军方不同派系或技术官僚集团**的“备用内阁与三军统帅人才”，供玩家花费 150 政治点数进行任免替换。
严格返回合法 JSON 对象，不要附加解释文字。
- roleKey 只能取：prime_minister | foreign | interior | military | economy | industry | army_chief | navy_chief | air_chief
- 对 army_chief / navy_chief / air_chief 请务必填写极具钢4特色的**量化** specialTrait（如“装甲先锋：+20%装甲兵攻击与防御”“作战理论家：+30%军事理论研究速度”“演习爱好者：每天+0.5三军经验”）。
- positiveTrait 与 negativeTrait 也请尽量写明具体数值权衡（例如稳定度/民工速度/战争支持度/科研速度）。
- 尽量覆盖全部 9 个职位，并**严禁与现任内阁及现有备选池重名**。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
当前执政党/派系：${ruling}
现任内阁成员：${currentNames}
当前备用人才池已有（请避免重名）：${existingPoolNames}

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
            const extra = [n.effect, n.unlocksPart ? `部件:${n.unlocksPart}` : ''].filter(Boolean).join('｜');
            return `- [${n.branch}｜第${n.tier}代｜${st}] ${n.title}${extra ? `（${extra}）` : ''}`;
        })
        .join('\n') || '- 无';
    const page3Active = (state.research?.active || []).map((r) => r.name).join('、') || '无';
    const page3Done = (state.research?.completed || []).slice(0, 12).map((r) => r.name).join('、') || '无';

    const systemPrompt = `你是《钢铁雄心4》科技树总设计师。请根据当前剧本**所处时代**（古代/近代/一战/二战/冷战/现代/科幻），为目标国家自由设计 **10 个贴合该时代的科技树类别（branches）**，每个类别设计 **5 代（tier 1~5，共 50 个线性节点，后一代 prereqId 指向前一代 id）**。
严格返回合法 JSON 对象，不要附加解释文字。
- 例如：古代可设计步骑甲胄/水师舟楫/攻城器械/算学历法/农耕营造/冶金材料/医药丹术/火器抛射/航海贸易/兵法阵型；现代可设计陆军/海军/空军/电子计算机/工业建筑/材料科学/核理论能源/导弹突防/太空运载/陆军学说。
- icon 使用常见 FontAwesome 6 图标名（如 fa-person-rifle, fa-ship, fa-jet-fighter, fa-microchip, fa-industry, fa-cubes, fa-atom, fa-meteor, fa-rocket, fa-chess-knight）。
- **精细化要求**：
  - 研发天数随代数递增（建议第 1 代 60~80 天 → 第 5 代 140~180 天）；
  - 每个节点的 effect 必须写出**具体可衡量的增益数值**（如“步兵软攻 +12%、夜战惩罚 -15%”或“工业产能 +10%、能源效率 +12%”），禁止空洞表述；
  - 军工相关分支必须填写 designerCat（infantry | tank | navy | aircraft）并填写具体的 unlocksPart 以联动装备设计；
  - 电子/科研/工业前沿节点可填写 researchBonusPct（如 3~8）；太空分支节点可填写 spaceBonusPct（如 4~10）；
  - 第 4~5 代标志性突破节点可填写 unlocksSpecial（{ "name": "特殊计划名", "facilityType": "nuclear|aero|land_sea|cyber_ai", "riskLevel": "高|极高", "effect": "效果" }）联动特殊计划。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
工业水平：${indLevel}
${extraPrompt ? `玩家补充设定：${extraPrompt}\n` : ''}
【页面 3 科研参考】
- 正在研究：${page3Active}
- 已掌握代表科技：${page3Done}

【页面 7 当前已有科技树节点（共 ${(state.techTree?.nodes || []).length} 个）】
${existingTree}

严格按以下 JSON 格式返回（10 个 branches × 各 5 代 = 50 个 nodes）：
{
  "branches": [
    { "key": "b1", "label": "分支中文名", "icon": "fa-microchip", "color": "#4d9c8e", "designerCat": "" }
  ],
  "nodes": [
    {
      "id": "b1_1",
      "branch": "b1",
      "tier": 1,
      "title": "科技名称",
      "days": 80,
      "status": "completed|active|available|locked",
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

export function buildExtendTechTreePrompts({ state }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const indLevel = state.economy?.industrialLevel || '未知';
    const extraPrompt = String(state.settings?.extraPrompt || '').trim();
    const nodes = state.techTree?.nodes || [];
    const branchList = Array.isArray(state.techTree?.branches) && state.techTree.branches.length
        ? state.techTree.branches
        : [];
    const branchKeys = branchList.length
        ? branchList.map((b) => b.key)
        : [...new Set(nodes.map((n) => n.branch))];

    const globalMaxTier = nodes.reduce((mx, n) => Math.max(mx, Number(n.tier) || 0), 0) || 5;
    const nextStart = globalMaxTier + 1;
    const nextEnd = globalMaxTier + 5;

    const statusLabelMap = { completed: '已解锁', active: '研发中', available: '可研发', locked: '未解锁' };
    const fullExistingByBranch = branchKeys.map((key) => {
        const meta = branchList.find((b) => b.key === key);
        const brNodes = nodes.filter((n) => n.branch === key).sort((a, b) => (Number(a.tier) || 0) - (Number(b.tier) || 0));
        const last = brNodes[brNodes.length - 1];
        const lines = brNodes.map((n) => {
            const parts = [
                n.effect ? `效果:${n.effect}` : '',
                n.unlocksPart ? `部件:${n.unlocksPart}` : '',
                n.unlocksSpecial?.name ? `特殊计划:${n.unlocksSpecial.name}` : '',
            ].filter(Boolean).join('｜');
            return `  - id="${n.id}" 第${n.tier}代 [${statusLabelMap[n.status] || n.status}] **${n.title}**${parts ? `（${parts}）` : ''}`;
        }).join('\n') || '  - （暂无既有节点）';
        return `### 分支 key="${key}"（${meta?.label || key}${meta?.designerCat ? `｜装备联动:${meta.designerCat}` : ''}）｜当前末节点 id="${last?.id || ''}" 第${last?.tier || 0}代【${last?.title || '无'}】\n${lines}`;
    }).join('\n\n');

    const systemPrompt = `你是《钢铁雄心4》近未来与跨时代科技树总拓展设计师。
请完整通读下方**当前全部已有科技树节点（共 ${nodes.length} 个）**，在此基础上为每一个分支**向后精准拓展 5 代全新科技（第 ${nextStart} 代 → 第 ${nextEnd} 代）**！
严格要求（非常重要，请精细化设计）：
1. 仅返回合法 JSON 对象，不要附加任何 Markdown 解释文字。
2. **严禁重复、换皮或倒退**：下方列出的全部既有科技名称、技术概念、解锁部件与特殊计划都已存在，新增的第 ${nextStart}~${nextEnd} 代**绝不可重复或雷同**，必须体现清晰的技术代差跃迁与范式演进！
3. **只返回新增节点**：不要把已有旧节点重新返回在 nodes 数组中。
4. **精确链式串联**：每个分支第 ${nextStart} 代新节点的 prereqId **必须精确等于该分支当前末节点 id**，第 ${nextStart + 1}~${nextEnd} 代依次链式指向前一代新节点的 id（建议使用稳定清晰的 id，如 ${branchKeys[0] || 'br'}_${nextStart}）。
5. **精细化数值与跨模块联动**：
   - days 按代数递进（建议第 ${nextStart} 代约 ${150 + globalMaxTier * 10} 天 → 第 ${nextEnd} 代约 ${220 + globalMaxTier * 15} 天）；
   - effect 必须写出具体可衡量的增益数值与作战/工业/社会影响；
   - 军事分支填写具体 unlocksPart 以联动装备设计；
   - 科研/信息/材料分支可填写 researchBonusPct（如 4~10）；太空分支填写 spaceBonusPct（如 5~12）；
   - 每分支的高代节点（如第 ${nextEnd - 1} 或第 ${nextEnd} 代）酌情设计 unlocksSpecial（{ "name": "特殊计划名", "facilityType": "nuclear|aero|land_sea|cyber_ai", "riskLevel": "高|极高", "effect": "重大战略效果" }）联动特殊计划！`;

    const userPrompt = `目标国家：${country}｜剧本时间：${date}｜工业水平：${indLevel}
${extraPrompt ? `玩家补充设定：${extraPrompt}\n` : ''}本次拓展代数范围：**第 ${nextStart} 代 → 第 ${nextEnd} 代**（${branchKeys.length} 个分支 × 每分支新增 5 个节点，共 ${branchKeys.length * 5} 个新节点）

【当前已有完整科技树（共 ${nodes.length} 个节点——请通读全量清单并严禁重复概念！）】
${fullExistingByBranch}

严格按以下 JSON 格式返回（仅包含新拓展的第 ${nextStart}~${nextEnd} 代节点）：
{
  "nodes": [
    {
      "id": "ext_${nextStart}_1",
      "branch": "对应分支key",
      "tier": ${nextStart},
      "title": "全新的跨代科技名称",
      "days": ${160 + globalMaxTier * 10},
      "prereqId": "该分支当前末节点id",
      "effect": "具体量化效果描述（如 攻击/防御/产能/科研 +XX%）",
      "unlocksPart": "解锁的新装备部件（军事分支必填，其余可选）",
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
- 每个巨头设计 4 个天赋节点，体现“量产降本线（如 产量 +20%）”vs“精工质量线（如 穿深与护甲 +15%）”vs“科研协同线（如 科研速度 +8%）”的培养分歧！所有天赋 effect 必须给出明确百分比数值，并尽量写清各巨头在真实/剧本历史中的主营王牌产品。`;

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

export function buildWarfareGeneratePrompts({ state }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const extraPrompt = String(state.settings?.extraPrompt || '').trim();
    const defcon = state.settings?.defconLevel || 5;
    const branchesBrief = (state.military?.branches || [])
        .map((b) => `- [${b.type}] ${b.name}｜兵力：${b.personnel || '未知'}｜训练：${b.training || '基础训练'}｜装备水平：${b.equipmentLevel || '未知'}｜编制：${b.composition || '无'}`)
        .join('\n') || '- 无';
    const bpBrief = (state.designer?.blueprints || [])
        .map((bp) => `- id="${bp.id}" [${bp.category}] ${bp.name}（攻${bp.stats?.attack ?? 0}/防${bp.stats?.defense ?? 0}/甲${bp.stats?.armor ?? 0}/穿${bp.stats?.piercing ?? 0}）`)
        .join('\n') || '- 暂无自定义装备图纸（blueprintId 可留空，由系统按时代水平推算）';
    const overlords = (state.diplomacy?.overlords || []).map((x) => `${x.name}(${x.controlLevel || '宗主'})`).join('、') || '无';
    const allies = (state.diplomacy?.allies || []).map((x) => x.name).join('、') || '无';
    const rivals = (state.diplomacy?.rivals || []).map((x) => x.name).join('、') || '无';
    const atWarList = state.diplomacy?.atWar || [];
    const atWar = atWarList.map((x) => x.name).join('、') || '无';
    const isWarTime = atWarList.length > 0 || Number(defcon) <= 2;
    const hasSpace = (state.military?.branches || []).some((b) => b.type === 'space' && b.composition && b.composition.trim() !== '无' && b.equipmentLevel !== '无');

    const systemPrompt = `你是《钢铁雄心4》战区态势地图、多国装备体系与兵牌编制总参谋。
请根据当前国家、剧本时间、当前战争/和平状态、页面 3 军事力量、页面 8 装备图纸与页面 4 国际外交关系，设计一份**简易 SVG 战略态势地图（1000×600 画布）**、**各国专属武器装备图鉴（foreignEquipment）**以及**兵力对等、配备全套装备的可指令兵牌单位 JSON**。
严格要求：
- 仅返回合法 JSON 对象，不含任何 Markdown 或解释文字。
- **地图区域（regions）**：生成 8~14 个多边形区域，精确使用 1000×600 坐标系，用 points="x1,y1 x2,y2 ..." 勾勒出贴合地缘大势的战区轮廓（涵盖我方、竞争国/敌国多个战区、海域/海峡/航道${isWarTime ? '以及全面参战盟友/宗主国的本土与前沿战区' : ''}），并标出 labelX / labelY。owner 只能取 self | ally | overlord | rival | enemy | neutral；terrain 只能取 plains | forest | mountain | desert | urban | sea。
- **关键地标（markers）**：生成 5~10 个首都、军港、空军基地或海峡咽喉（type: capital | port | base | chokepoint）。
- **兵牌单位（units）数量与阵营对等要求（极为关键，严禁兵力严重失衡）**：
  - **我方（faction: "self"）**：生成 **4 个陆军集团军群（army）+ 4 支海军舰队（navy）+ 4 个空军航空大队（air）**${hasSpace ? ' + 1 个太空军编队（space）' : ''}！务必对齐页面 3 各军种训练水平（training）与装备时代水平（equipmentLevel）。
  - **竞争国（faction: "rival"）与 敌对/交战国（faction: "enemy"）**：**必须投入全部主力兵力（多战区、全军种完整编组）！** 严禁只敷衍给某大国 1 个战区 2~3 个单位导致兵力对比严重失衡！参考标准：
    - 军事超级大国/主要强国（如中/美/俄等）：每国投入 **8~14 支主力单位**（覆盖多个战区集团军群、主力舰队/航母打击群/潜艇编队、制空与战略打击航空大队）；
    - 地区强国/中等军事国家（如日/韩/英/法/印/德/澳等）：每国投入 **5~9 支主力单位**；
    - 小国/弱国：每国投入 **3~5 支单位**。
  - **盟友与宗主国（faction: "ally" / "overlord"）**：当前处于 **${isWarTime ? '【战争/战备危机时期】盟友与宗主国须全国参战、扩大战场！' : '【和平时期】'}**
    ${isWarTime
        ? '- 立即按全面战争规模为各参战盟友/宗主国生成**全部主力兵力**（大国 8~14 支、中等国家 5~9 支、小国 3~5 支），并在地图中扩大战场覆盖范围！'
        : '- 和平时期仅投入**部分前出驻军 / 联合巡逻分遣队**（每国 1~3 支代表性单位即可，如驻日美军第7舰队、联合航空分遣队）。'}
- **各国专属武器装备图鉴（foreignEquipment，提升代入感的关键）**：
  - 请为**每一个在场的非本国国家（ally / overlord / rival / enemy）**编撰/还原符合其时代与真实军工体系的专属武器装备（每国建议 4~8 件，覆盖步兵轻武器、主战坦克/装甲、火炮防空、主力舰/潜艇、战斗机/轰炸机/无人机），填入 foreignEquipment 数组并分配唯一 id（如 "feq_cn_1"、"feq_us_1"、"feq_ru_1"）。
  - 示例（以现代剧本为例，若为异世界/古代剧本请按角色卡世界书对应风格编撰）：中国（191式步枪/99A主战坦克/04A步战车/PHL-16火箭炮/红旗-9B防空/055型驱逐舰/歼-20/攻击-11）；美国（M7步枪/M1A2 SEPv3/M2A4布雷德利/HIMARS/爱国者PAC-3/福特级航母/伯克III驱逐舰/F-35A）；俄罗斯（AK-12/T-90M/BMP-3/S-400/伊斯坎德尔/苏-57/北风之神潜艇）。
  - 给出合理的攻/防/甲/穿数值（stats: { attack, defense, armor, piercing }）。
- **多装备槽编制（equipmentSlots，仿《钢铁雄心4》全装编成）**：
  - **禁止只给陆军配 1~2 种武器！** 每个单位必须像 HOI4 一样把可用装备分类尽可能配齐：
    - **army（陆军）**：配置 **5~7 个装备槽**（例如：步兵轻武器[infantry]、主战坦克[tank]、步战车/装甲运输[tank]、火炮与火箭炮[infantry]、野战防空系统[tank]、无人机/侦察支援[aircraft]）。
    - **navy（海军）**：配置 **3~4 个装备槽**（例如：主力舰/航母两栖[navy]、驱逐舰/护卫舰[navy]、潜艇/反潜编队[navy]、舰载机/海航支援[aircraft]）。
    - **air（空军）**：配置 **2~4 个装备槽**（例如：制空/多用途战机[aircraft]、对地/对海打击机[aircraft]、预警/电子战/无人机[aircraft]）。
    - **space（太空军）**：配置 **2 个装备槽**（天基侦察与通信载荷[aircraft]、轨道反导/支援飞行器[aircraft]）。
  - **category** 字段只能严格取：infantry | tank | navy | aircraft（用于联动军工产线与库存补给）。
  - **我方单位（self）**：请在 equipmentSlots[].blueprintId 中**尽可能调用页面 8 已有的全部相关图纸 id**，并在 equipmentName 填入具体装备名。
  - **外军单位（ally/overlord/rival/enemy）**：请把 equipmentSlots[].blueprintId 留空，在 **foreignEquipId** 中关联 foreignEquipment 里对应国家的装备 id，并在 **equipmentName** 中填入该装备具体型号名称！
  - equipped 按国情填写（工业强国 85%~100%，欠发达/被制裁/持久战国家 55%~85%），营造真实的缺装/满装取舍。
- 每个单位的 (x, y) 必须摆放在其阵营对应区域内（陆军放陆地、海军放海域/港口，相互错开尽量避免重叠）。`;

    const userPrompt = `目标国家：${country}｜剧本时间：${date}｜DEFCON ${defcon}｜态势判定：${isWarTime ? '战争/高度战备（盟友须全国参战、扩大战场）' : '和平/冷对峙（盟友部分前出，竞争国与敌国投入全部主力）'}
${extraPrompt ? `玩家补充设定：${extraPrompt}\n` : ''}
【页面 3 军事力量】
${branchesBrief}

【页面 8 装备设计图纸（我方单位请尽可能全部选用绑定至 blueprintId）】
${bpBrief}

【页面 4 在场外交关系】
- 宗主国 (overlord)：${overlords}
- 盟友 (ally)：${allies}
- 竞争国 (rival)：${rivals}
- 交战国 (enemy)：${atWar}

严格按以下 JSON 格式返回：
{
  "mapTitle": "战区态势图标题（如 西太平洋战略态势图）",
  "regions": [
    {
      "id": "r1",
      "name": "区域名",
      "owner": "self|ally|overlord|rival|enemy|neutral",
      "terrain": "plains|forest|mountain|desert|urban|sea",
      "points": "60,80 340,70 360,320 80,340",
      "labelX": 200,
      "labelY": 200
    }
  ],
  "markers": [
    { "name": "首都/军港/海峡", "type": "capital|port|base|chokepoint", "x": 180, "y": 210 }
  ],
  "foreignEquipment": [
    {
      "id": "feq_cn_1",
      "country": "中国",
      "faction": "rival",
      "category": "tank",
      "role": "主战坦克",
      "name": "99A型主战坦克",
      "era": "无人化/信息化",
      "stats": { "attack": 42, "defense": 36, "armor": 52, "piercing": 48 },
      "notes": "重型装甲突击主力"
    }
  ],
  "units": [
    {
      "name": "单位完整名称（如 北方第1集团军群 / 美军第7舰队 / 东部战区第72集团军）",
      "code": "兵牌简称(2~6字符，如 AG-1 / 7F)",
      "country": "所属国家",
      "faction": "self|ally|overlord|rival|enemy",
      "type": "army|navy|air|space",
      "personnel": "兵力规模描述",
      "training": "乌合之众|基础训练|训练有素|精锐之师|百战老兵",
      "trainingPct": 75,
      "morale": 85,
      "strengthPct": 100,
      "equipmentLevel": "对应时代装备描述",
      "order": "garrison|attack|defend|flank|air_sup|blockade|support|train",
      "targetDesc": "当前任务目标说明",
      "x": 220,
      "y": 220,
      "notes": "驻地与编制特点",
      "equipmentSlots": [
        { "category": "infantry", "slotKey": "small_arms", "label": "步兵轻武器", "equipmentName": "具体型号名", "blueprintId": "", "foreignEquipId": "", "required": 1200, "equipped": 1100 },
        { "category": "tank", "slotKey": "mbt", "label": "主战坦克", "equipmentName": "具体型号名", "blueprintId": "", "foreignEquipId": "", "required": 160, "equipped": 145 },
        { "category": "tank", "slotKey": "ifv", "label": "步战车/装甲车", "equipmentName": "具体型号名", "blueprintId": "", "foreignEquipId": "", "required": 260, "equipped": 230 },
        { "category": "infantry", "slotKey": "artillery", "label": "火炮与火箭炮", "equipmentName": "具体型号名", "blueprintId": "", "foreignEquipId": "", "required": 180, "equipped": 165 },
        { "category": "tank", "slotKey": "aa", "label": "野战防空系统", "equipmentName": "具体型号名", "blueprintId": "", "foreignEquipId": "", "required": 60, "equipped": 54 },
        { "category": "aircraft", "slotKey": "drone", "label": "无人机/侦察", "equipmentName": "具体型号名", "blueprintId": "", "foreignEquipId": "", "required": 48, "equipped": 42 }
      ],
      "baseStats": { "attack": 32, "defense": 28, "armor": 40, "piercing": 36 }
    }
  ]
}`;

    return { systemPrompt, userPrompt };
}

export function buildWarfareBattlePrompts({ state, unitSummaries, chatContextText }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const defcon = state.settings?.defconLevel || 5;
    const commanders = (state.cabinet || [])
        .filter((c) => ['army_chief', 'navy_chief', 'air_chief'].includes(c.roleKey) && c.name)
        .map((c) => `- ${c.roleTitle} ${c.name}：${c.specialTrait || c.positiveTrait || '无特性'}`)
        .join('\n') || '- 暂无在任三军总司令';
    const regionsBrief = (state.warfare?.regions || [])
        .map((r) => `- ${r.name}（控制方：${r.owner}｜地形：${r.terrain}）`)
        .join('\n') || '- 暂无';

    const systemPrompt = `你是《钢铁雄心4》风格的战区总参谋与战局仲裁官。
请严格遵循以下裁决原则：
1. 【硬公式战力基准】每个单位括号中的有效战力、攻击、防御、齐装率惩罚、训练度惩罚、士气惩罚与卫星情报协同加成均由本地系统严格计算。缺装严重或训练/士气低落的部队在进攻与防御中必须付出明显更高的伤亡与装备损失！
2. 【合理推演】综合兵力位置、地形、作战指令（order）、三军总司令专属特性、DEFCON 档位与近期聊天剧情，裁决本轮军事交战或对峙的战果。若所有单位都在驻防/整训且无敌对行动，则按低烈度摩擦/整训备战结算。
3. 严格返回合法 JSON 对象，不要附加任何解释文字。`;

    const userPrompt = `焦点国家：${country}｜日期：${date}｜DEFCON ${defcon}

【在任三军统帅专属特性】
${commanders}

【当前战区控制情况】
${regionsBrief}

【全部参战/在场单位（含本地硬公式计算的有效数值与惩罚）】
${unitSummaries}

${chatContextText ? `【最近聊天剧情参考】\n${chatContextText}\n` : ''}
请严格按以下 JSON 格式返回：
{
  "title": "本轮战报标题（如 东海制海权争夺战 / 边境整训态势）",
  "outcome": "victory|advantage|stalemate|setback|defeat",
  "summary": "100~220 字战局推演战报，重点体现装备齐装率、训练度/士气与指挥决策如何影响胜负",
  "unitUpdates": [
    {
      "unitId": "精确对应的单位 id",
      "name": "单位名",
      "strengthDelta": -6,
      "moraleDelta": -4,
      "equipLossPct": 5,
      "newOrder": null,
      "x": null,
      "y": null,
      "note": "本轮受损或战功简述"
    }
  ],
  "regionUpdates": [
    { "regionName": "区域名", "newOwner": "self|ally|overlord|rival|enemy|neutral" }
  ],
  "worldTensionDelta": 0,
  "stabilityDelta": 0,
  "warSupportDelta": 0,
  "newsHeadline": null
}
注：newsHeadline 如发生重大战役可填 { "headline": "标题", "source": "战地快讯", "subhead": "导语", "body": "正文", "reactions": "国际反应", "category": "军事" }，否则填 null。`;

    return { systemPrompt, userPrompt };
}

export function buildCivilianBuildingsPrompts({ state }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const indLevel = state.economy?.industrialLevel || '未知';
    const civ = state.economy?.civilianFactories ?? 0;
    const extraPrompt = String(state.settings?.extraPrompt || '').trim();

    const systemPrompt = `你是大战略国家建设与基础设施总规划师。
当前默认内置的常规民用建筑是 2020 年代现代体系，请根据**指定国家的剧本时代**（古代/前现代/一战/二战/冷战/现代/近未来/科幻）、工业水平与民用工厂规模，设计 **9 项贴合该时代的常规民用建筑扩建方案**！
严格返回合法 JSON 对象，不要附加解释文字。
- 例如：古代可设计“官修水利渠系/驿道与漕运网/匠作营扩建/城防烽燧/常平仓与医局/海港船坞/铁冶矿场/太学书院/军械作坊”；二战可设计“铁路干线/雷达预警站/合成燃油厂/地下防空掩体/民用厂房/兵工厂”；近未来/科幻可设计“聚变电厂/量子算力园/反导激光网/太空发射港/轨道总装厂/生态巨城区块”。
- 务必覆盖民工增长、军工增长、基建物流、防空防御、战略资源、民生稳定、战略威慑/导弹（若时代合适）、太空/高新技术等维度；
- civFactories 应与该国可用民工总量相匹配（建议占总民工 2%~15%，古代/弱国按小数值设计）；totalDays 建议 60~240 天。`;

    const userPrompt = `目标国家：${country}
剧本时间：${date}
工业水平：${indLevel}｜可用民用工厂总量：${civ}
${extraPrompt ? `玩家补充设定：${extraPrompt}\n` : ''}
严格按以下 JSON 格式返回（9 项常规民用建筑）：
{
  "buildings": [
    {
      "name": "建筑名称（贴合当前剧本时代）",
      "civFactories": 15,
      "totalDays": 120,
      "buff": "竣工后具体量化增益说明",
      "rewardCivDelta": 10,
      "rewardMilDelta": 0,
      "rewardStabilityDelta": 0
    }
  ]
}`;

    return { systemPrompt, userPrompt };
}

export function buildEspionagePrompts({ state }) {
    const country = state.overview?.countryName || state.settings?.countryName || '目标国家';
    const date = state.overview?.date || state.settings?.scenarioDate || '2026-01-01';
    const extraPrompt = String(state.settings?.extraPrompt || '').trim();
    const defcon = state.settings?.defconLevel || 5;
    const overlords = (state.diplomacy?.overlords || []).map((x) => x.name).filter(Boolean);
    const allies = (state.diplomacy?.allies || []).map((x) => x.name).filter(Boolean);
    const rivals = (state.diplomacy?.rivals || []).map((x) => x.name).filter(Boolean);
    const atWar = (state.diplomacy?.atWar || []).map((x) => x.name).filter(Boolean);
    const esp = state.espionage || {};
    const existingOps = (esp.operations || [])
        .map((o) => `  - [${o.status === 'completed' ? '已完成' : '执行中'}] 目标:${o.target}(难度Lv.${o.targetLevel ?? 3})｜类型:${o.type}${o.note ? `｜${o.note}` : ''}`)
        .join('\n') || '  - 暂无';
    const existingForeign = (esp.foreignAgencies || [])
        .map((fa) => `  - ${fa.country}[${fa.relation || '在场'}]：${fa.agencyName || '未命名'}（Lv.${fa.level ?? 3}）${fa.note ? `｜${fa.note}` : ''}`)
        .join('\n') || '  - 暂无';

    const systemPrompt = `你是大战略全球情报与秘密战体系总设计官。
请根据当前国家、剧本时代、DEFCON 态势、**玩家已填写的本国情报现状**与在场外交国家，完善并设计：
1. **本国情报机构完整设定（self）**：**若玩家下方已经填写了本国机构名、等级、可用间谍数、工作重心或敌国行动现状，请严格保留并在此基础上润色补充，绝不要擅自推翻或清零！** 空白项则按真实历史或剧本时代补齐（1 级=1 间谍，5 级=5+ 间谍）。
2. **当前所有在场国家的情报机构与等级（foreignAgencies）**：为每一个在场国家（宗主国、盟友国、竞争对手、交战国）生成或保留其真实/拟真的情报机构名称、等级（1~5）与特征备注，供玩家在页面 3 发起间谍行动时精确对抗计算成功率！已有机构请勿重复或无故降级。
严格返回合法 JSON 对象，不要附加解释文字。
- 等级标准：1=初创草台班子（基础35%）、2=常规情报局（50%）、3=成熟秘密机关（65%）、4=大国级情报巨头（80%）、5=顶级全域暗战中枢（92%）。
- 提示：在本国境内执行的行动（如保护政要、镇压抵抗、提高某种意识形态支持率）难度由系统默认按 Lv.1 计算。`;

    const userPrompt = `目标国家（本国）：${country}
剧本时间：${date}｜DEFCON：${defcon}
${extraPrompt ? `玩家补充设定：${extraPrompt}\n` : ''}
【本国当前已填写的情报机构与行动现状（请尊重并沿用玩家已有设定）】
- 机构名称：${esp.agencyName || '（未填写）'}
- 机构等级：Lv.${esp.agencyLevel || 1}
- 可用间谍数：${esp.availableSpies ?? 1}
- 工作重心：${esp.focus || '（未填写）'}
- 敌国对本国渗透/行动现状：${esp.enemyActions || '（未填写）'}
- 当前正在进行/已有的间谍行动：
${existingOps}

【当前已存在的在场国家情报机构（请保留并补全缺失国家）】
${existingForeign}

【在场国家清单（请逐一覆盖其情报机构与等级）】
- 宗主国：${overlords.join('、') || '暂无'}
- 盟友国：${allies.join('、') || '暂无'}
- 竞争对手：${rivals.join('、') || '暂无（如无明确对手，可按剧本补充 2~3 个主要地缘相关国）'}
- 交战国：${atWar.join('、') || '暂无'}

严格按以下 JSON 格式返回：
{
  "self": {
    "agencyName": "本国情报机构名（如 国家安全部 / CIA / 内阁情报调查室 / 东厂）",
    "agencyLevel": 3,
    "availableSpies": 3,
    "focus": "当前工作重心与行动方向",
    "enemyActions": "敌国对本国的渗透/窃密/认知战行动现状"
  },
  "foreignAgencies": [
    {
      "country": "国家名",
      "relation": "宗主国|盟友|竞争对手|交战国",
      "agencyName": "该国情报机构名（如 CIA / 摩萨德 / MI6 / SVR / 公安调查厅）",
      "level": 5,
      "note": "情报强项与反渗透特征简述"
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
