/**
 * ST-HOI4-Manager - Constants, presets, DEFCON modes, and defaults
 */

export const EXTENSION_ID = 'st_hoi4_manager';
export const EXTENSION_NAME = 'ST-HOI4-Manager';
export const STORAGE_PREFIX = 'st_hoi4_manager_v1_';
export const GLOBAL_SETTINGS_KEY = 'st_hoi4_manager_global_v1';
export const LOREBOOK_ENTRY_PREFIX = '[HOI4]';
export const MAX_SNAPSHOTS = 15;

export const DEFCON_LEVELS = {
    5: {
        level: 5,
        code: 'DEFCON 5',
        label: '常态和平',
        color: '#3f9d5f',
        short: '贸易与民航正常，常规驻防与静默情报',
        prompt: `DEFCON 5（常态和平）：全球贸易与民航正常运转，外交渠道畅通，公众关注民生与娱乐，偶有局部摩擦但不影响大局。军队进行常规驻防、例行年度演习与人员轮休；战略核力量仅维持最低限度的日常值班。间谍机关以长期潜伏与静默搜集为主，侧重商业/科技窃密、外交监听、策反线人与网络舆论观察，严禁高风险暴力破坏。`,
    },
    4: {
        level: 4,
        code: 'DEFCON 4',
        label: '加强戒备',
        color: '#4e8bc9',
        short: '地缘热点升温，边境加密巡逻与信号截获',
        prompt: `DEFCON 4（加强戒备）：地缘热点升温（边境摩擦、代理人冲突或制裁升级），主流媒体开始渲染紧张局势，黄金与军工股上涨，普通人生活尚未受直接冲击。军队强化边境与防空识别区巡逻，预警机、侦察卫星加密过顶频次，防空雷达全天候高功率开机，部分精锐部队进入值班状态。间谍机关提高情报优先级，唤醒外围线人，加大对敌国军政高层的信号截获与网络漏洞试探，特种侦察分队秘密抵近前沿搜集战场数据。`,
    },
    3: {
        level: 3,
        code: 'DEFCON 3',
        label: '战备升级',
        color: '#d4a63a',
        short: '重大国际危机，撤侨与全军取消休假，灰色暗战',
        prompt: `DEFCON 3（战备升级）：重大国际危机爆发，多国发布旅行警告并启动撤侨，股市剧烈震荡，民众开始恐慌性囤积食物与药品，社交媒体充斥认知战谣言。全军取消休假，无线电通讯切换至加密战备频道；空军战机保持 15 分钟内升空待命，航母编队与战略核潜艇紧急出港隐蔽，陆基机动洲际导弹驶离基地进入预设发射阵地。间谍机关全面转入灰色暗战。发动国家级网络攻击（试探敌方电网、金融与卫星链路），大规模投放虚假情报扰乱敌方决策，并开始向敌国境内渗透破坏小组，随时准备执行袭扰任务。`,
    },
    2: {
        level: 2,
        code: 'DEFCON 2',
        label: '战争边缘',
        color: '#d96b27',
        short: '全面战争一触即发，紧急状态与激活沉睡特工',
        prompt: `DEFCON 2（战争边缘）：全面战争一触即发（例如古巴导弹危机、台海危机）。多国宣布进入紧急状态与宵禁，民航大面积停飞、领空关闭，全球供应链断裂，城市防空洞开启检查，社会出现局部恐慌与挤兑。军队全面征召预备役，战略轰炸机挂载实弹在空中警戒盘旋，陆基核导弹发射井完成加注与目标装订，防空反导系统全线锁定。间谍机关彻底无视国际法与外交豁免，激活全部沉睡特工执行高危物理破坏（切断海底光缆、炸毁变电站与铁路枢纽）、为己方导弹提供激光/坐标引导，并授权对敌方核心科学家与高级将领实施斩首暗杀。`,
    },
    1: {
        level: 1,
        code: 'DEFCON 1',
        label: '核战末日',
        color: '#c93838',
        short: '全面战争/核打击已开始，三位一体解保与焦土指令',
        prompt: `DEFCON 1（核战末日）：大国之间的全面战争或核打击已开始。国家最高领导层与核心班底全面转入深层地下掩体，民用互联网与通讯被军方强制接管，全境拉响防空警报，常规社会秩序瞬间解体。军队进入最高战备，所有常规与战略武器解除保险。三位一体核力量（陆基井/发射车、海基核潜艇、空基轰炸机）接收核发射授权码，随时或正在执行首轮打击、全面核反击与末端反导拦截。间谍机关的常规情报网彻底作废。敌后残存特工执行最后的“焦土指令”（拼死瘫痪敌方反导雷达站或指挥节点）；本土情报部门则全力清剿内鬼，并负责掩护国家火种与最高指挥链在末日地堡中存活。`,
    },
};

export const CABINET_ROLES = [
    { key: 'prime_minister', title: '国家总理' },
    { key: 'foreign', title: '外交部长' },
    { key: 'interior', title: '内政宣传部长' },
    { key: 'military', title: '国防部长' },
    { key: 'economy', title: '经济部长' },
    { key: 'industry', title: '工业部长' },
    { key: 'army_chief', title: '陆军总司令', isCommander: true, exampleTrait: '如 装甲先锋：+20%装甲兵攻击与防御' },
    { key: 'navy_chief', title: '海军总司令', isCommander: true, exampleTrait: '如 决战学说：+15%主力舰攻击与索敌' },
    { key: 'air_chief', title: '空军总司令', isCommander: true, exampleTrait: '如 演习爱好者：每天+0.5三军经验 / 制空大师：+15%空优效率' },
];

export const TRAINING_LEVELS = ['乌合之众', '基础训练', '训练有素', '精锐之师', '百战老兵'];

export const TRAINING_COMBAT_MODS = {
    '乌合之众': { pct: 20, mod: -0.30, moraleCap: 55 },
    '基础训练': { pct: 45, mod: -0.15, moraleCap: 70 },
    '训练有素': { pct: 70, mod: 0, moraleCap: 85 },
    '精锐之师': { pct: 88, mod: 0.12, moraleCap: 95 },
    '百战老兵': { pct: 100, mod: 0.25, moraleCap: 100 },
};

export const WARFARE_FACTIONS = {
    self: { key: 'self', label: '我方', color: '#3f9d5f', bg: '#163523', border: '#6be093' },
    ally: { key: 'ally', label: '盟友', color: '#4e8bc9', bg: '#172b42', border: '#87bef5' },
    overlord: { key: 'overlord', label: '宗主国', color: '#a876c4', bg: '#2c1d38', border: '#d4a6f0' },
    rival: { key: 'rival', label: '竞争国', color: '#d98a2b', bg: '#3a2610', border: '#f7b96b' },
    enemy: { key: 'enemy', label: '敌对/交战', color: '#c93838', bg: '#3d1515', border: '#ff8585' },
    neutral: { key: 'neutral', label: '中立', color: '#7f8ea3', bg: '#1f2630', border: '#aeb9c7' },
};

export const WARFARE_UNIT_TYPES = {
    army: { key: 'army', label: '陆军集团军群', short: '陆', symbol: 'X', icon: 'fa-person-rifle', defaultEquipCat: 'infantry' },
    navy: { key: 'navy', label: '海军舰队', short: '海', symbol: '⚓', icon: 'fa-ship', defaultEquipCat: 'navy' },
    air: { key: 'air', label: '空军航空大队', short: '空', symbol: '✈', icon: 'fa-jet-fighter', defaultEquipCat: 'aircraft' },
    space: { key: 'space', label: '太空军编队', short: '天', symbol: '✦', icon: 'fa-satellite', defaultEquipCat: 'aircraft' },
};

export const WARFARE_ORDERS = [
    { key: 'garrison', label: '待命驻防', color: '#8ea0b5' },
    { key: 'attack', label: '推进进攻', color: '#ff6b6b' },
    { key: 'defend', label: '固守防线', color: '#4ecdc4' },
    { key: 'flank', label: '侧翼迂回', color: '#f6ad55' },
    { key: 'air_sup', label: '夺取制空 / 轰炸', color: '#63b3ed' },
    { key: 'blockade', label: '海上封锁 / 登陆', color: '#7f9cf5' },
    { key: 'support', label: '协同支援盟友', color: '#68d391' },
    { key: 'train', label: '整训补员（恢复士气/训练）', color: '#d4a63a' },
];

export const TERRAIN_META = {
    plains: { label: '平原', fill: '#263426', stroke: '#3c523c' },
    forest: { label: '林地', fill: '#1c2f23', stroke: '#2f4d3a' },
    mountain: { label: '山地', fill: '#35322e', stroke: '#544e47' },
    desert: { label: '荒漠', fill: '#3d3423', stroke: '#5f5137' },
    urban: { label: '城市/核心区', fill: '#31323b', stroke: '#56596a' },
    sea: { label: '海域/航道', fill: '#132436', stroke: '#23415f' },
};
export const EQUIPMENT_LEVELS = [
    '古代 / 冷兵器时代',
    '前现代 / 火器时代',
    '一战 / 工业化时代',
    '二战 / 机械化时代',
    '冷战时代部队（如越/巴/朝）',
    '信息化时代部队（如日/韩/俄/欧）',
    '无人化时代部队（如中/美）',
    '太空 / 科幻时代部队',
];

export const INDUSTRIAL_LEVELS = [
    '1档 · 前工业/农业社会',
    '2档 · 工业化初期',
    '3档 · 工业化国家',
    '4档 · 工业强国',
    '5档 · 工业超级大国',
];

export const ECONOMY_STATES = [
    '1档 · 经济崩溃',
    '2档 · 严重衰退',
    '3档 · 停滞下行',
    '4档 · 稳健增长',
    '5档 · 经济腾飞',
];

export const FOCUS_BRANCH_META = {
    economy: { label: '民生发展线', color: '#4d9c6c' },
    military: { label: '军事发展线', color: '#c45b4b' },
    tech: { label: '科技发展线', color: '#4d82bf' },
    politics: { label: '政治变革线', color: '#a876c4' },
    final: { label: '最终路线', color: '#d4a63a' },
    hidden: { label: '隐藏路线', color: '#d64161' },
};

export const MODERN_2026_EQUIPMENT_TEMPLATES = {
    infantry: [
        {
            name: '2026 模块化智能步兵系统',
            category: 'infantry',
            modules: [
                { slot: '主武器', name: '6.8mm 下一代突击步枪', desc: '高膛压穿甲弹与集成智能火控瞄准镜，有效射程 600m' },
                { slot: '反装甲', name: '便携式顶部攻顶反坦克导弹', desc: '射后不管双模导引，可击穿主动防御盲区' },
                { slot: '防护与外骨骼', name: '四代复合防弹衣与轻型助力外骨骼', desc: '提升负重机动性，降低城市作战伤亡率' },
                { slot: '信息终端', name: '单兵战术数据链与微型侦察无人机', desc: '实时共享战场态势与引导精确火力' },
            ],
            stats: { attack: 18, defense: 14, armor: 2, piercing: 10, icCost: 8, productionSpeed: 100 },
        },
    ],
    tank: [
        {
            name: '2026 第四代无人炮塔主战坦克',
            category: 'tank',
            modules: [
                { slot: '主炮', name: '130mm 电热化学滑膛炮', desc: '配尾翼稳定脱壳穿甲弹与可编程空爆弹' },
                { slot: '装甲与防御', name: '反应装甲 + 硬杀伤主动防御系统 (APS)', desc: '有效拦截巡飞弹与反坦克导弹' },
                { slot: '动力系统', name: '1500hp 混合动力静音推进', desc: '低红外特征并支持短时纯电静默伏击' },
                { slot: '火控电子', name: 'AI 辅助车长观瞄 + 伴随反无人机遥控站', desc: '多目标自动锁定，反 FPV 蜂群' },
            ],
            stats: { attack: 42, defense: 30, armor: 88, piercing: 75, icCost: 55, productionSpeed: 18 },
        },
    ],
    navy: [
        {
            name: '2026 万吨级电磁防空驱逐舰',
            category: 'navy',
            modules: [
                { slot: '舰体动力', name: '全电综合推进 (IEP) 万吨隐身舰体', desc: '为高能激光与雷达提供充沛电力冗余' },
                { slot: '垂直发射', name: '112 单元通用冷热共架垂发', desc: '兼容高超音速反舰、远程反导与对陆巡航导弹' },
                { slot: '雷达电子', name: '双波段有源相控阵数字雷达', desc: '超视距发现隐身战机与弹道导弹再入目标' },
                { slot: '近防系统', name: '300kW 舰载光纤激光 + 高速近防炮', desc: '低成本拦截饱和式无人艇与巡航导弹' },
            ],
            stats: { attack: 80, defense: 75, armor: 65, piercing: 82, icCost: 240, productionSpeed: 2.5 },
        },
    ],
    aircraft: [
        {
            name: '2026 六代隐身协同空优战机',
            category: 'aircraft',
            modules: [
                { slot: '气动与隐身', name: '无尾飞翼宽频全向隐身布局', desc: '极低 RCS 特征，适配高空超音速巡航' },
                { slot: '推进系统', name: '自适应变循环涡扇发动机', desc: '兼顾超音速巡航推力与远程航程省油' },
                { slot: '传感器与航电', name: '分布式孔径光电 + 量子惯导', desc: '在强电子干扰与 GPS 拒止环境下维持感知' },
                { slot: '武器与僚机', name: '内埋超远程空空导弹 + 忠诚僚机指挥链路', desc: '同时指挥 4 架无人作战僚机前出猎杀' },
            ],
            stats: { attack: 68, defense: 40, armor: 18, piercing: 60, icCost: 110, productionSpeed: 7 },
        },
    ],
};

export const MEGAPROJECT_PRESETS = [
    {
        name: '三峡级超级水利枢纽',
        type: 'megaproject',
        civFactories: 200,
        ppCost: 120,
        totalDays: 360,
        buff: '民用电力成本 -20%，防洪抗灾 +30%，全国 GDP 增速 +0.5%',
    },
    {
        name: '国家级第四代核能骨干网',
        type: 'megaproject',
        civFactories: 350,
        ppCost: 180,
        totalDays: 540,
        buff: '工业产出 +15%，能源对外依赖 -50%，科研速度 +5%',
    },
    {
        name: '东京中心商用核聚变电网',
        type: 'megaproject',
        civFactories: 600,
        ppCost: 260,
        totalDays: 720,
        buff: '可用工业容量 +25%，稳定度 +10%，全领域科研速度 +12%',
    },
    {
        name: '南海赤道太空电梯',
        type: 'megaproject',
        civFactories: 1000,
        ppCost: 400,
        totalDays: 1080,
        buff: '太空发射成本 -80%，科研速度 +25%，解锁近地轨道超级工业',
    },
];

export const DEFAULT_GLOBAL_SETTINGS = {
    api: {
        mode: 'st_current', // 'st_current' | 'openai' | 'gemini'
        baseUrl: '',
        apiKey: '',
        model: '',
        reasoningLevel: 'off', // 'off' | 'low' | 'medium' | 'high'
        timeoutSeconds: 90,
        cachedModels: [],
    },
    ui: {
        showFloatingButton: true,
        floatingButtonPos: { right: 20, bottom: 96 },
        lastPage: 'domestic',
        panelRect: null,
        maximized: false,
    },
};

export const LOREBOOK_ENTRY_KEYS = {
    defcon: `${LOREBOOK_ENTRY_PREFIX} DEFCON 与全球态势`,
    overview: `${LOREBOOK_ENTRY_PREFIX} 国家总览与外交`,
    economy: `${LOREBOOK_ENTRY_PREFIX} 经济、工业与超级工程`,
    military: `${LOREBOOK_ENTRY_PREFIX} 军事力量、装备与核武`,
    research: `${LOREBOOK_ENTRY_PREFIX} 科研、情报与内阁巨头`,
    focus: `${LOREBOOK_ENTRY_PREFIX} 国策路线与国内问题`,
    space: `${LOREBOOK_ENTRY_PREFIX} 太空计划与历史日志`,
};

export const SPACE_MILESTONE_DEFS = [
    { key: 'satellite', label: '首颗人造卫星入轨' },
    { key: 'crewed_orbit', label: '载人航天入轨' },
    { key: 'eva', label: '太空出舱行走 (EVA)' },
    { key: 'space_station', label: '空间站常态化驻留' },
    { key: 'constellation', label: '低轨巨型通信/侦察星座' },
    { key: 'lunar_sample', label: '月球无人采样返回' },
    { key: 'crewed_lunar', label: '载人登月' },
    { key: 'lunar_outpost', label: '月球南极科研前哨站' },
    { key: 'mars_landing', label: '火星无人着陆/巡视' },
    { key: 'mars_sample', label: '火星采样返回' },
    { key: 'asteroid', label: '小行星防御/原位采矿' },
    { key: 'crewed_mars', label: '载人登陆火星' },
    { key: 'deep_space', label: '外太阳系深空探测' },
];

export const SPACE_MISSION_PHASES = [
    '方案论证',
    '火箭总装',
    '待发射窗口',
    '发射入轨',
    '巡航探测',
    '长期驻留',
    '已完成',
];

export const SPACE_DEMO_PRESET = {
    agencyName: '国家航天局（2026 现实示范）',
    civFactories: 35,
    satellitesInOrbit: 1000,
    shareIntelWithAllies: false,
    rockets: [
        {
            name: '长征五号 / SLS 级重型火箭',
            fuelType: '液氧液氢 + 液氧煤油',
            payloadTons: 25,
            gtoPayloadTons: 14,
            reusability: '一次性',
            costPerLaunch: '高',
            reliability: 95,
            status: '现役',
            desc: '用于空间站舱段、探月工程与深空探测器发射的主力重型运载火箭。',
        },
        {
            name: '星舰 / 长征九号级超重型可复用火箭',
            fuelType: '液氧甲烷',
            payloadTons: 150,
            gtoPayloadTons: 50,
            reusability: '完全可复用',
            costPerLaunch: '极低（目标）',
            reliability: 82,
            status: '试飞验证中',
            desc: '全流量分级燃烧不锈钢/复合材料箭体，支持在轨加注与地月/火星大规模投送。',
        },
    ],
    probes: [
        {
            name: '月球南极采样/资源勘探着陆器',
            type: '着陆/采样返回',
            massTons: 8.2,
            powerSource: '太阳能帆板 + 蓄电池',
            instruments: '水冰光谱仪、钻取采样臂、激光测距雷达、中继通信载荷',
            desc: '瞄准月球南极永久阴影区水冰资源，为后续载人驻留选址。',
        },
        {
            name: '火星综合环绕与巡视探测器',
            type: '环绕/着陆/巡视',
            massTons: 5.0,
            powerSource: '同位素核电池 (RTG)',
            instruments: '高分辨率地形相机、次表层雷达、气象站与拉曼光谱仪',
            desc: '执行火星地貌测绘、生命迹象搜寻与后续采样返回通信中继。',
        },
    ],
    facilities: [
        { name: '滨海重型航天发射场', type: '发射场', location: '低纬度沿海', capacity: '年均 30+ 次发射', status: '现役', effect: '低纬度借力地球自转，显著提升深空载荷运力' },
        { name: '近地轨道模块化空间站', type: '空间站', location: 'LEO 400km', capacity: '3~6 名航天员常驻', status: '现役', effect: '微重力科研、在轨组装与空间技术验证（科研速度 +3%）' },
        { name: '全球深空测控与中继网', type: '测控网', location: '全球多站 + 地月L2', capacity: '支持火星/深空链路', status: '现役', effect: '保障月背与深空任务 24h 实时通信' },
        { name: '低轨巨型互联网与遥感星座', type: '卫星星座', location: 'LEO 550km', capacity: '数千颗组网', status: '扩建中', effect: '提供全球无盲区通信与高重访侦察能力' },
    ],
    missions: [
        {
            name: '载人重返月球南极任务',
            target: '月球南极',
            phase: '火箭总装',
            launchSite: '滨海重型航天发射场',
            crewCount: 2,
            totalDays: 180,
            progressDays: 30,
            status: 'active',
            rewardType: 'outpost',
            rewardValue: 8,
            rewardNote: '建立月球南极科研前哨站，水冰原位利用验证成功',
        },
        {
            name: '火星样本取回联合任务',
            target: '火星',
            phase: '方案论证',
            launchSite: '滨海重型航天发射场',
            crewCount: 0,
            totalDays: 360,
            progressDays: 0,
            status: 'planned',
            rewardType: 'research_bonus',
            rewardValue: 10,
            rewardNote: '突破行星际往返与气动捕获核心技术',
        },
    ],
    milestones: ['satellite', 'crewed_orbit', 'eva', 'space_station', 'constellation', 'lunar_sample', 'mars_landing'],
};

export const CONSCRIPTION_LAWS = [
    { key: 'volunteer', label: '志愿兵制', desc: '适龄兵源充足，工业与稳定度无惩罚' },
    { key: 'limited', label: '有限征兵', desc: '扩大募兵范围，轻微增加国防开支' },
    { key: 'extensive', label: '广泛征兵', desc: '征召大批适龄青年，轻微拖慢民工效率' },
    { key: 'service', label: '全民服役', desc: '战时扩大兵员池，工业产出受一定影响' },
    { key: 'scraping', label: '刮地皮', desc: '极限动员，社会疲惫与经济大幅承压' },
];

export const ECONOMY_MOBILIZATION_LAWS = [
    { key: 'civilian', label: '民用经济', convertRatio: 0, desc: '民生优先，民工建设正常，军工转换受限' },
    { key: 'early', label: '早期动员', convertRatio: 0.05, desc: '国防订单增加，可小规模将民工转为军工' },
    { key: 'partial', label: '部分动员', convertRatio: 0.12, desc: '关键产业进入战备排产，军工产能提升' },
    { key: 'war', label: '战时经济', convertRatio: 0.25, desc: '国家优先保障军工，可快速军事化大批民工' },
    { key: 'total', label: '总动员', convertRatio: 0.4, desc: '全部经济体为战争服务，社会稳定承压' },
];

export const TRADE_LAWS = [
    { key: 'free', label: '自由贸易', desc: '出口红利最大化，科研速度 +5%，资源留存较少' },
    { key: 'export', label: '出口导向', desc: '兼顾外汇与产能，科研速度 +3%' },
    { key: 'limited', label: '有限出口', desc: '优先满足本国军工与基建原料需求' },
    { key: 'closed', label: '封闭经济', desc: '战时内循环，防止技术/资源外流，但科研速度 -3%' },
];

export const CIVILIAN_BUILDING_PRESETS = [
    {
        name: '扩建民用工厂集群',
        type: 'civilian',
        civFactories: 15,
        ppCost: 0,
        totalDays: 120,
        buff: '竣工后可用民用工厂 +10',
        rewardCivDelta: 10,
    },
    {
        name: '新建军用兵工厂园区',
        type: 'civilian',
        civFactories: 20,
        ppCost: 0,
        totalDays: 150,
        buff: '竣工后可用军用工厂 +10',
        rewardMilDelta: 10,
    },
    {
        name: '国家级交通与电网升级',
        type: 'civilian',
        civFactories: 18,
        ppCost: 0,
        totalDays: 140,
        buff: '基础设施升级：全国物流效率 +15%，工业产能提升',
    },
    {
        name: '防空反导雷达网',
        type: 'civilian',
        civFactories: 12,
        ppCost: 0,
        totalDays: 110,
        buff: '本土战略防空拦截率提升，降低空袭与导弹打击损失',
    },
    {
        name: '战略资源勘探与开采',
        type: 'civilian',
        civFactories: 14,
        ppCost: 0,
        totalDays: 130,
        buff: '稀土/能源/矿产自给率提高，缓解制裁与供应链压力',
    },
    {
        name: '民生住房与医疗中心',
        type: 'civilian',
        civFactories: 10,
        ppCost: 0,
        totalDays: 100,
        buff: '竣工后稳定度 +3%，缓解民众不满',
        rewardStabilityDelta: 3,
    },
    {
        name: '战略导弹发射井群',
        type: 'civilian',
        civFactories: 18,
        ppCost: 0,
        totalDays: 160,
        buff: '增强战略核/常规威慑与二次反击生存率，加固指挥掩体',
    },
    {
        name: '太空发射设施与总装厂房',
        type: 'civilian',
        civFactories: 25,
        ppCost: 0,
        totalDays: 180,
        buff: '提升重型火箭年发射频次与深空载荷保障能力',
    },
    {
        name: '高新技术与金融产业园区',
        type: 'civilian',
        civFactories: 22,
        ppCost: 0,
        totalDays: 150,
        buff: '竣工后民工 +8，显著提升 GDP 增速、资本活力与科研效率',
        rewardCivDelta: 8,
    },
];

export const SPECIAL_FACILITY_TYPES = [
    { key: 'nuclear', label: '核物理 / 能源实验室', shortLabel: '核物理实验室', icon: 'fa-atom', defaultName: '国家核物理与能源实验室' },
    { key: 'aero', label: '空气动力 / 航天试验场', shortLabel: '空天试验场', icon: 'fa-plane-up', defaultName: '高超音速与空天试验基地' },
    { key: 'land_sea', label: '陆海战实验基地', shortLabel: '陆海战基地', icon: 'fa-crosshairs', defaultName: '先进陆海战武器实验中心' },
    { key: 'cyber_ai', label: '赛博与 AI 超算中心', shortLabel: 'AI超算中心', icon: 'fa-brain', defaultName: '国家级战略 AI 与量子超算中心' },
];

export const SPECIAL_PROJECT_PHASES = [
    { key: 'theory', label: '阶段 1：理论立项' },
    { key: 'prototype', label: '阶段 2：原型试制' },
    { key: 'completed', label: '阶段 3：定型列装' },
];

export const DECISION_CATEGORIES = [
    { key: 'economy', label: '经济与资源', icon: 'fa-coins' },
    { key: 'industry', label: '工业与动员', icon: 'fa-industry' },
    { key: 'military', label: '军事与备战', icon: 'fa-shield-halved' },
    { key: 'domestic', label: '内政与稳定', icon: 'fa-scale-balanced' },
    { key: 'diplomacy', label: '外交与暗战', icon: 'fa-globe' },
];

export const AGENCY_LEVEL_DEFS = {
    1: { level: 1, title: '初创草台班子', baseSuccessPct: 35, desc: '仅能执行反渗透与基础打探，对抗大国情报机关几乎毫无胜算' },
    2: { level: 2, title: '常规情报局', baseSuccessPct: 50, desc: '建立基础国内外线人网，可开展军民动向调查' },
    3: { level: 3, title: '成熟秘密机关', baseSuccessPct: 65, desc: '具备密码破译与隐蔽渗透体系，可执行偷取科技与意识形态渗透' },
    4: { level: 4, title: '大国级情报巨头', baseSuccessPct: 80, desc: '拥有国家级网络战与特种破坏能力，可袭扰敌方设施与供应链' },
    5: { level: 5, title: '顶级全域暗战中枢', baseSuccessPct: 92, desc: '全球无死角情报霸权，可执行政变策动、定点斩首与战略级认知战' },
};

export const ESPIONAGE_OPERATION_TYPES = [
    { key: '保护政要', label: '保护政要 / 反渗透（本国默认Lv.1）', minLevel: 1, domesticDefault: true },
    { key: '镇压抵抗', label: '镇压抵抗 / 肃清内鬼（本国默认Lv.1）', minLevel: 1, domesticDefault: true },
    { key: '基础打探', label: '基础打探 / 情报收集', minLevel: 1 },
    { key: '调查动向', label: '调查军队 / 民间动向', minLevel: 2 },
    { key: '偷取科技', label: '偷取科技 / 工业机密', minLevel: 3 },
    { key: '意识形态渗透', label: '提升意识形态支持率（本国默认Lv.1）', minLevel: 3, domesticDefault: true },
    { key: '破坏暗杀', label: '暗战破坏 / 国家级网络战', minLevel: 4 },
    { key: '政变斩首', label: '政变策动 / 定点斩首', minLevel: 5 },
];

export const ORGANIZATION_TYPES = [
    { key: 'investment', label: '收益投资类', example: '三井住友银行', icon: 'fa-building-columns', benefit: '资金收益' },
    { key: 'civilian_mfg', label: '民用实业制造类', example: '中国宇树科技', icon: 'fa-robot', benefit: '工厂建造速度' },
    { key: 'defense_mfg', label: '军工制造类', example: '三菱重工', icon: 'fa-industry', benefit: '军工产能/装备加成' },
    { key: 'mining_energy', label: '矿产与能源类', example: '中国稀土矿业集团', icon: 'fa-gem', benefit: '矿产能源与资金' },
    { key: 'media', label: '网络与电视台媒体', example: '日本广播协会 NHK', icon: 'fa-tv', benefit: '舆论宣传/稳定度/合法性' },
    { key: 'underworld', label: '涉黑犯罪组织', example: '山口组', icon: 'fa-skull-crossbones', benefit: '灰色资金/地下情报' },
    { key: 'pmc', label: '私人佣兵集团', example: '瓦格纳佣兵集团', icon: 'fa-person-rifle', benefit: '海外军事行动' },
    { key: 'space', label: '太空探索机构', example: 'SpaceX', icon: 'fa-rocket', benefit: '太空运力/发射成本下降' },
    { key: 'research', label: '科研机构', example: '国家实验室/名校院所', icon: 'fa-flask', benefit: '科研速度加成' },
    { key: 'charity', label: '慈善机构', example: '红十字/公益基金会', icon: 'fa-hand-holding-heart', benefit: '合法性/政治点数/降撕裂' },
    { key: 'anomaly', label: '异常收容和控制机构', example: 'SCP基金会/脑叶公司/美国联邦控制局', icon: 'fa-eye', benefit: '异常收容与灵能控制', requiresAnomaly: true },
];

export const ORG_ORIGINS = [
    { key: 'domestic', label: '本国资产', acquirable: true },
    { key: 'ally', label: '盟友/合作国资产', acquirable: true },
    { key: 'neutral', label: '中立国资产', acquirable: false },
    { key: 'rival', label: '竞争国资产', acquirable: false },
    { key: 'at_war', label: '交战国资产', acquirable: false },
    { key: 'overlord', label: '宗主国资产', acquirable: false },
];

export const DEFAULT_DECISIONS = [
    {
        id: 'dec_get_civ', category: 'industry', title: '紧急扩建国家民用产能',
        desc: '动用财政资金与地方指标，迅速扩建一批民用工厂投入生产。',
        ppCost: 50, durationDays: 30, progressDays: 0, status: 'available', cooldownDays: 90, remainingCooldown: 0, effectText: '可用民用工厂 +15',
        effects: { civilianFactoriesDelta: 15 },
    },
    {
        id: 'dec_militarize', category: 'industry', title: '战时民工军事化转换',
        desc: '依法将部分民用制造线紧急转产为军工生产线，迅速提升军备产量。',
        ppCost: 40, durationDays: 20, progressDays: 0, status: 'available', cooldownDays: 60, remainingCooldown: 0, effectText: '民工 -20，军工 +20',
        effects: { civilianFactoriesDelta: -20, militaryFactoriesDelta: 20 },
    },
    {
        id: 'dec_resources', category: 'economy', title: '开发国内战略资源',
        desc: '加大稀土、锂矿、油气与粮食主产区勘探投入，提高战略自给率。',
        ppCost: 45, durationDays: 45, progressDays: 0, status: 'available', cooldownDays: 120, remainingCooldown: 0, effectText: '新增国内增益精神，稳定度 +2%',
        effects: { stabilityDelta: 2, addSpirit: { name: '战略资源扩产', effect: '资源自给率与工业韧性提升', type: 'pos' } },
    },
    {
        id: 'dec_monetary', category: 'economy', title: '优化货币与财政政策',
        desc: '央行精准降息/定向信贷叠加财政纾困，稳住汇率并刺激实体投资。',
        ppCost: 60, durationDays: 30, progressDays: 0, status: 'available', cooldownDays: 120, remainingCooldown: 0, effectText: '稳定度 +4%，经济状态向好',
        effects: { stabilityDelta: 4, addLog: '推行货币与财政优化方案，市场信心显著回暖。' },
    },
    {
        id: 'dec_war_bonds', category: 'economy', title: '发行国家级建设/国防债券',
        desc: '向国内民众与主权基金筹集资金，支撑重大工程与军费开支。',
        ppCost: 35, durationDays: 25, progressDays: 0, status: 'available', cooldownDays: 90, remainingCooldown: 0, effectText: '民工 +8，稳定度 -1%',
        effects: { civilianFactoriesDelta: 8, stabilityDelta: -1 },
    },
    {
        id: 'dec_mobilize', category: 'military', title: '动员预备役与战备拉练',
        desc: '组织大规模全军联合战备拉练，迅速提升战争支持度与战备意识。',
        ppCost: 50, durationDays: 20, progressDays: 0, status: 'available', cooldownDays: 90, remainingCooldown: 0, effectText: '战争支持度 +8%，全球紧张度 +3%',
        effects: { warSupportDelta: 8, tensionDelta: 3 },
    },
    {
        id: 'dec_special_fund', category: 'military', title: '拨付特殊计划专项经费',
        desc: '绕过常规审批为实验设施注入经费与科研人才，加快奇迹武器突破。',
        ppCost: 65, durationDays: 30, progressDays: 0, status: 'available', cooldownDays: 60, remainingCooldown: 0, effectText: '突破点数 +25',
        effects: { breakthroughDelta: 25 },
    },
    {
        id: 'dec_propaganda', category: 'domestic', title: '国家级舆论宣传攻势',
        desc: '通过主流媒体与文化动员凝聚社会共识，安抚动荡情绪。',
        ppCost: 40, durationDays: 21, progressDays: 0, status: 'available', cooldownDays: 60, remainingCooldown: 0, effectText: '稳定度 +5%，社会撕裂度 -6%',
        effects: { stabilityDelta: 5, socialRiftDelta: -6 },
    },
    {
        id: 'dec_crackdown', category: 'domestic', title: '强力维稳与镇压骚乱',
        desc: '动用强力执法力量弹压罢工、抗命与极端反对派活动，短期止损但有代价。',
        ppCost: 55, durationDays: 14, progressDays: 0, status: 'available', cooldownDays: 75, remainingCooldown: 0, effectText: '社会撕裂度 -15%，稳定度 -2%',
        effects: { socialRiftDelta: -15, stabilityDelta: -2 },
    },
    {
        id: 'dec_anticorrupt', category: 'domestic', title: '反腐整风与行政提效',
        desc: '清查军政采购与财政贪腐，改善基层治理并恢复民众信任。',
        ppCost: 70, durationDays: 45, progressDays: 0, status: 'available', cooldownDays: 150, remainingCooldown: 0, effectText: '稳定度 +6%，撕裂度 -5%，民工 +5',
        effects: { stabilityDelta: 6, socialRiftDelta: -5, civilianFactoriesDelta: 5 },
    },
    {
        id: 'dec_intel_boost', category: 'diplomacy', title: '扩充情报机构暗战预算',
        desc: '增拨秘密经费用于境外线人网络与反渗透保护。',
        ppCost: 50, durationDays: 30, progressDays: 0, status: 'available', cooldownDays: 150, remainingCooldown: 0, effectText: '可用间谍 +1',
        effects: { spiesDelta: 1 },
    },
    {
        id: 'dec_diplomatic_tour', category: 'diplomacy', title: '元首外交与缓和倡议',
        desc: '展开多边峰会与经贸互访，尝试缓解外部围堵与国际紧张局势。',
        ppCost: 45, durationDays: 25, progressDays: 0, status: 'available', cooldownDays: 90, remainingCooldown: 0, effectText: '全球紧张度 -6%，稳定度 +2%',
        effects: { tensionDelta: -6, stabilityDelta: 2 },
    },
];
