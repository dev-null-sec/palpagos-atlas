import type { PalElementType, WorkSuitabilityType } from '@/contracts/game-data';

export const WORK_META: Record<WorkSuitabilityType, { labelZh: string; labelEn: string; icon: string }> = {
  EmitFlame: { labelZh: '生火', labelEn: 'Kindling', icon: './icons/ui/T_icon_palwork_00.webp' },
  Watering: { labelZh: '浇水', labelEn: 'Watering', icon: './icons/ui/T_icon_palwork_01.webp' },
  Seeding: { labelZh: '播种', labelEn: 'Planting', icon: './icons/ui/T_icon_palwork_02.webp' },
  GenerateElectricity: { labelZh: '发电', labelEn: 'Electricity', icon: './icons/ui/T_icon_palwork_03.webp' },
  Handcraft: { labelZh: '手工', labelEn: 'Handiwork', icon: './icons/ui/T_icon_palwork_04.webp' },
  Collection: { labelZh: '采集', labelEn: 'Gathering', icon: './icons/ui/T_icon_palwork_05.webp' },
  Deforest: { labelZh: '伐木', labelEn: 'Lumbering', icon: './icons/ui/T_icon_palwork_06.webp' },
  Mining: { labelZh: '采矿', labelEn: 'Mining', icon: './icons/ui/T_icon_palwork_07.webp' },
  Transport: { labelZh: '搬运', labelEn: 'Transport', icon: './icons/ui/T_icon_palwork_08.webp' },
  MonsterFarm: { labelZh: '牧场', labelEn: 'Ranching', icon: './icons/ui/T_icon_palwork_09.webp' },
  ProductMedicine: { labelZh: '制药', labelEn: 'Medicine', icon: './icons/ui/T_icon_palwork_10.webp' },
  OilExtraction: { labelZh: '采油', labelEn: 'Oil', icon: './icons/ui/T_icon_palwork_11.webp' },
  Cool: { labelZh: '冷却', labelEn: 'Cooling', icon: './icons/ui/T_icon_palwork_12.webp' },
};

export const ELEMENT_META: Record<
  PalElementType,
  { labelZh: string; labelEn: string; color: string; icon: string }
> = {
  Normal: { labelZh: '无', labelEn: 'Neutral', color: '#cbd5e1', icon: './icons/elements/T_Icon_element_s_00.webp' },
  Fire: { labelZh: '火', labelEn: 'Fire', color: '#fb7185', icon: './icons/elements/T_Icon_element_s_01.webp' },
  Water: { labelZh: '水', labelEn: 'Water', color: '#38bdf8', icon: './icons/elements/T_Icon_element_s_02.webp' },
  Electricity: { labelZh: '雷', labelEn: 'Electric', color: '#facc15', icon: './icons/elements/T_Icon_element_s_03.webp' },
  Leaf: { labelZh: '草', labelEn: 'Grass', color: '#34d399', icon: './icons/elements/T_Icon_element_s_04.webp' },
  Ice: { labelZh: '冰', labelEn: 'Ice', color: '#67e8f9', icon: './icons/elements/T_Icon_element_s_05.webp' },
  Dragon: { labelZh: '龙', labelEn: 'Dragon', color: '#c084fc', icon: './icons/elements/T_Icon_element_s_06.webp' },
  Earth: { labelZh: '地', labelEn: 'Ground', color: '#d97706', icon: './icons/elements/T_Icon_element_s_07.webp' },
  Dark: { labelZh: '暗', labelEn: 'Dark', color: '#a78bfa', icon: './icons/elements/T_Icon_element_s_08.webp' },
};

export function getElementIcon(el: PalElementType): string {
  return ELEMENT_META[el]?.icon ?? './icons/elements/T_Icon_element_s_00.webp';
}

export function getElementLabel(el: PalElementType, lang: 'zh' | 'en' = 'zh'): string {
  const meta = ELEMENT_META[el];
  if (!meta) return el;
  return lang === 'zh' ? meta.labelZh : meta.labelEn;
}

export function getWorkIcon(work: string): string {
  const meta = WORK_META[work as WorkSuitabilityType];
  return meta?.icon ?? './icons/ui/T_icon_palwork_04.webp';
}

export function getWorkLabel(work: string, lang: 'zh' | 'en' = 'zh'): string {
  const meta = WORK_META[work as WorkSuitabilityType];
  if (!meta) return work;
  return lang === 'zh' ? meta.labelZh : meta.labelEn;
}
