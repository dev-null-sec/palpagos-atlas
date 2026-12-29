import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const BUNDLE_PATH = path.join(PUBLIC_DIR, 'data', 'game', 'game_data.json');

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`[bundle-integrity] ${msg}`);
  }
}

const raw = fs.readFileSync(BUNDLE_PATH, 'utf8');
const bundle = JSON.parse(raw);
const sha256 = crypto.createHash('sha256').update(raw).digest('hex');

assert(Array.isArray(bundle.species) && bundle.species.length >= 250, `Expected >=250 species, got ${bundle.species?.length}`);
assert(!bundle.species.some((s) => s.id.includes('_Quest_')), 'Found leaked _Quest_ boss entry in bundle.species');
for (const mustBreed of ['Cowpal', 'SnowTigerBeastMan', 'KingAlpaca_ice', 'Volcanicmonster', 'BadCatGirl']) {
  const sp = bundle.species.find((s) => s.id === mustBreed);
  assert(sp && sp.combiRank < 9000, `Expected valid combiRank (<9000) for ${mustBreed}, got ${sp?.combiRank}`);
  assert(Array.isArray(sp.learnset) && sp.learnset.length >= 6, `Expected populated learnset for ${mustBreed}, got ${sp?.learnset?.length}`);
}
const cowpalSp = bundle.species.find((s) => s.id === 'Cowpal');
assert(cowpalSp && cowpalSp.baseAttack === 50, `Expected Cowpal baseAttack=50 (ShotAttack), got ${cowpalSp?.baseAttack}`);
const wtDragon = bundle.species.find((s) => s.id === 'WorldTreeDragon');
assert(wtDragon && wtDragon.foodAmount === 0, `Expected WorldTreeDragon foodAmount=0 (1.1 pak verified), got ${wtDragon?.foodAmount}`);
const emptyLearnsets = bundle.species.filter((s) => !Array.isArray(s.learnset) || s.learnset.length === 0);
assert(emptyLearnsets.length === 0, `Expected all species to have populated learnsets, empty: ${emptyLearnsets.map((s) => s.id).join(', ')}`);
const actIdSet = new Set(bundle.activeSkills.map((a) => a.id));
for (const sp of bundle.species) {
  for (const ls of sp.learnset || []) {
    assert(actIdSet.has(ls.skillId), `Learnset skill missing from activeSkills: ${sp.id} -> ${ls.skillId}`);
  }
}
const uniqueChildSet = new Set(bundle.uniqueCombos.map((u) => u.child.toLowerCase()));
const leakedUniqueRegular = bundle.species.filter((s) => s.allowRegularBreeding && uniqueChildSet.has(s.id.toLowerCase()));
assert(leakedUniqueRegular.length === 0, `Unique-combo-only species must not have allowRegularBreeding=true: ${leakedUniqueRegular.map((s) => s.id).slice(0, 5).join(', ')}`);
assert(bundle.species.every((s) => typeof s.combiDuplicatePriority === 'number'), 'Every species must include official UE5 combiDuplicatePriority');
assert(Array.isArray(bundle.uniqueCombos) && bundle.uniqueCombos.length >= 200, `Expected >=200 uniqueCombos, got ${bundle.uniqueCombos?.length}`);
assert(Array.isArray(bundle.passives) && bundle.passives.length >= 100 && bundle.passives.length <= 200, `Expected 100..200 pure Pal passives, got ${bundle.passives?.length}`);
assert(!bundle.passives.some((p) => p.id.startsWith('AirDash_') || p.id.includes('_ACC_')), 'Found leaked non-Pal equipment/cut-content passives in bundle.passives');
assert(Array.isArray(bundle.activeSkills) && bundle.activeSkills.length >= 250, `Expected >=250 activeSkills, got ${bundle.activeSkills?.length}`);
assert(Array.isArray(bundle.schematics) && bundle.schematics.length >= 200, `Expected >=200 schematics, got ${bundle.schematics?.length}`);
const ar5 = bundle.schematics.find((s) => s.itemId === 'Blueprint_AssaultRifle_Default5');
assert(ar5 && ar5.dropSourceZh.includes('焰煌') && ar5.dropSourceEn?.includes('Blazamut'), 'Expected calibrated 1-to-1 Boss drop for Assault Rifle Schematic 4');
const bossLinkedSchems = bundle.schematics.filter((s) => Boolean(s.relatedMarkerGuid));
assert(bossLinkedSchems.length >= 20, `Expected >=20 Boss-marker-linked schematics, got ${bossLinkedSchems.length}`);
assert(Array.isArray(bundle.markers) && bundle.markers.length >= 580, `Expected >=580 markers, got ${bundle.markers?.length}`);
const predatorMarkers = bundle.markers.filter((m) => m.type === 'predator_boss');
const bountyMarkers = bundle.markers.filter((m) => m.type === 'bounty_target');
const towerMarkers = bundle.markers.filter((m) => m.type === 'tower_boss');
assert(predatorMarkers.length >= 25, `Expected >=25 predator markers, got ${predatorMarkers.length}`);
assert(bountyMarkers.length >= 30, `Expected >=30 bounty markers, got ${bountyMarkers.length}`);
assert(towerMarkers.length === 8, `Expected exact 8 Tower Boss markers, got ${towerMarkers.length}`);
for (const tm of towerMarkers) {
  assert(typeof tm.recommendedLevel === 'number' && tm.recommendedLevel >= 10 && tm.recommendedLevel <= 70, `Invalid tower level: ${tm.nameZh}`);
  assert(Boolean(tm.speciesId) && Boolean(tm.iconPath), `Tower marker missing partner Pal species/icon: ${tm.nameZh}`);
}
const wtMarkers = bundle.markers.filter((m) => m.regionEn === 'World Tree');
assert(wtMarkers.length >= 40, `Expected >=40 World Tree markers, got ${wtMarkers.length}`);
assert(!wtMarkers.some((m) => m.pixelX <= 0 || m.pixelX >= 2048 || m.pixelY <= 0 || m.pixelY >= 2048), 'Found edge-clamped World Tree marker (check FootOfWorldTree)');

const checkedAssets = new Set();
const missingAssets = [];

function checkRelAsset(relPath) {
  if (!relPath || typeof relPath !== 'string') return;
  const normalized = relPath.replace(/^\.\//, '');
  if (checkedAssets.has(normalized)) return;
  checkedAssets.add(normalized);
  const full = path.join(PUBLIC_DIR, normalized);
  if (!fs.existsSync(full)) {
    missingAssets.push(normalized);
  }
}

for (const sp of bundle.species) checkRelAsset(sp.iconPath);
for (const p of bundle.passives) checkRelAsset(p.iconPath);
for (const sc of bundle.schematics) checkRelAsset(sc.iconPath);
for (const m of bundle.markers) {
  checkRelAsset(m.iconPath);
  assert(
    Number.isFinite(m.pixelX) && Number.isFinite(m.pixelY) && m.pixelX >= 0 && m.pixelX <= 2048 && m.pixelY >= 0 && m.pixelY <= 2048,
    `Marker out of [0..2048] map bounds: ${m.nameZh} (${m.pixelX}, ${m.pixelY})`
  );
}
checkRelAsset(bundle.worldMap?.imagePath);
checkRelAsset('./data/game/tree_map.webp');
checkRelAsset('./data/game/demo_save.json');
checkRelAsset('./data/game/habitats.json');
checkRelAsset('./data/game/encyclopedia_extra.json');
checkRelAsset('./data/game/wave2_reference.json');

const wave2Ref = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'data', 'game', 'wave2_reference.json'), 'utf8'));
assert(Object.keys(wave2Ref.merchantShops || {}).length >= 9, 'Expected >=9 merchant shops in wave2_reference.json');
assert(Object.keys(wave2Ref.palCritics || {}).length === 9, 'Expected all 9 Pal Critic NPCs (A-I) in wave2_reference.json');
assert((wave2Ref.eggGroups || []).length >= 9, 'Expected >=9 Egg groups in wave2_reference.json');
assert((wave2Ref.expeditions || []).length >= 19, 'Expected all 19 1.1 expeditions in wave2_reference.json');
assert((wave2Ref.palSoulUpgrades || []).length === 20, 'Expected all 20 Pal Soul upgrade ranks in wave2_reference.json');
assert((wave2Ref.effigyRanks || []).length === 15, 'Expected all 15 Lifmunk Effigy ranks in wave2_reference.json');
for (const eg of wave2Ref.eggGroups || []) checkRelAsset(eg.iconPath);

const extra = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'data', 'game', 'encyclopedia_extra.json'), 'utf8'));
assert(extra.palExtra && Object.keys(extra.palExtra).length >= 285, `Expected >=285 palExtra entries, got ${Object.keys(extra.palExtra || {}).length}`);
assert(Array.isArray(extra.items) && extra.items.length >= 800, `Expected >=800 item codex entries, got ${extra.items?.length}`);
const extraItemSet = new Set(extra.items.map((x) => x.id));
let extraMissingIconCount = 0;
for (const it of extra.items) {
  if (!it.iconPath) {
    extraMissingIconCount++;
  } else {
    checkRelAsset(it.iconPath);
  }
}
assert(extraMissingIconCount === 0, `Expected 100% item sprite coverage in encyclopedia_extra.json, missing iconPath on ${extraMissingIconCount} items`);
const leakedDummyItems = extra.items.filter(
  (it) =>
    it.rarity >= 90 ||
    it.id === 'SniperRifle_Default' ||
    it.id === 'SkillUnlock_BlackFurDragon' ||
    /^Relic_\d+$/.test(it.id) ||
    String(it.nameZh || '').trim().toLowerCase() === 'zh-hans text' ||
    String(it.nameEn || '').trim().toLowerCase() === 'en text' ||
    String(it.descZh || '').includes('#N/A') ||
    /zh[- ]hans text/i.test(String(it.descZh || '')) ||
    String(it.descZh || '').includes('COMMON_STATUS_RANGE_')
);
assert(leakedDummyItems.length === 0, `Found leaked dummy/placeholder items in encyclopedia_extra.json: ${leakedDummyItems.map((x) => x.id).join(', ')}`);
const badCurrencyMerchants = extra.items.filter(
  (it) => ['Money', 'DogCoin', 'BountyProof_1'].includes(it.id) && Array.isArray(it.merchants) && it.merchants.length > 0
);
assert(badCurrencyMerchants.length === 0, `Currency items must not be tagged as buyable from merchants: ${badCurrencyMerchants.map((x) => x.id).join(', ')}`);
assert(extra.palExtra.SheepBall?.isRideable === false && extra.palExtra.JetDragon?.isRideable === true, 'palExtra must carry accurate isRideable flags');
const unexpandedDescItems = extra.items.filter((it) =>
  /\b(NightLady Dark|KingBahamut Dragon|SweetsSheep Ground|WeaselDragon Fire|Kitsunebi Ice)\b/.test(
    `${it.descZh || ''} ${it.descEn || ''}`
  )
);
assert(unexpandedDescItems.length === 0, `Found unexpanded internal species names in item descriptions: ${unexpandedDescItems.map((x) => x.id).join(', ')}`);
const noneSizePals = Object.entries(extra.palExtra).filter(([, info]) => info.size === 'None');
assert(noneSizePals.length === 0, `Expected no size="None" entries in palExtra (should be "XS"), found ${noneSizePals.length}`);
for (const [spId, info] of Object.entries(extra.palExtra)) {
  for (const d of [...(info.drops || []), ...(info.specialDrops || [])]) {
    assert(extraItemSet.has(d.itemId), `Drop itemId missing from encyclopedia_extra.items: ${spId} -> ${d.itemId}`);
  }
  for (const r of info.ranchDrops || []) {
    assert(extraItemSet.has(r), `Ranch itemId missing from encyclopedia_extra.items: ${spId} -> ${r}`);
  }
}
const requiredSlabFragments = [
  'PalSummon_NightLady_Parts',
  'PalSummon_NightLady_Dark_Parts',
  'PalSummon_KingBahamut_Dragon_Parts',
  'PalSummon_DarkMechaDragon_Parts',
  'PalSummon_LegendDeer_Parts',
  'PalSummon_NightLady_Dark_Parts_2',
  'PalSummon_KingBahamut_Dragon_Parts_2',
  'PalSummon_DarkMechaDragon_Parts_2',
  'PalSummon_LegendDeer_Parts_2',
];
for (const fragId of requiredSlabFragments) {
  assert(extraItemSet.has(fragId), `Missing Raid Boss slab fragment in encyclopedia_extra.items: ${fragId}`);
}
for (const it of extra.items) {
  for (const rec of it.recipes || []) {
    for (const mat of rec.materials || []) {
      assert(extraItemSet.has(mat.itemId), `Recipe ingredient missing from encyclopedia_extra.items: ${it.id} -> ${mat.itemId}`);
    }
  }
}

const demoSave = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'data', 'game', 'demo_save.json'), 'utf8'));
assert(Array.isArray(demoSave.pals) && demoSave.pals.length >= 100, `Expected real demo_save.json with >=100 pals, got ${demoSave.pals?.length}`);
assert(Array.isArray(demoSave.baseCamps) && demoSave.baseCamps.length >= 2, `Expected real demo_save.json with >=2 bases, got ${demoSave.baseCamps?.length}`);
assert(Object.keys(demoSave.guilds?.[0]?.labResearchProgress || {}).length >= 15, 'Expected demo_save.json to contain real Lab research progress');
assert(Object.keys(demoSave.players?.[0]?.inventoryItemCounts || {}).length >= 50, 'Expected demo_save.json to contain real player inventory counts');
assert(demoSave.baseCamps.some((b) => Object.keys(b.storedItemCounts || {}).length >= 50), 'Expected demo_save.json to contain real base chest item counts');

const habitats = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'data', 'game', 'habitats.json'), 'utf8'));
assert(habitats.species && Object.keys(habitats.species).length >= 250, `Expected >=250 habitat species, got ${Object.keys(habitats.species || {}).length}`);

for (const mapIcon of [
  './icons/map/lifmunk_effigy.webp',
  './icons/map/skill_fruit.webp',
  './icons/map/treasure_chest.webp',
  './icons/map/fast_travel.webp',
  './icons/map/note_journal.webp',
  './icons/map/oil_rig.webp',
  './icons/map/base_camp.webp',
]) {
  checkRelAsset(mapIcon);
}

for (const baseIcon of [
  './icons/base/palbox.webp',
  './icons/base/work_stand.webp',
  './icons/base/pal_bed.webp',
  './icons/base/factory.webp',
  './icons/base/furnace.webp',
  './icons/base/generator.webp',
  './icons/base/battery.webp',
  './icons/base/container.webp',
  './icons/base/oil_pump.webp',
  './icons/base/monster_farm.webp',
  './icons/base/breed_farm.webp',
  './icons/base/food_box.webp',
  './icons/base/kitchen.webp',
  './icons/base/farm_block.webp',
  './icons/base/spa.webp',
  './icons/base/buff_beta.webp',
  './icons/base/buff_alpha.webp',
  './icons/base/buff_mining.webp',
  './icons/base/buff_lumber.webp',
  './icons/base/buff_silo.webp',
  './icons/base/buff_fountain.webp',
  './icons/base/buff_flower.webp',
  './icons/base/buff_toolbox.webp',
  './icons/base/buff_cauldron.webp',
  './icons/base/buff_flame.webp',
  './icons/base/buff_stand2.webp',
  './icons/base/buff_stand3.webp',
  './icons/base/buff_clinic.webp',
  './icons/base/buff_ancient_clinic.webp',
  './icons/base/buff_lab.webp',
  './icons/base/buff_tower.webp',
  './icons/base/buff_snowman.webp',
  './icons/base/mat_oil.webp',
  './icons/base/mat_copper.webp',
  './icons/base/mat_coal.webp',
  './icons/base/mat_sulfur.webp',
  './icons/base/mat_quartz.webp',
  './icons/base/mat_hexolite.webp',
  './icons/base/mat_skyore.webp',
  './icons/base/mat_stone.webp',
  './icons/base/mat_wood.webp',
  './icons/base/mat_salad.webp',
  './icons/base/mat_egg.webp',
  './icons/base/mat_paloil.webp',
]) {
  checkRelAsset(baseIcon);
}

assert(missingAssets.length === 0, `Missing referenced assets in public/: ${missingAssets.slice(0, 10).join(', ')}`);

console.log(
  `[bundle-integrity] OK: ${bundle.species.length} species, ${bundle.activeSkills.length} activeSkills, ` +
    `${bundle.schematics.length} schematics, ${bundle.markers.length} markers, ${checkedAssets.size} unique assets verified. ` +
    `game_data.json sha256=${sha256.slice(0, 16)}...`
);
