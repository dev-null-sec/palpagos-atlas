import type { WorkbenchTab } from '@/views/OverviewView.vue';
import guideTimings from '@/services/guide-timings.json';

type TimingsMap = Record<WorkbenchTab, { durationSec: number; stepTimes: number[] }>;
const TIMINGS = guideTimings as TimingsMap;

function stepTime(page: WorkbenchTab, idx: number, fallback: number): number {
  return TIMINGS[page]?.stepTimes?.[idx] ?? fallback;
}

function guideDur(page: WorkbenchTab, fallback: number): number {
  return TIMINGS[page]?.durationSec ?? fallback;
}

export interface GuideStepItem {
  timeSec: number;
  title: string;
  desc: string;
}

export interface PageGuideConfig {
  id: WorkbenchTab;
  shortTitle: string;
  title: string;
  subtitle: string;
  videoSrc: string;
  durationSec: number;
  steps: GuideStepItem[];
}

export const PAGE_GUIDES: Partial<Record<WorkbenchTab, PageGuideConfig>> & Record<Exclude<WorkbenchTab, 'teams' | 'guide'>, PageGuideConfig> = {
  overview: {
    id: 'overview',
    shortTitle: '牧场总览',
    title: '牧场总览 · 导入存档与进度一屏看懂',
    subtitle: '3 步上手：如何载入自己的真实存档、核对 1.1 高塔招募与 12 捕缺口',
    videoSrc: './guides/overview.mp4',
    durationSec: guideDur('overview', 12),
    steps: [
      {
        timeSec: stepTime('overview', 0, 0),
        title: '1. 拖入存档文件夹或开启本机跟进',
        desc: '点顶部「导入存档」选择世界文件夹（或直接把整个世界目录拖进网页），Windows 便携版可双击 exe 自动同步，不改原档。',
      },
      {
        timeSec: stepTime('overview', 1, 4.0),
        title: '2. 四大数据卡直达高频查漏页',
        desc: '翠叶鼠、传奇设计图、帕鲁箱与据点 4 张卡均支持一键点击跳转，点顶部「一图流」还能生成高清毕业名片。',
      },
      {
        timeSec: stepTime('overview', 2, 8.0),
        title: '3. 12 捕临门一脚直跳图鉴栖息图',
        desc: '页面底部列出最接近满 12 只经验加成的帕鲁，直接点卡片即可打开图鉴查看它的白天/夜晚栖息云图去补抓。',
      },
    ],
  },
  breeding: {
    id: 'breeding',
    shortTitle: '配种与「霸」',
    title: '配种规划 · 实档路线与三模式计算器',
    subtitle: '无论想按自己仓库算 4 词条多代树，还是正反查配方/跨代传词条，10 秒搞定',
    videoSrc: './guides/breeding.mp4',
    durationSec: guideDur('breeding', 13),
    steps: [
      {
        timeSec: stepTime('breeding', 0, 0),
        title: '1. 选目标与词条算实档多代路线',
        desc: '在「仓库词条路线」点击目标帕鲁卡或预设目标，勾选最多 4 个词条，系统自动对照你的帕鲁箱算出最短跨代路径并标明箱内页格。',
      },
      {
        timeSec: stepTime('breeding', 1, 4.5),
        title: '2. 反向查双亲 + 锁定必含亲代',
        desc: '切到「配种公式正反查」，可查看全部可行双亲（不截断），支持锁定手里已有的一只亲代、按仓库最省事排序，点「试配 ↗」直带入正向推演。',
      },
      {
        timeSec: stepTime('breeding', 2, 8.8),
        title: '3. 正向单亲推演 & A → B 跨代传词条',
        desc: '正向页下方列出亲代 A 与全图鉴的所有子代结果；切「A → B 跨代传词条」可一键算出如何把传说/极品词条跨代传给目标帕鲁。',
      },
    ],
  },
  base: {
    id: 'base',
    shortTitle: '据点产能',
    title: '据点产能体检 · 增益清查墙与实机公式',
    subtitle: '核对 15 座增益建筑缺项与 23 项 1.1 光环帕鲁/词条、展开逐分扣分账单并定位箱内替补',
    videoSrc: './guides/base.mp4',
    durationSec: guideDur('base', 12.5),
    steps: [
      {
        timeSec: stepTime('base', 0, 0),
        title: '1. 切据点展开 100 分扣分账单与四大底线',
        desc: '点击评分卡或算式条即可展开/收起逐分扣分依据；红灯底线卡支持一键直跳下方对应工种的帕鲁箱替补。',
      },
      {
        timeSec: stepTime('base', 1, 4.0),
        title: '2. 核对 15 座增益建筑与 23 项光环帕鲁/词条',
        desc: '全量陈列已建与缺失增益建筑（自动标出本据点建议补建项，研究所跨据点共享），并直接标出箱内闲置可调入的光环宠页格。',
      },
      {
        timeSec: stepTime('base', 2, 8.2),
        title: '3. 监控台换挡看产能公式与排查在岗帕鲁',
        desc: '在「正常 / 卖力 / 残酷」间切换实时对比每小时产能公式；点击参与帕鲁徽章可直接筛选并定位在岗打工帕鲁。',
      },
    ],
  },
  atlas: {
    id: 'atlas',
    shortTitle: '全岛地图',
    title: '全岛收集地图 · 快搜直跳、独显与手动打勾',
    subtitle: '帕洛斯主岛 + 世界树 8K 双图，支持快速定位、坐标复制与按传送点补漏',
    videoSrc: './guides/atlas.mp4',
    durationSec: guideDur('atlas', 12),
    steps: [
      {
        timeSec: stepTime('atlas', 0, 0),
        title: '1. 顶部快搜直跳（支持跨世界树图层）',
        desc: '在快搜框输入头目名、传送点或坐标（如「阿努比斯」「世界树」），点击候选即可自动切图层并放大聚焦，即使收起右侧清单也能秒找。',
      },
      {
        timeSec: stepTime('atlas', 1, 4.2),
        title: '2. 标点卡片复制坐标 + 手动打勾记录',
        desc: '点击任意标点可一键复制游戏内 (X, Y) 坐标、查看最近传送点；对于周期刷新点或头目，可点「标记已刷/已拿」本地打勾持久化。',
      },
      {
        timeSec: stepTime('atlas', 2, 8.2),
        title: '3. 双击单类独显 & 按传送点高效清图',
        desc: '单击顶部图例开关某类标点，双击某个图例可只看这一类（点「全选」恢复）；右侧补漏清单按最近传送点分组，传送过去一波清完。',
      },
    ],
  },
  palbox: {
    id: 'palbox',
    shortTitle: '帕鲁箱与图纸',
    title: '帕鲁箱与图纸 · 多词联搜、页格定位与查漏',
    subtitle: '秒找箱子里带指定词条的胚子，按页格顺序对照游戏内帕鲁箱，一屏扫清传奇图纸缺口',
    videoSrc: './guides/palbox.mp4',
    durationSec: guideDur('palbox', 11.5),
    steps: [
      {
        timeSec: stepTime('palbox', 0, 0),
        title: '1. 空格多关键词组合搜胚子',
        desc: '搜索框支持空格分隔多个关键词（如「阿努比斯 工匠」或「空涡龙 传说」），再配合属性、工种与高 IV / 满 4 星胶囊秒级定位目标宠。',
      },
      {
        timeSec: stepTime('palbox', 1, 4.0),
        title: '2. 按箱子页格排序 & 一键送去配种',
        desc: '排序选「按箱子页格顺序」即可和游戏内 P1-1 页格一一对应；卡片底部可一键查看图鉴、直接「以此当亲代」推演或设为配种目标。',
      },
      {
        timeSec: stepTime('palbox', 2, 7.6),
        title: '3. 传奇/史诗设计图按掉落区查漏',
        desc: '切到「传奇/史诗设计图实档查漏」自动合并背包与公会储物箱，按「石油钻井平台 / 世界树 / 头目」分区筛选还没刷到的高阶图纸。',
      },
    ],
  },
  codex: {
    id: 'codex',
    shortTitle: '帕鲁图鉴',
    title: '帕鲁图鉴 · 工种排序、昼夜栖息云图与技能反查',
    subtitle: '按打工工种排强弱、看官方昼夜分布云图找野怪、点击主动技反查谁能升级学会',
    videoSrc: './guides/codex.mp4',
    durationSec: guideDur('codex', 12.5),
    steps: [
      {
        timeSec: stepTime('codex', 0, 0),
        title: '1. 点工种芯片自动按最高等级排序',
        desc: '点击任意工作适应性（如「手工」「生火」），图鉴会自动切为按该工种等级从高到低排，一眼挑出最强打工宠；也支持按 12 捕临门一脚排序。',
      },
      {
        timeSec: stepTime('codex', 1, 4.2),
        title: '2. 详情弹窗直看白天/夜晚栖息云图',
        desc: '点开任意帕鲁卡片即可在弹窗内查看官方 1.1 栖息分布云图：橙金为白天、蓝青为夜晚，支持滚轮缩放、切换主岛/世界树与定位野外头目。',
      },
      {
        timeSec: stepTime('codex', 2, 8.5),
        title: '3. 常用双亲预览 & 点击技能反查物种',
        desc: '弹窗下方直接展示常用配种双亲与升级技能，点任意主动技能即可弹出可习得该技能的全部帕鲁列表，并支持一键返回原帕鲁详情。',
      },
    ],
  },
};

export const PAGE_GUIDE_ORDER: WorkbenchTab[] = ['overview', 'breeding', 'base', 'atlas', 'palbox', 'codex'];
