/**
 * ST-HOI4-Manager - Default 10-branch linear Tech Tree (HOI4 style)
 * Split cleanly into civilian vs military:
 *   army | navy | air | electronics | industry | materials | nuclear | missile | space | doctrine
 * Links directly to:
 *  - Page 3 research slots & completed tech list
 *  - Equipment Designer (army / navy / air parts & references)
 *  - Space Program (rockets & missions)
 *  - Special Projects (unlocks advanced special project proposals)
 */

import { deepClone } from './utils/dom.js';

export const TECH_BRANCHES = [
    { key: 'army', label: '陆军科技', icon: 'fa-person-rifle', color: '#c45b4b', designerCat: 'infantry' },
    { key: 'navy', label: '海军科技', icon: 'fa-ship', color: '#3b7cc4', designerCat: 'navy' },
    { key: 'air', label: '空军科技', icon: 'fa-jet-fighter', color: '#5ea1d4', designerCat: 'aircraft' },
    { key: 'electronics', label: '电子与计算机工程', icon: 'fa-microchip', color: '#4d9c8e' },
    { key: 'industry', label: '工业与建筑', icon: 'fa-industry', color: '#d4a63a' },
    { key: 'materials', label: '材料科学', icon: 'fa-cubes', color: '#2ea8a0' },
    { key: 'nuclear', label: '核理论与能源', icon: 'fa-atom', color: '#e0b341' },
    { key: 'missile', label: '导弹与突防工程', icon: 'fa-meteor', color: '#d96b27' },
    { key: 'space', label: '太空运载火箭与任务', icon: 'fa-rocket', color: '#8f6bc9' },
    { key: 'doctrine', label: '陆军学说', icon: 'fa-chess-knight', color: '#6ca86a' },
];

export const DEFAULT_TECH_NODES = [
    // 1. 陆军科技
    { id: 'army_1', branch: 'army', tier: 1, title: '模块化突击步枪与热成像', days: 60, status: 'completed', prereqId: null, effect: '步兵夜战与火力 +10%', unlocksPart: '6.8mm 步枪 / 热成像瞄准具', designerCat: 'infantry' },
    { id: 'army_2', branch: 'army', tier: 2, title: '四代无人炮塔主战坦克', days: 80, status: 'available', prereqId: 'army_1', effect: '装甲攻击/防御 +15%', unlocksPart: '130mm 滑膛炮 / 无人炮塔', designerCat: 'tank' },
    { id: 'army_3', branch: 'army', tier: 3, title: '硬杀伤主动防御与反蜂群', days: 90, status: 'locked', prereqId: 'army_2', effect: '装甲生存率 +20%，有效拦截巡飞弹', unlocksPart: 'APS 主动防御 / 伴随反无人机站', designerCat: 'tank' },
    { id: 'army_4', branch: 'army', tier: 4, title: '轻型动力外骨骼与无人战车', days: 110, status: 'locked', prereqId: 'army_3', effect: '单兵负重与城市战突破 +20%', unlocksPart: '液压/电驱动外骨骼 / UGV 火力车', designerCat: 'infantry' },
    { id: 'army_5', branch: 'army', tier: 5, title: '陆基电磁轨道炮与全电装甲', days: 140, status: 'locked', prereqId: 'army_4', effect: '解锁跨代陆战电磁穿甲体系', unlocksPart: '电热化学炮 / 舰载陆基兼容电磁炮', designerCat: 'tank', unlocksSpecial: { name: '陆基战略电磁轨道炮阵地', facilityType: 'land_sea', riskLevel: '高', effect: '超高初速动能远程拦截与反装甲体系' } },

    // 2. 海军科技
    { id: 'navy_1', branch: 'navy', tier: 1, title: '双波段有源相控阵驱逐舰', days: 60, status: 'completed', prereqId: null, effect: '舰队防空与索敌 +12%', unlocksPart: '双波段数字雷达 / 通用垂发', designerCat: 'navy' },
    { id: 'navy_2', branch: 'navy', tier: 2, title: '全电综合推进 (IEP) 舰体', days: 85, status: 'available', prereqId: 'navy_1', effect: '电力冗余 +40%，隐身静音提升', unlocksPart: '全电推进系统 / 综合射频桅杆', designerCat: 'navy' },
    { id: 'navy_3', branch: 'navy', tier: 3, title: '舰载高能激光近防系统', days: 100, status: 'locked', prereqId: 'navy_2', effect: '反导/反无人艇成本骤降', unlocksPart: '300kW 光纤激光近防塔', designerCat: 'navy' },
    { id: 'navy_4', branch: 'navy', tier: 4, title: '电磁弹射核动力超级航母', days: 120, status: 'locked', prereqId: 'navy_3', effect: '远洋制海/舰载机出动率 +25%', unlocksPart: 'EMALS 电磁弹射 / 隐身舰载无人机', designerCat: 'navy' },
    { id: 'navy_5', branch: 'navy', tier: 5, title: '高超音速反舰与无人武库舰', days: 150, status: 'locked', prereqId: 'navy_4', effect: '形成跨洋海战降维打击能力', unlocksPart: '海基高超音速导弹 / 无人伴随武库艇', designerCat: 'navy', unlocksSpecial: { name: '核动力潜航无人母舰', facilityType: 'land_sea', riskLevel: '极高', effect: '水下隐蔽投送高超导弹与无人机蜂群' } },

    // 3. 空军科技
    { id: 'air_1', branch: 'air', tier: 1, title: '五代隐身战机与超视距空战', days: 60, status: 'completed', prereqId: null, effect: '空优效率 +15%', unlocksPart: 'DSI 进气道 / 内埋弹舱', designerCat: 'aircraft' },
    { id: 'air_2', branch: 'air', tier: 2, title: '自适应变循环涡扇发动机', days: 90, status: 'available', prereqId: 'air_1', effect: '航程与超音速巡航 +20%', unlocksPart: '三涵道自适应发动机', designerCat: 'aircraft' },
    { id: 'air_3', branch: 'air', tier: 3, title: '忠诚僚机与 AI 协同空战', days: 100, status: 'locked', prereqId: 'air_2', effect: '编队制空效能 +25%，飞行员损耗 -30%', unlocksPart: '无人协同指挥链路 / 隐身僚机', designerCat: 'aircraft' },
    { id: 'air_4', branch: 'air', tier: 4, title: '无尾全向隐身六代空优机', days: 120, status: 'locked', prereqId: 'air_3', effect: '全频段极低 RCS，制空绝对优势', unlocksPart: '无尾飞翼布局 / 分布式光电孔径', designerCat: 'aircraft' },
    { id: 'air_5', branch: 'air', tier: 5, title: '临近空间空天往返战机', days: 150, status: 'locked', prereqId: 'air_4', effect: '打通大气层与近地轨道高速突防', unlocksPart: '吸气/火箭组合循环发动机', designerCat: 'aircraft', unlocksSpecial: { name: '临近空间空天轰炸机', facilityType: 'aero', riskLevel: '极高', effect: '2 小时全球到达，突破常规防空网' } },

    // 4. 电子与计算机工程
    { id: 'elec_1', branch: 'electronics', tier: 1, title: '先进制程芯片与算力集群', days: 60, status: 'completed', prereqId: null, effect: '科研速度 +3%', researchBonusPct: 3 },
    { id: 'elec_2', branch: 'electronics', tier: 2, title: 'EUV 自主光刻与光子芯片', days: 90, status: 'available', prereqId: 'elec_1', effect: '科研速度 +5%，免疫高端芯片封锁', researchBonusPct: 5 },
    { id: 'elec_3', branch: 'electronics', tier: 3, title: '国家级多模态战略 AI', days: 105, status: 'locked', prereqId: 'elec_2', effect: '科研速度 +6%，间谍与电子战效率 +15%', researchBonusPct: 6 },
    { id: 'elec_4', branch: 'electronics', tier: 4, title: '实用化量子计算与量子加密', days: 130, status: 'locked', prereqId: 'elec_3', effect: '破译敌国密码速度暴增，本土通信绝对安全', researchBonusPct: 8, unlocksSpecial: { name: '量子密码全破译中枢', facilityType: 'cyber_ai', riskLevel: '高', effect: '实时破译全球非量子加密军事与金融通信' } },
    { id: 'elec_5', branch: 'electronics', tier: 5, title: '通用人工智能 (AGI) 战略大脑', days: 160, status: 'locked', prereqId: 'elec_4', effect: '全面重塑指挥决策、科研与生产调度', researchBonusPct: 12, unlocksSpecial: { name: '战略自主 AGI 联合作战中枢', facilityType: 'cyber_ai', riskLevel: '极高', effect: '全军毫秒级态势调度与自主战略推演' } },

    // 5. 工业与建筑
    { id: 'ind_1', branch: 'industry', tier: 1, title: '全自动黑灯工厂与智能电网', days: 60, status: 'completed', prereqId: null, effect: '民工/军工生产效率 +10%' },
    { id: 'ind_2', branch: 'industry', tier: 2, title: '特高压输电与全国算力网', days: 80, status: 'available', prereqId: 'ind_1', effect: '跨区域能源损耗骤降，工业稳定性提升' },
    { id: 'ind_3', branch: 'industry', tier: 3, title: '模块化建筑与深海/极地工程', days: 95, status: 'locked', prereqId: 'ind_2', effect: '民用工程与超级工程工期 -15%' },
    { id: 'ind_4', branch: 'industry', tier: 4, title: '基因编辑、mRNA 与精准医疗', days: 115, status: 'locked', prereqId: 'ind_3', effect: '稳定度 +5%，大幅降低瘟疫与战伤死亡率' },
    { id: 'ind_5', branch: 'industry', tier: 5, title: '分子制造与生态巨城', days: 145, status: 'locked', prereqId: 'ind_4', effect: '工业与民生承载力产生跨时代跃升', researchBonusPct: 6 },

    // 6. 材料科学（独立分支）
    { id: 'mat_1', branch: 'materials', tier: 1, title: '高强碳纤维与复合材料', days: 60, status: 'completed', prereqId: null, effect: '航空与航天结构减重 +10%' },
    { id: 'mat_2', branch: 'materials', tier: 2, title: '耐高温单晶合金与特种陶瓷', days: 85, status: 'available', prereqId: 'mat_1', effect: '航发寿命、防弹装甲与再入防热提升' },
    { id: 'mat_3', branch: 'materials', tier: 3, title: '宽频吸波超材料与隐身涂层', days: 100, status: 'locked', prereqId: 'mat_2', effect: '战机、舰艇与战车雷达反射特征骤降' },
    { id: 'mat_4', branch: 'materials', tier: 4, title: '石墨烯与碳纳米管宏观编织', days: 125, status: 'locked', prereqId: 'mat_3', effect: '为太空电梯、高能电池与轻型装甲奠基', researchBonusPct: 4 },
    { id: 'mat_5', branch: 'materials', tier: 5, title: '常温超导材料实用化', days: 155, status: 'locked', prereqId: 'mat_4', effect: '输电零损耗，磁悬浮/核聚变/电磁武器全面爆发', researchBonusPct: 10, unlocksSpecial: { name: '常温超导全国零损耗骨干电网', facilityType: 'nuclear', riskLevel: '高', effect: '全球工业成本骤降，解锁聚变与轨道加速器' } },

    // 7. 核理论与能源（民用独立分支）
    { id: 'nuc_1', branch: 'nuclear', tier: 1, title: '三代压水堆与核燃料闭式循环', days: 65, status: 'completed', prereqId: null, effect: '核电基荷稳定，乏燃料利用率提升' },
    { id: 'nuc_2', branch: 'nuclear', tier: 2, title: '小型模块化核反应堆 (SMR)', days: 90, status: 'available', prereqId: 'nuc_1', effect: '偏远地区、前线基地与深海/太空能源自给' },
    { id: 'nuc_3', branch: 'nuclear', tier: 3, title: '四代高温气冷堆与钍基熔盐堆', days: 110, status: 'locked', prereqId: 'nuc_2', effect: '固有安全、无堆芯熔毁风险，工业供热 +15%' },
    { id: 'nuc_4', branch: 'nuclear', tier: 4, title: '可控核聚变能量净增益点火', days: 135, status: 'locked', prereqId: 'nuc_3', effect: 'Q>1 持续稳态运行，全领域科研速度 +6%', researchBonusPct: 6 },
    { id: 'nuc_5', branch: 'nuclear', tier: 5, title: '商用磁约束核聚变电站', days: 165, status: 'locked', prereqId: 'nuc_4', effect: '迈向无限清洁能源时代', researchBonusPct: 8, unlocksSpecial: { name: '实用化磁约束核聚变电站/舰用堆', facilityType: 'nuclear', riskLevel: '极高', effect: '彻底解除国家能源约束，驱动未来超级工程' } },

    // 8. 导弹与突防工程（军用独立分支）
    { id: 'msl_1', branch: 'missile', tier: 1, title: '复合制导巡航导弹与饱和打击', days: 65, status: 'available', prereqId: null, effect: '远程精确对地/反舰火力 +15%' },
    { id: 'msl_2', branch: 'missile', tier: 2, title: '多弹头分导与机动发射技术', days: 85, status: 'locked', prereqId: 'msl_1', effect: '战略威慑与二次反击生存率 +20%' },
    { id: 'msl_3', branch: 'missile', tier: 3, title: '高超音速滑翔与变轨突防', days: 105, status: 'locked', prereqId: 'msl_2', effect: '突破常规反导拦截网，突防成功率 +25%' },
    { id: 'msl_4', branch: 'missile', tier: 4, title: '中段大气层外反导拦截', days: 120, status: 'locked', prereqId: 'msl_3', effect: '本土战略反导防空网显著增强' },
    { id: 'msl_5', branch: 'missile', tier: 5, title: '全球即时打击与空天轨道突防', days: 150, status: 'locked', prereqId: 'msl_4', effect: '具备 1 小时内打击全球任意目标的能力', unlocksSpecial: { name: '全高超空天突防打击群', facilityType: 'aero', riskLevel: '极高', effect: '无死角全球快速打击与反导压制' } },

    // 9. 太空运载火箭与太空任务
    { id: 'spc_1', branch: 'space', tier: 1, title: '液氧甲烷火箭一级垂直回收', days: 70, status: 'available', prereqId: null, effect: '发射成本 -50%，助力低轨星座快速组网', spaceBonusPct: 2 },
    { id: 'spc_2', branch: 'space', tier: 2, title: '万人级在轨低轨巨型星座', days: 90, status: 'locked', prereqId: 'spc_1', effect: '联动页 7 卫星情报与全球高速通信', spaceBonusPct: 3 },
    { id: 'spc_3', branch: 'space', tier: 3, title: '百吨级完全可复用超重火箭', days: 115, status: 'locked', prereqId: 'spc_2', effect: '解锁地月转移大规模货运与在轨加注', spaceBonusPct: 4 },
    { id: 'spc_4', branch: 'space', tier: 4, title: '载人登月与南极水冰原位利用', days: 130, status: 'locked', prereqId: 'spc_3', effect: '解锁永久月球南极科研前哨站', spaceBonusPct: 5 },
    { id: 'spc_5', branch: 'space', tier: 5, title: '核热深空推进与火星移民船坞', days: 160, status: 'locked', prereqId: 'spc_4', effect: '打通太阳系内大规模载人/资源航线', spaceBonusPct: 8, unlocksSpecial: { name: '天基动能打击网（上帝之杖）', facilityType: 'aero', riskLevel: '极高', effect: '零辐射轨道高超动能打击，重塑全球战略威慑' } },

    // 10. 陆军学说
    { id: 'doc_1', branch: 'doctrine', tier: 1, title: '现代合成旅与分散火力学说', days: 65, status: 'available', prereqId: null, effect: '合成营独立作战与火力反应 +15%' },
    { id: 'doc_2', branch: 'doctrine', tier: 2, title: '信息化联合作战与数据链', days: 85, status: 'locked', prereqId: 'doc_1', effect: '陆海空天电五维协同 +20%' },
    { id: 'doc_3', branch: 'doctrine', tier: 3, title: '非对称区域拒止 (A2/AD)', days: 95, status: 'locked', prereqId: 'doc_2', effect: '本土防御与远程火力覆盖 +25%' },
    { id: 'doc_4', branch: 'doctrine', tier: 4, title: '无人化蜂群与算法作战学说', days: 120, status: 'locked', prereqId: 'doc_3', effect: '人类指挥+无人集群突击，伤亡大幅下降' },
    { id: 'doc_5', branch: 'doctrine', tier: 5, title: '全域透明认知战终极学说', days: 140, status: 'locked', prereqId: 'doc_4', effect: '先敌发现、先敌瘫痪、信息维度全面压制' },
];

export function createDefaultTechTree() {
    return deepClone(DEFAULT_TECH_NODES).map((n) => ({
        ...n,
        progressDays: n.status === 'completed' ? n.days : 0,
        mioId: '',
    }));
}

export function getTechBranches(state) {
    const custom = state?.techTree?.branches;
    if (Array.isArray(custom) && custom.length > 0) return custom;
    return TECH_BRANCHES;
}
