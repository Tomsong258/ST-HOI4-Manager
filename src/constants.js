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
        prompt: `DEFCON 1（核战末日）：大国之间的全面战争或核打击已开始。国家最高领导层与核心班底全面转入深层地下掩体，民用互联网与通讯被军方强制接管，全境拉响防空警报，常规社会秩序瞬间解体。军队进入最高战备，所有常规与战略武器解除保险。三位一体核力量（陆基井/发射车、海基核潜艇、空基轰炸机）接收核发射授权码，随时或正在执行首轮打击、全面核反击与末端反导拦截。间谍机关的常规情报网彻底作废。敌后残存特工执行最后的“焦土指令”（拼死瘫痪敌方反导雷达站或指挥节点）；本土情治部门则全力清剿内鬼，并负责掩护国家火种与最高指挥链在末日地堡中存活。`,
    },
};

export const CABINET_ROLES = [
    { key: 'prime_minister', title: '国家总理' },
    { key: 'foreign', title: '外交部长' },
    { key: 'interior', title: '内政宣传部长' },
    { key: 'military', title: '军事部长' },
    { key: 'economy', title: '经济部长' },
    { key: 'industry', title: '工业部长' },
];

export const TRAINING_LEVELS = ['乌合之众', '基础训练', '训练有素', '精锐之师', '百战老兵'];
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
    annualBudget: '约 180 亿美元',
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
