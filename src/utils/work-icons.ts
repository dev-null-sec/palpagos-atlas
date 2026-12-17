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

const ELEMENT_ICON_MAP: Record<PalElementType, string> = {
  Normal: './icons/elements/T_Icon_element_s_00.webp',
  Fire: './icons/elements/T_Icon_element_s_01.webp',
  Water: './icons/elements/T_Icon_element_s_02.webp',
  Electricity: './icons/elements/T_Icon_element_s_03.webp',
  Leaf: './icons/elements/T_Icon_element_s_04.webp',
  Ice: './icons/elements/T_Icon_element_s_05.webp',
  Dragon: './icons/elements/T_Icon_element_s_06.webp',
  Earth: './icons/elements/T_Icon_element_s_07.webp',
  Dark: './icons/elements/T_Icon_element_s_08.webp',
};

export function getElementIcon(el: PalElementType): string {
  return ELEMENT_ICON_MAP[el] ?? './icons/elements/T_Icon_element_s_00.webp';
}
