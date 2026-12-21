/**
 * 幻兽帕鲁 1.1 帕鲁工作研究所全量 168 项研究目录与存档进度解析器。
 * 严格对齐 Level.sav GuildExtraSaveDataMap[*].Lab.RawData 与 PalDB 1.1 实机数据。
 */

import type { WorkSuitabilityType } from '../contracts/game-data';
import type { GuildSummary } from '../contracts/save-schema';

export type LabWorkBranch =
  | 'Handcraft'
  | 'EmitFlame'
  | 'Watering'
  | 'Seeding'
  | 'GenerateElectricity'
  | 'Deforest'
  | 'Mining'
  | 'Cool'
  | 'ProductMedicine';

export type LabEffectKind =
  | 'work_speed'
  | 'oil_speed'
  | 'farm_yield'
  | 'farm_growth'
  | 'extra_ore'
  | 'extra_ingot'
  | 'extra_cooking'
  | 'extra_ammo'
  | 'extra_sphere'
  | 'power_save'
  | 'power_storage'
  | 'decay_reduce'
  | 'expedition_time'
  | 'expedition_reward'
  | 'hatch_speed'
  | 'base_pal_atk'
  | 'base_pal_def'
  | 'mat_save'
  | 'research_speed'
  | 'unlock_tech'
  | 'other';

export interface LabResearchDef {
  id: string;
  workType: LabWorkBranch;
  nameZh: string;
  nameEn: string;
  effectZh: string;
  effectEn: string;
  requiredWork: number;
  effectKind: LabEffectKind;
  valuePct: number;
}

export const LAB_RESEARCH_CATALOG: LabResearchDef[] = [
  {
    "id": "Handcraft1",
    "workType": "Handcraft",
    "nameZh": "手工作业速度1",
    "nameEn": "Handiwork Speed 1",
    "effectZh": "手工作业的工作速度 10%",
    "effectEn": "Work Speed for Handiwork 10%",
    "requiredWork": 50000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Handcraft1_2",
    "workType": "Handcraft",
    "nameZh": "手工作业速度2",
    "nameEn": "Handiwork Speed 2",
    "effectZh": "手工作业的工作速度 5%",
    "effectEn": "Work Speed for Handiwork 5%",
    "requiredWork": 200000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Handcraft5",
    "workType": "Handcraft",
    "nameZh": "大型工具箱研发",
    "nameEn": "Large Toolbox Development",
    "effectZh": "解锁科技「大型工具箱」",
    "effectEn": "Unlock Technology: Large Toolbox",
    "requiredWork": 200000,
    "effectKind": "unlock_tech",
    "valuePct": 0
  },
  {
    "id": "Handcraft1_3",
    "workType": "Handcraft",
    "nameZh": "手工作业速度3",
    "nameEn": "Handiwork Speed 3",
    "effectZh": "手工作业的工作速度 5%",
    "effectEn": "Work Speed for Handiwork 5%",
    "requiredWork": 500000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Handcraft1_4",
    "workType": "Handcraft",
    "nameZh": "手工作业速度4",
    "nameEn": "Handiwork Speed 4",
    "effectZh": "手工作业的工作速度 5%",
    "effectEn": "Work Speed for Handiwork 5%",
    "requiredWork": 1500000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Handcraft1_5",
    "workType": "Handcraft",
    "nameZh": "手工作业速度5",
    "nameEn": "Handiwork Speed 5",
    "effectZh": "手工作业的工作速度 10%",
    "effectEn": "Work Speed for Handiwork 10%",
    "requiredWork": 5000000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Handcraft2",
    "workType": "Handcraft",
    "nameZh": "防具制作节约术1",
    "nameEn": "Armor Crafting Optimization 1",
    "effectZh": "防具制作所需的材料 -5%",
    "effectEn": "Materials Required for Producing Armor -5%",
    "requiredWork": 200000,
    "effectKind": "mat_save",
    "valuePct": 5
  },
  {
    "id": "Handcraft2_2",
    "workType": "Handcraft",
    "nameZh": "帕鲁装备制作节约术1",
    "nameEn": "Pal Gear Crafting Cost-Saving Technique 1",
    "effectZh": "帕鲁装备制作所需的材料 -5%",
    "effectEn": "Materials Required for Producing Pal Gear -5%",
    "requiredWork": 150000,
    "effectKind": "mat_save",
    "valuePct": 5
  },
  {
    "id": "Handcraft2_3",
    "workType": "Handcraft",
    "nameZh": "武器制作节约术1",
    "nameEn": "Weapon Crafting Optimization Technique 1",
    "effectZh": "武器制作所需的材料 -5%",
    "effectEn": "Materials Required for Producing Weapon -5%",
    "requiredWork": 500000,
    "effectKind": "mat_save",
    "valuePct": 5
  },
  {
    "id": "Handcraft2_4",
    "workType": "Handcraft",
    "nameZh": "防具制作节约术2",
    "nameEn": "Armor Crafting Optimization Technique 2",
    "effectZh": "防具制作所需的材料 -10%",
    "effectEn": "Materials Required for Producing Armor -10%",
    "requiredWork": 1500000,
    "effectKind": "mat_save",
    "valuePct": 10
  },
  {
    "id": "Handcraft2_5",
    "workType": "Handcraft",
    "nameZh": "帕鲁装备制作节约术2",
    "nameEn": "Pal Gear Crafting Optimization Technique 2",
    "effectZh": "帕鲁装备制作所需的材料 -10%",
    "effectEn": "Materials Required for Producing Pal Gear -10%",
    "requiredWork": 2000000,
    "effectKind": "mat_save",
    "valuePct": 10
  },
  {
    "id": "Handcraft2_6",
    "workType": "Handcraft",
    "nameZh": "武器制作节约术2",
    "nameEn": "Weapon Crafting Optimization Technique 2",
    "effectZh": "武器制作所需的材料 -10%",
    "effectEn": "Materials Required for Producing Weapon -10%",
    "requiredWork": 5000000,
    "effectKind": "mat_save",
    "valuePct": 10
  },
  {
    "id": "Handcraft3",
    "workType": "Handcraft",
    "nameZh": "手工作业研究技巧1",
    "nameEn": "Handiwork Research Tips 1",
    "effectZh": "手工作业的研究速度 10%",
    "effectEn": "Research Speed of Handiwork 10%",
    "requiredWork": 200000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Handcraft3_2",
    "workType": "Handcraft",
    "nameZh": "手工作业研究技巧2",
    "nameEn": "Handiwork Research Tips 2",
    "effectZh": "手工作业的研究速度 10%",
    "effectEn": "Research Speed of Handiwork 10%",
    "requiredWork": 500000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Handcraft3_3",
    "workType": "Handcraft",
    "nameZh": "据点帕鲁强化1",
    "nameEn": "Base Pal Enhancement 1",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 2500000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "Handcraft3_4",
    "workType": "Handcraft",
    "nameZh": "据点帕鲁强化2",
    "nameEn": "Base Pal Enhancement 2",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 5000000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "Handcraft4",
    "workType": "Handcraft",
    "nameZh": "帕鲁球复制技术1",
    "nameEn": "Sphere Duplication Technique 1",
    "effectZh": "帕鲁球的追加生产机率 5%",
    "effectEn": "Additional Crafting Probability of Sphere 5%",
    "requiredWork": 200000,
    "effectKind": "extra_sphere",
    "valuePct": 5
  },
  {
    "id": "Handcraft4_2",
    "workType": "Handcraft",
    "nameZh": "弹药复制技术1",
    "nameEn": "Ammunition Duplication Technique 1",
    "effectZh": "弹药的追加生产机率 5%",
    "effectEn": "Additional Crafting Probability of Ammunition 5%",
    "requiredWork": 500000,
    "effectKind": "extra_ammo",
    "valuePct": 5
  },
  {
    "id": "Handcraft4_3",
    "workType": "Handcraft",
    "nameZh": "帕鲁球复制技术2",
    "nameEn": "Sphere Duplication Technique 2",
    "effectZh": "帕鲁球的追加生产机率 10%",
    "effectEn": "Additional Crafting Probability of Sphere 10%",
    "requiredWork": 2500000,
    "effectKind": "extra_sphere",
    "valuePct": 10
  },
  {
    "id": "Handcraft4_4",
    "workType": "Handcraft",
    "nameZh": "弹药复制技术2",
    "nameEn": "Ammunition Duplication Technique 2",
    "effectZh": "弹药的追加生产机率 10%",
    "effectEn": "Additional Crafting Probability of Ammunition 10%",
    "requiredWork": 5000000,
    "effectKind": "extra_ammo",
    "valuePct": 10
  },
  {
    "id": "Handcraft1_6",
    "workType": "Handcraft",
    "nameZh": "手工作业速度6",
    "nameEn": "Handiwork Speed 6",
    "effectZh": "手工作业的工作速度 10%",
    "effectEn": "Work Speed for Handiwork 10%",
    "requiredWork": 10000000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Handcraft3_5",
    "workType": "Handcraft",
    "nameZh": "据点帕鲁强化3",
    "nameEn": "Base Pal Enhancement 3",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 10000000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "EmitFlame1",
    "workType": "EmitFlame",
    "nameZh": "生火工作研究1",
    "nameEn": "Kindling Research 1",
    "effectZh": "生火的工作速度 10%",
    "effectEn": "Work Speed for Kindling 10%",
    "requiredWork": 50000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "EmitFlame1_2",
    "workType": "EmitFlame",
    "nameZh": "生火工作研究2",
    "nameEn": "Kindling Research 2",
    "effectZh": "生火的工作速度 5%",
    "effectEn": "Work Speed for Kindling 5%",
    "requiredWork": 200000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "EmitFlame5",
    "workType": "EmitFlame",
    "nameZh": "圣火台研发",
    "nameEn": "Flame Cauldron Development",
    "effectZh": "解锁科技「圣火台」",
    "effectEn": "Unlock Technology: Flame Cauldron",
    "requiredWork": 200000,
    "effectKind": "unlock_tech",
    "valuePct": 0
  },
  {
    "id": "EmitFlame1_3",
    "workType": "EmitFlame",
    "nameZh": "生火工作研究3",
    "nameEn": "Kindling Research 3",
    "effectZh": "生火的工作速度 5%",
    "effectEn": "Work Speed for Kindling 5%",
    "requiredWork": 500000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "EmitFlame1_4",
    "workType": "EmitFlame",
    "nameZh": "生火工作研究4",
    "nameEn": "Kindling Research 4",
    "effectZh": "生火的工作速度 5%",
    "effectEn": "Work Speed for Kindling 5%",
    "requiredWork": 1500000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "EmitFlame1_5",
    "workType": "EmitFlame",
    "nameZh": "生火工作研究5",
    "nameEn": "Kindling Research 5",
    "effectZh": "生火的工作速度 10%",
    "effectEn": "Work Speed for Kindling 10%",
    "requiredWork": 5000000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "EmitFlame2",
    "workType": "EmitFlame",
    "nameZh": "孵化促进1",
    "nameEn": "Incubation Acceleration 1",
    "effectZh": "帕鲁蛋的孵化速度 5%",
    "effectEn": "Egg Hatching Speed 5%",
    "requiredWork": 200000,
    "effectKind": "hatch_speed",
    "valuePct": 5
  },
  {
    "id": "EmitFlame2_2",
    "workType": "EmitFlame",
    "nameZh": "孵化促进2",
    "nameEn": "Incubation Acceleration 2",
    "effectZh": "帕鲁蛋的孵化速度 10%",
    "effectEn": "Egg Hatching Speed 10%",
    "requiredWork": 500000,
    "effectKind": "hatch_speed",
    "valuePct": 10
  },
  {
    "id": "EmitFlame2_3",
    "workType": "EmitFlame",
    "nameZh": "孵化促进3",
    "nameEn": "Incubation Acceleration 3",
    "effectZh": "帕鲁蛋的孵化速度 5%",
    "effectEn": "Egg Hatching Speed 5%",
    "requiredWork": 1500000,
    "effectKind": "hatch_speed",
    "valuePct": 5
  },
  {
    "id": "EmitFlame2_4",
    "workType": "EmitFlame",
    "nameZh": "孵化促进4",
    "nameEn": "Incubation Acceleration 4",
    "effectZh": "帕鲁蛋的孵化速度 10%",
    "effectEn": "Egg Hatching Speed 10%",
    "requiredWork": 5000000,
    "effectKind": "hatch_speed",
    "valuePct": 10
  },
  {
    "id": "EmitFlame3",
    "workType": "EmitFlame",
    "nameZh": "生火研究技巧1",
    "nameEn": "Kindling Research Tips 1",
    "effectZh": "生火的研究速度 10%",
    "effectEn": "Research Speed of Kindling 10%",
    "requiredWork": 200000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "EmitFlame3_2",
    "workType": "EmitFlame",
    "nameZh": "生火研究技巧2",
    "nameEn": "Kindling Research Tips 2",
    "effectZh": "生火的研究速度 10%",
    "effectEn": "Research Speed of Kindling 10%",
    "requiredWork": 500000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "EmitFlame3_3",
    "workType": "EmitFlame",
    "nameZh": "据点帕鲁强化1",
    "nameEn": "Base Pal Enhancement 1",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 2500000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "EmitFlame3_4",
    "workType": "EmitFlame",
    "nameZh": "据点帕鲁强化2",
    "nameEn": "Base Pal Enhancement 2",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 5000000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "EmitFlame4",
    "workType": "EmitFlame",
    "nameZh": "大量烹饪术1",
    "nameEn": "Mass Cooking Technique 1",
    "effectZh": "食物的追加生产机率 5%",
    "effectEn": "Additional Crafting Probability of Cooking 5%",
    "requiredWork": 200000,
    "effectKind": "extra_cooking",
    "valuePct": 5
  },
  {
    "id": "EmitFlame4_2",
    "workType": "EmitFlame",
    "nameZh": "精炼技法1",
    "nameEn": "Refinement Technique 1",
    "effectZh": "金属锭的追加生产机率 5%",
    "effectEn": "Additional Crafting Probability of Ingot 5%",
    "requiredWork": 500000,
    "effectKind": "extra_ingot",
    "valuePct": 5
  },
  {
    "id": "EmitFlame4_3",
    "workType": "EmitFlame",
    "nameZh": "大量烹饪术2",
    "nameEn": "Mass Cooking Technique 2",
    "effectZh": "食物的追加生产机率 10%",
    "effectEn": "Additional Crafting Probability of Cooking 10%",
    "requiredWork": 2500000,
    "effectKind": "extra_cooking",
    "valuePct": 10
  },
  {
    "id": "EmitFlame4_4",
    "workType": "EmitFlame",
    "nameZh": "精炼技法2",
    "nameEn": "Refinement Technique 2",
    "effectZh": "金属锭的追加生产机率 10%",
    "effectEn": "Additional Crafting Probability of Ingot 10%",
    "requiredWork": 5000000,
    "effectKind": "extra_ingot",
    "valuePct": 10
  },
  {
    "id": "EmitFlame1_6",
    "workType": "EmitFlame",
    "nameZh": "生火工作研究6",
    "nameEn": "Kindling Research 6",
    "effectZh": "生火的工作速度 10%",
    "effectEn": "Work Speed for Kindling 10%",
    "requiredWork": 10000000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "EmitFlame3_5",
    "workType": "EmitFlame",
    "nameZh": "据点帕鲁强化3",
    "nameEn": "Base Pal Enhancement 3",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 10000000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "Watering1",
    "workType": "Watering",
    "nameZh": "浇水工作研究1",
    "nameEn": "Watering Research 1",
    "effectZh": "浇水的工作速度 10%",
    "effectEn": "Work Speed for Watering 10%",
    "requiredWork": 50000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Watering1_2",
    "workType": "Watering",
    "nameZh": "浇水工作研究2",
    "nameEn": "Watering Research 2",
    "effectZh": "浇水的工作速度 5%",
    "effectEn": "Work Speed for Watering 5%",
    "requiredWork": 150000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Watering5",
    "workType": "Watering",
    "nameZh": "喷泉研发",
    "nameEn": "Fountain Development",
    "effectZh": "解锁科技「喷泉」",
    "effectEn": "Unlock Technology: Fountain",
    "requiredWork": 150000,
    "effectKind": "unlock_tech",
    "valuePct": 0
  },
  {
    "id": "Watering1_3",
    "workType": "Watering",
    "nameZh": "浇水工作研究3",
    "nameEn": "Watering Research 3",
    "effectZh": "浇水的工作速度 5%",
    "effectEn": "Work Speed for Watering 5%",
    "requiredWork": 300000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Watering1_4",
    "workType": "Watering",
    "nameZh": "浇水工作研究4",
    "nameEn": "Watering Research 4",
    "effectZh": "浇水的工作速度 5%",
    "effectEn": "Work Speed for Watering 5%",
    "requiredWork": 750000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Watering1_5",
    "workType": "Watering",
    "nameZh": "浇水工作研究5",
    "nameEn": "Watering Research 5",
    "effectZh": "浇水的工作速度 10%",
    "effectEn": "Work Speed for Watering 10%",
    "requiredWork": 1500000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Watering2",
    "workType": "Watering",
    "nameZh": "作物知识1",
    "nameEn": "Crop Knowledge 1",
    "effectZh": "农园作物的生长速度 5%",
    "effectEn": "Plantation Crop Growth Rate 5%",
    "requiredWork": 150000,
    "effectKind": "farm_growth",
    "valuePct": 5
  },
  {
    "id": "Watering2_2",
    "workType": "Watering",
    "nameZh": "采收知识1",
    "nameEn": "Harvest Knowledge 1",
    "effectZh": "农园的采收量 10%",
    "effectEn": "Plantation Harvest Yield 10%",
    "requiredWork": 300000,
    "effectKind": "farm_yield",
    "valuePct": 10
  },
  {
    "id": "Watering2_3",
    "workType": "Watering",
    "nameZh": "作物知识2",
    "nameEn": "Crop Knowledge 2",
    "effectZh": "农园作物的生长速度 10%",
    "effectEn": "Plantation Crop Growth Rate 10%",
    "requiredWork": 750000,
    "effectKind": "farm_growth",
    "valuePct": 10
  },
  {
    "id": "Watering2_4",
    "workType": "Watering",
    "nameZh": "采收知识2",
    "nameEn": "Harvest Knowledge 2",
    "effectZh": "农园的采收量 10%",
    "effectEn": "Plantation Harvest Yield 10%",
    "requiredWork": 1500000,
    "effectKind": "farm_yield",
    "valuePct": 10
  },
  {
    "id": "Watering3",
    "workType": "Watering",
    "nameZh": "浇水研究技巧1",
    "nameEn": "Watering Research Tips 1",
    "effectZh": "浇水的研究速度 10%",
    "effectEn": "Research Speed of Watering 10%",
    "requiredWork": 200000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Watering3_2",
    "workType": "Watering",
    "nameZh": "浇水研究技巧2",
    "nameEn": "Watering Research Tips 2",
    "effectZh": "浇水的研究速度 10%",
    "effectEn": "Research Speed of Watering 10%",
    "requiredWork": 750000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Watering3_3",
    "workType": "Watering",
    "nameZh": "据点帕鲁强化1",
    "nameEn": "Base Pal Enhancement 1",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 1000000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "Watering3_4",
    "workType": "Watering",
    "nameZh": "据点帕鲁强化2",
    "nameEn": "Base Pal Enhancement 2",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 1500000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "Watering4",
    "workType": "Watering",
    "nameZh": "帕鲁矿粉碎术1",
    "nameEn": "Paldium Crushing Technique 1",
    "effectZh": "矿石的追加生产机率 5%",
    "effectEn": "Additional Crafting Probability of Ore 5%",
    "requiredWork": 500000,
    "effectKind": "extra_ore",
    "valuePct": 5
  },
  {
    "id": "Watering4_2",
    "workType": "Watering",
    "nameZh": "帕鲁矿粉碎术2",
    "nameEn": "Paldium Crushing Technique 2",
    "effectZh": "矿石的追加生产机率 10%",
    "effectEn": "Additional Crafting Probability of Ore 10%",
    "requiredWork": 1000000,
    "effectKind": "extra_ore",
    "valuePct": 10
  },
  {
    "id": "Watering1_6",
    "workType": "Watering",
    "nameZh": "浇水工作研究6",
    "nameEn": "Watering Research 6",
    "effectZh": "浇水的工作速度 10%",
    "effectEn": "Work Speed for Watering 10%",
    "requiredWork": 3000000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Watering3_5",
    "workType": "Watering",
    "nameZh": "据点帕鲁强化3",
    "nameEn": "Base Pal Enhancement 3",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 3000000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "Seeding1",
    "workType": "Seeding",
    "nameZh": "播种工作研究1",
    "nameEn": "Planting Research 1",
    "effectZh": "播种的工作速度 10%",
    "effectEn": "Work Speed for Planting 10%",
    "requiredWork": 50000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Seeding1_2",
    "workType": "Seeding",
    "nameZh": "播种工作研究2",
    "nameEn": "Planting Research 2",
    "effectZh": "播种的工作速度 5%",
    "effectEn": "Work Speed for Planting 5%",
    "requiredWork": 150000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Seeding4",
    "workType": "Seeding",
    "nameZh": "花坛研发",
    "nameEn": "Flower Bed Development",
    "effectZh": "解锁科技「花坛」",
    "effectEn": "Unlock Technology: Flower Bed",
    "requiredWork": 150000,
    "effectKind": "unlock_tech",
    "valuePct": 0
  },
  {
    "id": "Seeding5",
    "workType": "Seeding",
    "nameZh": "筒仓研发",
    "nameEn": "Silo Development",
    "effectZh": "解锁科技「筒仓」",
    "effectEn": "Unlock Technology: Silo",
    "requiredWork": 200000,
    "effectKind": "unlock_tech",
    "valuePct": 0
  },
  {
    "id": "Seeding1_3",
    "workType": "Seeding",
    "nameZh": "播种工作研究3",
    "nameEn": "Planting Research 3",
    "effectZh": "播种的工作速度 5%",
    "effectEn": "Work Speed for Planting 5%",
    "requiredWork": 300000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Seeding1_4",
    "workType": "Seeding",
    "nameZh": "播种工作研究4",
    "nameEn": "Planting Research 4",
    "effectZh": "播种的工作速度 5%",
    "effectEn": "Work Speed for Planting 5%",
    "requiredWork": 750000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Seeding1_5",
    "workType": "Seeding",
    "nameZh": "播种工作研究5",
    "nameEn": "Planting Research 5",
    "effectZh": "播种的工作速度 10%",
    "effectEn": "Work Speed for Planting 10%",
    "requiredWork": 1500000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Seeding2",
    "workType": "Seeding",
    "nameZh": "作物知识1",
    "nameEn": "Crop Knowledge 1",
    "effectZh": "农园作物的生长速度 5%",
    "effectEn": "Plantation Crop Growth Rate 5%",
    "requiredWork": 150000,
    "effectKind": "farm_growth",
    "valuePct": 5
  },
  {
    "id": "Seeding2_2",
    "workType": "Seeding",
    "nameZh": "采收知识1",
    "nameEn": "Harvest Knowledge 1",
    "effectZh": "农园的采收量 10%",
    "effectEn": "Plantation Harvest Yield 10%",
    "requiredWork": 300000,
    "effectKind": "farm_yield",
    "valuePct": 10
  },
  {
    "id": "Seeding2_3",
    "workType": "Seeding",
    "nameZh": "作物知识2",
    "nameEn": "Crop Knowledge 2",
    "effectZh": "农园作物的生长速度 5%",
    "effectEn": "Plantation Crop Growth Rate 5%",
    "requiredWork": 750000,
    "effectKind": "farm_growth",
    "valuePct": 5
  },
  {
    "id": "Seeding2_4",
    "workType": "Seeding",
    "nameZh": "作物知识3",
    "nameEn": "Crop Knowledge 3",
    "effectZh": "农园作物的生长速度 10%",
    "effectEn": "Plantation Crop Growth Rate 10%",
    "requiredWork": 1500000,
    "effectKind": "farm_growth",
    "valuePct": 10
  },
  {
    "id": "Seeding2_5",
    "workType": "Seeding",
    "nameZh": "采收知识2",
    "nameEn": "Harvest Knowledge 2",
    "effectZh": "农园的采收量 10%",
    "effectEn": "Plantation Harvest Yield 10%",
    "requiredWork": 750000,
    "effectKind": "farm_yield",
    "valuePct": 10
  },
  {
    "id": "Seeding2_6",
    "workType": "Seeding",
    "nameZh": "采收知识3",
    "nameEn": "Harvest Knowledge 3",
    "effectZh": "农园的采收量 10%",
    "effectEn": "Plantation Harvest Yield 10%",
    "requiredWork": 1500000,
    "effectKind": "farm_yield",
    "valuePct": 10
  },
  {
    "id": "Seeding3",
    "workType": "Seeding",
    "nameZh": "播种研究技巧1",
    "nameEn": "Planting Research Tips 1",
    "effectZh": "播种的研究速度 10%",
    "effectEn": "Research Speed of Planting 10%",
    "requiredWork": 150000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Seeding3_2",
    "workType": "Seeding",
    "nameZh": "播种研究技巧2",
    "nameEn": "Planting Research Tips 2",
    "effectZh": "播种的研究速度 10%",
    "effectEn": "Research Speed of Planting 10%",
    "requiredWork": 300000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Seeding3_3",
    "workType": "Seeding",
    "nameZh": "据点帕鲁强化1",
    "nameEn": "Base Pal Enhancement 1",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 1000000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "Seeding3_4",
    "workType": "Seeding",
    "nameZh": "据点帕鲁强化2",
    "nameEn": "Base Pal Enhancement 2",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 1500000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "Seeding1_6",
    "workType": "Seeding",
    "nameZh": "播种工作研究6",
    "nameEn": "Planting Research 6",
    "effectZh": "播种的工作速度 10%",
    "effectEn": "Work Speed for Planting 10%",
    "requiredWork": 3000000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Seeding3_5",
    "workType": "Seeding",
    "nameZh": "据点帕鲁强化3",
    "nameEn": "Base Pal Enhancement 3",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 3000000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "GenerateEnergy1",
    "workType": "GenerateElectricity",
    "nameZh": "发电工作研究1",
    "nameEn": "Generating Electricity Research 1",
    "effectZh": "发电的工作速度 10%",
    "effectEn": "Work Speed for Generating Electricity 10%",
    "requiredWork": 150000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "GenerateEnergy1_2",
    "workType": "GenerateElectricity",
    "nameZh": "发电工作研究2",
    "nameEn": "Generating Electricity Research 2",
    "effectZh": "发电的工作速度 5%",
    "effectEn": "Work Speed for Generating Electricity 5%",
    "requiredWork": 200000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "GenerateEnergy1_3",
    "workType": "GenerateElectricity",
    "nameZh": "发电工作研究3",
    "nameEn": "Generating Electricity Research 3",
    "effectZh": "发电的工作速度 5%",
    "effectEn": "Work Speed for Generating Electricity 5%",
    "requiredWork": 1000000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "GenerateEnergy5",
    "workType": "GenerateElectricity",
    "nameZh": "输电塔研发",
    "nameEn": "Electric Pylon Development",
    "effectZh": "解锁科技「输电塔」",
    "effectEn": "Unlock Technology: Electric Pylon",
    "requiredWork": 500000,
    "effectKind": "unlock_tech",
    "valuePct": 0
  },
  {
    "id": "GenerateEnergy1_4",
    "workType": "GenerateElectricity",
    "nameZh": "发电工作研究4",
    "nameEn": "Generating Electricity Research 4",
    "effectZh": "发电的工作速度 5%",
    "effectEn": "Work Speed for Generating Electricity 5%",
    "requiredWork": 2000000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "GenerateEnergy1_5",
    "workType": "GenerateElectricity",
    "nameZh": "发电工作研究5",
    "nameEn": "Generating Electricity Research 5",
    "effectZh": "发电的工作速度 10%",
    "effectEn": "Work Speed for Generating Electricity 10%",
    "requiredWork": 5000000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "GenerateEnergy2",
    "workType": "GenerateElectricity",
    "nameZh": "蓄电技法1",
    "nameEn": "Power Storage Solutions 1",
    "effectZh": "蓄电量 20%",
    "effectEn": "Power Storage Capacity 20%",
    "requiredWork": 500000,
    "effectKind": "power_storage",
    "valuePct": 20
  },
  {
    "id": "GenerateEnergy2_2",
    "workType": "GenerateElectricity",
    "nameZh": "蓄电技法2",
    "nameEn": "Power Storage Solutions 2",
    "effectZh": "蓄电量 20%",
    "effectEn": "Power Storage Capacity 20%",
    "requiredWork": 1000000,
    "effectKind": "power_storage",
    "valuePct": 20
  },
  {
    "id": "GenerateEnergy2_3",
    "workType": "GenerateElectricity",
    "nameZh": "蓄电技法3",
    "nameEn": "Power Storage Solutions 3",
    "effectZh": "蓄电量 30%",
    "effectEn": "Power Storage Capacity 30%",
    "requiredWork": 2000000,
    "effectKind": "power_storage",
    "valuePct": 30
  },
  {
    "id": "GenerateEnergy3",
    "workType": "GenerateElectricity",
    "nameZh": "发电研究技巧1",
    "nameEn": "Generating Electricity Research Tips 1",
    "effectZh": "发电的研究速度 10%",
    "effectEn": "Research Speed of Generating Electricity 10%",
    "requiredWork": 500000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "GenerateEnergy3_2",
    "workType": "GenerateElectricity",
    "nameZh": "发电研究技巧2",
    "nameEn": "Generating Electricity Research Tips 2",
    "effectZh": "发电的研究速度 10%",
    "effectEn": "Research Speed of Generating Electricity 10%",
    "requiredWork": 1000000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "GenerateEnergy3_3",
    "workType": "GenerateElectricity",
    "nameZh": "据点帕鲁强化1",
    "nameEn": "Base Pal Enhancement 1",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 3000000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "GenerateEnergy3_4",
    "workType": "GenerateElectricity",
    "nameZh": "据点帕鲁强化2",
    "nameEn": "Base Pal Enhancement 2",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 5000000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "GenerateEnergy4",
    "workType": "GenerateElectricity",
    "nameZh": "省电秘诀1",
    "nameEn": "Power Saving Mastery 1",
    "effectZh": "电力消耗量 -5%",
    "effectEn": "Power Consumption -5%",
    "requiredWork": 1000000,
    "effectKind": "power_save",
    "valuePct": 5
  },
  {
    "id": "GenerateEnergy4_2",
    "workType": "GenerateElectricity",
    "nameZh": "省电秘诀2",
    "nameEn": "Power Saving Mastery 2",
    "effectZh": "电力消耗量 -5%",
    "effectEn": "Power Consumption -5%",
    "requiredWork": 2000000,
    "effectKind": "power_save",
    "valuePct": 5
  },
  {
    "id": "GenerateEnergy4_3",
    "workType": "GenerateElectricity",
    "nameZh": "省电秘诀3",
    "nameEn": "Power Saving Mastery 3",
    "effectZh": "电力消耗量 -10%",
    "effectEn": "Power Consumption -10%",
    "requiredWork": 5000000,
    "effectKind": "power_save",
    "valuePct": 10
  },
  {
    "id": "GenerateEnergy1_6",
    "workType": "GenerateElectricity",
    "nameZh": "发电工作研究6",
    "nameEn": "Generating Electricity Research 6",
    "effectZh": "发电的工作速度 10%",
    "effectEn": "Work Speed for Generating Electricity 10%",
    "requiredWork": 10000000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "GenerateEnergy3_5",
    "workType": "GenerateElectricity",
    "nameZh": "据点帕鲁强化3",
    "nameEn": "Base Pal Enhancement 3",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 10000000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "Deforest1",
    "workType": "Deforest",
    "nameZh": "伐木工作研究1",
    "nameEn": "Lumbering Research 1",
    "effectZh": "伐木的工作速度 10%",
    "effectEn": "Work Speed for Lumbering 10%",
    "requiredWork": 50000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Deforest1_2",
    "workType": "Deforest",
    "nameZh": "伐木工作研究2",
    "nameEn": "Lumbering Research 2",
    "effectZh": "伐木的工作速度 5%",
    "effectEn": "Work Speed for Lumbering 5%",
    "requiredWork": 150000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Deforest4",
    "workType": "Deforest",
    "nameZh": "树桩和斧头研发",
    "nameEn": "Stump and Axe Development",
    "effectZh": "解锁科技「树桩和斧头」",
    "effectEn": "Unlock Technology: Stump and Axe",
    "requiredWork": 150000,
    "effectKind": "unlock_tech",
    "valuePct": 0
  },
  {
    "id": "Deforest1_3",
    "workType": "Deforest",
    "nameZh": "伐木工作研究3",
    "nameEn": "Lumbering Research 3",
    "effectZh": "伐木的工作速度 5%",
    "effectEn": "Work Speed for Lumbering 5%",
    "requiredWork": 300000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Deforest1_4",
    "workType": "Deforest",
    "nameZh": "伐木工作研究4",
    "nameEn": "Lumbering Research 4",
    "effectZh": "伐木的工作速度 5%",
    "effectEn": "Work Speed for Lumbering 5%",
    "requiredWork": 750000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Deforest1_5",
    "workType": "Deforest",
    "nameZh": "伐木工作研究5",
    "nameEn": "Lumbering Research 5",
    "effectZh": "伐木的工作速度 10%",
    "effectEn": "Work Speed for Lumbering 10%",
    "requiredWork": 1500000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Deforest2",
    "workType": "Deforest",
    "nameZh": "远征省时1",
    "nameEn": "Time-Saving Expedition 1",
    "effectZh": "远征时长 -5%",
    "effectEn": "Expedition Time -5%",
    "requiredWork": 150000,
    "effectKind": "expedition_time",
    "valuePct": 5
  },
  {
    "id": "Deforest2_2",
    "workType": "Deforest",
    "nameZh": "远征秘诀1",
    "nameEn": "Mastery of Expeditions 1",
    "effectZh": "远征报酬 5%",
    "effectEn": "Expedition Reward 5%",
    "requiredWork": 300000,
    "effectKind": "expedition_reward",
    "valuePct": 5
  },
  {
    "id": "Deforest2_3",
    "workType": "Deforest",
    "nameZh": "远征省时2",
    "nameEn": "Time-Saving Expedition 2",
    "effectZh": "远征时长 -10%",
    "effectEn": "Expedition Time -10%",
    "requiredWork": 300000,
    "effectKind": "expedition_time",
    "valuePct": 10
  },
  {
    "id": "Deforest2_4",
    "workType": "Deforest",
    "nameZh": "远征秘诀2",
    "nameEn": "Mastery of Expeditions 2",
    "effectZh": "远征报酬 10%",
    "effectEn": "Expedition Reward 10%",
    "requiredWork": 750000,
    "effectKind": "expedition_reward",
    "valuePct": 10
  },
  {
    "id": "Deforest2_5",
    "workType": "Deforest",
    "nameZh": "远征省时3",
    "nameEn": "Time-Saving Expedition 3",
    "effectZh": "远征时长 -5%",
    "effectEn": "Expedition Time -5%",
    "requiredWork": 1000000,
    "effectKind": "expedition_time",
    "valuePct": 5
  },
  {
    "id": "Deforest2_6",
    "workType": "Deforest",
    "nameZh": "远征秘诀3",
    "nameEn": "Mastery of Expeditions 3",
    "effectZh": "远征报酬 5%",
    "effectEn": "Expedition Reward 5%",
    "requiredWork": 1500000,
    "effectKind": "expedition_reward",
    "valuePct": 5
  },
  {
    "id": "Deforest3",
    "workType": "Deforest",
    "nameZh": "伐木研究技巧1",
    "nameEn": "Lumbering Research Tips 1",
    "effectZh": "伐木的研究速度 10%",
    "effectEn": "Research Speed of Lumbering 10%",
    "requiredWork": 150000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Deforest3_2",
    "workType": "Deforest",
    "nameZh": "伐木研究技巧2",
    "nameEn": "Lumbering Research Tips 2",
    "effectZh": "伐木的研究速度 10%",
    "effectEn": "Research Speed of Lumbering 10%",
    "requiredWork": 300000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Deforest3_3",
    "workType": "Deforest",
    "nameZh": "据点帕鲁强化1",
    "nameEn": "Base Pal Enhancement 1",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 1000000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "Deforest3_4",
    "workType": "Deforest",
    "nameZh": "据点帕鲁强化2",
    "nameEn": "Base Pal Enhancement 2",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 1500000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "Deforest1_6",
    "workType": "Deforest",
    "nameZh": "伐木工作研究6",
    "nameEn": "Lumbering Research 6",
    "effectZh": "伐木的工作速度 10%",
    "effectEn": "Work Speed for Lumbering 10%",
    "requiredWork": 3000000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Deforest3_5",
    "workType": "Deforest",
    "nameZh": "据点帕鲁强化3",
    "nameEn": "Base Pal Enhancement 3",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 3000000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "Mining1",
    "workType": "Mining",
    "nameZh": "采矿工作研究1",
    "nameEn": "Mining Research 1",
    "effectZh": "采矿的工作速度 10%",
    "effectEn": "Work Speed for Mining 10%",
    "requiredWork": 50000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Mining1_2",
    "workType": "Mining",
    "nameZh": "采矿工作研究2",
    "nameEn": "Mining Research 2",
    "effectZh": "采矿的工作速度 5%",
    "effectEn": "Work Speed for Mining 5%",
    "requiredWork": 150000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Mining5",
    "workType": "Mining",
    "nameZh": "矿车研发",
    "nameEn": "Mining Cart Development",
    "effectZh": "解锁科技「矿车」",
    "effectEn": "Unlock Technology: Mining Cart",
    "requiredWork": 150000,
    "effectKind": "unlock_tech",
    "valuePct": 0
  },
  {
    "id": "Mining1_3",
    "workType": "Mining",
    "nameZh": "采矿工作研究3",
    "nameEn": "Mining Research 3",
    "effectZh": "采矿的工作速度 5%",
    "effectEn": "Work Speed for Mining 5%",
    "requiredWork": 300000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Mining1_4",
    "workType": "Mining",
    "nameZh": "采矿工作研究4",
    "nameEn": "Mining Research 4",
    "effectZh": "采矿的工作速度 5%",
    "effectEn": "Work Speed for Mining 5%",
    "requiredWork": 750000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Mining1_5",
    "workType": "Mining",
    "nameZh": "采矿工作研究5",
    "nameEn": "Mining Research 5",
    "effectZh": "采矿的工作速度 10%",
    "effectEn": "Work Speed for Mining 10%",
    "requiredWork": 1500000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Mining2",
    "workType": "Mining",
    "nameZh": "远征省时1",
    "nameEn": "Time-Saving Expedition 1",
    "effectZh": "远征时长 -5%",
    "effectEn": "Expedition Time -5%",
    "requiredWork": 150000,
    "effectKind": "expedition_time",
    "valuePct": 5
  },
  {
    "id": "Mining2_2",
    "workType": "Mining",
    "nameZh": "远征秘诀1",
    "nameEn": "Mastery of Expeditions 1",
    "effectZh": "远征报酬 5%",
    "effectEn": "Expedition Reward 5%",
    "requiredWork": 300000,
    "effectKind": "expedition_reward",
    "valuePct": 5
  },
  {
    "id": "Mining2_3",
    "workType": "Mining",
    "nameZh": "远征省时2",
    "nameEn": "Time-Saving Expedition 2",
    "effectZh": "远征时长 -10%",
    "effectEn": "Expedition Time -10%",
    "requiredWork": 750000,
    "effectKind": "expedition_time",
    "valuePct": 10
  },
  {
    "id": "Mining2_4",
    "workType": "Mining",
    "nameZh": "远征秘诀2",
    "nameEn": "Mastery of Expeditions 2",
    "effectZh": "远征报酬 10%",
    "effectEn": "Expedition Reward 10%",
    "requiredWork": 1000000,
    "effectKind": "expedition_reward",
    "valuePct": 10
  },
  {
    "id": "Mining3",
    "workType": "Mining",
    "nameZh": "采矿研究技巧1",
    "nameEn": "Mining Research Tips 1",
    "effectZh": "采矿的研究速度 10%",
    "effectEn": "Research Speed of Mining 10%",
    "requiredWork": 150000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Mining3_2",
    "workType": "Mining",
    "nameZh": "采矿研究技巧2",
    "nameEn": "Mining Research Tips 2",
    "effectZh": "采矿的研究速度 10%",
    "effectEn": "Research Speed of Mining 10%",
    "requiredWork": 300000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Mining3_3",
    "workType": "Mining",
    "nameZh": "据点帕鲁强化1",
    "nameEn": "Base Pal Enhancement 1",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 1000000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "Mining3_4",
    "workType": "Mining",
    "nameZh": "据点帕鲁强化2",
    "nameEn": "Base Pal Enhancement 2",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 1500000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "Mining4",
    "workType": "Mining",
    "nameZh": "采油效率提升1",
    "nameEn": "Crude Oil Extraction Efficiency 1",
    "effectZh": "原油提取速度 20%",
    "effectEn": "Crude Oil Extraction Speed 20%",
    "requiredWork": 750000,
    "effectKind": "oil_speed",
    "valuePct": 20
  },
  {
    "id": "Mining4_2",
    "workType": "Mining",
    "nameZh": "采油效率提升2",
    "nameEn": "Crude Oil Extraction Efficiency 2",
    "effectZh": "原油提取速度 30%",
    "effectEn": "Crude Oil Extraction Speed 30%",
    "requiredWork": 1000000,
    "effectKind": "oil_speed",
    "valuePct": 30
  },
  {
    "id": "Mining4_3",
    "workType": "Mining",
    "nameZh": "采油效率提升3",
    "nameEn": "Crude Oil Extraction Efficiency 3",
    "effectZh": "原油提取速度 40%",
    "effectEn": "Crude Oil Extraction Speed 40%",
    "requiredWork": 1500000,
    "effectKind": "oil_speed",
    "valuePct": 40
  },
  {
    "id": "Mining1_6",
    "workType": "Mining",
    "nameZh": "采矿工作研究6",
    "nameEn": "Mining Research 6",
    "effectZh": "采矿的工作速度 10%",
    "effectEn": "Work Speed for Mining 10%",
    "requiredWork": 3000000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Mining3_5",
    "workType": "Mining",
    "nameZh": "据点帕鲁强化3",
    "nameEn": "Base Pal Enhancement 3",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 3000000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "Cool1",
    "workType": "Cool",
    "nameZh": "冷却保存1",
    "nameEn": "Cooling Storage 1",
    "effectZh": "道具腐败速度 -10%",
    "effectEn": "Item Decay Speed -10%",
    "requiredWork": 5000,
    "effectKind": "decay_reduce",
    "valuePct": 10
  },
  {
    "id": "Cool1_2",
    "workType": "Cool",
    "nameZh": "冷却工作研究1",
    "nameEn": "Cooling Research 1",
    "effectZh": "冷却的工作速度 10%",
    "effectEn": "Work Speed for Cooling 10%",
    "requiredWork": 15000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Cool5",
    "workType": "Cool",
    "nameZh": "雪人研发",
    "nameEn": "Snowman Development",
    "effectZh": "解锁科技「雪人」",
    "effectEn": "Technology Unlock: Snowman",
    "requiredWork": 15000,
    "effectKind": "unlock_tech",
    "valuePct": 0
  },
  {
    "id": "Cool1_3",
    "workType": "Cool",
    "nameZh": "冷却工作研究2",
    "nameEn": "Cooling Research 2",
    "effectZh": "冷却的工作速度 5%",
    "effectEn": "Work Speed for Cooling 5%",
    "requiredWork": 30000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Cool1_4",
    "workType": "Cool",
    "nameZh": "冷却工作研究3",
    "nameEn": "Cooling Research 3",
    "effectZh": "冷却的工作速度 5%",
    "effectEn": "Work Speed for Cooling 5%",
    "requiredWork": 75000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Cool1_5",
    "workType": "Cool",
    "nameZh": "冷却工作研究4",
    "nameEn": "Cooling Research 4",
    "effectZh": "冷却的工作速度 10%",
    "effectEn": "Work Speed for Cooling 10%",
    "requiredWork": 150000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Cool2",
    "workType": "Cool",
    "nameZh": "孵化促进1",
    "nameEn": "Incubation Acceleration 1",
    "effectZh": "帕鲁蛋的孵化速度 5%",
    "effectEn": "Egg Hatching Speed 5%",
    "requiredWork": 15000,
    "effectKind": "hatch_speed",
    "valuePct": 5
  },
  {
    "id": "Cool2_2",
    "workType": "Cool",
    "nameZh": "孵化促进2",
    "nameEn": "Incubation Acceleration 2",
    "effectZh": "帕鲁蛋的孵化速度 10%",
    "effectEn": "Egg Hatching Speed 10%",
    "requiredWork": 30000,
    "effectKind": "hatch_speed",
    "valuePct": 10
  },
  {
    "id": "Cool2_3",
    "workType": "Cool",
    "nameZh": "孵化促进3",
    "nameEn": "Incubation Acceleration 3",
    "effectZh": "帕鲁蛋的孵化速度 5%",
    "effectEn": "Egg Hatching Speed 5%",
    "requiredWork": 75000,
    "effectKind": "hatch_speed",
    "valuePct": 5
  },
  {
    "id": "Cool2_4",
    "workType": "Cool",
    "nameZh": "孵化促进4",
    "nameEn": "Incubation Acceleration 4",
    "effectZh": "帕鲁蛋的孵化速度 10%",
    "effectEn": "Egg Hatching Speed 10%",
    "requiredWork": 150000,
    "effectKind": "hatch_speed",
    "valuePct": 10
  },
  {
    "id": "Cool3",
    "workType": "Cool",
    "nameZh": "冷却研究技巧1",
    "nameEn": "Cooling Research Tips 1",
    "effectZh": "冷却的研究速度 10%",
    "effectEn": "Research Speed of Cooling 10%",
    "requiredWork": 15000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Cool3_2",
    "workType": "Cool",
    "nameZh": "冷却研究技巧2",
    "nameEn": "Cooling Research Tips 2",
    "effectZh": "冷却的研究速度 10%",
    "effectEn": "Research Speed of Cooling 10%",
    "requiredWork": 30000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Cool3_3",
    "workType": "Cool",
    "nameZh": "据点帕鲁强化1",
    "nameEn": "Base Pal Enhancement 1",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 100000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "Cool3_4",
    "workType": "Cool",
    "nameZh": "据点帕鲁强化2",
    "nameEn": "Base Pal Enhancement 2",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 150000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "Cool4",
    "workType": "Cool",
    "nameZh": "冷却保存2",
    "nameEn": "Cooling Storage 2",
    "effectZh": "道具腐败速度 -5%",
    "effectEn": "Item Decay Speed -5%",
    "requiredWork": 15000,
    "effectKind": "decay_reduce",
    "valuePct": 5
  },
  {
    "id": "Cool4_2",
    "workType": "Cool",
    "nameZh": "冷却保存3",
    "nameEn": "Cooling Storage 3",
    "effectZh": "道具腐败速度 -5%",
    "effectEn": "Item Decay Speed -5%",
    "requiredWork": 30000,
    "effectKind": "decay_reduce",
    "valuePct": 5
  },
  {
    "id": "Cool4_3",
    "workType": "Cool",
    "nameZh": "冷却保存4",
    "nameEn": "Cooling Storage 4",
    "effectZh": "道具腐败速度 -10%",
    "effectEn": "Item Decay Speed -10%",
    "requiredWork": 75000,
    "effectKind": "decay_reduce",
    "valuePct": 10
  },
  {
    "id": "Cool1_6",
    "workType": "Cool",
    "nameZh": "冷却工作研究5",
    "nameEn": "Cooling Research 5",
    "effectZh": "冷却的工作速度 10%",
    "effectEn": "Work Speed for Cooling 10%",
    "requiredWork": 300000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Cool3_5",
    "workType": "Cool",
    "nameZh": "据点帕鲁强化3",
    "nameEn": "Base Pal Enhancement 3",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 300000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "Medicine1",
    "workType": "ProductMedicine",
    "nameZh": "制药工作研究1",
    "nameEn": "Medicine Production Research 1",
    "effectZh": "制药的工作速度 10%",
    "effectEn": "Work Speed for Medicine Production 10%",
    "requiredWork": 50000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Medicine1_2",
    "workType": "ProductMedicine",
    "nameZh": "制药工作研究2",
    "nameEn": "Medicine Production Research 2",
    "effectZh": "制药的工作速度 5%",
    "effectEn": "Work Speed for Medicine Production 5%",
    "requiredWork": 200000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Medicine4",
    "workType": "ProductMedicine",
    "nameZh": "魔女之釜研发",
    "nameEn": "Witch's Cauldron Development",
    "effectZh": "解锁科技「魔女之釜」",
    "effectEn": "Technology Unlock: Witch's Cauldron",
    "requiredWork": 200000,
    "effectKind": "unlock_tech",
    "valuePct": 0
  },
  {
    "id": "Medicine1_3",
    "workType": "ProductMedicine",
    "nameZh": "制药工作研究3",
    "nameEn": "Medicine Production Research 3",
    "effectZh": "制药的工作速度 5%",
    "effectEn": "Work Speed for Medicine Production 5%",
    "requiredWork": 500000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Medicine1_4",
    "workType": "ProductMedicine",
    "nameZh": "制药工作研究4",
    "nameEn": "Medicine Production Research 4",
    "effectZh": "制药的工作速度 5%",
    "effectEn": "Work Speed for Medicine Production 5%",
    "requiredWork": 1500000,
    "effectKind": "work_speed",
    "valuePct": 5
  },
  {
    "id": "Medicine1_5",
    "workType": "ProductMedicine",
    "nameZh": "制药工作研究5",
    "nameEn": "Medicine Production Research 5",
    "effectZh": "制药的工作速度 10%",
    "effectEn": "Work Speed for Medicine Production 10%",
    "requiredWork": 5000000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Medicine2",
    "workType": "ProductMedicine",
    "nameZh": "制药研究技巧1",
    "nameEn": "Medicine Production Research Tips 1",
    "effectZh": "制药的研究速度 10%",
    "effectEn": "Research Speed of Medicine Production 10%",
    "requiredWork": 200000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Medicine2_2",
    "workType": "ProductMedicine",
    "nameZh": "制药研究技巧2",
    "nameEn": "Medicine Production Research Tips 2",
    "effectZh": "制药的研究速度 10%",
    "effectEn": "Research Speed of Medicine Production 10%",
    "requiredWork": 500000,
    "effectKind": "research_speed",
    "valuePct": 10
  },
  {
    "id": "Medicine2_3",
    "workType": "ProductMedicine",
    "nameZh": "据点帕鲁强化1",
    "nameEn": "Base Pal Enhancement 1",
    "effectZh": "据点帕鲁的防御力 2%",
    "effectEn": "Defense of Base Pals 2%",
    "requiredWork": 1500000,
    "effectKind": "base_pal_def",
    "valuePct": 2
  },
  {
    "id": "Medicine2_4",
    "workType": "ProductMedicine",
    "nameZh": "据点帕鲁强化2",
    "nameEn": "Base Pal Enhancement 2",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 5000000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  },
  {
    "id": "Medicine3",
    "workType": "ProductMedicine",
    "nameZh": "制药节约术1",
    "nameEn": "Pharmaceutical Cost-Saving Technique 1",
    "effectZh": "药品制作所需的材料 -5%",
    "effectEn": "Materials Required for Producing Medicine -5%",
    "requiredWork": 500000,
    "effectKind": "mat_save",
    "valuePct": 5
  },
  {
    "id": "Medicine3_2",
    "workType": "ProductMedicine",
    "nameZh": "制药节约术2",
    "nameEn": "Pharmaceutical Cost-Saving Technique 2",
    "effectZh": "药品制作所需的材料 -5%",
    "effectEn": "Materials Required for Producing Medicine -5%",
    "requiredWork": 1500000,
    "effectKind": "mat_save",
    "valuePct": 5
  },
  {
    "id": "Medicine3_3",
    "workType": "ProductMedicine",
    "nameZh": "制药节约术3",
    "nameEn": "Pharmaceutical Cost-Saving Technique 3",
    "effectZh": "药品制作所需的材料 -10%",
    "effectEn": "Materials Required for Producing Medicine -10%",
    "requiredWork": 5000000,
    "effectKind": "mat_save",
    "valuePct": 10
  },
  {
    "id": "Medicine1_6",
    "workType": "ProductMedicine",
    "nameZh": "制药工作研究6",
    "nameEn": "Medicine Production Research 6",
    "effectZh": "制药的工作速度 10%",
    "effectEn": "Work Speed for Medicine Production 10%",
    "requiredWork": 10000000,
    "effectKind": "work_speed",
    "valuePct": 10
  },
  {
    "id": "Medicine2_5",
    "workType": "ProductMedicine",
    "nameZh": "据点帕鲁强化3",
    "nameEn": "Base Pal Enhancement 3",
    "effectZh": "据点帕鲁的攻击力 2%",
    "effectEn": "Attack of Base Pals 2%",
    "requiredWork": 10000000,
    "effectKind": "base_pal_atk",
    "valuePct": 2
  }
];

export const LAB_RESEARCH_MAP: ReadonlyMap<string, LabResearchDef> = new Map(
  LAB_RESEARCH_CATALOG.map((r) => [r.id.toLowerCase(), r])
);

export const LAB_WORK_BRANCH_ORDER: LabWorkBranch[] = [
  'Mining',
  'Handcraft',
  'EmitFlame',
  'Watering',
  'Seeding',
  'GenerateElectricity',
  'Deforest',
  'Cool',
  'ProductMedicine',
];

export interface LabBranchSummary {
  workType: LabWorkBranch;
  completedCount: number;
  totalCount: number;
  workSpeedBonusPct: number;
  maxWorkSpeedBonusPct: number;
  extraBonusesZh: string[];
  extraBonusesEn: string[];
  nextRecommended?: LabResearchDef;
}

export interface GuildLabSummary {
  hasData: boolean;
  completedCount: number;
  inProgressCount: number;
  totalCount: number;
  currentResearch?: {
    def: LabResearchDef;
    progressPct: number;
    workDone: number;
  };
  /** 各工种永久工作速度加成（%），直接叠入据点产能模拟 */
  workSpeedBonusPct: Partial<Record<WorkSuitabilityType, number>>;
  /** 原油提取速度永久加成（%），来自 Mining4 / 4_2 / 4_3 */
  oilExtractionBonusPct: number;
  /** 农田收成量永久加成（%） */
  farmYieldBonusPct: number;
  /** 农田生长速度永久加成（%） */
  farmGrowthBonusPct: number;
  /** 耗电减免（%） */
  powerConsumptionReducePct: number;
  /** 远征省时（%）与远征奖励（%） */
  expeditionTimeReducePct: number;
  expeditionRewardBonusPct: number;
  /** 9 条研究分支详情 */
  branches: LabBranchSummary[];
}

export function evaluateGuildLabResearch(guild?: GuildSummary): GuildLabSummary {
  const rawProgress = guild?.labResearchProgress ?? {};
  const progressLower = new Map<string, number>();
  for (const [k, v] of Object.entries(rawProgress)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      progressLower.set(k.toLowerCase(), v);
    }
  }

  const workSpeedBonusPct: Partial<Record<WorkSuitabilityType, number>> = {};
  let oilExtractionBonusPct = 0;
  let farmYieldBonusPct = 0;
  let farmGrowthBonusPct = 0;
  let powerConsumptionReducePct = 0;
  let expeditionTimeReducePct = 0;
  let expeditionRewardBonusPct = 0;
  let completedCount = 0;
  let inProgressCount = 0;

  const branchBuckets = new Map<LabWorkBranch, {
    completed: LabResearchDef[];
    remaining: LabResearchDef[];
    workSpeed: number;
    maxWorkSpeed: number;
    specialDone: Map<LabEffectKind, number>;
  }>();

  for (const wt of LAB_WORK_BRANCH_ORDER) {
    branchBuckets.set(wt, {
      completed: [],
      remaining: [],
      workSpeed: 0,
      maxWorkSpeed: 0,
      specialDone: new Map(),
    });
  }

  for (const def of LAB_RESEARCH_CATALOG) {
    const bucket = branchBuckets.get(def.workType)!;
    if (def.effectKind === 'work_speed') {
      bucket.maxWorkSpeed += def.valuePct;
    }
    const doneWork = progressLower.get(def.id.toLowerCase()) ?? 0;
    const isCompleted = doneWork > 0 && (def.requiredWork <= 0 || doneWork >= def.requiredWork * 0.99);
    if (isCompleted) {
      completedCount++;
      bucket.completed.push(def);
      if (def.effectKind === 'work_speed') {
        bucket.workSpeed += def.valuePct;
        workSpeedBonusPct[def.workType] = (workSpeedBonusPct[def.workType] ?? 0) + def.valuePct;
      } else if (def.effectKind === 'oil_speed') {
        oilExtractionBonusPct += def.valuePct;
        bucket.specialDone.set('oil_speed', (bucket.specialDone.get('oil_speed') ?? 0) + def.valuePct);
      } else if (def.effectKind === 'farm_yield') {
        farmYieldBonusPct += def.valuePct;
        bucket.specialDone.set('farm_yield', (bucket.specialDone.get('farm_yield') ?? 0) + def.valuePct);
      } else if (def.effectKind === 'farm_growth') {
        farmGrowthBonusPct += def.valuePct;
        bucket.specialDone.set('farm_growth', (bucket.specialDone.get('farm_growth') ?? 0) + def.valuePct);
      } else if (def.effectKind === 'power_save') {
        powerConsumptionReducePct += def.valuePct;
        bucket.specialDone.set('power_save', (bucket.specialDone.get('power_save') ?? 0) + def.valuePct);
      } else if (def.effectKind === 'expedition_time') {
        expeditionTimeReducePct += def.valuePct;
        bucket.specialDone.set('expedition_time', (bucket.specialDone.get('expedition_time') ?? 0) + def.valuePct);
      } else if (def.effectKind === 'expedition_reward') {
        expeditionRewardBonusPct += def.valuePct;
        bucket.specialDone.set('expedition_reward', (bucket.specialDone.get('expedition_reward') ?? 0) + def.valuePct);
      } else if (def.valuePct > 0) {
        bucket.specialDone.set(def.effectKind, (bucket.specialDone.get(def.effectKind) ?? 0) + def.valuePct);
      }
    } else {
      if (doneWork > 0) inProgressCount++;
      bucket.remaining.push(def);
    }
  }

  let currentResearch: GuildLabSummary['currentResearch'];
  if (guild?.currentLabResearchId) {
    const curDef = LAB_RESEARCH_MAP.get(guild.currentLabResearchId.toLowerCase());
    if (curDef) {
      const done = progressLower.get(curDef.id.toLowerCase()) ?? 0;
      const pct = curDef.requiredWork > 0 ? Math.min(100, Math.round((done / curDef.requiredWork) * 100)) : 100;
      currentResearch = { def: curDef, progressPct: pct, workDone: done };
    }
  }

  const SPECIAL_LABEL: Partial<Record<LabEffectKind, { zh: string; en: string; sign?: string }>> = {
    oil_speed: { zh: '采油速度', en: 'Oil Speed', sign: '+' },
    farm_yield: { zh: '农田收成', en: 'Crop Yield', sign: '+' },
    farm_growth: { zh: '生长速度', en: 'Crop Growth', sign: '+' },
    extra_ore: { zh: '额外出矿', en: 'Extra Ore', sign: '+' },
    extra_ingot: { zh: '额外熔锭', en: 'Extra Ingot', sign: '+' },
    extra_cooking: { zh: '额外料理', en: 'Extra Dish', sign: '+' },
    extra_ammo: { zh: '额外弹药', en: 'Extra Ammo', sign: '+' },
    extra_sphere: { zh: '额外帕鲁球', en: 'Extra Sphere', sign: '+' },
    power_save: { zh: '耗电减免', en: 'Power Save', sign: '-' },
    power_storage: { zh: '蓄电容量', en: 'Battery Cap', sign: '+' },
    decay_reduce: { zh: '腐败减缓', en: 'Decay Slow', sign: '-' },
    expedition_time: { zh: '远征省时', en: 'Exped. Time', sign: '-' },
    expedition_reward: { zh: '远征奖励', en: 'Exped. Loot', sign: '+' },
    hatch_speed: { zh: '孵化提速', en: 'Hatch Speed', sign: '+' },
  };

  const branches: LabBranchSummary[] = LAB_WORK_BRANCH_ORDER.map((wt) => {
    const b = branchBuckets.get(wt)!;
    const extraBonusesZh: string[] = [];
    const extraBonusesEn: string[] = [];
    for (const [k, v] of b.specialDone.entries()) {
      const meta = SPECIAL_LABEL[k];
      if (!meta || v <= 0) continue;
      extraBonusesZh.push(`${meta.zh} ${meta.sign ?? '+'}${v}%`);
      extraBonusesEn.push(`${meta.en} ${meta.sign ?? '+'}${v}%`);
    }
    // 优先推荐高性价比未完成项（采油/农田收成/工速/耗电减免，且作业量最小在前）
    const priorityOrder = (k: LabEffectKind) =>
      k === 'oil_speed' || k === 'farm_yield' ? 0 : k === 'work_speed' || k === 'power_save' ? 1 : k === 'expedition_time' || k === 'expedition_reward' ? 2 : 3;
    const nextRecommended = [...b.remaining]
      .filter((r) => r.effectKind !== 'research_speed')
      .sort((a, b2) => priorityOrder(a.effectKind) - priorityOrder(b2.effectKind) || a.requiredWork - b2.requiredWork)[0];

    return {
      workType: wt,
      completedCount: b.completed.length,
      totalCount: b.completed.length + b.remaining.length,
      workSpeedBonusPct: b.workSpeed,
      maxWorkSpeedBonusPct: b.maxWorkSpeed,
      extraBonusesZh,
      extraBonusesEn,
      nextRecommended,
    };
  });

  return {
    hasData: completedCount > 0 || inProgressCount > 0 || Boolean(currentResearch),
    completedCount,
    inProgressCount,
    totalCount: LAB_RESEARCH_CATALOG.length,
    currentResearch,
    workSpeedBonusPct,
    oilExtractionBonusPct,
    farmYieldBonusPct,
    farmGrowthBonusPct,
    powerConsumptionReducePct,
    expeditionTimeReducePct,
    expeditionRewardBonusPct,
    branches,
  };
}
