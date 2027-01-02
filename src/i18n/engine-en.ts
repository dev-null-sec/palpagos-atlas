import type { VersionManifest } from '@/components/ChangelogModal.vue';
import type {
  BaseAuditResult,
  BaseAuraPalStatus,
  BaseBuffFacility,
  BaseProductionEstimate,
  BaseScoreDeduction,
  BaseSustainabilityCheck,
} from '@/contracts/workers';
import type {
  EndgameBossAuditReport,
} from '@/utils/endgame-audit';

/** Official English names for habitat map regions (habitats.json) */
export const HABITAT_REGION_EN: Record<string, string> = {
  帕洛斯主岛: 'Palpagos Islands',
  帕洛斯群岛: 'Palpagos Islands',
  帕洛斯群岛头目: 'Palpagos Boss',
  初始台地: 'Windswept Hills',
  初始台地垂钓: 'Windswept Hills Fishing',
  翠竹溪谷垂钓: 'Bamboo Groves Fishing',
  樱岛: 'Sakurajima',
  樱岛头目: 'Sakurajima Boss',
  樱岛垂钓: 'Sakurajima Fishing',
  樱岛秘宝钓点: 'Sakurajima Treasure Fishing',
  樱岛地下城: 'Sakurajima Dungeons',
  黑曜火山: 'Mt. Obsidian',
  黑曜火山垂钓: 'Mt. Obsidian Fishing',
  天坠之地: 'Feybreak',
  天坠之地垂钓: 'Feybreak Fishing',
  天坠之地秘宝钓点: 'Feybreak Treasure Fishing',
  干燥沙漠: 'Desiccated Desert',
  干燥沙漠头目: 'Desiccated Desert Boss',
  干燥沙漠垂钓: 'Desiccated Desert Fishing',
  白银灵峰: 'Astral Mountains',
  白银灵峰头目: 'Astral Mountains Boss',
  白银灵峰垂钓: 'Astral Mountains Fishing',
  白银灵峰洞窟: 'Astral Mt. Dungeons',
  天屿浮岛: 'Sunlit Isles',
  天屿浮岛头目: 'Sunlit Isles Boss',
  天屿浮岛垂钓: 'Sunlit Isles Fishing',
  天屿浮岛秘宝钓点: 'Sunlit Isles Treasure Fishing',
  第一禁猎区: 'Wildlife Sanctuary No. 1',
  第二禁猎区: 'Wildlife Sanctuary No. 2',
  第三禁猎区: 'Wildlife Sanctuary No. 3',
  海岛区域: 'Offshore Isles',
  初期地下城: 'Starter Dungeons',
  地下城: 'Dungeons',
  世界树区域: 'World Tree',
  世界树高阶区: 'World Tree (Apex)',
  世界树头目: 'World Tree Boss',
  世界树垂钓: 'World Tree Fishing',
  世界树秘宝钓点: 'World Tree Treasure Fishing',
};

/** Official English translations for habitats.json specialNote entries */
export const HABITAT_SPECIAL_NOTE_EN: Record<string, string> = {
  '仅限孵化「闪耀的突变帕鲁蛋」极低概率变异获得（不可野外捕捉，双亲互配仅出普通皮皮鸡）':
    'Exclusive ultra-rare mutation hatched from Radiant Mutated Eggs (cannot be caught wild; breeding two Golden Chikipis yields normal Chikipi).',
  '地下城洞窟专属（初始台地/丘陵洞窟 Lv.5–15）· 亦可敌方铁笼解救或配种':
    'Dungeon-exclusive spawn in Windswept Hills / Hillside Dungeons (Lv.5–15); also obtainable from enemy camp cages or breeding.',
  '樱岛地下城专属（常规 Lv.40–45 / 头目 Lv.51–52）· 亦可炙热蛋/铁笼/配种获取':
    'Dungeon-exclusive spawn in Sakurajima Dungeons (Lv.40–45 regular / Lv.51–52 Boss); also from Scorching Eggs, cages, or breeding.',
  '世界树「腐蚀雾的源头」(-1679, 1644) 固定中BOSS Lv.78':
    'World Tree Middle Boss Lv.78 at Rotmist Root (-1679, 1644).',
  '世界树「燐光孢子的源头」(-1935, 1153) 固定中BOSS Lv.78':
    'World Tree Middle Boss Lv.78 at Shinespore Root (-1935, 1153).',
  '世界树「封印之室」(-1993, 1350) 终局主线头目 Lv.80':
    'World Tree Final Story Boss Lv.80 at Sealed Sanctum (-1993, 1350).',
  '忘却孤岛 (-174, 34) 专属主线头目 Lv.70（解锁世界树前置）':
    'Dedicated Story Boss Lv.70 at Deserted Islet (-174, 34) — unlocks the World Tree story.',
  '世界树固定野外头目 Lv.78（-1941, 1516）· 也可配种合成':
    'Fixed World Tree Alpha Boss Lv.78 (-1941, 1516); also breedable.',
  '世界树固定野外头目 Lv.79（-1928, 1404）· 也可配种合成':
    'Fixed World Tree Alpha Boss Lv.79 (-1928, 1404); also breedable.',
  '世界树固定野外头目 Lv.79（-1925, 1341）· 也可配种合成':
    'Fixed World Tree Alpha Boss Lv.79 (-1925, 1341); also breedable.',
  '召唤祭坛团本 Lv.30（4 块贝菈诺娃石板碎片合成，产自森林/沙漠/火山洞窟与远征）':
    'Summoning Altar Raid Lv.30 (combine 4 Bellanoir Slab Fragments from Forest/Desert/Volcano dungeons & Expeditions).',
  '召唤祭坛团本 Lv.50（4 块贝菈露洁石板碎片合成，产自沙漠/火山/雪山洞窟与远征）':
    'Summoning Altar Raid Lv.50 (combine 4 Bellanoir Libero Slab Fragments from Desert/Volcano/Astral dungeons & Expeditions).',
  '召唤祭坛团本 Lv.55（4 块殁殃石板碎片合成，产自樱岛/天坠洞窟、据点宝箱与远征）':
    'Summoning Altar Raid Lv.55 (combine 4 Blazamut Ryu Slab Fragments from Sakurajima/Feybreak dungeons, camps & Expeditions).',
  '召唤祭坛团本 Lv.60（4 块杰诺多兰石板碎片合成，产自樱岛/天坠洞窟与高阶/世界树远征）':
    'Summoning Altar Raid Lv.60 (combine 4 Xenolord Slab Fragments from Sakurajima/Feybreak dungeons & high-tier/World Tree Expeditions).',
  '召唤祭坛团本 Lv.70（4 块默世鹿石板碎片合成，产自天坠/天屿/世界树高阶远征与据点宝箱）':
    'Summoning Altar Raid Lv.70 (combine 4 Hartalis Slab Fragments from Feybreak/Sunlit/World Tree Expeditions & camp chests).',
  '天降陨石随机事件捕捉（Lv.13–65 随区域浮动，全岛多数区域均触发）· 亦可科研据点铁笼解救':
    'Meteorite Fall random event spawn (Lv.13–65 scaling by region across most islands); also in lab camp cages.',
  '高阶陨石坠落随机事件捕捉（沙漠/火山/雪山/天坠/天屿 Lv.33–66）':
    'High-tier Meteorite Fall random event spawn (Lv.33–66 in Desert, Volcano, Astral Mts, Feybreak & Sunlit Isles).',
  '1.1 天屿浮岛固定野外头目 Lv.70（-552, -1332）· 同种可配种':
    'Relocated in 1.1 to a fixed Alpha Boss Lv.70 on Sunlit Isles (-552, -1332); self-breedable.',
  '干燥沙漠东北固定双头目 Lv.60（441, 679，与混沌骑士同场）':
    'Fixed Duo Alpha Boss Lv.60 in NE Desiccated Desert (441, 679, alongside Necromus).',
  '干燥沙漠东北固定双头目 Lv.60（441, 679，与圣光骑士同场）':
    'Fixed Duo Alpha Boss Lv.60 in NE Desiccated Desert (441, 679, alongside Paladius).',
  '白银灵峰冰湖固定野外头目 Lv.60（-356, 509）· 同种可配种':
    'Fixed Alpha Boss Lv.60 on the Astral Mountains frozen lake (-356, 509); self-breedable.',
  '干燥沙漠东侧固定野外头目 Lv.65（690, 648）· 亦可唤冬兽×冥铠蝎配种':
    'Fixed Alpha Boss Lv.65 east of Desiccated Desert (690, 648); also breedable via Frostallion × Helzephyr.',
  '浮冰海岛固定野外头目 Lv.60 · 也可配种合成':
    'Fixed Alpha Boss Lv.60 on Iceberg Isle; also breedable.',
  '白银灵峰固定野外头目 Lv.46 · 也可配种合成':
    'Fixed Alpha Boss Lv.46 in Astral Mountains; also breedable.',
};

/** Official English names for base facilities used in BaseOpsView & base-audit.core */
export const FRIENDLY_FACILITY_EN: Record<string, string> = {
  OilPump: 'Crude Oil Extractor',
  OilPump02: 'High-Pressure Oil Extractor',
  ElectricGenerator: 'Power Generator',
  ElectricGenerator_Large: 'Large Power Generator',
  AncientElectricGenerator: 'Ancient Generator',
  ManualElectricGenerator: 'Hand-Crank Generator',
  EnergyStorage_Electric: 'Electric Battery',
  MonsterFarm: 'Ranch',
  BreedFarm: 'Breeding Farm',
  MultiElectricHatchingPalEggWithBreed: 'Ancient Breeding Chamber',
  BlastFurnace: 'Primitive Furnace',
  BlastFurnace2: 'Improved Furnace',
  BlastFurnace3: 'Electric Furnace',
  BlastFurnace4: 'Gigantic Furnace',
  AncientBlastFurnace: 'Ancient Gigantic Furnace',
  CookingStove: 'Cooking Pot',
  ElectricKitchen: 'Electric Kitchen',
  HugeKitchen: 'Large Electric Kitchen',
  HighTechKitchen: 'High-Tech Kitchen',
  Factory_Hard_01: 'Production Assembly Line',
  Factory_Hard_02: 'Production Assembly Line II',
  Factory_Hard_03: 'Advanced Assembly Line',
  Factory_Hard_04: 'High-Tech Assembly Line',
  WeaponFactory_Dirty_01: 'Weapon Assembly Line',
  WeaponFactory_Dirty_02: 'Weapon Assembly Line II',
  WeaponFactory_Dirty_03: 'Weapon Assembly Line III',
  WeaponFactory_Dirty_04: 'Advanced Weapon Line',
  SphereFactory_Black_01: 'Sphere Assembly Line',
  SphereFactory_Black_02: 'Sphere Assembly Line II',
  SphereFactory_Black_03: 'Sphere Assembly Line III',
  SphereFactory_Black_04: 'Advanced Sphere Line',
  MedicineFacility_02: 'Electric Medicine Workbench',
  MedicineFacility_03: 'Advanced Medicine Bench',
  StationDeforest: 'Logging Site',
  StationDeforest2: 'Logging Site II',
  StationDeforest3: 'Advanced Logging Site',
  CopperPit: 'Ore Mining Site',
  CopperPit_2: 'Ore Mining Site II',
  Stonepit: 'Stone Pit',
  StonePit: 'Stone Pit',
  CoalPit: 'Coal Mine',
  SulfurPit: 'Sulfur Mine',
  QuartzPit: 'Pure Quartz Mine',
  CrystalPit: 'Hexolite Quartz Mine',
  Refrigerator: 'Refrigerator',
  CoolerBox: 'Cooler Box',
  CoolerPalFoodBox: 'Cold Feed Box',
  PalFoodBox: 'Feed Box',
  Spa: 'Hot Spring',
  Spa2: 'High Quality Hot Spring',
  Spa3: 'Japanese Hot Spring',
  Ancient_Spa: 'Ancient Hot Spring',
  HatchingPalEgg: 'Egg Incubator',
  ElectricHatchingPalEgg: 'Electric Egg Incubator',
  MultiElectricHatching: 'Large Electric Incubator',
  MultiElectricHatchingPalEgg: 'Large Electric Incubator',
  Lab: 'Pal Labor Research Lab',
  Clinic: 'Pal Clinic',
  Ancient_Clinic: 'Ancient Civilization Clinic',
  BaseCampWorkHard: 'Monitoring Stand',
  BaseCampWorkHard02: 'Advanced Monitoring Stand',
  BaseCampWorkHard03: 'Ancient Monitoring Stand',
  CharacterRankUp: 'Pal Essence Condenser',
  MedicalPalBed: 'Straw Pal Bed',
  MedicalPalBed_02: 'Fluffy Pal Bed',
  MedicalPalBed_03: 'Large Pal Bed',
  MedicalPalBed_04: 'Luxury Pal Bed',
  MedicalPalBed_05: 'Pal Pod',
  PalBed: 'Straw Pal Bed',
  PalBed_02: 'Fluffy Pal Bed',
  PalBed_03: 'Large Pal Bed',
  PalBed_04: 'Luxury Pal Bed',
  PalBed_05: 'Pal Pod',
  ItemChest: 'Wooden Chest',
  ItemChest_02: 'Metal Chest',
  ItemChest_03: 'Refined Metal Chest',
  ItemChest_04: 'Pal Metal Chest',
  BaseCampItemDispenser: 'Item Retrieval Machine',
  BaseCampWorkerExtraStation: 'Pal Work Extension Station',
  Container01_Iron: 'Metal Chest',
  Container02_Iron: 'Large Metal Chest',
  WoodCrusher: 'Wood Dismantling Table',
  ManganesePit: 'Manganese Quarry',
  ManganesePit_2: 'Coralum Quarry',
  Expedition: 'Pal Expedition Station',
  GlobalPalStorage: 'Global Palbox Terminal',
  WorkSpeedIncrease1: 'Beta Wave Generator',
  SanityDecrease1: 'Alpha Wave Generator',
  MiningTool: 'Minecart',
  Stump: 'Stump and Axe',
  Silo: 'Silo',
  Fountain: 'Fountain',
  FlowerBed: 'Flower Bed',
  ToolBoxV1: 'Large Toolbox',
  Cauldron: 'Witch Cauldron',
  OlympicCauldron: 'Flame Cauldron',
  TransmissionTower: 'Electric Pylon',
  Snowman: 'Snowman',
  PalBoxV2: 'Palbox',
};

const WORK_ZH_TO_EN: Record<string, string> = {
  生火: 'Kindling',
  浇水: 'Watering',
  播种: 'Planting',
  发电: 'Electricity',
  手工: 'Handiwork',
  采集: 'Gathering',
  伐木: 'Lumbering',
  采矿: 'Mining',
  采油: 'Oil',
  制药: 'Medicine',
  冷却: 'Cooling',
  搬运: 'Transport',
  牧场: 'Ranching',
};

const BUFF_FACILITY_EN: Record<string, { label: string; effect: string; note?: string }> = {
  beta_wave: { label: 'Beta Wave Generator', effect: 'Base work speed +20%', note: 'Does not stack' },
  alpha_wave: { label: 'Alpha Wave Generator', effect: 'SAN drain -10% each (max 2 = -20%)', note: 'Stacks with Shroomer Noct (90% cap)' },
  adv_monitor: { label: 'Advanced / Ancient Monitor Stand', effect: 'Commands work & cuts SAN drain', note: '1.0/1.1 upgrade tiers' },
  clinic: { label: 'Clinic / Ancient Clinic', effect: 'Medicine Pal cuts SAN drain (up to -25% / -55%)', note: 'Scales with active Medicine Pal Lv.' },
  research_lab: { label: 'Pal Labor Research Lab', effect: 'Permanent guild-wide work bonuses', note: 'Shared across guild—build 1 total' },
  flame_cauldron: { label: 'Flame Cauldron', effect: 'Kindling +20%', note: 'Does not stack' },
  fountain: { label: 'Fountain', effect: 'Watering +20%', note: 'Does not stack' },
  silo: { label: 'Silo', effect: 'Planting +20%', note: 'Does not stack' },
  transmission_tower: { label: 'Electric Pylon', effect: 'Electricity +20%', note: 'Does not stack' },
  toolbox: { label: 'Large Toolbox', effect: 'Handiwork +20%', note: 'Does not stack' },
  flower_bed: { label: 'Flower Bed', effect: 'Gathering +20%', note: 'Does not stack' },
  stump_axe: { label: 'Stump and Axe', effect: 'Lumbering +20%', note: 'Does not stack' },
  mining_tool: { label: 'Minecart', effect: 'Mining +20%', note: 'Does not stack' },
  witch_cauldron: { label: 'Witch Cauldron', effect: 'Medicine +20%', note: 'Does not stack' },
  snowman: { label: 'Snowman', effect: 'Cooling +20%', note: 'Does not stack' },
};

const AURA_PAL_EN: Record<string, { label: string; effect: string; stackRule: string }> = {
  aura_work_emitflame: { label: 'Katress Ignis · Base Kindling +1', effect: 'Other base Pals gain +1 Kindling', stackRule: 'Does not stack' },
  aura_work_watering: { label: 'Amione · Base Watering +1', effect: 'Other base Pals gain +1 Watering', stackRule: 'Does not stack' },
  aura_work_seeding: { label: 'Petallia · Base Planting +1', effect: 'Other base Pals gain +1 Planting', stackRule: 'Does not stack' },
  aura_work_generateelectricity: { label: 'Puffolt · Base Electricity +1', effect: 'Other base Pals gain +1 Electricity', stackRule: 'Does not stack' },
  aura_work_handcraft: { label: 'Ribbuny · Base Handiwork +1', effect: 'Other base Pals gain +1 Handiwork', stackRule: 'Does not stack' },
  aura_work_collection: { label: 'Clovee · Base Gathering +1', effect: 'Other base Pals gain +1 Gathering', stackRule: 'Does not stack' },
  aura_work_deforest: { label: 'Eikthyrdeer Terra · Base Lumber +1', effect: 'Other base Pals gain +1 Lumbering', stackRule: 'Does not stack' },
  aura_work_mining: { label: 'Tetroise · Base Mining +1', effect: 'Other base Pals gain +1 Mining', stackRule: 'Does not stack' },
  aura_work_productmedicine: { label: 'Mycora · Base Medicine +1', effect: 'Other base Pals gain +1 Medicine', stackRule: 'Does not stack' },
  aura_work_cool: { label: 'Smokie Cryst · Base Cooling +1', effect: 'Other base Pals gain +1 Cooling', stackRule: 'Does not stack' },
  aura_work_transport: { label: 'Wumpo · Base Transport +1', effect: 'Other base Pals gain +1 Transport', stackRule: 'Does not stack' },
  aura_work_monsterfarm: { label: 'Cinnamoth · Base Ranching +1', effect: 'Other base Pals gain +1 Ranching', stackRule: 'Does not stack' },
  aura_shroomer_dark: { label: 'Shroomer Noct · Base SAN Drain Down', effect: 'Reduces base SAN drain by 10–15% each', stackRule: 'Stacks with Alpha Wave / Clinic (90% cap)' },
  aura_sweets_ground: { label: 'Woolipop Terra · Base Hunger Down', effect: 'Reduces base hunger drain by 15–25%', stackRule: 'Does not stack' },
  aura_sweets: { label: 'Woolipop · Base Hunger Down', effect: 'Reduces base hunger drain by 10–20%', stackRule: 'Does not stack' },
  aura_lullu: { label: 'Lullu · Crop Growth Speed', effect: 'Speeds up crop growth by 50–70%', stackRule: 'Diminishing returns past 2' },
  aura_prunelia: { label: 'Prunelia · Crop Harvest Yield', effect: 'Boosts crop yield by 18–35% each', stackRule: 'Stacks with multiple' },
  aura_braloha: { label: 'Braloha · Base Egg Rate', effect: 'Speeds up Breeding Farms by 20–50%', stackRule: 'Does not stack' },
  aura_thunder_bird: { label: 'Dynamoff · Base Hatch Speed', effect: 'Speeds up Egg Incubators by 20–40%', stackRule: 'Does not stack' },
  aura_sekhmet: { label: 'Sekhmet · Anubis Work Speed', effect: 'All Anubis in base gain +20–40% work speed', stackRule: 'Does not stack' },
  aura_jellyfish_pair: { label: 'Jelliette + Jellroy · Watering Pair', effect: 'Together boost each other\'s Watering +50–120%', stackRule: 'Duo synergy · no stack' },
  aura_king_whale: { label: 'Panthalus · Base Air Artillery', effect: 'Hovers overhead and bombards invading enemies', stackRule: 'Max 1 per base' },
  aura_passive_babysitter: { label: 'Babysitter · Egg & Hatch Boost', effect: 'Base egg rate +30% & hatch speed +30% while stationed', stackRule: 'Base passive aura' },
};

const PROD_LABEL_EN: Record<string, { label: string; unit: string }> = {
  oil: { label: 'Crude Oil', unit: 'barrels/hr' },
  mine_copper: { label: 'Ore', unit: 'pcs/hr' },
  mine_coal: { label: 'Coal', unit: 'pcs/hr' },
  mine_sulfur: { label: 'Sulfur', unit: 'pcs/hr' },
  mine_quartz: { label: 'Pure Quartz', unit: 'pcs/hr' },
  mine_hexolite: { label: 'Hexolite Quartz', unit: 'pcs/hr' },
  mine_sky_ore: { label: 'Sunlit / Coral Ore', unit: 'pcs/hr' },
  mine_stone: { label: 'Stone', unit: 'pcs/hr' },
  wood: { label: 'Wood', unit: 'logs/hr' },
  food_crop: { label: 'Farm Crops', unit: 'items/hr' },
  ranch_material: { label: 'Ranch Mats (Fluids/Wool/Oil)', unit: 'pcs/hr' },
  ranch_food: { label: 'Ranch Food (Eggs/Milk/Honey)', unit: 'items/hr' },
  handcraft: { label: 'Assembly Line Work Power', unit: 'power/hr' },
  smelt: { label: 'Furnace & Kitchen Power', unit: 'power/hr' },
};

function translateWorkListZh(raw: string): string {
  return raw
    .replace(/生火|浇水|播种|发电|手工|采集|伐木|采矿|采油|制药|冷却|搬运|牧场/g, (m) => WORK_ZH_TO_EN[m] ?? m)
    .replace(/、/g, ', ');
}

function translateInlineFacilities(
  raw: string,
  extraFacilityZhToEn?: Map<string, string>
): string {
  let out = raw;
  out = out.replace(/矿场\/农田\/牧场掉落物入箱/g, 'Mine / Farm / Ranch floor pickups');
  // 合并动态设施表与静态映射，按中文名长度倒序（最长优先），避免短词（如「农田种植园」）抢先截断长词（如「进阶农田种植园」）
  const combined = new Map<string, string>(Object.entries(FACILITY_ZH_TO_EN_MAP));
  combined.set('农田种植园', 'Plantation');
  if (extraFacilityZhToEn && extraFacilityZhToEn.size > 0) {
    for (const [zh, en] of extraFacilityZhToEn.entries()) {
      if (zh && en) combined.set(zh, en);
    }
  }
  const entries = Array.from(combined.entries()).sort((a, b) => b[0].length - a[0].length);
  for (const [zh, en] of entries) {
    if (out.includes(zh)) out = out.split(zh).join(en);
  }
  return out.replace(/、/g, ', ').replace(/等(?=[）)\s,.;:]|$)/g, ' etc.');
}

const FACILITY_ZH_TO_EN_MAP: Record<string, string> = {
  原油提炼机: 'Oil Extractor',
  高压采油机: 'High-Pressure Oil Extractor',
  大型发电机: 'Large Generator',
  古代发电机: 'Ancient Generator',
  手摇发电机: 'Hand-Crank Generator',
  发电机: 'Power Generator',
  蓄电池: 'Battery',
  家畜牧场: 'Ranch',
  古代配种室: 'Ancient Breeding Chamber',
  配种牧场: 'Breeding Farm',
  古代文明温泉: 'Ancient Hot Spring',
  和风温泉: 'Japanese Hot Spring',
  优质温泉: 'High Quality Hot Spring',
  普通温泉: 'Hot Spring',
  古代巨型熔炉: 'Ancient Gigantic Furnace',
  巨型熔炉: 'Gigantic Furnace',
  电气炉: 'Electric Furnace',
  改善后的炉: 'Improved Furnace',
  原始熔炉: 'Primitive Furnace',
  巨大电气厨房: 'Large Electric Kitchen',
  电气厨房: 'Electric Kitchen',
  高科技厨房: 'High-Tech Kitchen',
  料理锅: 'Cooking Pot',
  高级流水线工厂: 'Advanced Assembly Line',
  高等文明工厂: 'High-Tech Assembly Line',
  流水线工厂: 'Assembly Line',
  高阶武器流水线: 'Advanced Weapon Line',
  武器流水线: 'Weapon Line',
  高阶帕鲁球工厂: 'Advanced Sphere Line',
  帕鲁球流水线: 'Sphere Line',
  高级制药台: 'Advanced Medicine Bench',
  中级制药台: 'Electric Medicine Bench',
  保冷饲料箱: 'Cold Feed Box',
  保冷箱: 'Cooler Box',
  冰箱: 'Refrigerator',
  大型电气孵蛋器: 'Large Electric Incubator',
  电气孵蛋器: 'Electric Incubator',
  古代文明诊疗所: 'Ancient Clinic',
  诊疗所: 'Clinic',
  古代文明监控台: 'Ancient Monitoring Stand',
  优质监控台: 'Advanced Monitoring Stand',
  监控台: 'Monitoring Stand',
  帕鲁浓缩机: 'Pal Essence Condenser',
  豪华帕鲁床: 'Luxury Pal Bed',
  大型高阶帕鲁床: 'Pal Pod',
  大型帕鲁床: 'Large Pal Bed',
  松软帕鲁床: 'Fluffy Pal Bed',
  简陋的帕鲁床: 'Straw Pal Bed',
  物品提取机: 'Item Retrieval Machine',
  据点增援终端: 'Pal Work Extension Station',
  帕鲁金属箱: 'Pal Metal Chest',
  精炼金属箱: 'Refined Metal Chest',
  大型金属箱: 'Large Metal Chest',
  金属箱: 'Metal Chest',
  木箱: 'Wooden Chest',
  木材粉碎台: 'Wood Dismantling Table',
  珊瑚矿采矿场: 'Coralum Quarry',
  锰矿采矿场: 'Manganese Quarry',
  六棱晶矿场: 'Hexolite Mine',
  纯水晶矿场: 'Pure Quartz Mine',
  硫磺矿场: 'Sulfur Mine',
  石炭矿场: 'Coal Mine',
  '金属矿场 II': 'Ore Mining Site II',
  金属矿场: 'Ore Mining Site',
  采石场: 'Stone Pit',
  高级伐木场: 'Advanced Logging Site',
  '伐木场 II': 'Logging Site II',
  伐木场: 'Logging Site',
  圣火台: 'Olympic Cauldron',
  魔女之釜: 'Witch Cauldron',
  帕鲁工作研究所: 'Pal Labor Research Lab',
  冷冻粉碎机: 'Cryogenic Crusher',
  粉碎机: 'Crusher',
  制图桌: 'Drafting Table',
  帕鲁远征所: 'Pal Expedition Station',
  大型电能帕鲁蛋孵化器: 'Large-Scale Electric Egg Incubator',
  电能帕鲁蛋孵化器: 'Electric Egg Incubator',
  大型帕鲁蛋孵化器: 'Large Incubator',
  帕鲁蛋孵化器: 'Egg Incubator',
  古代文明配种器: 'Ancient Hatchery',
  古代文明炉: 'Ancient Furnace',
  古代熔炉: 'Ancient Furnace',
  古代文明厨房: 'Ancient Kitchen',
  古代文明发电机: 'Ancient Power Generator',
  古代文明栽培器: 'Ancient Farm',
  古代文明物质生成器: 'Ancient Material Synthesizer',
  古代文明工作台: 'Ancient Workbench',
  大型垂钓池: 'Large Fishing Pond',
  垂钓池: 'Fishing Pond',
  药品柜: 'Medicine Rack',
  蓄电器: 'Accumulator',
  召唤的祭坛: 'Summoning Altar',
  进阶农田种植园: 'Plantation II',
  进阶农田: 'Advanced Plantation',
  原始工作台: 'Primitive Workbench',
  优质工作台: 'High Quality Workbench',
  技能果实果园: 'Skill Fruit Orchard',
  研磨机: 'Mill',
  帕鲁手术台: 'Pal Operating Table',
  帕鲁解体传送带: 'Pal Disassembly Conveyor',
  巨型饲料箱: 'Large Feed Box',
  饲料箱: 'Feed Box',
  温泉: 'Hot Spring',
};

export function localizeBuffFacilityEn(b: BaseBuffFacility): BaseBuffFacility {
  const m = BUFF_FACILITY_EN[b.id];
  if (!m) return b;
  let label = m.label;
  let effect = m.effect;
  if (b.id === 'adv_monitor') {
    if (b.labelZh === '古代文明监控台') {
      label = 'Ancient Monitoring Stand';
      effect = 'Hologram command · SAN drain -15%';
    } else if (b.labelZh === '优质监控台') {
      label = 'Advanced Monitoring Stand';
      effect = 'Work command · SAN drain -5%';
    }
  } else if (b.id === 'clinic') {
    if (b.labelZh === '古代文明诊疗所') {
      label = 'Ancient Clinic';
      effect = 'Top hygiene · up to -55% SAN by Med Lv.';
    } else if (b.labelZh === '诊疗所') {
      label = 'Pal Clinic';
      effect = 'Basic hygiene · up to -25% SAN by Med Lv.';
    }
  }
  return { ...b, labelZh: label, effectZh: effect, noteZh: m.note };
}

export function localizeAuraEn(a: BaseAuraPalStatus): BaseAuraPalStatus {
  const m = AURA_PAL_EN[a.id];
  if (!m) return a;
  let summary = a.activeEffectSummaryZh;
  if (summary) {
    summary = summary
      .replace(/已生效 · 其余在岗帕鲁(.+) \+1 级/, (_, w) => `Active · Other Pals gain ${translateWorkListZh(w)} +1`)
      .replace(/在岗 (\d+) 只 · SAN 消耗 -(\d+)%(（与α波(取较大值|叠加，上限 90%)）)?/, (_, n, pct, ov) => `Active (${n}) · SAN drain -${pct}%${ov ? ' (stacks w/ Alpha, 90% cap)' : ''}`)
      .replace(/已生效 · 全据点饱腹消耗 -(\d+)%/, 'Active · Hunger drain -$1%')
      .replace(/在岗 (\d+) 只 · 农田综合提速约 \+(\d+)%/, 'Active ($1) · Crop speed +~$2%')
      .replace(/在岗 (\d+) 只 · 农田收获量 \+(\d+)%/, 'Active ($1) · Crop yield +$2%')
      .replace(/已生效 · 配种产蛋 \+(\d+)%(（本据点当前无配种牧场）)?/, (_, pct, noFarm) => `Active · Egg rate +${pct}%${noFarm ? ' (no Breeding Farm here)' : ''}`)
      .replace(/已生效 · 孵化速度 \+(\d+)%/, 'Active · Hatch speed +$1%')
      .replace(/已生效 · 正在增幅 (\d+) 只阿努比斯 \(\+(\d+)%\)/, 'Active · Boosting $1 Anubis (+$2%)')
      .replace(/已在岗（当前据点暂无阿努比斯受加成）/, 'Stationed (no Anubis present)')
      .replace(/双人已联动 · 浇水工速 \+(\d+)%/, 'Pair active · Watering speed +$1%')
      .replace(/仅上阵其一，补齐另一只即可触发浇水联动/, 'Only 1 deployed—add partner to activate duo boost')
      .replace(/已在岗 · 据点空防值守中/, 'Active · Air defense patrol')
      .replace(/在岗 (\d+) 只携带「育婴师」· 产蛋\/孵化 \+30%/, 'Active ($1 with Babysitter) · Egg/Hatch +30%');
  }
  return { ...a, labelZh: m.label, effectZh: m.effect, stackRuleZh: m.stackRule, activeEffectSummaryZh: summary };
}

export function localizeProdEstimateEn(e: BaseProductionEstimate): BaseProductionEstimate {
  const m = PROD_LABEL_EN[e.key];
  const note = e.noteZh
    .replace(/缺少发电机或发电帕鲁，采油机处于停摆状态/, 'No generator or Electric Pal—oil extractors stalled')
    .replace(/电力覆盖约 (\d+)%，增配发电帕鲁或大型发电机可跑满/, 'Power coverage ~$1%—add Electric Pals or Large Generator')
    .replace(/白昼满速，但入夜发电工休眠（蓄电池 ×(\d+) 可短时缓冲）/, 'Full speed by day; Electric Pals sleep at night (Battery ×$1 buffers)')
    .replace(/供电充足 · (\d+) 台采油机稳定运转/, 'Power sufficient · $1 extractors running smoothly')
    .replace(/无采矿在岗帕鲁，矿场闲置/, 'No Mining Pals stationed—site idle')
    .replace(/矿场多于矿工（平均每矿不足 1 槽），实际会在各矿间轮流开采/, 'More mines than miners (<1 slot/site)—workers rotate')
    .replace(/共 (\d+) 只矿工（兼职折算等效 ([\d.]+) 人 · (\d+)%）分摊 (\d+) 座矿场，均分 ([\d.]+) 槽\/矿；搬运偏弱易积矿/, '$1 miners (equiv $2 full-time · $3%) / $4 sites (~$5/site); low Transport')
    .replace(/共 (\d+) 只矿工（兼职折算等效 ([\d.]+) 人 · (\d+)%）分摊 (\d+) 座矿场，均分 ([\d.]+) 槽\/矿 · 最高 Lv\.(\d+)/, '$1 miners (equiv $2 · $3%) / $4 sites (~$5/site) · Max Lv.$6')
    .replace(/(\d+) 只采矿帕鲁（等效 ([\d.]+) 专职 · 上限 (\d+) 槽）；搬运偏弱易积矿/, '$1 miners (equiv $2 · cap $3 slots); low Transport')
    .replace(/(\d+) 只采矿帕鲁（等效 ([\d.]+) 专职 · 上限 (\d+) 槽） · 最高 Lv\.(\d+)/, '$1 miners (equiv $2 · cap $3 slots) · Max Lv.$4')
    .replace(/无伐木在岗帕鲁/, 'No Lumbering Pals stationed')
    .replace(/在岗伐木最高 Lv\.(\d+)（(\d+) 只 · 占用 (\d+)\/(\d+) 槽）/, 'Max Lumbering Lv.$1 ($2 Pals · $3/$4 slots)')
    .replace(/农田链条缺少：(.+)，无法闭环收获/, (_, s) => `Missing farm link: ${translateWorkListZh(s)}`)
    .replace(/共 (\d+) 块农田（播种 (\d+) · 浇水 (\d+) · 采集 (\d+)）/, '$1 farms (Plant $2 · Water $3 · Gather $4)')
    .replace(/(\d+) 只素材型放牧帕鲁在岗（不计入口粮产出）/, '$1 material-type Ranch Pals (excluded from food output)')
    .replace(/牧场暂无放牧帕鲁/, 'No Pals assigned to Ranch')
    .replace(/(\d+) 只食材型放牧帕鲁在岗（牧场总槽位 (\d+)\/(\d+)）/, '$1 edible-crop Ranch Pals (slots $2/$3)')
    .replace(/无手工在岗帕鲁，流水线队列无人推进/, 'No Handiwork Pals—assembly queues stalled')
    .replace(/最高手工 Lv\.(\d+) · (\d+) 只在岗（按需制作球\/武器\/弹药）/, 'Max Handiwork Lv.$1 · $2 Pals (on-demand crafting)')
    .replace(/无生火帕鲁，熔炉与厨房无法运作/, 'No Kindling Pals—furnaces & kitchens stalled')
    .replace(/最高生火 Lv\.(\d+) · (\d+) 只在岗（按需烧锭\/做料理）/, 'Max Kindling Lv.$1 · $2 Pals (on-demand smelting/cooking)');

  const formula = (e.formulaZh ?? '')
    .replace(/（含研究所采油 \+(\d+)%）/g, ' (incl. Lab Oil +$1%)')
    .replace(/ · 研究所省电 -(\d+)%/g, ' · Lab Power -$1%')
    .replace(/（含研究所 \+(\d+)%）/g, ' (incl. Lab +$1%)')
    .replace(/研究所收成\+(\d+)%/g, 'Lab Yield +$1%')
    .replace(/研究所生长\+(\d+)%/g, 'Lab Growth +$1%')
    .replace(/(\d+) 台采油机上限 (\d+) 桶\/时(\s*\([^)]+\))? × 供电覆盖 (\d+)%（发电工力 (\d+) \/ 需 (\d+)，发电机 (\d+) · 蓄电池 (\d+)([^）]*)）/g, '$1 extractors cap $2/hr$3 × power $4% (gen power $5 / req $6, gens $7 · batteries $8$9)')
    .replace(/共 (\d+) 只矿工（兼职折算等效 ([\d.]+) 人 · (\d+)%）分摊 (\d+) 座矿场，均分 ([\d.]+) 槽\/矿/, '$1 miners (equiv $2 · $3%) / $4 sites (~$5/site)')
    .replace(/(\d+) 只采矿帕鲁（等效 ([\d.]+) 专职 · 上限 (\d+) 槽）/, '$1 miners (equiv $2 · $3 slots cap)')
    .replace(/均级 Lv\.([\d.]+) × /g, 'Avg Lv.$1 × ')
    .replace(/词条均速 ([\d.]+)× × 建筑增益 ([\d.]+)×(\s*\([^)]+\))? × 档位 ([\d.]+)×/g, 'Passives $1× × Buffs $2×$3 × Mode $4×')
    .replace(/(\d+) 有效工位 ×/, '$1 active slots ×')
    .replace(/三环缺项：(.+)/, (_, s) => `Missing links: ${translateWorkListZh(s)}`)
    .replace(/× 农田光环 ([\d.]+)×/, '× Farm aura $1×')
    .replace(/春彩娘×/g, 'Lullu ×')
    .replace(/梅莉姆×/g, 'Prunelia ×')
    .replace(/播种 /g, 'Plant ')
    .replace(/浇水 /g, 'Water ')
    .replace(/采集 /g, 'Gather ')
    .replace(/，上限 (\d+) 份\/时/, ' (cap $1/hr)')
    .replace(/(\d+) 只素材放牧宠(?:（均牧场 Lv\.([\d.]+)）)? × 基准 (\d+) 个\/时 × 建筑增益 ([\d.]+)× × 档位 ([\d.]+)×/, (_, n, lv, b, s, g) => `${n} mat Pals${lv ? ` (avg Lv.${lv})` : ''} × base ${b}/hr × buffs ${s}× × mode ${g}×`)
    .replace(/(\d+) 只食材放牧宠(?:（均牧场 Lv\.([\d.]+)）)? × 基准 (\d+) 份\/时 × 建筑增益 ([\d.]+)× × 档位 ([\d.]+)×/, (_, n, lv, b, s, g) => `${n} food Pals${lv ? ` (avg Lv.${lv})` : ''} × base ${b}/hr × buffs ${s}× × mode ${g}×`)
    .replace(/当前无产蛋\/奶\/蜜的放牧帕鲁/, 'No edible-output Ranch Pals stationed')
    .replace(/(\d+) 只手工宠累计等级权重 (\d+) ×/, '$1 Handiwork Pals total weight $2 ×')
    .replace(/(\d+) 只生火宠累计等级权重 (\d+) ×/, '$1 Kindling Pals total weight $2 ×');

  return {
    ...e,
    labelZh: m?.label ?? e.labelZh,
    unitZh: m?.unit ?? e.unitZh,
    noteZh: note,
    formulaZh: formula,
  };
}

export function localizeScoreDeductionEn(
  d: BaseScoreDeduction,
  speciesZhToEn?: Map<string, string>,
  facilityZhToEn?: Map<string, string>
): BaseScoreDeduction {
  const label = d.labelZh
    .replace(/床位不足（缺 (\d+) 张）/, 'Insufficient beds (-$1)')
    .replace(/缺少饲料箱/, 'Missing Feed Box')
    .replace(/缺少温泉设施/, 'Missing Hot Spring')
    .replace(/温泉数量偏少（(\d+)\/(\d+) 座）/, 'Too few Hot Springs ($1/$2)')
    .replace(/耗电设施缺少发电机/, 'Powered structures missing generator')
    .replace(/已建发电机但无发电帕鲁/, 'Generator built, no Electric Pal')
    .replace(/供电能力偏紧/, 'Tight power capacity')
    .replace(/发电缺少夜行值守/, 'No nocturnal Electric coverage')
    .replace(/无搬运帕鲁（必掉矿）/, 'Zero Transport Pals (drops pile up)')
    .replace(/搬运能力滞后于产出/, 'Transport lagging behind output')
    .replace(/(\d+) 项工种无人负责/, '$1 work type(s) uncovered')
    .replace(/(\d+) 项工种等级低于设施要求/, '$1 work type(s) below facility min Lv')
    .replace(/(\d+) 项工种入夜停工风险/, '$1 work type(s) halt at night')
    .replace(/(\d+) 只在岗帕鲁带负面词条/, '$1 worker(s) with negative passives');

  const translateSpeciesList = (raw: string): string => {
    const hadEtc = raw.endsWith('等');
    const stripped = hadEtc ? raw.slice(0, -1) : raw;
    if (!speciesZhToEn) return hadEtc ? `${stripped} etc.` : stripped;
    const translated = stripped
      .split(/[、,，\s]+/)
      .map((tok) => {
        const clean = tok.trim();
        if (!clean) return '';
        return speciesZhToEn.get(clean) ?? clean;
      })
      .filter(Boolean)
      .join(', ');
    return hadEtc ? `${translated} etc.` : translated;
  };

  let reason = d.reasonZh
    .replace(/实建 (\d+) 张床 < 在岗 (\d+) 只帕鲁/, '$1 beds built < $2 active workers')
    .replace(/在岗 (\d+) 只帕鲁无饲料箱取食/, '$1 active Pals have no Feed Box')
    .replace(
      /(\d+) 只在岗在当前档位下建议 ≥(\d+) 座温泉(?:（当前折算 ([\d.]+) 座）)?/,
      (_, w, rec, eq) => `${w} workers recommend ≥${rec} Hot Springs at this mode${eq ? ` (equiv ${eq})` : ''}`
    )
    .replace(/检测到 (\d+) 座耗电建筑（(.+)），发电覆盖为 0%/, (_, n, list) => `${n} powered structure(s) (${translateInlineFacilities(list, facilityZhToEn)}), 0% power coverage`)
    .replace(/供电覆盖 (\d+)% · 夜行发电覆盖 (\d+)%/, 'Power coverage $1% · Night Electric $2%')
    .replace(/搬运总权 (\d+) < 建议值 (\d+)（产出总权 (\d+)）/, 'Transport score $1 < target $2 (harvest score $3)')
    .replace(/空缺工种：(.+)（每项 -8 分，上限 -24）/, (_, ws) => `Uncovered: ${translateWorkListZh(ws)} (-8 ea, cap -24)`)
    .replace(/当前Lv\.(\d+)\/需Lv\.(\d+)/g, 'Lv.$1/req Lv.$2')
    .replace(/夜班覆盖 <50%：(.+)（当前检查口径：(.+)）/, (_, ws, mode) => `Night <50%: ${translateWorkListZh(ws)} (${mode.includes('严格') ? 'Strict 24h' : 'Critical night'})`)
    .replace(/涉及：(.+)（每只 -2 分，上限 -8）/, (_, list) => `Pals: ${translateSpeciesList(list)} (-2 ea, cap -8)`);

  reason = translateInlineFacilities(translateWorkListZh(reason), facilityZhToEn).replace(/等(?=[\s,.)）])/g, '');

  return { ...d, labelZh: label, reasonZh: reason };
}

export function localizeSustainabilityEn(
  s: BaseSustainabilityCheck,
  facilityZhToEn?: Map<string, string>
): BaseSustainabilityCheck {
  const verdict = s.verdictZh
    .replace(/存在硬伤 · 挂机易出问题/, 'Critical Gaps · Idle Risk')
    .replace(/可运行 · 建议微调黄灯项/, 'Running · Review Yellow Checks')
    .replace(/食宿电搬全闭环 · 安心 24h 挂机/, 'Self-Sustaining · Safe 24h Idle');
  const summary = s.summaryZh
    .replace(/下方标红项属于硬性缺口（缺床\/缺饲料箱\/缺供电帕鲁等），长时间离线挂机容易停产或生病。/, 'Red items are hard gaps (beds, Feed Box, power Pal). Extended idling risks stalls or illness.')
    .replace(/核心设施可正常运转，但部分环节偏紧或需跨据点补粮，点开下方依据即可逐项核对。/, 'Core facilities operate cleanly, with minor capacity or external food notes below.')
    .replace(/口粮、床位温泉、供电与搬运全部对照实档验证达标。/, 'Food, beds/springs, power, and transport all verify healthy against your save.');

  const pillarLabelMap: Record<string, string> = {
    food: 'Food Loop',
    san: 'SAN & Comfort',
    power: 'Power & Night Shift',
    logistics: 'Transport & Drops',
  };

  return {
    ...s,
    verdictZh: verdict,
    summaryZh: summary,
    pillars: s.pillars.map((p) => ({
      ...p,
      labelZh: pillarLabelMap[p.key] ?? p.labelZh,
      headlineZh: p.headlineZh
        .replace(/口粮自给充足/, 'Food self-sufficient')
        .replace(/缺少饲料箱（必饿病）/, 'No Feed Box (starvation risk)')
        .replace(/无在岗消耗/, 'No active workers')
        .replace(/专精副产基地 · 需外调口粮/, 'Outpost · supply food externally')
        .replace(/依赖手动补粮/, 'Needs manual food restock')
        .replace(/副产口粮不足自给 · 需补沙拉/, 'Food deficit · top up salads')
        .replace(/口粮自产偏紧/, 'Tight local food output')
        .replace(/食材充足（建议补厨房做沙拉）/, 'Ingredients OK (cook salads)')
        .replace(/食宿与回 SAN 稳健/, 'Beds & SAN healthy')
        .replace(/床位不足（缺 (\d+) 张）/, 'Missing $1 bed(s)')
        .replace(/「残酷」超频下温泉严重不足/, 'Brutal mode lacks Hot Springs')
        .replace(/温泉偏少（建议 (\d+) 座）/, 'Low Hot Springs (rec $1)')
        .replace(/「残酷」档需常备药品与熟食/, 'Brutal mode needs meds & meals')
        .replace(/无需供电（无耗电设施）/, 'No power needed')
        .replace(/缺少发电机（耗电建筑停摆）/, 'Missing generator (stalled)')
        .replace(/有发电机但无发电帕鲁/, 'Generator lacks Electric Pal')
        .replace(/电力偏紧（覆盖 (\d+)%）/, 'Tight power ($1% coverage)')
        .replace(/入夜依赖蓄电池缓冲/, 'Night relies on batteries')
        .replace(/入夜易断电/, 'Blackout risk at night')
        .replace(/24h 稳定供电/, '24h steady power')
        .replace(/搬运与产出匹配/, 'Transport keeps up')
        .replace(/搬运显著富余（可调配人手）/, 'Transport surplus (free slots)')
        .replace(/无人搬运（必满地掉矿）/, 'No Transport Pals')
        .replace(/搬运速度偏慢/, 'Transport lags output'),
      metricText: (p.metricText ?? '')
        .replace(/产 (\d+) \/ 耗 (\d+) 份\/时/, 'Out $1 / Use $2 /hr')
        .replace(/床位 (\d+)\/(\d+) · 温泉 (\d+)/, 'Beds $1/$2 · Springs $3')
        .replace(/0 座耗电设施/, '0 powered structures')
        .replace(/覆盖 (\d+)% · (\d+) 座耗电/, '$1% covered · $2 powered')
        .replace(/搬运权 (\d+) \/ 需 (\d+)/, 'Transport $1 / req $2'),
      detailZh: translateInlineFacilities(
        p.detailZh
          .replace(/农田\+牧场食材约 (\d+) 份\/时，覆盖在岗 (\d+) 只消耗（(\d+) 份\/时）。/, 'Farms/Ranch produce ~$1/hr, covering $2 workers ($3/hr).')
          .replace(/在岗帕鲁没有饲料箱取食，挂机短时间内就会触发饥饿与生病。/, 'Workers have no Feed Box and will starve quickly while idling.')
          .replace(/当前据点无驻扎打工帕鲁。/, 'No working Pals assigned here.')
          .replace(/该据点无自产农田（全员 (\d+) 只耗粮约 (\d+) 份\/时），定期从主基地搬沙拉入饲料箱即可。/, 'No local crops ($1 Pals consume ~$2/hr)—restock salads periodically.')
          .replace(/仅计入真实可食用产出 (\d+) 份\/时，低于全员消耗 (\d+) 份\/时(且缺少厨房加工熟食)?。/, (_, a, b, noK) => `Edible output ${a}/hr is below ${b}/hr demand${noK ? ' with no kitchen' : ''}.`)
          .replace(/生食材自产 (\d+) 份\/时已超消耗，补座料理锅\/厨房做沙拉可同步提升工速与回 SAN。/, 'Raw food ($1/hr) exceeds demand—add a kitchen to cook Salads for speed & SAN.')
          .replace(/床位 (\d+)\/(\d+)[、,，]\s*温泉 (\d+) 座( \+ 全据点降SAN -(\d+)%)?[、,，]满足当前强度挂机恢复。/, (_, b, w, sp, _x, pct) => `${b}/${w} beds, ${sp} springs${pct ? ` + base SAN -${pct}%` : ''}—sufficient for idling.`)
          .replace(/帕鲁无床睡觉会持续掉 SAN，很快引发抑郁、骨折或偷懒。/, 'Pals without beds drain SAN fast and develop injuries or slacking.')
          .replace(/残酷档 SAN 消耗翻倍，(\d+) 只在岗建议至少 (\d+) 座高阶温泉（当前(?:折算 )?([\d.]+) 座）。/, 'Brutal mode doubles SAN drain; $1 Pals recommend ≥$2 springs (equiv $3).')
          .replace(/当前 (\d+) 座温泉(?:（折算 ([\d.]+)）)?，(卖力档下\s*)?高强度挂机容易出现 SAN 偏低（建 α波\/诊疗所或放菇波可降低需求）。/, (_, cnt, eq, hard) => `${cnt} spring(s)${eq ? ` (equiv ${eq})` : ''} may struggle under ${hard ? 'Hard ' : ''}load—add Alpha Wave, Clinic, or Shroomer Noct.`)
          .replace(/温泉与减 SAN 配置达标，但残酷超频仍会加速伤病，建议常备诊疗所\/药品柜并喂高级料理。/, 'Springs meet targets, but Brutal mode still causes illness—stock meds and high-tier food.')
          .replace(/该据点未放置耗电建筑，无断电停产风险。/, 'No powered buildings placed; zero blackout risk.')
          .replace(/实建 (\d+) 座耗电设施（(.+)），但未检测到发电机。/, '$1 powered buildings ($2), no generator found.')
          .replace(/已建发电机 (\d+) 座( \+ 蓄电池 (\d+) 座)?，但在岗发电帕鲁为 0，(\d+) 座耗电建筑无法补电。/, (_, g, _x, b, d) => `${g} generator(s)${b ? ` + ${b} battery` : ''}, but 0 Electric Pals—${d} buildings stalled.`)
          .replace(/有效发电工力 (\d+) \/ 估算需求 (\d+)，建议补高阶发电帕鲁或大型发电机。/, 'Gen power $1 / req $2—add higher-level Electric Pals or Large Generators.')
          .replace(/白昼供电充足，但发电夜班覆盖仅 (\d+)%(（当前有 (\d+) 座蓄电池缓冲）)?。/, (_, pct, _x, b) => `Day power OK, night Electric coverage only ${pct}%${b ? ` (${b} batteries buffer)` : ''}.`)
          .replace(/(\d+) 座发电机( \+ (\d+) 座蓄电池)? \+ 夜行发电覆盖 (\d+)%，驱动全部 (\d+) 座耗电建筑。/, (_, g, _x, b, pct, d) => `${g} gen(s)${b ? ` + ${b} battery` : ''} + ${pct}% night coverage powering all ${d} buildings.`)
          .replace(/搬运权 (\d+) 远高于需求 (\d+)（约 (\d+)×），可匀出多余工位补其他缺口。/, 'Transport score $1 far exceeds target $2 (~$3×) — reassign surplus Pals to gaps.')
          .replace(/在岗 (\d+) 只搬运帕鲁（权重 (\d+) ≥ 需求 (\d+)），掉落物可及时入箱。/, '$1 Transport Pals (score $2 ≥ target $3) keep drops cleared.')
          .replace(/矿场\/农田\/牧场持续产出（权重 (\d+)），但搬运帕鲁为 0，挂机易堆积卡顿。/, 'Active output (score $1) with 0 Transport Pals will pile up on the ground.')
          .replace(/产出总权 (\d+) 需搬运权 ≥(\d+)（当前 (\d+)），建议增配高阶搬运工。/, 'Output score $1 needs Transport ≥$2 (currently $3).'),
        facilityZhToEn
      ),
      evidenceTags: (p.evidenceTags ?? []).map((t) =>
        translateInlineFacilities(
          t
            .replace(/厨房\/料理锅 ×/, 'Kitchen ×')
            .replace(/饲料箱 ×/, 'Feed Box ×')
            .replace(/总食量点 /, 'Hunger pts ')
            .replace(/(?:可可)?棉花糖光环 -(\d+)% 饱腹消耗/, 'Woolipop -$1% hunger')
            .replace(/词条折算食量 /, 'Passive-adj pts ')
            .replace(/农田 ×(\d+)（~(\d+)\/时）/, 'Farms ×$1 (~$2/hr)')
            .replace(/食材放牧 (\d+) 只（~(\d+)\/时）/, 'Food Ranch ×$1 (~$2/hr)')
            .replace(/素材放牧 (\d+) 只（不产口粮）/, 'Mat Ranch ×$1 (no food)')
            .replace(/帕鲁床 /, 'Beds ')
            .replace(/温泉 ×(\d+)（建议 ≥(\d+)）/, 'Springs ×$1 (rec ≥$2)')
            .replace(/古代文明温泉 ×/, 'Ancient Spring ×')
            .replace(/和风温泉 ×/, 'JP Spring ×')
            .replace(/菇波光环（降SAN -(\d+)%( · 覆盖α波)?）/, 'Shroomer Noct (-$1% SAN)')
            .replace(/α波发生器（降SAN -(\d+)%）/, 'Alpha Wave (-$1% SAN)')
            .replace(/进阶监控台（降SAN -(\d+)%）/, 'Monitor Stand (-$1% SAN)')
            .replace(/诊疗所卫生（制药Lv\.(\d+) · 降SAN -(\d+)%）/, 'Clinic (Med Lv.$1 · -$2% SAN)')
            .replace(/诊疗所卫生（降SAN -(\d+)%）/, 'Clinic (-$1% SAN)')
            .replace(/诊疗所已建（缺制药宠驻守）/, 'Clinic built (assign Med Pal)')
            .replace(/高掉SAN词条\(恶魔之手等\) (\d+) 只/, 'High-SAN-drain Pals ×$1')
            .replace(/负面词条帕鲁 (\d+) 只/, 'Negative-passive Pals ×$1')
            .replace(/发电机 ×/, 'Generators ×')
            .replace(/蓄电池 ×/, 'Batteries ×')
            .replace(/研究所省电 -(\d+)%/, 'Lab Power -$1%')
            .replace(/发电帕鲁 (\d+) 只（夜行 (\d+)）/, 'Electric Pals $1 (nocturnal $2)')
            .replace(/等共 (\d+) 座耗电/, ' ($1 powered total)')
            .replace(/搬运帕鲁 (\d+) 只（最高 Lv\.(\d+)）/, 'Transport Pals $1 (max Lv.$2)')
            .replace(/搬运权 (\d+) \/ 目标 ≥(\d+)/, 'Transport $1 / goal ≥$2')
            .replace(/产出总权 /, 'Output score '),
          facilityZhToEn
        )
      ),
    })),
  };
}

function localizeBaseAlertEn(
  a: BaseAuditResult['alerts'][number],
  facilityZhToEn?: Map<string, string>
): BaseAuditResult['alerts'][number] {
  const title = a.title
    .replace(/床位不足/, 'Insufficient Pal Beds')
    .replace(/缺少饲料箱/, 'Missing Feed Box')
    .replace(/缺少温泉设施/, 'Missing Hot Spring')
    .replace(/搬运严重失衡（满地掉矿风险）/, 'Severe Transport Imbalance (Drop Pile-up Risk)')
    .replace(/(\d+) 项工种红灯空缺/, '$1 Uncovered Work Type(s)')
    .replace(/(\d+) 项工种入夜停工风险/, '$1 Work Type(s) Halt at Night')
    .replace(/(\d+) 只在岗帕鲁带有负面词条/, '$1 Worker(s) with Negative Passives');

  const detail = translateInlineFacilities(
    translateWorkListZh(
      a.detail
        .replace(/当前在岗 (\d+) 只，但仅有 (\d+) 张床，易触发 SAN 下跌。/, '$1 active workers but only $2 bed(s) — SAN will drop quickly.')
        .replace(/该据点有 (\d+) 只在岗帕鲁，但未检测到饲料箱，易触发饥饿与生病。/, '$1 active worker(s) with no Feed Box detected — starvation and illness risk.')
        .replace(/当前在岗 (\d+) 只帕鲁但无温泉，高强度作业下 SAN 值难以恢复。/, '$1 active workers with 0 Hot Springs — SAN recovery will stall under load.')
        .replace(/采矿\/伐木\/农田总产出权重 ([\d.]+)（(\d+) 设施槽位），但搬运权重仅 ([\d.]+)（最高 Lv\.(\d+)，(\d+) 只），易造成地面掉落物堆积卡顿。/, 'Harvest output weight $1 ($2 slots) outpaces Transport weight $3 (max Lv.$4, $5 Pals) — drops will pile up.')
        .replace(/设施需求无人覆盖：(.+)。/, 'Uncovered facility work: $1.')
        .replace(/夜班覆盖低于 50%：(.+)。/, 'Night shift coverage below 50%: $1.')
        .replace(/建议替换为纯净词条打工帕鲁以减少生病与掉 SAN。/, 'Consider swapping for clean work-passive Pals to avoid illness and SAN drops.')
    ),
    facilityZhToEn
  );

  return { ...a, title, detail };
}

function localizeSaveHealthTextEn(raw: string): string {
  return raw
    .replace(/动态物品实例偏高（读档膨胀提示）/, 'High Dynamic Item Count (Save Bloat Notice)')
    .replace(
      /检测到 (\d+) 条动态物品实例（含背包\/储物箱装备、蛋及未拾取掉落物），长期堆积可能拖慢读档速度。/,
      'Detected $1 dynamic item instances (bag/chest gear, eggs, and uncollected drops); long-term buildup may slow save loading.'
    )
    .replace(/存在较多未挂载容器的幽灵帕鲁实体/, 'Elevated Unattached Orphan Pal Entities')
    .replace(
      /发现 (\d+) 条未出现在任何帕鲁箱\/队伍\/据点容器中的实体记录。/,
      'Found $1 character record(s) not attached to any Palbox, party, or base container.'
    )
    .replace(/检测到 Mod 存档标记/, 'Modded Save Flag Detected')
    .replace(
      /该存档含 bSavedUsingMod=true 标记，未知自定义字段已由游标扫描器安全跳过。/,
      'Save has bSavedUsingMod=true; unknown custom fields were safely skipped by the parser.'
    )
    .replace(/存档健康良好/, 'Save Health OK')
    .replace(
      /动态物品实例 (\d+) 条，未挂载幽灵实体 (\d+) 条，结构校验正常。/,
      '$1 dynamic item instance(s), $2 orphan Pal record(s); structural checks passed.'
    )
    .replace(
      /地面散落未拾取物 (\d+) 件，暂无失效幽灵帕鲁实体膨胀风险。/,
      '$1 uncollected floor drop(s); no orphan Pal bloat detected.'
    )
    .replace(/地面掉落物过多（(\d+) 个，阈值 (\d+)），建议及时清理或增配搬运帕鲁以防服务器卡顿。/, 'Excessive floor drops ($1 items; threshold $2) — clear items or add Transport Pals to prevent lag.')
    .replace(/检测到 (\d+) 只孤立无归属帕鲁数据，建议适时清理或检查存档完整性。/, 'Detected $1 orphan Pal record(s) — review save integrity.')
    .replace(/据点与世界实体总数较高（(\d+)），注意控制空置建筑规模。/, 'High total world object count ($1) — consider pruning unused structures.')
    .replace(/地面掉落物偏多（(\d+) 个），建议加派搬运工。/, 'Elevated floor drops ($1 items) — consider adding Transport Pals.');
}

export function localizeSaveHealthAlertEn(alert: { title: string; detail: string }): { title: string; detail: string } {
  return {
    title: localizeSaveHealthTextEn(alert.title),
    detail: localizeSaveHealthTextEn(alert.detail),
  };
}

export function localizeBaseAuditEn(
  r: BaseAuditResult,
  speciesZhToEn?: Map<string, string>,
  facilityZhToEn?: Map<string, string>
): BaseAuditResult {
  return {
    ...r,
    alerts: r.alerts.map((a) => localizeBaseAlertEn(a, facilityZhToEn)),
    scoreBreakdown: r.scoreBreakdown?.map((d) => localizeScoreDeductionEn(d, speciesZhToEn, facilityZhToEn)),
    activeBuffs: r.activeBuffs?.map(localizeBuffFacilityEn),
    buffFacilityChecklist: r.buffFacilityChecklist?.map(localizeBuffFacilityEn),
    baseAuraChecklist: r.baseAuraChecklist?.map(localizeAuraEn),
    productionEstimates: r.productionEstimates?.map(localizeProdEstimateEn),
    sustainability: r.sustainability ? localizeSustainabilityEn(r.sustainability, facilityZhToEn) : r.sustainability,
    workBreakdown: r.workBreakdown.map((w) => ({
      ...w,
      demandFacilityNames: w.demandFacilityNames?.map((n) => translateInlineFacilities(n, facilityZhToEn)),
      topIdleCandidates: w.topIdleCandidates.map((c) => ({
        ...c,
        reason: c.reason
          .replace(/工速\+/g, 'Work +')
          .replace(/夜行不断工/g, 'Nocturnal 24h')
          .replace(/非夜行·需补不眠\/吸血鬼/g, 'Daytime · add Nocturnal/Vampiric'),
      })),
    })),
  };
}

export function localizeBreedingNoteEn(
  raw: string,
  speciesZhToEn?: Map<string, string>
): string {
  const trSpecies = (name: string) => speciesZhToEn?.get(name.trim()) ?? name;
  return raw
    .replace(/未在静态图鉴中找到该目标帕鲁。/, 'Target Pal species not found in static database.')
    .replace(
      /仓库暂缺全部必带词条（「([^」]+)」），以下仅按目标物种规划合成路径。/,
      (_, list) => `Box lacks all required passives (${list.replace(/、/g, ', ')}) — planning species synthesis only. `
    )
    .replace(
      /仓库暂缺「([^」]+)」词条，以下按当前最高可凑齐词条规划。/,
      (_, list) => `Box currently lacks ${list.replace(/、/g, ', ')} — planning best achievable passive overlap. `
    )
    .replace(
      /仓库暂未发现携带主动技「([^」]+)」的亲代（原生习得：([^）]+)），关闭「仅用已有库存」可规划野外补抓跨代遗传。/,
      (_, sk, carriers) =>
        `No box parent carries active skill ${sk} (native learners: ${carriers
          .split(/\s*\/\s*/)
          .map((s: string) => trSpecies(s))
          .join(' / ')}). Turn off Inventory Only to plan a wild catch. `
    )
    .replace(
      /仓库暂未发现携带主动技「([^」]+)」的亲代，关闭「仅用已有库存」可规划野外补抓跨代遗传。/,
      (_, sk) => `No box parent carries active skill ${sk}. Turn off Inventory Only to plan a wild catch. `
    )
    .replace(
      /当前代数内暂未同时把主动技「([^」]+)」遗传到位（可放宽代数上限）。/,
      (_, sk) => `Could not pass active skill ${sk} within the current depth limit (try increasing Max Depth). `
    )
    .replace(/ · 含主动技「([^」]+)」遗传/, ' · inherits active skill $1')
    .replace(/已在 1~(\d+) 代内找到 (\d+) 条真实配种方案（最优 (\d+) 代 · 预估 (\d+) 蛋糕/, 'Found $2 breeding route(s) within 1–$1 gen (best $3 gen · ~$4 cakes')
    .replace(/，最高命中 (\d+)\/(\d+) 个必带词条/, ', up to $1/$2 passives')
    .replace(/（需补抓 (\d+) 种野生亲代）/, ' (catch $1 wild parent)')
    .replace(/（已自动跳过 (\d+) 只 Mod 物种）/, ' (skipped $1 Mod Pal(s))')
    .replace(/，扩展 \d+ 节点/g, '')
    .replace(
      /「([^」]+)」仅支持同种自交或固定配方，当前库存缺少对应亲代组合/,
      (_, sp) => `${trSpecies(sp)} only breeds via same-species or fixed recipes; missing required pair in box`
    )
    .replace(
      /仅使用当前仓库库存时，在 (\d+) 代内未找到可合成「([^」]+)」的合法配种链（可尝试放宽代数上限或关闭「仅用已有库存」）/,
      (_, g, sp) => `No inventory-only route to ${trSpecies(sp)} within ${g} gen (try higher depth or turn off Inventory Only)`
    )
    .replace(
      /在 (\d+) 代与预算内暂未找到合成「([^」]+)」的可行路线/,
      (_, g, sp) => `No route found to ${trSpecies(sp)} within ${g} gen and search budget`
    )
    .replace(/）。$/, ').')
    .replace(/。$/, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

const EL_ZH_TO_EN: Record<string, string> = {
  无: 'Neutral',
  火: 'Fire',
  水: 'Water',
  雷: 'Electric',
  草: 'Grass',
  冰: 'Ice',
  龙: 'Dragon',
  地: 'Ground',
  暗: 'Dark',
};

function translateElementsZh(raw: string): string {
  return raw.replace(/无|火|水|雷|草|冰|龙|地|暗/g, (m) => EL_ZH_TO_EN[m] ?? m);
}

const TRAP_SKILL_ZH_TO_EN: Record<string, string> = {
  超自爆: 'Megaton Implode',
  自爆: 'Implode',
  '蜂！蜂！蜂！': 'Bee Quiet',
  帕鲁光束: 'Pal Blast',
  太阳光束: 'Solar Blast',
  暗黑雷射: 'Dark Laser',
  高压水炮: 'Hydro Laser',
  闪电伏特: 'Lightning Bolt',
  地狱火: 'Ignis Rage',
};

function translateSkillListZh(
  raw: string,
  activeSkillZhToEn?: Map<string, string>
): string {
  return raw
    .split(/[、,，]/)
    .map((s) => {
      const k = s.trim();
      return activeSkillZhToEn?.get(k) ?? TRAP_SKILL_ZH_TO_EN[k] ?? k;
    })
    .filter(Boolean)
    .join(', ');
}

export function localizeCheckTagEn(
  tag: string,
  activeSkillZhToEn?: Map<string, string>
): string {
  return tag
    .replace(/替补位顶替/, 'Alt substitute')
    .replace(/无属性弱点 · 泛用直伤/, 'No elemental weakness · Raw DPS')
    .replace(/本体\+配招双克制/, 'Body + Move Dual Counter')
    .replace(/一二阶双克制/, 'Dual-phase counter')
    .replace(/一阶克制/, 'P1 counter')
    .replace(/二阶属性克制/, 'P2 counter')
    .replace(/属性克制/, 'Counter element')
    .replace(/技能果实克制/, 'Fruit counter')
    .replace(/版本团战强宠/, 'Meta raid pick')
    .replace(/版本核心\+多段神技/, 'Meta core + Multi-hit')
    .replace(/版本军团强宠/, 'Meta army carry')
    .replace(/携巨型多段神技/, 'Giant multi-hit skill')
    .replace(/T0 技能果实/, 'T0 Skill Fruit')
    .replace(/建议刷启示录\/沙尘暴\/缠根牢狱\/光击阵多段果实/, 'Add Apocalypse / Sand Twister / Circle Vine / Holy Blast')
    .replace(/带抗伤\/续航防暴毙/, 'Tank / Sustain passive')
    .replace(/带续航防暴毙/, 'Lifesteal sustain')
    .replace(/(\d+)★ 满配/, '$1★ maxed')
    .replace(/(\d+)星浓缩/, '$1★ condensed')
    .replace(/(\d+)★ 满级伙伴光环/, '$1★ max Partner Aura')
    .replace(/(\d+)★ 满级光环/, '$1★ max aura')
    .replace(/(\d+) 条战斗词条/, '$1 combat passives')
    .replace(/(\d+) 条战斗虹词/, '$1 rainbow combat')
    .replace(/(\d+) 战词/, '$1 combat')
    .replace(/(\d+) 虹战/, '$1 rainbow')
    .replace(/高个体 IV (\d+)/, 'High IV $1')
    .replace(/觉醒\+(\d+)/, 'Awaken +$1')
    .replace(/突变·(.+)/, (_, m) => (/[\u3400-\u9fff\uf900-\ufaff]/.test(m) ? 'Mutated' : `Mutated · ${m}`))
    .replace(/^已突变$/, 'Mutated')
    .replace(/(\d+) 条玩家增益词条/, '$1 player-buff passives')
    .replace(/(\d+) 条保命\/防词条/, '$1 survival passives')
    .replace(/仓库未持有该体系槽位帕鲁/, 'Missing slot Pal in box')
    .replace(/差满级（Lv\.(\d+)\/(\d+)）/, 'Near cap (Lv.$1/$2)')
    .replace(/等级差距大（Lv\.(\d+)\/(\d+)）/, 'Low level (Lv.$1/$2)')
    .replace(/等级偏低（Lv\.(\d+)\/(\d+)）/, 'Low level (Lv.$1/$2)')
    .replace(/等级偏低（Lv\.(\d+)，放出来转属易被秒）/, 'Low Lv.$1 (fragile when summoned)')
    .replace(/等级偏低（Lv\.(\d+)）/, 'Low Lv.$1')
    .replace(/浓缩不足（(\d+)\/(\d+)★，光环倍率未拉满）/, 'Needs $1/$2★ (aura incomplete)')
    .replace(/浓缩不足（(\d+)\/(\d+)[★星]）/, 'Condense $1/$2★')
    .replace(/浓缩未满（(\d+)\/(\d+)★，直接影响增伤倍率）/, 'Condense $1/$2★ (cuts buff)')
    .replace(/战斗词条不足（(\d+)\/(\d+) 条）/, 'Combat passives $1/$2')
    .replace(/战斗词条偏少（仅 1 条）/, 'Few combat passives (1)')
    .replace(/缺少战斗词条（注意区分打工\/移速词条）/, 'No combat passives (non-work/speed)')
    .replace(/战词不足（(\d+)\/(\d+)）/, 'Combat $1/$2')
    .replace(/缺高阶战斗虹词（(\d+)\/(\d+)）/, 'Rainbow combat $1/$2')
    .replace(/个体偏低（均值 (\d+)，建议 ≥(\d+)）/, 'Low IV (avg $1, rec ≥$2)')
    .replace(/个体偏低（均值 (\d+)）/, 'Low IV (avg $1)')
    .replace(/个体过低（均值 (\d+)，需吃果实拉高）/, 'Very low IV (avg $1—use fruits)')
    .replace(/未觉醒（世界树「霸」首领建议完成觉醒）/, 'Unawakened (recommended for World Tree Supreme)')
    .replace(/未觉醒（高难\/【霸】核心主C需完成觉醒）/, 'Unawakened (required for Hard/Supreme)')
    .replace(/玩家增益词条不足（(\d+)\/(\d+)，推荐突袭\/铁壁\/装填\/特殊体质）/, 'Player buffs $1/$2 (Vanguard/Stronghold/Reload/Mutant)')
    .replace(/缺少突袭\/铁壁\/装填\/特殊体质等玩家光环词条/, 'Missing player aura passives')
    .replace(/保命词条偏少（(\d+)\/(\d+)，建议守护圣盾\/金刚\/特殊体质）/, 'Survival passives $1/$2 (Aegis/Diamond/Mutant)')
    .replace(/打工配装（含 (\d+) 条工速词条，需换战斗词条）/, 'Worker build ($1 work passives—swap to combat)')
    .replace(/打工配装（含 (\d+) 条工速词条，非战斗主力）/, 'Worker build ($1 work passives—not a fighter)')
    .replace(/含陷阱技（(.+?)，建议换果实）/, (_, skills) => `Trap skill (${translateSkillListZh(skills, activeSkillZhToEn)} — swap fruit)`)
    .replace(/含陷阱技（(.+)）/, (_, skills) => `Trap skill (${translateSkillListZh(skills, activeSkillZhToEn)})`)
    .replace(/非克制属性（推荐 (.+)）/, (_, els) => `Off-element (rec ${translateElementsZh(els)})`)
    .replace(/缺(?:少)?克制输出（推荐 (.+?) 或吃\s*(?:T0\s+|克制)果实）/, (_, els) => `No counter (rec ${translateElementsZh(els)} or counter fruit)`);
}

export function localizePhaseMatchEn(raw: string): string {
  const map: Record<string, string> = {
    泛用输出: 'General DPS',
    一二阶双克: 'Dual-phase counter',
    一阶克制: 'P1 counter',
    属性克制: 'Counter element',
    二阶克制: 'P2 counter',
    果实克制: 'Fruit counter',
    '炮台/高面板': 'Turret / Stat stick',
    T0果实泛用: 'T0 fruit flex',
    '核心军团+多段神技': 'Meta core + Multi-hit',
    核心军团物种: 'Meta army species',
    巨型多段果实: 'Giant multi-hit fruit',
    泛用直伤: 'General raw DPS',
  };
  return map[raw] ?? raw;
}

export function localizeEndgameVerdictEn(
  report: EndgameBossAuditReport,
  bestCompLabelEn?: string,
  tierLabelEn?: string,
  bossShortEn?: string
): { label: string; detail: string } {
  const lvl = report.verdictLevel;
  const tier = report.tier;
  const isExtreme = tier.key === 'supreme' || (tier.key === 'hard' && tier.bossLevel >= 100);
  if (report.mode === 'party') {
    const best = report.comps[report.bestCompIndex];
    const cLabel = bestCompLabelEn ?? best?.comp.labelZh ?? '';
    if (lvl === 'ready') {
      return {
        label: isExtreme ? 'Squad Ready · Confirm Souls & Gear' : 'Squad Ready · Clear to Engage',
        detail: `Best fit "${cLabel}" meets 5/5 slots (avg ${best?.compScore ?? 0}%). Verify souls, armor, and food below before entering.`,
      };
    }
    if (lvl === 'close') {
      return {
        label: 'Nearly Ready · Fill Remaining Gaps',
        detail: `Best fit "${cLabel}" has ${best?.readySlotCount ?? 0}/5 ready (${best?.ownedSlotCount ?? 0}/5 owned). Finish flagged stars/passives below.`,
      };
    }
    if (lvl === 'early') {
      return {
        label: isExtreme ? 'Transitional · Far from Hard/Supreme' : 'Early Squad · Needs Levels & Stars',
        detail: isExtreme
          ? `${best?.ownedSlotCount ?? 0}/5 owned, only ${best?.readySlotCount ?? 0}/5 ready. ${tierLabelEn ?? tier.labelZh} (Lv.${tier.bossLevel}) is an apex endgame check—build souls and rainbows first.`
          : `${best?.ownedSlotCount ?? 0}/5 owned, ${best?.readySlotCount ?? 0}/5 ready. Push 4★ condensation and core passives first.`,
      };
    }
    return {
      label: isExtreme ? 'Apex Endgame Check · Big Gap' : 'Missing Core Squad Members',
      detail: `Recommended "${cLabel}" currently has ${best?.ownedSlotCount ?? 0}/5 owned and ${best?.readySlotCount ?? 0}/5 ready. Jump directly to Breeding to fill missing slots.`,
    };
  }

  if (report.mode === 'dual_arena') {
    const minArmy = tier.minRaidReadyCount ?? 12;
    const bestParty = report.party.comps[report.party.bestCompIndex];
    const pReady = bestParty?.readySlotCount ?? 0;
    if (lvl === 'ready') {
      return {
        label: `Dual-Track Ready · Army ${report.army.readyCount}/15 (${report.army.backupReadyCount} backups) + Party ${pReady}/5`,
        detail: 'Both your 15-Pal Arena Palbox army and 5-Pal survival squad meet the bar. Verify max souls, Apocalypse/Sand Twister/Circle Vine fruits, and 30s barrier swaps (2–4P co-op only adds +5–15% HP).',
      };
    }
    if (lvl === 'close') {
      return {
        label: `Dual-Track Closing In · Army ${report.army.readyCount}/15 · Party ${pReady}/5`,
        detail: `Push Arena starters to ${minArmy}/15 (${report.army.partialCount} partial, ${report.army.backupReadyCount} backups) and complete key personal survival slots (Silvegis + Herbil), or run 2–4P co-op to slash per-player DPS.`,
      };
    }
    if (lvl === 'early') {
      return {
        label: `Supreme Dual-Track Early · Army ${report.army.readyCount}/15 · Party ${pReady}/5`,
        detail: `${tierLabelEn ?? tier.labelZh} (Lv.${tier.bossLevel}) cannot be cleared reliably with 5 Pals alone—scale up both your 15-Pal multi-hit arena army and personal survival squad.`,
      };
    }
    return {
      label: `Supreme Dual-Track Gap · Army ${report.army.readyCount}/15 · Party ${pReady}/5`,
      detail: 'Clear Normal/Hard Astralym and Ultra Slabs first, then mass-breed 15–30 tanky arena fighters alongside a Silvegis + Herbil survival kit below.',
    };
  }

  // raid_army
  const minReady = tier.minRaidReadyCount ?? 12;
  if (lvl === 'ready') {
    return {
      label:
        tier.key === 'ultra'
          ? `Army Ready (${report.readyCount}/15 · ${report.backupReadyCount} backups)`
          : `Army Ready (${report.readyCount}/15 ready)`,
      detail:
        tier.key === 'ultra'
          ? `${report.readyCount} starters ready with ${report.backupReadyCount} ready backups in Palbox. Confirm max souls and strip trap skills before summoning.`
          : `${report.readyCount}/15 starters meet the bar. Summon at a dedicated empty raid base.`,
    };
  }
  if (lvl === 'close') {
    return {
      label: `Almost Ready (${report.readyCount}/15 ready · ${report.partialCount} partial)`,
      detail: `Finish stars, levels, and trap-skill swaps on the ${report.partialCount} partial fighters to pass ${minReady}/15.`,
    };
  }
  if (lvl === 'early') {
    return {
      label:
        tier.key === 'ultra'
          ? `Army Below Ultra Bar (${report.readyCount}/15 ready)`
          : `Army In Progress (${report.readyCount}/15 · ${report.partialCount} partial)`,
      detail:
        tier.key === 'ultra'
          ? `Ultra slabs hit ${tier.damageReductionPct}% DR & ${tier.attackMultPct}% ATK. Clear Normal first and mass-breed maxed counter armies.`
          : 'Mass-breed 10–15 counter-element Pals before summoning.',
    };
  }
  return {
    label: `Raid Army Not Built (${report.readyCount}/15 ready)`,
    detail: `Very few Pals match "${bossShortEn ?? report.boss.shortNameZh} · ${tierLabelEn ?? tier.labelZh}". Start breeding the recommended army species below.`,
  };
}

export function getEnglishVersionManifest(appVersion: string, base: VersionManifest): VersionManifest {
  if (base.version === '1.2.3' || base.version === '1.2.2' || base.version === '1.2.1' || base.version === '1.2.0') {
    const is123 = base.version === '1.2.3';
    const is122 = base.version === '1.2.2';
    const is121 = base.version === '1.2.1';
    return {
      ...base,
      title: is123
        ? 'v1.2.3 Breeding Expedition Exclusion, Live Expedition Parsing & 1.1 Pak Kill-vs-Butcher Drop Overhaul'
        : is122
        ? 'v1.2.2 1.1 Meta Breeding Preset Overhaul: 11-Job Nocturnal/Aura Workers, Gold & Endgame Ranch Lines & Live Work-Level Badges'
        : is121
        ? 'v1.2.1 Step-by-Step Breeding Pipeline, Dedicated Water Mount Speeds, 9 Endgame Mount Presets, Anti-Dead-Passive Audit & Map Boss/Bounty Clear Sync'
        : 'v1.2.0 Palbox 5×6 Spatial Locator & Smart Protection, 7 New Atlas Map Layers, Crafting Gap & Active-Skill Breeding',
      highlights: is123
        ? [
            'Exclude Expedition Parents & Live Expedition Parsing: Both the desktop Rust CLI and browser WASM now decode MapObjectConcreteInstanceIdAssignedToExpedition directly from saves to detect Pals deployed on Pal Expeditions; Breeding Calculator enables "Exclude Expedition (N)" by default with a one-click retry-with-expedition recovery CTA and route badges when disabled; Palbox list cards, 5×6 spatial grid (violet compass badge & legend), and grid inspector all flag expedition Pals live.',
            'Strict Wild Kill/Capture vs Butcher Drop Separation from Palworld 1.1 .pak: Extracted all 15 official ExceptMeatCutItemList items (Dog Coin, 9 Awakening Materials, 5 World Tree Relics) from BP_PalGameSetting; Pal Codex and Quick Preview now separate Wild Kill / Capture drops from Meat Cleaver / Disassembly Conveyor yields (explicitly calling out Butcher-Banned items), while Item Codex reverse lookup stops suggesting breeding/butchering for butcher-banned items.',
            'Complete DT_PalDropItem 1,031-Row Rebuild & Mimog 9-Tier Level Table: Replaced Mimog’s 19 mislabeled "[Alpha]" 100%-spam badges with a clean 9-tier wild level scaling table (Lv.1–9 through Lv.80 showing exact Gold, Dog Coin, and XL Training Manual yields); grouped special drops across 101 other species by α Alpha / World Tree Lv.70+ / World Tree Lv.80 Awakening, replaced redundant 100% labels with Guaranteed, and canonicalized FlowerDoll_Fire drop item casing.',
          ]
        : is122
        ? [
            '1.1 Combat, Mount & Ranch Passive Math Overhaul: Restores missing Serenity (-30% CD) on Necromus/Paladius, upgrades Knocklem Ignis to Demon God + Diamond Body + Immortal + Serenity (avoiding +210% ATK dilution & -30% DEF fragility), switches endgame carries from glass-cannon Double-Edged Blade to Immortal by default; replaces rainbow Swift on Neptilius/Jormuntide with free Surgery Table Sleek Stroke for the exact same +170% swim speed while saving cakes; upgrades Galeclaw to stackable Mutant, Braloha/Dynamoff to zero-downside Hermit (-50% SAN), and Mozzarina/Chikipi/Beegarde to book-saving Dual Ranch (+3 Lv) with an explicit Lv.10 cap overflow warning.',
            '18 Nocturnal & Aura Worker Presets Covering All 11 Non-Ranch Jobs: Fills missing Medicine (Lyleen Noct Lv.7, pre-World-Tree cross-breedable) and Gathering (Starryon 900-SPD / Frostallion Noct Lv.7); replaces World-Tree-locked Planting with Prunelia (+35% crop yield) + Lullu (+70% growth) while marking Dandilord post-World-Tree; drops early Lv.2 Vanwyrm Cryst in favor of no-book Icelyn (Cool 5 + free Nocturnal) transitioning into book-maxed XS Smokie Cryst (Base Cooling +1); adds Splatterina, Katress Ignis (+1 Kindling), and Shroomer Noct (-15% SAN), with pre-World-Tree cross-breeding paths noted across all endgame Dark workers and Strategy Guide synced to 11 jobs.',
            '14 Breeding & Ranch Presets + Live Work Suitability Display in Breeding Calculator: Adds 1.1 top gold printer Dumud Gild (0-cake Surgery Philanthropist + Nocturnal), Golden Chikipi (plus mandatory Palbox protection against accidental butcher/sale), Cinnamoth (Base Ranch +1 aura), Woolipop (Luxury Cake), Woolipop Terra (Supplements / -25% hunger), Shroomer (Cavern Mushrooms), and naturally nocturnal Sootseer (Bones); renders real work icons, base suitability levels, and Nocturnal/Daytime tags directly on preset chips, hover tooltips, and the Target Child Pal card (showing base stats for 0-work combat Pals).',
          ]
        : is121
        ? [
            'Step-by-Step Breeding Pipeline & Auto Gender Guidance: Replaces the dead-space G0 column tower with compact per-farm [Parent A] × [Parent B] → [Child] rows, placing every G0 parent location & Locate button in the exact step it pairs, chaining intermediate hatches on the left ("← Step X hatch"), and automatically calling out which gender to keep (Keep ♂ / Keep ♀ / ♂/♀ Pair) with clean mobile vertical stacking.',
            'Dedicated Water Mount Speeds, 9 Endgame Mounts & Sitewide Anti-Dead-Passive Overhaul: Populates real Palworld 1.1 swimSpeed/swimDashSpeed & zero water stamina drain across 14 water/hybrid species (water ladder corrected to Surfent 1440 → Ghangler 1350+ → Jormuntide 1800 → Neptilius 2000; Codex & Quick Preview split water dash vs land sprint); fixes Xenolord (2700 sprint / 300 sta) & Astralym (3000 sprint) data, expands Mount presets from 3 to 9 (adding Xenolord, Eidrolon, Paladius, Fenglope, Jormuntide & anti-trap Galeclaw), and eliminates dead passives across all 41 presets, team backline slots, and Palbox protection (removing stamina on water/high-sta ground mounts, replacing Vampiric with Surgery Table Nocturnal on non-combat base Pals, and replacing self-defense passives with active player survival auras on stowed party buffers).',
            'Atlas Field Boss & Bounty First-Clear Auto-Sync + Community PR #8 Hardening: Removes the stale misleading hint claiming saves do not track Field Boss clears, adds BOUNTY_XX_ normalization so all 33 Bounty Targets auto-track & auto-hide with "Hide collected" (and sync to Overview targets), and ships selectively ported PR #8 fixes for 1.1 drop/copy accuracy, solver/audit edge cases, Global Palbox dedup, and desktop tray/updater stability.',
          ]
        : [
            'Palbox 5×6 Spatial Grid, In-Game Lock Parsing & Smart Protection: Parses real in-game Favorite locks (Fav I/II/III) in both desktop CLI and browser WASM; adds 4-layer smart "Keep / Gems" detection (Built Pals, 0★ clean species-matched builds, clean T0 & sole-save seeds, breeding queue half-breds & breed-only skills — excluding Alpha, raw IV, and mismatched passives); combines "Hide Locked", searchable Species Picker (avatars, owned counts & pinyin), equipped Active Skill filter, and 4★ Condensation Ledger directly inside Palbox.',
            '7 New Atlas Map Layers & One-Stop Reference Suite: Adds all 8 Towers, Merchants (with full stock & prices), Pal Critics (exact Pal-to-Work-Book trades), Dungeons, Classic Ore/Triple-Oil Base sites, Fishing Spots, Feybreak AA Towers, and Custom User Pins with desktop spatial clustering, viewport-safe detail cards, and one-click checklist marking; cleans abandoned test weapons & Coin mislabeling from Item Codex while adding Tech Tree unlock status, Recursive Crafting Gap Calculator vs live save inventory, Pal Egg Hatching table, Expeditions, Pal Souls & Lifmunk Effigy capture table, and live World Rules (WorldOption.sav).',
            'Active-Skill Cross-Breeding, Early/Mid Transition Picks & Faster Navigation: Adds cross-generation Active Skill inheritance and persistent multi-target Breeding Task Queue; launches global Ctrl+K Quick Search, English abbreviation matching (SAN/HP/IV/DPS) in Chinese mode, centered wide-screen layout, Lv.1–55 Catch-&-Use Combat + Pure-Speed Mount guides, clearer BaseOps nocturnal vs surgery-needed standby recommendations, and streamlined Teams/Guide views.',
          ],
      history: [
        ...(is123
          ? [
              {
                version: '1.2.3',
                date: base.releasedAt || '2027-01-02',
                title: 'Breeding Expedition Exclusion, Live Expedition Parsing & 1.1 Pak Kill-vs-Butcher Drop Overhaul',
                summary: 'Decoded MapObjectConcreteInstanceIdAssignedToExpedition in both desktop CLI and browser WASM, added default-ON Exclude Expedition filtering and retry CTA in Breeding Calculator plus live Expedition badges in Palbox list & 5×6 grid; rebuilt Pal & Item Codex drops from Palworld 1.1 .pak (15 official butcher-banned items + all 1,031 DT_PalDropItem rows), separating Wild Kill/Capture from Butcher yields, replacing Mimog’s 19 bogus Alpha badges with a 9-tier wild level table, and grouping special drops across 101 species.',
              },
            ]
          : []),
        ...(is123 || is122
          ? [
              {
                version: '1.2.2',
                date: is122 ? (base.releasedAt || '2027-01-02') : '2027-01-02',
                title: '1.1 Meta Breeding Preset Overhaul: 11-Job Nocturnal/Aura Workers, Gold & Endgame Ranch Lines & Live Work-Level Badges',
                summary: 'Upgraded combat/mount/ranch passives to 1.1 optimal math (Serenity on Necromus/Paladius, Immortal over glass-cannon Double-Edged Blade, free Surgery Sleek Stroke on water mounts, Mutant on Galeclaw, Hermit on Braloha/Dynamoff, Dual Ranch + Lv.10 cap hint); expanded Workers to 18 covering all 11 non-ranch jobs (adding Lyleen Noct, Starryon, Frostallion Noct, Prunelia, Lullu, Splatterina, Katress Ignis, Shroomer Noct, and replacing Lv.2 Vanwyrm Cryst with no-book Icelyn + book-maxed Smokie Cryst); expanded Breeding & Ranch to 14 (Dumud Gild, Golden Chikipi + Palbox lock guard, Cinnamoth, Woolipop, Woolipop Terra, Shroomer, nocturnal Sootseer) and surfaced live work levels & nocturnal tags directly in the Breeding Calculator.',
              },
            ]
          : []),
        ...(is123 || is122 || is121
          ? [
              {
                version: '1.2.1',
                date: is121 ? (base.releasedAt || '2026-12-31') : '2026-12-31',
                title: 'Step-by-Step Breeding Pipeline, Water Mount Speeds, 9 Endgame Mounts, Anti-Dead-Passive Audit & Map Boss/Bounty Clear Sync',
                summary: 'Redesigned Breeding routes into compact per-pen [Parent A] × [Parent B] → [Child] pipelines with automatic hatch gender hints; fixed dedicated swimSpeed/swimDashSpeed & zero water stamina drain across 14 water mounts plus Xenolord (2700/300) & Astralym (3000) speed data; expanded Mount presets to 9 and removed dead passives across all 41 presets & backline team slots; fixed Field Boss popup copy, added automatic first-clear tracking & auto-hide for all 33 Bounty Targets, and integrated PR #8 stability/data fixes.',
              },
            ]
          : []),
        {
          version: '1.2.0',
          date: (is123 || is122 || is121) ? '2026-12-29' : (base.releasedAt || '2026-12-29'),
          title: 'Palbox 5×6 Spatial Locator & Smart Protection, 7 New Atlas Map Layers, Crafting Gap & Active-Skill Breeding',
          summary: 'Added in-game FavoriteIndex lock parsing, 5×6 Palbox spatial grid, 4-layer smart Keep/Gems protection, Hide Locked & searchable Species Picker; 7 new Atlas exploration layers with desktop clustering & custom pins; Ctrl+K global quick search, Tech Tree + recursive crafting gap calculator, Egg/Expedition/Soul/WorldOption reference tables, Active-Skill cross-breeding + task queue, Lv.1–55 catch-&-use combat & mount guides, and sitewide accuracy/layout fixes.',
        },
        {
          version: '1.1.4',
          date: '2026-12-28',
          title: 'Design System Overhaul: Single-Source Tokens, Cleaner Hierarchy & 8-View Visual Polish',
          summary: 'Centralized semantic design tokens and single-curve motion (509 → 0 UI lint violations + prefers-reduced-motion test gate); decluttered the top bar and sidebar, removed the redundant Overview hero banner, fixed the inverted Base Ops alert meter and Atlas checklist wrapping, upgraded Palbox location filters to a segmented control, and flattened nested boxes, noisy tags, and competing card CTAs across all 8 views.',
        },
        {
          version: '1.1.3',
          date: '2026-12-28',
          title: 'Effective Work Levels on Palbox Cards, Work-Aware Auto-Sorting & Unified Schematics Filters',
          summary: 'Added live effective work levels (with 4★/Work Book boosts), Nocturnal, net Work Speed, α Alpha, and semantic location pills to every Palbox card; auto-linked Work filters to Effective Work Lv → Work Speed → Nocturnal sorting with an always-visible summary banner; added Nocturnal / Work Speed+ / No Negatives / α Alpha chips and unified Schematics filters into one-click chip strips.',
        },
        {
          version: '1.1.2',
          date: '2026-12-28',
          title: '290-Species Wild/Fishing Spawner Audit, Global Palbox Exclusion & Codex-Style Palbox Filters',
          summary: 'Decoded 7 skipped 1.1 Blueprint spawners fixing wild levels for 27 species (Suzaku Lv.40–44, Blazamut Lv.34–48, Swee/Sweepa, Cryolinx, Maraith, Wumpo, etc.), merged all 39 Fishing Spot ranges for earlier catches, and documented Incineram’s 1.1 Mt. Obsidian packs + early Lv.10 Tamer at (-8, -492); excluded un-withdrawn Global Palbox Pals across all current-save views with dedicated Global Box access; upgraded Palbox filters to Codex-style one-click icon strips with Rainbow/Gold passive filters.',
        },
        {
          version: '1.1.1',
          date: '2026-12-27',
          title: '290/290 Verified Acquisition Audit, World Tree Boss Pins & 8K 16× Tactical Habitat Map',
          summary: 'Audited all 290 species against live 1.1 .pak files (zero vague Breed/Event labels, exact Radiant Mutated Egg rules, 4 rescued Fishing species, 26 fixed boss levels, plus World Tree pins for Dandilord, Silvance, Zenara, Panthalus & Necromus); rebuilt the Habitat Map with 8K tiles, 1600% zoom, crisp vector contours/pips, Fast Travel landmarks, and live game coordinates.',
        },
        {
          version: '1.1.0',
          date: '2026-12-27',
          title: 'Lv.1–80 Level-Aware Progression Overhaul & Full 1.1 Pak Level Calibration',
          summary: 'Unpacked real 1.1 wild/per-region levels for 290 species, 29 Predator Boss levels, 124 Saddle/Gear unlocks, and 15 Base Buff unlocks; added Overview Lv.X Action Co-Pilot, Codex Catchable-at-Lv/band filters & habitat region levels, Map On-Level filter & Lv badges, auto-targeted Boss Readiness, locked/unlocked Base & Schematic splits, Breeding saddle warnings, and a read-only Lv.1–80 preview slider.',
        },
        {
          version: '1.0.8',
          date: '2026-12-25',
          title: 'Full-Stack Bug Sweep, Engine Accuracy Fixes & Desktop/Mobile UX Polish',
          summary: 'Fixed 3–4 gen gender-flip breeding pruning, same-species count scoring, farm watering/gathering audits, high-tier mining scaling, endgame alt-species & awakening checks, solo Global Palbox isolation, and Rust/WASM GVAS parsing + updater/tray hardening; resolved 11 broken switch labels, stuck HD tile toast, Atlas-to-Base jump targeting, EN CJK leaks, 390px horizontal overflow, and overflowing Codex modals.',
        },
      ],
    };
  }
  if (base.version === '1.1.3') {
    return {
      ...base,
      title: 'Effective Work Levels on Palbox Cards, Work-Aware Auto-Sorting & Unified Schematics Filters',
      highlights: [
        'Effective Work Suitability & Worker Signals on Every Palbox Card: Displays every Pal’s live effective work levels (Base + 4★ +1 + Applied Work Books + Ranch passives, with gold +N boost tags and breakdown tooltips), 24h Nocturnal indicator, net Work Speed passive bonus/penalty badge, missing α Alpha tag, and color-coded location pills (Base green / Party gold / Palbox neutral / Global Box cyan) so you can spot idle top workers at a glance.',
        'Work-Filter Auto-Sorting Matching & Beyond Codex: Selecting any Work chip (e.g. Kindling) automatically switches sorting to "Best <Work> (Effective Lv → Work Speed → Nocturnal)" and restores your prior sort when cleared; added a dedicated Work Speed Bonus sort plus an always-visible filtered count & active sort pill above the grid.',
        'High-Frequency Worker Chips & Unified Schematics Filter Bar: Added one-click Nocturnal, Work Speed+, No Negatives, and α Alpha filters in Palbox; upgraded the Schematics sub-tab from dropdowns to the same one-click chip strips (State/Tier, Slot, Drop Source + Reset); surfaced α Alpha, Work Book, Nocturnal & Work Speed indicators inside Codex owned-Pal lists.',
      ],
      history: [
        {
          version: '1.1.3',
          date: base.releasedAt || '2026-12-28',
          title: 'Effective Work Levels on Palbox Cards, Work-Aware Auto-Sorting & Unified Schematics Filters',
          summary: 'Added live effective work levels (with 4★/Work Book boosts), Nocturnal, net Work Speed, α Alpha, and semantic location pills to every Palbox card; auto-linked Work filters to Effective Work Lv → Work Speed → Nocturnal sorting with an always-visible summary banner; added Nocturnal / Work Speed+ / No Negatives / α Alpha chips and unified Schematics filters into one-click chip strips.',
        },
        {
          version: '1.1.2',
          date: '2026-12-28',
          title: '290-Species Wild/Fishing Spawner Audit, Global Palbox Exclusion & Codex-Style Palbox Filters',
          summary: 'Decoded 7 skipped 1.1 Blueprint spawners fixing wild levels for 27 species (Suzaku Lv.40–44, Blazamut Lv.34–48, Swee/Sweepa, Cryolinx, Maraith, Wumpo, etc.), merged all 39 Fishing Spot ranges for earlier catches, and documented Incineram’s 1.1 Mt. Obsidian packs + early Lv.10 Tamer at (-8, -492); excluded un-withdrawn Global Palbox Pals across all current-save views with dedicated Global Box access; upgraded Palbox filters to Codex-style one-click icon strips with Rainbow/Gold passive filters.',
        },
        {
          version: '1.1.1',
          date: '2026-12-27',
          title: '290/290 Verified Acquisition Audit, World Tree Boss Pins & 8K 16× Tactical Habitat Map',
          summary: 'Audited all 290 species against live 1.1 .pak files (zero vague Breed/Event labels, exact Radiant Mutated Egg rules, 4 rescued Fishing species, 26 fixed boss levels, plus World Tree pins for Dandilord, Silvance, Zenara, Panthalus & Necromus); rebuilt the Habitat Map with 8K tiles, 1600% zoom, crisp vector contours/pips, Fast Travel landmarks, and live game coordinates.',
        },
        {
          version: '1.1.0',
          date: '2026-12-27',
          title: 'Lv.1–80 Level-Aware Progression Overhaul & Full 1.1 Pak Level Calibration',
          summary: 'Unpacked real 1.1 wild/per-region levels for 290 species, 29 Predator Boss levels, 124 Saddle/Gear unlocks, and 15 Base Buff unlocks; added Overview Lv.X Action Co-Pilot, Codex Catchable-at-Lv/band filters & habitat region levels, Map On-Level filter & Lv badges, auto-targeted Boss Readiness, locked/unlocked Base & Schematic splits, Breeding saddle warnings, and a read-only Lv.1–80 preview slider.',
        },
        {
          version: '1.0.8',
          date: '2026-12-25',
          title: 'Full-Stack Bug Sweep, Engine Accuracy Fixes & Desktop/Mobile UX Polish',
          summary: 'Fixed 3–4 gen gender-flip breeding pruning, same-species count scoring, farm watering/gathering audits, high-tier mining scaling, endgame alt-species & awakening checks, solo Global Palbox isolation, and Rust/WASM GVAS parsing + updater/tray hardening; resolved 11 broken switch labels, stuck HD tile toast, Atlas-to-Base jump targeting, EN CJK leaks, 390px horizontal overflow, and overflowing Codex modals.',
        },
        {
          version: '1.0.7',
          date: '2026-12-24',
          title: 'In-App Save Folder Config (Solo / PalServer Live Sync) & Modern Windows Picker',
          summary: 'Added an in-app Local Save Folder & Live Sync dialog (manual path input with instant diagnostics, native Win32 Explorer folder picker with address bar, and one-click Solo/PalServer candidate switching); opens straight into the web setup guide instead of blocking console dialogs when 0 worlds are found; auto-syncs browser tabs on tray folder switches and masks usernames/SteamIDs.',
        },
        {
          version: '1.0.6',
          date: '2026-12-24',
          title: 'Windows System Tray, Embedded Updater & Smoother Re-Launch',
          summary: 'Added a zero-dependency Win32 system tray icon (left-click opens workbench; right-click switches save folder live, opens app folder, or exits cleanly; auto-hides standalone console windows); embedded update-workbench.ps1 inside the executable and fixed misleading missing-script notices; moved port-in-use detection ahead of folder picking and polished duplicate --dir launches.',
        },
        {
          version: '1.0.5',
          date: '2026-12-24',
          title: 'Dedicated Server (PalServer) Auto-Detect, Folder Picker & Forgiving --dir CLI',
          summary: 'Added Steam PalServer auto-discovery via libraryfolders.vdf and adjacent folders (preferring roots with Level.sav, depth 5 scan), topmost Windows folder picker + console drag-in remembered in save-root.txt, forgiving --dir CLI routing (auto-opens browser without serve/--open, full-width dash & Level.sav normalization), and zero-world polling guard.',
        },
        {
          version: '1.0.4',
          date: '2026-12-23',
          title: '1.1 Pak Boss HP Calibration, Dual-Track Supreme Audits & Expanded Team Catalog',
          summary: 'Calibrated Tower & Raid Boss solo HP, defense, attack multipliers and co-op scaling directly from 1.1 .pak tables; upgraded Supreme readiness to Dual-Track Arena (15-Pal Raid Army + 5-Pal Survival Party) and expanded the team library to 10 verified 1.1 compositions plus T0 skill fruit highlights.',
        },
        {
          version: '1.0.3',
          date: '2026-12-22',
          title: 'True Incremental Hot-Update Fix, Restart Protection & Modal Polish',
          summary: 'Fixed the one-click updater accidentally forcing full 27 MB downloads, hardened Windows Job Object detachment during hot restarts, and fixed bottom button clipping in the changelog dialog.',
        },
        {
          version: '1.0.2',
          date: '2026-12-22',
          title: 'Zoe Quest Fix, Astralym Neutral Typing, World Tree Map Jump & Deep-Links',
          summary: 'Fixed Zoe quest steps 2/3, Astralym neutral typing, World Tree base camp pins, crafting/fishing work requirements, unfinished schematic filtering, and hash deep-link persistence.',
        },
        {
          version: '1.0.1',
          date: '2026-12-22',
          title: '1.1 Live Data Calibration, Multiplayer Isolation & Updater Hardening',
          summary: 'Calibrated 1.1 skill stats, Astralym food count, and 9 slab fragment icons; isolated multiplayer save data per player/guild; added session-token, SHA-256 verification and rollback protection to the updater.',
        },
      ],
    };
  }
  if (base.version === '1.1.2') {
    return {
      ...base,
      title: '290-Species Wild/Fishing Spawner Audit, Global Palbox Exclusion & Codex-Style Palbox Filters',
      highlights: [
        'Full 290-Species 1.1 Blueprint & Fishing Audit: Decoded all 7 previously skipped 1.1 Blueprint spawner sheets (38 placements) and fixed wild level ranges for 27 species—including #122 Suzaku (Desiccated Desert Lv.40–44 instead of Lv.80), #129 Blazamut (Mt. Obsidian Lv.34–48), #35/#36 Swee/Sweepa (Lv.10–34 / Lv.15–40), #132 Cryolinx (Lv.36–49), #117 Maraith (Lv.36–59), #134 Wumpo (Lv.41–52), #31 Fuddler (Lv.24–38), #93/#93B Pyrin/Noct & #112B Blazehowl Noct; merged all 39 wild Fishing Spot species to surface earlier catch levels (e.g. #41 Azurobe Fish Lv.10 / Wild Lv.35–38, #41B Azurobe Cryst Fish Lv.28, #46 Killamari Fish Lv.1, #9B Croajiro Noct Fish Lv.40); verified #91 Incineram 1.1 wild packs in Mt. Obsidian (Lv.30–40) and documented the early Lv.10 Syndicate Pal Tamer encounter at Windswept Hills (-8, -492).',
        'Exclude Un-Withdrawn Global Palbox Pals by Default: Cross-world Pals still sitting un-withdrawn in Global Palbox (GlobalPalStorage) no longer pollute Local Palbox listings, condensation tallies, Overview Pal counts, Codex "Owned" badges, Boss Readiness, Base Audit candidates, default Breeding inventory, or Poster Hall of Fame; Palbox keeps a dedicated "Global Box (N)" chip to inspect them separately, and Breeding Lab adds an opt-in "Include Global" switch (off by default).',
        'Codex-Style One-Click Icon Filter Strips in Palbox: Replaced buried dropdowns for Elements, Work Suitability, and Gender with direct one-click visual strips—Location chips with live counts, 9 Element icon chips (max 2), 12 Work icon chips, and Gender + Rainbow/Gold Passive + High IV / 4★ / Lucky / Awakened quick toggles.',
      ],
      history: [
        {
          version: '1.1.2',
          date: base.releasedAt || '2026-12-28',
          title: '290-Species Wild/Fishing Spawner Audit, Global Palbox Exclusion & Codex-Style Palbox Filters',
          summary: 'Decoded 7 skipped 1.1 Blueprint spawners fixing wild levels for 27 species (Suzaku Lv.40–44, Blazamut Lv.34–48, Swee/Sweepa, Cryolinx, Maraith, Wumpo, etc.), merged all 39 Fishing Spot ranges for earlier catches, and documented Incineram’s 1.1 Mt. Obsidian packs + early Lv.10 Tamer at (-8, -492); excluded un-withdrawn Global Palbox Pals across all current-save views with dedicated Global Box access; upgraded Palbox filters to Codex-style one-click icon strips with Rainbow/Gold passive filters.',
        },
        {
          version: '1.1.1',
          date: '2026-12-27',
          title: '290/290 Verified Acquisition Audit, World Tree Boss Pins & 8K 16× Tactical Habitat Map',
          summary: 'Audited all 290 species against live 1.1 .pak files (zero vague Breed/Event labels, exact Radiant Mutated Egg rules, 4 rescued Fishing species, 26 fixed boss levels, plus World Tree pins for Dandilord, Silvance, Zenara, Panthalus & Necromus); rebuilt the Habitat Map with 8K tiles, 1600% zoom, crisp vector contours/pips, Fast Travel landmarks, and live game coordinates.',
        },
        {
          version: '1.1.0',
          date: '2026-12-27',
          title: 'Lv.1–80 Level-Aware Progression Overhaul & Full 1.1 Pak Level Calibration',
          summary: 'Unpacked real 1.1 wild/per-region levels for 290 species, 29 Predator Boss levels, 124 Saddle/Gear unlocks, and 15 Base Buff unlocks; added Overview Lv.X Action Co-Pilot, Codex Catchable-at-Lv/band filters & habitat region levels, Map On-Level filter & Lv badges, auto-targeted Boss Readiness, locked/unlocked Base & Schematic splits, Breeding saddle warnings, and a read-only Lv.1–80 preview slider.',
        },
        {
          version: '1.0.8',
          date: '2026-12-25',
          title: 'Full-Stack Bug Sweep, Engine Accuracy Fixes & Desktop/Mobile UX Polish',
          summary: 'Fixed 3–4 gen gender-flip breeding pruning, same-species count scoring, farm watering/gathering audits, high-tier mining scaling, endgame alt-species & awakening checks, solo Global Palbox isolation, and Rust/WASM GVAS parsing + updater/tray hardening; resolved 11 broken switch labels, stuck HD tile toast, Atlas-to-Base jump targeting, EN CJK leaks, 390px horizontal overflow, and overflowing Codex modals.',
        },
        {
          version: '1.0.7',
          date: '2026-12-24',
          title: 'In-App Save Folder Config (Solo / PalServer Live Sync) & Modern Windows Picker',
          summary: 'Added an in-app Local Save Folder & Live Sync dialog (manual path input with instant diagnostics, native Win32 Explorer folder picker with address bar, and one-click Solo/PalServer candidate switching); opens straight into the web setup guide instead of blocking console dialogs when 0 worlds are found; auto-syncs browser tabs on tray folder switches and masks usernames/SteamIDs.',
        },
        {
          version: '1.0.6',
          date: '2026-12-24',
          title: 'Windows System Tray, Embedded Updater & Smoother Re-Launch',
          summary: 'Added a zero-dependency Win32 system tray icon (left-click opens workbench; right-click switches save folder live, opens app folder, or exits cleanly; auto-hides standalone console windows); embedded update-workbench.ps1 inside the executable and fixed misleading missing-script notices; moved port-in-use detection ahead of folder picking and polished duplicate --dir launches.',
        },
        {
          version: '1.0.5',
          date: '2026-12-24',
          title: 'Dedicated Server (PalServer) Auto-Detect, Folder Picker & Forgiving --dir CLI',
          summary: 'Added Steam PalServer auto-discovery via libraryfolders.vdf and adjacent folders (preferring roots with Level.sav, depth 5 scan), topmost Windows folder picker + console drag-in remembered in save-root.txt, forgiving --dir CLI routing (auto-opens browser without serve/--open, full-width dash & Level.sav normalization), and zero-world polling guard.',
        },
        {
          version: '1.0.4',
          date: '2026-12-23',
          title: '1.1 Pak Boss HP Calibration, Dual-Track Supreme Audits & Expanded Team Catalog',
          summary: 'Calibrated Tower & Raid Boss solo HP, defense, attack multipliers and co-op scaling directly from 1.1 .pak tables; upgraded Supreme readiness to Dual-Track Arena (15-Pal Raid Army + 5-Pal Survival Party) and expanded the team library to 10 verified 1.1 compositions plus T0 skill fruit highlights.',
        },
        {
          version: '1.0.3',
          date: '2026-12-22',
          title: 'True Incremental Hot-Update Fix, Restart Protection & Modal Polish',
          summary: 'Fixed the one-click updater accidentally forcing full 27 MB downloads, hardened Windows Job Object detachment during hot restarts, and fixed bottom button clipping in the changelog dialog.',
        },
        {
          version: '1.0.2',
          date: '2026-12-22',
          title: 'Zoe Quest Fix, Astralym Neutral Typing, World Tree Map Jump & Deep-Links',
          summary: 'Fixed Zoe quest steps 2/3, Astralym neutral typing, World Tree base camp pins, crafting/fishing work requirements, unfinished schematic filtering, and hash deep-link persistence.',
        },
        {
          version: '1.0.1',
          date: '2026-12-22',
          title: '1.1 Live Data Calibration, Multiplayer Isolation & Updater Hardening',
          summary: 'Calibrated 1.1 skill stats, Astralym food count, and 9 slab fragment icons; isolated multiplayer save data per player/guild; added session-token, SHA-256 verification and rollback protection to the updater.',
        },
      ],
    };
  }
  if (base.version === '1.1.1') {
    return {
      ...base,
      title: '290/290 Verified Acquisition Audit, World Tree Boss Pins & 8K 16× Tactical Habitat Map',
      highlights: [
        'Zero-Ambiguity 290/290 1.1 Pak Acquisition Audit: Documented exact Radiant Mutated Egg hatching for #3B Golden Chikipi (cannot catch wild or breed directly); fixed #17B Pengullet Lux, #18B Penking Lux, #88B Gloopie Ignis & #97B Finsider Ignis from mislabeled Breed/Event to real 1.1 Wild Fishing Spots & Fish Pond tiers; calibrated #27B Mau Cryst wild snow spawns (Lv.30–34), #83 Fenglope early Lv.25 boss, #202 Jetragon 1.1 relocation to Sunlit Isles (Lv.70), Meteorite event ranges, and all 5 Raid Slab fragment sources.',
        'Complete World Tree & Story Boss Pinning with Auto Layer Switch: Extracted exact 1.1 quest coordinates for #194 Dandilord (Rotmist Root Lv.78), #193 Silvance (Shinespore Root Lv.78), #204 Zenara (Sealed Sanctum Lv.80), #203 Panthalus (Deserted Islet Lv.70), and #199 Necromus (Desiccated Desert twin Lv.60) with auto World Tree map switching & full-map jump; fixed 26 boss level mismatches, bogus World Tree pins, and Lv.0 markers.',
        '8K 16× Tactical Habitat Map Overhaul: Replaced the blurry heatmap cloud and 420% zoom cap with a 2048 SVG viewport streaming 8K tiles up to 1600% zoom, smart tight-island auto-framing, sharp translucent contours + precision spawn pips, toggleable Fast Travel landmarks with nearest-warp guidance, expandable map height, and live (GameX, GameY) cursor readout.',
      ],
      history: [
        {
          version: '1.1.1',
          date: base.releasedAt || '2026-12-27',
          title: '290/290 Verified Acquisition Audit, World Tree Boss Pins & 8K 16× Tactical Habitat Map',
          summary: 'Audited all 290 species against live 1.1 .pak files (zero vague Breed/Event labels, exact Radiant Mutated Egg rules, 4 rescued Fishing species, 26 fixed boss levels, plus World Tree pins for Dandilord, Silvance, Zenara, Panthalus & Necromus); rebuilt the Habitat Map with 8K tiles, 1600% zoom, crisp vector contours/pips, Fast Travel landmarks, and live game coordinates.',
        },
        {
          version: '1.1.0',
          date: '2026-12-27',
          title: 'Lv.1–80 Level-Aware Progression Overhaul & Full 1.1 Pak Level Calibration',
          summary: 'Unpacked real 1.1 wild/per-region levels for 290 species, 29 Predator Boss levels, 124 Saddle/Gear unlocks, and 15 Base Buff unlocks; added Overview Lv.X Action Co-Pilot, Codex Catchable-at-Lv/band filters & habitat region levels, Map On-Level filter & Lv badges, auto-targeted Boss Readiness, locked/unlocked Base & Schematic splits, Breeding saddle warnings, and a read-only Lv.1–80 preview slider.',
        },
        {
          version: '1.0.8',
          date: '2026-12-25',
          title: 'Full-Stack Bug Sweep, Engine Accuracy Fixes & Desktop/Mobile UX Polish',
          summary: 'Fixed 3–4 gen gender-flip breeding pruning, same-species count scoring, farm watering/gathering audits, high-tier mining scaling, endgame alt-species & awakening checks, solo Global Palbox isolation, and Rust/WASM GVAS parsing + updater/tray hardening; resolved 11 broken switch labels, stuck HD tile toast, Atlas-to-Base jump targeting, EN CJK leaks, 390px horizontal overflow, and overflowing Codex modals.',
        },
        {
          version: '1.0.7',
          date: '2026-12-24',
          title: 'In-App Save Folder Config (Solo / PalServer Live Sync) & Modern Windows Picker',
          summary: 'Added an in-app Local Save Folder & Live Sync dialog (manual path input with instant diagnostics, native Win32 Explorer folder picker with address bar, and one-click Solo/PalServer candidate switching); opens straight into the web setup guide instead of blocking console dialogs when 0 worlds are found; auto-syncs browser tabs on tray folder switches and masks usernames/SteamIDs.',
        },
        {
          version: '1.0.6',
          date: '2026-12-24',
          title: 'Windows System Tray, Embedded Updater & Smoother Re-Launch',
          summary: 'Added a zero-dependency Win32 system tray icon (left-click opens workbench; right-click switches save folder live, opens app folder, or exits cleanly; auto-hides standalone console windows); embedded update-workbench.ps1 inside the executable and fixed misleading missing-script notices; moved port-in-use detection ahead of folder picking and polished duplicate --dir launches.',
        },
        {
          version: '1.0.5',
          date: '2026-12-24',
          title: 'Dedicated Server (PalServer) Auto-Detect, Folder Picker & Forgiving --dir CLI',
          summary: 'Added Steam PalServer auto-discovery via libraryfolders.vdf and adjacent folders (preferring roots with Level.sav, depth 5 scan), topmost Windows folder picker + console drag-in remembered in save-root.txt, forgiving --dir CLI routing (auto-opens browser without serve/--open, full-width dash & Level.sav normalization), and zero-world polling guard.',
        },
        {
          version: '1.0.4',
          date: '2026-12-23',
          title: '1.1 Pak-Verified Boss HP/Co-op Scaling, Dual-Track Supreme Audits & Meta Team Overhaul',
          summary: 'Calibrated all Hard Tower, Raid, and Supreme boss solo HP, DR, ATK, and co-op HP scaling from 1.1 .pak files; upgraded Supreme Panthalus and Astralym audits to 15-Pal Arena Palbox + 5-Pal Survival dual-track checks; expanded to 10 teams (Frostallion multi-hit, Awakened Hartalis, Dual Astralym Steadfast, Supreme Survival) and T0 giant-boss fruits (Apocalypse, Sand Twister, Circle Vine); fixed Stage 6 order and bridge version checks on UI-only hot updates.',
        },
        {
          version: '1.0.3',
          date: '2026-12-22',
          title: 'True Incremental One-Click Updates, Job-Safe Hot-Restart & Modal Scroll Fix',
          summary: 'Fixed Update Now buttons accidentally forcing full-zip downloads instead of incremental patches; hardened Windows updater spawning with Job Object breakaway + explicit bridge version check; pinned Changelog modal header/progress/footer with internal body scrolling so buttons never clip.',
        },
        {
          version: '1.0.2',
          date: '2026-12-22',
          title: '1.1 Zoe Quest & Typeless Astralym, World Tree Base Pinning & Deep-Link Fixes',
          summary: 'Fixed Zoe 1.1 quest completion, typeless Astralym display/auditing, World Tree base camp coordinate mapping & jump-to-map, Fishing Pond/Medicine Rack/Accumulator work types, unfinished blueprint & wooden/pickup filtering, Global Palbox dedup in boss audits, Item Quick Preview buff labels, deep-link reloads, poster base totals, and CNB mirror prune protection.',
        },
        {
          version: '1.0.1',
          date: '2026-12-22',
          title: '1.1 Data Calibration, Co-op Isolation & Updater Hardening',
          summary: 'Calibrated 1.1 skill cooldowns/categories, Blightstar Dragon food amount, and item descriptions; added all 9 Raid Boss Slab Fragments with sprites; fixed co-op player/guild scoping and Oodle/GVAS parser bounds; hardened local bridge session tokens, manual update check refresh, SHA-256 verification, and rollback.',
        },
        {
          version: '1.0.0',
          date: '2026-12-21',
          title: 'Launch Release: Full 1.1 Support, Boss Readiness & Bilingual UI',
          summary: 'Shipped Ranch Overview, box-based Breeding Lab, 6 meta teams & 14 boss checks, Base Production & 24h telemetry, Palpagos/World Tree dual maps (with Predator & Bounty layers), 6-stage & Resource/Butcher guides, Palbox & 280 schematics, 290-species + 1,100+ items/recipes Codex, Landscape/Portrait HD Profile Posters & Single-Pal Build Cards, ZH/EN switching, and CNB mirror updates.',
        },
      ],
    };
  }
  if (base.version === '1.1.0') {
    return {
      ...base,
      title: 'Lv.1–80 Level-Aware Progression Overhaul & Full 1.1 Pak Level Calibration',
      highlights: [
        '100% Real Palworld 1.1 Pak Level Data: Unpacked exact wild spawn level ranges and per-region habitat levels across all 290 species (cleanly isolating Lv.80 World Tree aura pools), all 29 Predator Boss levels (Lv.25–55), 124 Pal Saddle/Partner Gear tech unlock levels, all 10 Pal Sphere tiers, and all 15 Base Buff Building unlock levels.',
        'Level-Aware Overview, Codex & World Map: Added an Overview Lv.X Action Co-Pilot (stage brief, highest unlocked Pal Sphere, on-level Towers/Alphas/Predators/Bounties, and easiest 12-capture EXP picks) plus clickable 8-Tower cards with Normal/Hard levels; added Catchable-at-Lv and 6 level-band filters, wild-level sorting, recommended spheres, saddle unlock badges, and per-region habitat levels in Codex; added On-Level map filtering, zoom-in Lv badges, and target-vs-player popups on the World Map.',
        'Smart Boss Prep, Base/Schematic Unlocks, Breeding Saddle Alerts & Level Slider: Boss Readiness now auto-selects your next uncleared Tower or World Tree milestone instead of dropping early players onto Lv.120 Supreme Astralym; Base Buff structures and Resource Quarries distinguish unlocked vs. locked facilities; Schematics add Usable-at-Lv filtering and sorting; Breeding Lab warns when a target Pal\'s saddle is not unlocked yet; click the top-bar level pill anytime to simulate Lv.1–80 without editing your save.',
      ],
      history: [
        {
          version: '1.1.0',
          date: base.releasedAt || '2026-12-27',
          title: 'Lv.1–80 Level-Aware Progression Overhaul & Full 1.1 Pak Level Calibration',
          summary: 'Unpacked real 1.1 wild/per-region levels for 290 species, 29 Predator Boss levels, 124 Saddle/Gear unlocks, and 15 Base Buff unlocks; added Overview Lv.X Action Co-Pilot, Codex Catchable-at-Lv/band filters & habitat region levels, Map On-Level filter & Lv badges, auto-targeted Boss Readiness, locked/unlocked Base & Schematic splits, Breeding saddle warnings, and a read-only Lv.1–80 preview slider.',
        },
        {
          version: '1.0.8',
          date: '2026-12-25',
          title: 'Full-Stack Bug Sweep, Engine Accuracy Fixes & Desktop/Mobile UX Polish',
          summary: 'Fixed 3–4 gen gender-flip breeding pruning, same-species count scoring, farm watering/gathering audits, high-tier mining scaling, endgame alt-species & awakening checks, solo Global Palbox isolation, and Rust/WASM GVAS parsing + updater/tray hardening; resolved 11 broken switch labels, stuck HD tile toast, Atlas-to-Base jump targeting, EN CJK leaks, 390px horizontal overflow, and overflowing Codex modals.',
        },
        {
          version: '1.0.7',
          date: '2026-12-24',
          title: 'In-App Save Folder Config (Solo / PalServer Live Sync) & Modern Windows Picker',
          summary: 'Added an in-app Local Save Folder & Live Sync dialog (manual path input with instant diagnostics, native Win32 Explorer folder picker with address bar, and one-click Solo/PalServer candidate switching); opens straight into the web setup guide instead of blocking console dialogs when 0 worlds are found; auto-syncs browser tabs on tray folder switches and masks usernames/SteamIDs.',
        },
        {
          version: '1.0.6',
          date: '2026-12-24',
          title: 'Windows System Tray, Embedded Updater & Smoother Re-Launch',
          summary: 'Added a zero-dependency Win32 system tray icon (left-click opens workbench; right-click switches save folder live, opens app folder, or exits cleanly; auto-hides standalone console windows); embedded update-workbench.ps1 inside the executable and fixed misleading missing-script notices; moved port-in-use detection ahead of folder picking and polished duplicate --dir launches.',
        },
        {
          version: '1.0.5',
          date: '2026-12-24',
          title: 'Dedicated Server (PalServer) Auto-Detect, Folder Picker & Forgiving --dir CLI',
          summary: 'Added Steam PalServer auto-discovery via libraryfolders.vdf and adjacent folders (preferring roots with Level.sav, depth 5 scan), topmost Windows folder picker + console drag-in remembered in save-root.txt, forgiving --dir CLI routing (auto-opens browser without serve/--open, full-width dash & Level.sav normalization), and zero-world polling guard.',
        },
        {
          version: '1.0.4',
          date: '2026-12-23',
          title: '1.1 Pak-Verified Boss HP/Co-op Scaling, Dual-Track Supreme Audits & Meta Team Overhaul',
          summary: 'Calibrated all Hard Tower, Raid, and Supreme boss solo HP, DR, ATK, and co-op HP scaling from 1.1 .pak files; upgraded Supreme Panthalus and Astralym audits to 15-Pal Arena Palbox + 5-Pal Survival dual-track checks; expanded to 10 teams (Frostallion multi-hit, Awakened Hartalis, Dual Astralym Steadfast, Supreme Survival) and T0 giant-boss fruits (Apocalypse, Sand Twister, Circle Vine); fixed Stage 6 order and bridge version checks on UI-only hot updates.',
        },
        {
          version: '1.0.3',
          date: '2026-12-22',
          title: 'True Incremental One-Click Updates, Job-Safe Hot-Restart & Modal Scroll Fix',
          summary: 'Fixed Update Now buttons accidentally forcing full-zip downloads instead of incremental patches; hardened Windows updater spawning with Job Object breakaway + explicit bridge version check; pinned Changelog modal header/progress/footer with internal body scrolling so buttons never clip.',
        },
        {
          version: '1.0.2',
          date: '2026-12-22',
          title: '1.1 Zoe Quest & Typeless Astralym, World Tree Base Pinning & Deep-Link Fixes',
          summary: 'Fixed Zoe 1.1 quest completion, typeless Astralym display/auditing, World Tree base camp coordinate mapping & jump-to-map, Fishing Pond/Medicine Rack/Accumulator work types, unfinished blueprint & wooden/pickup filtering, Global Palbox dedup in boss audits, Item Quick Preview buff labels, deep-link reloads, poster base totals, and CNB mirror prune protection.',
        },
        {
          version: '1.0.1',
          date: '2026-12-22',
          title: '1.1 Data Calibration, Co-op Isolation & Updater Hardening',
          summary: 'Calibrated 1.1 skill cooldowns/categories, Blightstar Dragon food amount, and item descriptions; added all 9 Raid Boss Slab Fragments with sprites; fixed co-op player/guild scoping and Oodle/GVAS parser bounds; hardened local bridge session tokens, manual update check refresh, SHA-256 verification, and rollback.',
        },
        {
          version: '1.0.0',
          date: '2026-12-21',
          title: 'Launch Release: Full 1.1 Support, Boss Readiness & Bilingual UI',
          summary: 'Shipped Ranch Overview, box-based Breeding Lab, 6 meta teams & 14 boss checks, Base Production & 24h telemetry, Palpagos/World Tree dual maps (with Predator & Bounty layers), 6-stage & Resource/Butcher guides, Palbox & 280 schematics, 290-species + 1,100+ items/recipes Codex, Landscape/Portrait HD Profile Posters & Single-Pal Build Cards, ZH/EN switching, and CNB mirror updates.',
        },
      ],
    };
  }
  if (base.version === '1.0.8') {
    return {
      ...base,
      title: 'Full-Stack Bug Sweep, Engine Accuracy Fixes & Desktop/Mobile UX Polish',
      highlights: [
        'Core Engine & Save Parser Fixes: Fixed 3–4 gen breeding solver pruning away 2-gen gender-flip 4/4 routes, same-species single-copy ownership over-scoring, missing Farm Watering/Gathering checks, high-tier Mining output cap, maxed alt-species losing to weak primaries, unawakened/0-IV carries marked ready, and solo saves with cross-world Global Palbox entries falsely triggering co-op isolation; hardened GVAS/WASM parsing, local bridge hot-restart, and tray stability.',
        'UI, Interaction & Bilingual Sweep: Fixed all 11 broken switch text labels, stuck HD map tile loading toasts, Atlas-to-Base camp jump targeting, pause/resume live-sync reload, empty/Mod quick-preview dead clicks, missing Shield schematic filter, and HD poster layout bugs; eliminated remaining CJK leaks across English facilities, health alerts, trap skills, and boss names.',
        'Responsive & Mobile Polish: Fixed 390px Breeding page horizontal overflow, overflowing Codex detail modals, 681–960px topbar clipping, wide-screen EN level pill clipping, leftover More Tools dropdown backdrops, and cramped mobile tap targets, plus full keyboard focus & ARIA accessibility.',
      ],
      history: [
        {
          version: '1.0.8',
          date: base.releasedAt || '2026-12-25',
          title: 'Full-Stack Bug Sweep, Engine Accuracy Fixes & Desktop/Mobile UX Polish',
          summary: 'Fixed 3–4 gen gender-flip breeding pruning, same-species count scoring, farm watering/gathering audits, high-tier mining scaling, endgame alt-species & awakening checks, solo Global Palbox isolation, and Rust/WASM GVAS parsing + updater/tray hardening; resolved 11 broken switch labels, stuck HD tile toast, Atlas-to-Base jump targeting, EN CJK leaks, 390px horizontal overflow, and overflowing Codex modals.',
        },
        {
          version: '1.0.7',
          date: '2026-12-24',
          title: 'In-App Save Folder Config (Solo / PalServer Live Sync) & Modern Windows Picker',
          summary: 'Added an in-app Local Save Folder & Live Sync dialog (manual path input with instant diagnostics, native Win32 Explorer folder picker with address bar, and one-click Solo/PalServer candidate switching); opens straight into the web setup guide instead of blocking console dialogs when 0 worlds are found; auto-syncs browser tabs on tray folder switches and masks usernames/SteamIDs.',
        },
        {
          version: '1.0.6',
          date: '2026-12-24',
          title: 'Windows System Tray, Embedded Updater & Smoother Re-Launch',
          summary: 'Added a zero-dependency Win32 system tray icon (left-click opens workbench; right-click switches save folder live, opens app folder, or exits cleanly; auto-hides standalone console windows); embedded update-workbench.ps1 inside the executable and fixed misleading missing-script notices; moved port-in-use detection ahead of folder picking and polished duplicate --dir launches.',
        },
        {
          version: '1.0.5',
          date: '2026-12-24',
          title: 'Dedicated Server (PalServer) Auto-Detect, Folder Picker & Forgiving --dir CLI',
          summary: 'Added Steam PalServer auto-discovery via libraryfolders.vdf and adjacent folders (preferring roots with Level.sav, depth 5 scan), topmost Windows folder picker + console drag-in remembered in save-root.txt, forgiving --dir CLI routing (auto-opens browser without serve/--open, full-width dash & Level.sav normalization), and zero-world polling guard.',
        },
        {
          version: '1.0.4',
          date: '2026-12-23',
          title: '1.1 Pak-Verified Boss HP/Co-op Scaling, Dual-Track Supreme Audits & Meta Team Overhaul',
          summary: 'Calibrated all Hard Tower, Raid, and Supreme boss solo HP, DR, ATK, and co-op HP scaling from 1.1 .pak files; upgraded Supreme Panthalus and Astralym audits to 15-Pal Arena Palbox + 5-Pal Survival dual-track checks; expanded to 10 teams (Frostallion multi-hit, Awakened Hartalis, Dual Astralym Steadfast, Supreme Survival) and T0 giant-boss fruits (Apocalypse, Sand Twister, Circle Vine); fixed Stage 6 order and bridge version checks on UI-only hot updates.',
        },
        {
          version: '1.0.3',
          date: '2026-12-22',
          title: 'True Incremental One-Click Updates, Job-Safe Hot-Restart & Modal Scroll Fix',
          summary: 'Fixed Update Now buttons accidentally forcing full-zip downloads instead of incremental patches; hardened Windows updater spawning with Job Object breakaway + explicit bridge version check; pinned Changelog modal header/progress/footer with internal body scrolling so buttons never clip.',
        },
        {
          version: '1.0.2',
          date: '2026-12-22',
          title: '1.1 Zoe Quest & Typeless Astralym, World Tree Base Pinning & Deep-Link Fixes',
          summary: 'Fixed Zoe 1.1 quest completion, typeless Astralym display/auditing, World Tree base camp coordinate mapping & jump-to-map, Fishing Pond/Medicine Rack/Accumulator work types, unfinished blueprint & wooden/pickup filtering, Global Palbox dedup in boss audits, Item Quick Preview buff labels, deep-link reloads, poster base totals, and CNB mirror prune protection.',
        },
        {
          version: '1.0.1',
          date: '2026-12-22',
          title: '1.1 Data Calibration, Co-op Isolation & Updater Hardening',
          summary: 'Calibrated 1.1 skill cooldowns/categories, Blightstar Dragon food amount, and item descriptions; added all 9 Raid Boss Slab Fragments with sprites; fixed co-op player/guild scoping and Oodle/GVAS parser bounds; hardened local bridge session tokens, manual update check refresh, SHA-256 verification, and rollback.',
        },
        {
          version: '1.0.0',
          date: '2026-12-21',
          title: 'Launch Release: Full 1.1 Support, Boss Readiness & Bilingual UI',
          summary: 'Shipped Ranch Overview, box-based Breeding Lab, 6 meta teams & 14 boss checks, Base Production & 24h telemetry, Palpagos/World Tree dual maps (with Predator & Bounty layers), 6-stage & Resource/Butcher guides, Palbox & 280 schematics, 290-species + 1,100+ items/recipes Codex, Landscape/Portrait HD Profile Posters & Single-Pal Build Cards, ZH/EN switching, and CNB mirror updates.',
        },
      ],
    };
  }
  if (base.version === '1.0.7') {
    return {
      ...base,
      title: 'In-App Save Folder Config (Solo / PalServer Live Sync) & Modern Windows Picker',
      highlights: [
        'In-App Local Save Folder Setup (No CLI Needed): Paste any solo or dedicated server (PalServer / SteamCMD) save path directly inside the workbench to validate, mount, remember in save-root.txt, and start 4s live auto-sync immediately. When no save is found on launch, the app opens straight into the browser with a guided setup dialog and banner—no blocking console prompt.',
        'Modern Native Windows Folder Picker & Multi-Folder Switching: Replaced the legacy tree dialog with a zero-dependency Win32 Explorer folder picker (with editable address bar). Lists all detected Solo and PalServer save roots so dual-mode players can switch with one click; tray folder changes now auto-sync open browser tabs too.',
        'Hardened Security & Privacy Masking: Save-root endpoints enforce loopback Host, allowlisted Origin, anti-CSRF header, and per-process session token checks; blocks drive/system roots with bounded scanning, auto-expands %LOCALAPPDATA% and steps up from Players/Level.sav, and masks Windows usernames and SteamIDs in displayed paths.',
      ],
      history: [
        {
          version: '1.0.7',
          date: base.releasedAt || '2026-12-24',
          title: 'In-App Save Folder Config (Solo / PalServer Live Sync) & Modern Windows Picker',
          summary: 'Added an in-app Local Save Folder & Live Sync dialog (manual path input with instant diagnostics, native Win32 Explorer folder picker with address bar, and one-click Solo/PalServer candidate switching); opens straight into the web setup guide instead of blocking console dialogs when 0 worlds are found; auto-syncs browser tabs on tray folder switches and masks usernames/SteamIDs.',
        },
        {
          version: '1.0.6',
          date: '2026-12-24',
          title: 'Windows System Tray, Embedded Updater & Smoother Re-Launch',
          summary: 'Added a zero-dependency Win32 system tray icon (left-click opens workbench; right-click switches save folder live, opens app folder, or exits cleanly; auto-hides standalone console windows); embedded update-workbench.ps1 inside the executable and fixed misleading missing-script notices; moved port-in-use detection ahead of folder picking and polished duplicate --dir launches.',
        },
        {
          version: '1.0.5',
          date: '2026-12-24',
          title: 'Dedicated Server (PalServer) Auto-Detect, Folder Picker & Forgiving --dir CLI',
          summary: 'Added Steam PalServer auto-discovery via libraryfolders.vdf and adjacent folders (preferring roots with Level.sav, depth 5 scan), topmost Windows folder picker + console drag-in remembered in save-root.txt, forgiving --dir CLI routing (auto-opens browser without serve/--open, full-width dash & Level.sav normalization), and zero-world polling guard.',
        },
        {
          version: '1.0.4',
          date: '2026-12-23',
          title: '1.1 Pak-Verified Boss HP/Co-op Scaling, Dual-Track Supreme Audits & Meta Team Overhaul',
          summary: 'Calibrated all Hard Tower, Raid, and Supreme boss solo HP, DR, ATK, and co-op HP scaling from 1.1 .pak files; upgraded Supreme Panthalus and Astralym audits to 15-Pal Arena Palbox + 5-Pal Survival dual-track checks; expanded to 10 teams (Frostallion multi-hit, Awakened Hartalis, Dual Astralym Steadfast, Supreme Survival) and T0 giant-boss fruits (Apocalypse, Sand Twister, Circle Vine); fixed Stage 6 order and bridge version checks on UI-only hot updates.',
        },
        {
          version: '1.0.3',
          date: '2026-12-22',
          title: 'True Incremental One-Click Updates, Job-Safe Hot-Restart & Modal Scroll Fix',
          summary: 'Fixed Update Now buttons accidentally forcing full-zip downloads instead of incremental patches; hardened Windows updater spawning with Job Object breakaway + explicit bridge version check; pinned Changelog modal header/progress/footer with internal body scrolling so buttons never clip.',
        },
        {
          version: '1.0.2',
          date: '2026-12-22',
          title: '1.1 Zoe Quest & Typeless Astralym, World Tree Base Pinning & Deep-Link Fixes',
          summary: 'Fixed Zoe 1.1 quest completion, typeless Astralym display/auditing, World Tree base camp coordinate mapping & jump-to-map, Fishing Pond/Medicine Rack/Accumulator work types, unfinished blueprint & wooden/pickup filtering, Global Palbox dedup in boss audits, Item Quick Preview buff labels, deep-link reloads, poster base totals, and CNB mirror prune protection.',
        },
        {
          version: '1.0.1',
          date: '2026-12-22',
          title: '1.1 Data Calibration, Co-op Isolation & Updater Hardening',
          summary: 'Calibrated 1.1 skill cooldowns/categories, Blightstar Dragon food amount, and item descriptions; added all 9 Raid Boss Slab Fragments with sprites; fixed co-op player/guild scoping and Oodle/GVAS parser bounds; hardened local bridge session tokens, manual update check refresh, SHA-256 verification, and rollback.',
        },
        {
          version: '1.0.0',
          date: '2026-12-21',
          title: 'Launch Release: Full 1.1 Support, Boss Readiness & Bilingual UI',
          summary: 'Shipped Ranch Overview, box-based Breeding Lab, 6 meta teams & 14 boss checks, Base Production & 24h telemetry, Palpagos/World Tree dual maps (with Predator & Bounty layers), 6-stage & Resource/Butcher guides, Palbox & 280 schematics, 290-species + 1,100+ items/recipes Codex, Landscape/Portrait HD Profile Posters & Single-Pal Build Cards, ZH/EN switching, and CNB mirror updates.',
        },
      ],
    };
  }
  if (base.version === '1.0.6') {
    return {
      ...base,
      title: 'Windows System Tray, Embedded Updater & Smoother Re-Launch',
      highlights: [
        'Windows System Tray Icon (No Stuck Hidden Process): Launching by double-click or completing a hot-restart now docks a Palpagos Atlas icon in your taskbar tray (check the ^ overflow menu on Windows 11). Left-click opens the web workbench; right-click shows live port & world count, lets you re-pick your save folder with no restart, open the app folder, or exit cleanly.',
        'Embedded Updater & Honest UI Notices: scripts/update-workbench.ps1 is now embedded directly inside palpagos-atlas.exe (with UTF-8 BOM), so even a standalone copied .exe can self-update. Modal and toast copy now accurately report missing updater scripts instead of blaming an older bridge version.',
        'Cleaner Re-Launch Behavior: Checks whether port 17865 is already listening before popping a folder picker, preventing redundant dialogs on repeat double-clicks; re-launching a --dir shortcut now opens the running workbench with clear guidance on switching folders via the tray or running a second instance on --port 17866.',
      ],
      history: [
        {
          version: '1.0.6',
          date: base.releasedAt || '2026-12-24',
          title: 'Windows System Tray, Embedded Updater & Smoother Re-Launch',
          summary: 'Added a zero-dependency Win32 system tray icon (left-click opens workbench; right-click switches save folder live, opens app folder, or exits cleanly; auto-hides standalone console windows); embedded update-workbench.ps1 inside the executable and fixed misleading missing-script notices; moved port-in-use detection ahead of folder picking and polished duplicate --dir launches.',
        },
        {
          version: '1.0.5',
          date: '2026-12-24',
          title: 'Dedicated Server (PalServer) Auto-Detect, Folder Picker & Forgiving --dir CLI',
          summary: 'Added Steam PalServer auto-discovery via libraryfolders.vdf and adjacent folders (preferring roots with Level.sav, depth 5 scan), topmost Windows folder picker + console drag-in remembered in save-root.txt, forgiving --dir CLI routing (auto-opens browser without serve/--open, full-width dash & Level.sav normalization), and zero-world polling guard.',
        },
        {
          version: '1.0.4',
          date: '2026-12-23',
          title: '1.1 Pak-Verified Boss HP/Co-op Scaling, Dual-Track Supreme Audits & Meta Team Overhaul',
          summary: 'Calibrated all Hard Tower, Raid, and Supreme boss solo HP, DR, ATK, and co-op HP scaling from 1.1 .pak files; upgraded Supreme Panthalus and Astralym audits to 15-Pal Arena Palbox + 5-Pal Survival dual-track checks; expanded to 10 teams (Frostallion multi-hit, Awakened Hartalis, Dual Astralym Steadfast, Supreme Survival) and T0 giant-boss fruits (Apocalypse, Sand Twister, Circle Vine); fixed Stage 6 order and bridge version checks on UI-only hot updates.',
        },
        {
          version: '1.0.3',
          date: '2026-12-22',
          title: 'True Incremental One-Click Updates, Job-Safe Hot-Restart & Modal Scroll Fix',
          summary: 'Fixed Update Now buttons accidentally forcing full-zip downloads instead of incremental patches; hardened Windows updater spawning with Job Object breakaway + explicit bridge version check; pinned Changelog modal header/progress/footer with internal body scrolling so buttons never clip.',
        },
        {
          version: '1.0.2',
          date: '2026-12-22',
          title: '1.1 Zoe Quest & Typeless Astralym, World Tree Base Pinning & Deep-Link Fixes',
          summary: 'Fixed Zoe 1.1 quest completion, typeless Astralym display/auditing, World Tree base camp coordinate mapping & jump-to-map, Fishing Pond/Medicine Rack/Accumulator work types, unfinished blueprint & wooden/pickup filtering, Global Palbox dedup in boss audits, Item Quick Preview buff labels, deep-link reloads, poster base totals, and CNB mirror prune protection.',
        },
        {
          version: '1.0.1',
          date: '2026-12-22',
          title: '1.1 Data Calibration, Co-op Isolation & Updater Hardening',
          summary: 'Calibrated 1.1 skill cooldowns/categories, Blightstar Dragon food amount, and item descriptions; added all 9 Raid Boss Slab Fragments with sprites; fixed co-op player/guild scoping and Oodle/GVAS parser bounds; hardened local bridge session tokens, manual update check refresh, SHA-256 verification, and rollback.',
        },
        {
          version: '1.0.0',
          date: '2026-12-21',
          title: 'Launch Release: Full 1.1 Support, Boss Readiness & Bilingual UI',
          summary: 'Shipped Ranch Overview, box-based Breeding Lab, 6 meta teams & 14 boss checks, Base Production & 24h telemetry, Palpagos/World Tree dual maps (with Predator & Bounty layers), 6-stage & Resource/Butcher guides, Palbox & 280 schematics, 290-species + 1,100+ items/recipes Codex, Landscape/Portrait HD Profile Posters & Single-Pal Build Cards, ZH/EN switching, and CNB mirror updates.',
        },
      ],
    };
  }
  if (base.version === '1.0.5') {
    return {
      ...base,
      title: 'Dedicated Server (PalServer) Auto-Detect, Folder Picker & Forgiving --dir CLI',
      highlights: [
        'Automatic Steam PalServer Save Discovery: Double-clicking palpagos-atlas.exe now reads Steam libraryfolders.vdf and adjacent directories to locate PalServer\\Pal\\Saved\\SaveGames\\0, prefers folders that actually contain Level.sav over empty client folders, and safely scans up to 5 levels deep while skipping non-save directories.',
        'Interactive Folder Picker & Remembered Path: When no world is found on double-click, a topmost Windows folder picker pops up (with console drag-and-drop fallback) and remembers your choice in save-root.txt (preserved across auto-updates; delete to re-pick). Skipping still opens the offline workbench cleanly.',
        'Forgiving --dir Handling & Zero-World Guard: Running palpagos-atlas.exe --dir "path" now launches the workbench and opens your browser automatically without needing serve or --open; normalizes full-width dashes, --dir=path, glued paths, and Level.sav file paths; stops background 404 polling when 0 worlds are mounted.',
      ],
      history: [
        {
          version: '1.0.5',
          date: base.releasedAt || '2026-12-24',
          title: 'Dedicated Server (PalServer) Auto-Detect, Folder Picker & Forgiving --dir CLI',
          summary: 'Added Steam PalServer auto-discovery via libraryfolders.vdf and adjacent folders (preferring roots with Level.sav, depth 5 scan), topmost Windows folder picker + console drag-in remembered in save-root.txt, forgiving --dir CLI routing (auto-opens browser without serve/--open, full-width dash & Level.sav normalization), and zero-world polling guard.',
        },
        {
          version: '1.0.4',
          date: '2026-12-23',
          title: '1.1 Pak-Verified Boss HP/Co-op Scaling, Dual-Track Supreme Audits & Meta Team Overhaul',
          summary: 'Calibrated all Hard Tower, Raid, and Supreme boss solo HP, DR, ATK, and co-op HP scaling from 1.1 .pak files; upgraded Supreme Panthalus and Astralym audits to 15-Pal Arena Palbox + 5-Pal Survival dual-track checks; expanded to 10 teams (Frostallion multi-hit, Awakened Hartalis, Dual Astralym Steadfast, Supreme Survival) and T0 giant-boss fruits (Apocalypse, Sand Twister, Circle Vine); fixed Stage 6 order and bridge version checks on UI-only hot updates.',
        },
        {
          version: '1.0.3',
          date: '2026-12-22',
          title: 'True Incremental One-Click Updates, Job-Safe Hot-Restart & Modal Scroll Fix',
          summary: 'Fixed Update Now buttons accidentally forcing full-zip downloads instead of incremental patches; hardened Windows updater spawning with Job Object breakaway + explicit bridge version check; pinned Changelog modal header/progress/footer with internal body scrolling so buttons never clip.',
        },
        {
          version: '1.0.2',
          date: '2026-12-22',
          title: '1.1 Zoe Quest & Typeless Astralym, World Tree Base Pinning & Deep-Link Fixes',
          summary: 'Fixed Zoe 1.1 quest completion, typeless Astralym display/auditing, World Tree base camp coordinate mapping & jump-to-map, Fishing Pond/Medicine Rack/Accumulator work types, unfinished blueprint & wooden/pickup filtering, Global Palbox dedup in boss audits, Item Quick Preview buff labels, deep-link reloads, poster base totals, and CNB mirror prune protection.',
        },
        {
          version: '1.0.1',
          date: '2026-12-22',
          title: '1.1 Data Calibration, Co-op Isolation & Updater Hardening',
          summary: 'Calibrated 1.1 skill cooldowns/categories, Blightstar Dragon food amount, and item descriptions; added all 9 Raid Boss Slab Fragments with sprites; fixed co-op player/guild scoping and Oodle/GVAS parser bounds; hardened local bridge session tokens, manual update check refresh, SHA-256 verification, and rollback.',
        },
        {
          version: '1.0.0',
          date: '2026-12-21',
          title: 'Launch Release: Full 1.1 Support, Boss Readiness & Bilingual UI',
          summary: 'Shipped Ranch Overview, box-based Breeding Lab, 6 meta teams & 14 boss checks, Base Production & 24h telemetry, Palpagos/World Tree dual maps (with Predator & Bounty layers), 6-stage & Resource/Butcher guides, Palbox & 280 schematics, 290-species + 1,100+ items/recipes Codex, Landscape/Portrait HD Profile Posters & Single-Pal Build Cards, ZH/EN switching, and CNB mirror updates.',
        },
      ],
    };
  }
  if (base.version === '1.0.4') {
    return {
      ...base,
      title: '1.1 Pak-Verified Boss HP/Co-op Scaling, Dual-Track Supreme Audits & Meta Team Overhaul',
      highlights: [
        '1.1 Pak-Verified Boss Stats & Co-op Scaling: Calibrated solo HP, damage reduction, ATK multipliers, and multiplayer HP scaling across all Hard Towers, Ultra Raids, and Supreme arenas directly from 1.1 game data—including Lv.120 Supreme Astralym (64.33M HP / 55% DR / 143M eHP), Supreme Panthalus (48.65M HP / 25% DR / 64.87M eHP), and exact 2–4P co-op scaling (+5–15% on Supreme bosses vs. 1.4x–2.1x on Hard Towers).',
        'Dual-Track Supreme Readiness & 10 Meta Teams: Upgraded Supreme Panthalus and Supreme Astralym audits to evaluate both the 15-Pal Arena Palbox Army (tanky Diamond Body/Legend/Demon God/Immortal or Salvation builds; strictly flying/hovering squads for Panthalus) and the 5-Pal Personal Survival Squad; expanded Combat Teams from 6 to 10 (adding Frostallion Ice Age multi-hit, Awakened Hartalis, Dual Astralym keeping Steadfast, and Supreme Survival) plus Apocalypse, Sand Twister, and Circle Vine T0 giant-boss skill fruits.',
        'Stage 6 Roadmap & Zero-Restart UI Updates: Fixed the Stage 6 unlock order (Ultra Slabs -> Hard Astralym Lv.100 -> Supreme Panthalus -> Supreme Astralym Lv.120) with 30s elemental barrier tips; fixed local bridge version comparisons after UI/data-only hot updates so v1.0.3 portable users upgrade to v1.0.4 in seconds with no restart.',
      ],
      history: [
        {
          version: '1.0.4',
          date: base.releasedAt || '2026-12-23',
          title: '1.1 Pak-Verified Boss HP/Co-op Scaling, Dual-Track Supreme Audits & Meta Team Overhaul',
          summary: 'Calibrated all Hard Tower, Raid, and Supreme boss solo HP, DR, ATK, and co-op HP scaling from 1.1 .pak files; upgraded Supreme Panthalus and Astralym audits to 15-Pal Arena Palbox + 5-Pal Survival dual-track checks; expanded to 10 teams (Frostallion multi-hit, Awakened Hartalis, Dual Astralym Steadfast, Supreme Survival) and T0 giant-boss fruits (Apocalypse, Sand Twister, Circle Vine); fixed Stage 6 order and bridge version checks on UI-only hot updates.',
        },
        {
          version: '1.0.3',
          date: '2026-12-22',
          title: 'True Incremental One-Click Updates, Job-Safe Hot-Restart & Modal Scroll Fix',
          summary: 'Fixed Update Now buttons accidentally forcing full-zip downloads instead of incremental patches; hardened Windows updater spawning with Job Object breakaway + explicit bridge version check; pinned Changelog modal header/progress/footer with internal body scrolling so buttons never clip.',
        },
        {
          version: '1.0.2',
          date: '2026-12-22',
          title: '1.1 Zoe Quest & Typeless Astralym, World Tree Base Pinning & Deep-Link Fixes',
          summary: 'Fixed Zoe 1.1 quest completion, typeless Astralym display/auditing, World Tree base camp coordinate mapping & jump-to-map, Fishing Pond/Medicine Rack/Accumulator work types, unfinished blueprint & wooden/pickup filtering, Global Palbox dedup in boss audits, Item Quick Preview buff labels, deep-link reloads, poster base totals, and CNB mirror prune protection.',
        },
        {
          version: '1.0.1',
          date: '2026-12-22',
          title: '1.1 Data Calibration, Co-op Isolation & Updater Hardening',
          summary: 'Calibrated 1.1 skill cooldowns/categories, Blightstar Dragon food amount, and item descriptions; added all 9 Raid Boss Slab Fragments with sprites; fixed co-op player/guild scoping and Oodle/GVAS parser bounds; hardened local bridge session tokens, manual update check refresh, SHA-256 verification, and rollback.',
        },
        {
          version: '1.0.0',
          date: '2026-12-21',
          title: 'Launch Release: Full 1.1 Support, Boss Readiness & Bilingual UI',
          summary: 'Shipped Ranch Overview, box-based Breeding Lab, 6 meta teams & 14 boss checks, Base Production & 24h telemetry, Palpagos/World Tree dual maps (with Predator & Bounty layers), 6-stage & Resource/Butcher guides, Palbox & 280 schematics, 290-species + 1,100+ items/recipes Codex, Landscape/Portrait HD Profile Posters & Single-Pal Build Cards, ZH/EN switching, and CNB mirror updates.',
        },
      ],
    };
  }
  if (base.version === '1.0.3') {
    return {
      ...base,
      title: 'True Incremental One-Click Updates, Job-Safe Hot-Restart & Modal Scroll Fix',
      highlights: [
        'True Incremental Downloads on UI Click: Fixed the Update Now / Retry Update buttons passing force=true whenever a bridge update was present (which forced re-downloading the unchanged 12.4 MB media pack and fell back to the full 27 MB zip); clicking Update Now now strictly downloads only changed delta packs (skips unchanged media and reloads with zero restart for UI/data-only releases).',
        'Job-Safe Windows Hot-Restart: The local bridge now spawns the updater with breakaway process-group flags (with automatic fallback) and passes the running bridge version explicitly, preventing terminal/launcher Job Objects from terminating the updater mid-replacement.',
        'Changelog Modal Viewport Fit: Added an internal scroll area to the Changelog & Updates modal while pinning the status/progress card and bottom action bar, fixing footer button clipping on 1440×900 and laptop viewports.',
      ],
      history: [
        {
          version: '1.0.3',
          date: base.releasedAt || '2026-12-22',
          title: 'True Incremental One-Click Updates, Job-Safe Hot-Restart & Modal Scroll Fix',
          summary: 'Fixed Update Now buttons accidentally forcing full-zip downloads instead of incremental patches; hardened Windows updater spawning with Job Object breakaway + explicit bridge version check; pinned Changelog modal header/progress/footer with internal body scrolling so buttons never clip.',
        },
        {
          version: '1.0.2',
          date: '2026-12-22',
          title: '1.1 Zoe Quest & Typeless Astralym, World Tree Base Pinning & Deep-Link Fixes',
          summary: 'Fixed Zoe 1.1 quest completion, typeless Astralym display/auditing, World Tree base camp coordinate mapping & jump-to-map, Fishing Pond/Medicine Rack/Accumulator work types, unfinished blueprint & wooden/pickup filtering, Global Palbox dedup in boss audits, Item Quick Preview buff labels, deep-link reloads, poster base totals, and CNB mirror prune protection.',
        },
        {
          version: '1.0.1',
          date: '2026-12-22',
          title: '1.1 Data Calibration, Co-op Isolation & Updater Hardening',
          summary: 'Calibrated 1.1 skill cooldowns/categories, Blightstar Dragon food amount, and item descriptions; added all 9 Raid Boss Slab Fragments with sprites; fixed co-op player/guild scoping and Oodle/GVAS parser bounds; hardened local bridge session tokens, manual update check refresh, SHA-256 verification, and rollback.',
        },
        {
          version: '1.0.0',
          date: '2026-12-21',
          title: 'Launch Release: Full 1.1 Support, Boss Readiness & Bilingual UI',
          summary: 'Shipped Ranch Overview, box-based Breeding Lab, 6 meta teams & 14 boss checks, Base Production & 24h telemetry, Palpagos/World Tree dual maps (with Predator & Bounty layers), 6-stage & Resource/Butcher guides, Palbox & 280 schematics, 290-species + 1,100+ items/recipes Codex, Landscape/Portrait HD Profile Posters & Single-Pal Build Cards, ZH/EN switching, and CNB mirror updates.',
        },
      ],
    };
  }
  if (base.version === '1.0.2') {
    return {
      ...base,
      title: '1.1 Zoe Quest & Typeless Astralym, World Tree Base Pinning & Deep-Link Fixes',
      highlights: [
        '1.1 Quest Chain & Typeless Astralym: Removed the nonexistent Sub_TowerBossRejoin_Awaken_GrassBoss step so Zoe recruitment and 9/9 completion unlock properly; updated Astralym (WorldTreeDragon) to Typeless with no elemental weakness across Codex, Quick Preview, Guides, and Boss Audits, and synced Ultra raid levels to Lv.80.',
        'World Tree Base Pinning & Cleaner Base Audits: Base camps built in the World Tree now project onto T_TreeMap bounds and jump straight to the World Tree map layer; fixed Medicine Rack, Accumulator, and Fishing Pond work suitability, filtered unfinished blueprints and wooden/pickup clutter, and deduped Global Palbox copies in Raid/Supreme audits.',
        'Item Buff Labels, Deep-Link Reloads & Mirror Guard: Localized all 36 food/medicine buffs and sub-minute durations in Item Quick Preview; reloading deep links (?detail=, ?skill=, ?poster=) now refreshes cleanly once full 1.1 data or local saves load, fixed 5+ base poster counts, and guarded CNB mirror syncing against empty asset pruning.',
      ],
      history: [
        {
          version: '1.0.2',
          date: base.releasedAt || '2026-12-22',
          title: '1.1 Zoe Quest & Typeless Astralym, World Tree Base Pinning & Deep-Link Fixes',
          summary: 'Fixed Zoe 1.1 quest completion, typeless Astralym display/auditing, World Tree base camp coordinate mapping & jump-to-map, Fishing Pond/Medicine Rack/Accumulator work types, unfinished blueprint & wooden/pickup filtering, Global Palbox dedup in boss audits, Item Quick Preview buff labels, deep-link reloads, poster base totals, and CNB mirror prune protection.',
        },
        {
          version: '1.0.1',
          date: '2026-12-22',
          title: '1.1 Data Calibration, Co-op Isolation & Updater Hardening',
          summary: 'Calibrated 1.1 skill cooldowns/categories, Blightstar Dragon food amount, and item descriptions; added all 9 Raid Boss Slab Fragments with sprites; fixed co-op player/guild scoping and Oodle/GVAS parser bounds; hardened local bridge session tokens, manual update check refresh, SHA-256 verification, and rollback.',
        },
        {
          version: '1.0.0',
          date: '2026-12-21',
          title: 'Launch Release: Full 1.1 Support, Boss Readiness & Bilingual UI',
          summary: 'Shipped Ranch Overview, box-based Breeding Lab, 6 meta teams & 14 boss checks, Base Production & 24h telemetry, Palpagos/World Tree dual maps (with Predator & Bounty layers), 6-stage & Resource/Butcher guides, Palbox & 280 schematics, 290-species + 1,100+ items/recipes Codex, Landscape/Portrait HD Profile Posters & Single-Pal Build Cards, ZH/EN switching, and CNB mirror updates.',
        },
      ],
    };
  }
  if (base.version === '1.0.1') {
    return {
      ...base,
      title: '1.1 Data Calibration, Co-op Isolation & Updater Hardening',
      highlights: [
        '1.1 Pak Data Calibration & Slab Fragments: Fixed 10 skill cooldowns, 6 World Tree skill categories, Blightstar Dragon food amount (0), and 12 unexpanded internal item names; added all 9 Raid Boss Slab Fragments with official sprites so crafting recipes resolve with zero broken links.',
        'Co-op Save Isolation & Parser Hardening: Fixed player/guild scoping on multiplayer saves so teammates\' Pals and progress no longer mix together; added strict bounds and nesting guards in the Oodle/GVAS save parser to reject corrupted or truncated files cleanly.',
        'Local Bridge & Updater Security: Locked bridge origins strictly to the official site, added per-process update session tokens and cache-bypassing manual update checks, enforced fail-closed SHA-256 checks + Zip Slip protection, and expanded automatic rollback on failure.',
      ],
      history: [
        {
          version: '1.0.1',
          date: base.releasedAt || '2026-12-22',
          title: '1.1 Data Calibration, Co-op Isolation & Updater Hardening',
          summary: 'Calibrated 1.1 skill cooldowns/categories, WorldTreeDragon food amount, and item descriptions; added all 9 Raid Boss Slab Fragments with sprites; fixed co-op player/guild scoping and Oodle/GVAS parser bounds; hardened local bridge session tokens, manual update check refresh, SHA-256 verification, and rollback.',
        },
        {
          version: '1.0.0',
          date: '2026-12-21',
          title: 'Launch Release: Full 1.1 Support, Boss Readiness & Bilingual UI',
          summary: 'Shipped Ranch Overview, box-based Breeding Lab, 6 meta teams & 14 boss checks, Base Production & 24h telemetry, Palpagos/World Tree dual maps (with Predator & Bounty layers), 6-stage & Resource/Butcher guides, Palbox & 280 schematics, 290-species + 1,100+ items/recipes Codex, Landscape/Portrait HD Profile Posters & Single-Pal Build Cards, ZH/EN switching, and CNB mirror updates.',
        },
      ],
    };
  }
  const isV1 = base.version === '1.0.0' || !base.title;
  if (!isV1) return base;
  return {
    ...base,
    title: 'Launch Release: Full 1.1 Support, Boss Readiness & Bilingual UI',
    highlights: [
      'Local Read-Only & Incremental Update: Drop your world save folder in the browser (no uploads, never modifies saves); Windows portable downloads only what changed with per-file integrity checks (UI/data patches reload with no restart; full-zip fallback for older builds).',
      'Live Lab Research, Inventory Linkage & Pinyin Search: Reads all 168 Pal Labor Research Lab nodes and real bag/guild/base chest item counts straight from your save, syncing bonuses into base output estimates, cake stock in Breeding, Resource Strategy, and Item Codex; supports Chinese Pinyin search with strict ZH/EN isolation.',
      '280 Calibrated Schematics, Resource Guide & Box Breeding: Calibrated every Epic/Legendary schematic to its exact 1.1 Alpha Boss (with map pin jump), Hard Tower, Oil Rig/World Tree chest, or Arena/Medal shop; paired with Resource & Butcher pipelines and 1,100+ items/recipes/food buffs.',
      'Combat Audits, Dual Interactive Maps, HD Profile Posters & Full ZH/EN: Includes 6 combat teams, 14 boss checks, Palpagos Islands (534 pins incl. 29 Predators & 33 Bounties) & World Tree (60 pins) maps, Landscape/Portrait HD Save Profile Posters & Single-Pal Build Cards (with privacy toggle), instant EN/ZH switching, co-op guild scoping, and Mod save compatibility.',
    ],
    history: [
      {
        version: appVersion,
        date: base.releasedAt || '2026-12-21',
        title: 'Launch Release: Full 1.1 Support, Boss Readiness & Bilingual UI',
        summary: 'Shipped Ranch Overview, box-based Breeding Lab, 6 meta teams & 14 boss checks, Base Production & 24h telemetry, Palpagos/World Tree dual maps (with Predator & Bounty layers), 6-stage & Resource/Butcher guides, Palbox & 280 schematics, 290-species + 1,100+ items/recipes Codex, Landscape/Portrait HD Profile Posters & Single-Pal Build Cards, ZH/EN switching, and CNB mirror updates.',
      },
    ],
  };
}
