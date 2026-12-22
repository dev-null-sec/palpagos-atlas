import type { PalElementType } from '@/contracts/game-data';
import type { BreedingPresetCategory } from '@/data/breeding-presets';
import type { CompSlotRole, EndgameBattleCategory } from '@/data/endgame-bosses';
import type { GuideChapterId, PalInvestmentTier } from '@/data/strategy-guide';
import type { TeamTrack } from '@/data/team-presets';

export const BREEDING_PRESET_CAT_EN: Record<BreedingPresetCategory, string> = {
  hot: 'Featured',
  combat: 'Combat DPS',
  work: 'Nocturnal Workers',
  breeding_farm: 'Breeding & Ranch',
  mount: 'Mounts',
  support: 'Turret & Buffers',
};

export const BREEDING_PRESET_EN: Record<string, { label: string; roleTag: string; tip: string }> = {
  combat_world_tree_dragon: {
    label: 'Endgame Apex · Astralym',
    roleTag: '200 Stats · Dual World Tree',
    tip: '1.0/1.1 stat ceiling (200/200/200; cannot be hatched via breeding—two Astralyms hatch Aegidron). Obtain via World Tree Rebirth exchange and apply passives using relic implants & Surgery Table chips.',
  },
  combat_wing_golem_fire: {
    label: 'Iron Guard · Knocklem Ignis',
    roleTag: '+210% Self ATK/DEF',
    tip: 'Partner Skill grants up to +210% self ATK & DEF. Run Double-Edged Blade, Demon God, and Immortal (lifesteal offsets DEF drop); add Serenity via Surgery Table chip.',
  },
  combat_blue_sky_dragon: {
    label: 'Dragon Carry · Shaolong',
    roleTag: 'Dragon Stack · Cross-breed',
    tip: '1.1 Sky Sovereign (cross-breedable). Scales ATK with Dragon allies in party. Run Double-Edged Blade, Demon God, Invader, and Serenity.',
  },
  combat_night_lady_dark: {
    label: 'Nightmare Carry · Bellanoir Libero',
    roleTag: '150 ATK · 2.5× Ult',
    tip: '150 base ATK paired with 2.5× Nightmare Bloom. Double-Edged Blade, Demon God, Siren of the Void, and Serenity for Raid Bosses and hypercarry Dark squads.',
  },
  combat_ice_horse_dark: {
    label: 'Dark Steed · Frostallion Noct',
    roleTag: 'Dark Convert +40%',
    tip: '140/140/135 stats and inherits Legend via Frostallion × Helzephyr. Converts player damage to Dark (+40%) while mounted (also Lv.7 Dark Gathering).',
  },
  combat_black_centaur: {
    label: 'Dual Knight · Necromus',
    roleTag: '145 ATK · Twin Spear',
    tip: 'Twin Spear Flash summons Paladius for a coordinated volley. Double-Edged Blade, Demon God, Legend, and Immortal balance burst with sustain.',
  },
  combat_king_bahamut_dragon: {
    label: 'Magma Raider · Blazamut Ryu',
    roleTag: '150 ATK · Eternal Flame',
    tip: '150 base ATK with Dragon counter bonus (+40%). Double-Edged Blade, Demon God, Eternal Flame, and Serenity for Dragon teams and raid squads.',
  },
  work_monochrome_queen: {
    label: 'Handiwork · Solenne',
    roleTag: 'Dark Lv.8 · Book-free',
    tip: 'Naturally nocturnal Dark type with base Handiwork Lv.8 (no books needed). Breed only Demon Hand + Remarkable Craftsmanship; implant Artisan & Work Slave at the Surgery Table.',
  },
  work_black_metal_dragon: {
    label: 'Mining · Astegon',
    roleTag: 'Dark Lv.7 · 4× Work Speed',
    tip: 'Highest Dark base Mining (Lv.7; maxed at 4★ or 1 book). Skips Vampiric for +245% pure work speed 24/7.',
  },
  work_manticore_dark: {
    label: 'Kindling · Blazehowl Noct',
    roleTag: 'Dark Lv.5 + Books',
    tip: 'Top breedable Dark Kindler (base Lv.5, cap with Applied Books). Never sleeps, freeing all 4 slots for +245% pure work speed.',
  },
  work_ghost_anglerfish: {
    label: 'Watering · Ghangler',
    roleTag: 'Dark Lv.5 + Books',
    tip: 'Top breedable Dark Waterer (base Lv.5, cap with Applied Books). Naturally nocturnal so all 4 slots stack +245% work speed.',
  },
  work_flower_prince: {
    label: 'Planting · Dandilord',
    roleTag: 'Dark Lv.8 · Book-free',
    tip: 'Dark/Grass type with base Planting Lv.8 (no books needed). Never sleeps with 4× pure work speed (+245%).',
  },
  work_hades_bird_electric: {
    label: 'Electricity · Helzephyr Lux',
    roleTag: 'Dark Lv.4 + Books',
    tip: 'Top Dark Electricity generator (base Lv.4, cap with books). Never sleeps, powering multiple oil extractors around the clock.',
  },
  work_ghost_dragon_transport: {
    label: 'Transport · Eidrolon',
    roleTag: 'Dark Pure Lv.6 · +120% SPD',
    tip: 'Highest Dark Transport (Lv.6) with zero distraction jobs. Breed Dimensional Leap, Swift, and Legend; add Runner via Arena chip at the Surgery Table.',
  },
  work_white_deer_dark: {
    label: 'Lumbering · Celesdir Noct',
    roleTag: 'Dark Lv.8 · Book-free',
    tip: 'Naturally nocturnal Dark type with base Lumbering Lv.8 (no books needed). Four pure work speed passives (+245%) 24/7.',
  },
  work_bird_dragon_ice: {
    label: 'Cooling · Vanwyrm Cryst',
    roleTag: 'Dark Lv.2 + Books',
    tip: 'Naturally nocturnal Dark cooler (raise with books). Four pure work speed passives keep fridges frozen through the night.',
  },
  breed_plesiosaur_egg_speed: {
    label: 'Egg Rate · Braloha',
    roleTag: 'Base Egg +50% · Babysitter',
    tip: 'Speeds up all Breeding Farms in base by +50% (4★). Pair Babysitter (+30% egg/hatch), Vampiric, Mastery of Fasting/Serene Mind, and World Tree Nursery.',
  },
  breed_thunder_fluffy_hatch: {
    label: 'Hatch Speed · Dynamoff',
    roleTag: 'Base Hatch +40% · Babysitter',
    tip: 'Speeds up all Egg Incubators in base by +40% (4★). Essential on official/co-op servers without instant hatch timers.',
  },
  breed_cowpal_ranch: {
    label: 'Cake Milk · Mozzarina',
    roleTag: 'Ranch Master + Demon Hand',
    tip: 'Cake foundation (Milk): Ranch Master, Demon Hand, Remarkable Craftsmanship, and Vampiric for nonstop 24/7 Milk supply.',
  },
  breed_chicken_ranch: {
    label: 'Cake Eggs · Chikipi',
    roleTag: 'Ranch Master + Demon Hand',
    tip: 'Cake foundation (Eggs): Ranch Master, Demon Hand, Remarkable Craftsmanship, and Vampiric for nonstop 24/7 Egg supply.',
  },
  breed_soldier_bee_ranch: {
    label: 'Cake Honey · Beegarde',
    roleTag: 'Ranch Master + Demon Hand',
    tip: 'Cake foundation (Honey): Ranch Master, Demon Hand, Remarkable Craftsmanship, and Vampiric so cake ovens never stall.',
  },
  breed_naughty_cat_double_egg: {
    label: 'Double Egg · Grintale',
    roleTag: '75% Double Egg · Philanthropist',
    tip: '75% chance to pick up 2 eggs from 1! Skip combat/work passives: implant Philanthropist at the Surgery Table to condense 116 copies to 4★ fast.',
  },
  breed_sakura_water_boss_egg: {
    label: 'Alpha Egg · Broncherry Aqua',
    roleTag: '55% Alpha Egg · Philanthropist',
    tip: '55% chance picked-up eggs upgrade to Alpha eggs (higher HP). Best carried alongside Grintale; just implant Philanthropist and condense to 4★.',
  },
  mount_jet_dragon: {
    label: 'Air Mount · Jetragon',
    roleTag: 'Fastest Flyer',
    tip: 'Dimensional Leap + Swift + Legend delivers +100% move speed with Eternal Engine (+75% stamina). The open-world flight king.',
  },
  mount_legend_deer: {
    label: 'Shield Mount · Hartalis',
    roleTag: 'Barrier · Triple Jump',
    tip: 'Sacred Shield blocks attacks and grants triple jump. Dimensional Leap, Swift, Legend, and Eternal Engine dominate World Tree & dungeon traversal.',
  },
  mount_poseidon_orca: {
    label: 'Water Mount · Neptilius',
    roleTag: 'Max Swim · Salvage',
    tip: 'Dimensional Leap, King of the Waves, Eternal Engine, and Sleek Stroke (Surgery Table). Essential for ocean salvaging and Oil Rig runs.',
  },
  support_king_whale_turret: {
    label: 'Raid Turret · Panthalus',
    roleTag: 'Base Air Artillery',
    tip: '1 per base (cannot be bred—two Panthalus hatch Aegidron); hovers high to bombard Raid Bosses. Build Double-Edged Blade, Demon God, Immortal, and Serenity via capture + Surgery Table implants/chips.',
  },
  support_monochrome_buff: {
    label: 'Human Core · Solenne',
    roleTag: 'Player ATK +80% · 4 Auras',
    tip: '+80% Player ATK with 5 unique species in party! Breed all 4 player auras: Vanguard, Stronghold Strategist, Reload Master, and Mutant.',
  },
  support_shark_blue_buff: {
    label: 'Player Buffer · Gobfin',
    roleTag: 'Player ATK +20% · 4 Auras',
    tip: 'Counts as a distinct species from Gobfin Ignis so Solenne stays active. Run Vanguard, Stronghold Strategist, Reload Master, and Mutant.',
  },
  support_shark_red_buff: {
    label: 'Player Buffer · Gobfin Ignis',
    roleTag: 'Fire Variant +20% · 4 Auras',
    tip: 'Distinct species from regular Gobfin; completes the +120% player ATK base with all 4 player aura passives.',
  },
  support_snow_peafowl_reload: {
    label: 'Reload Buffer · Frostplume',
    roleTag: 'Reload +50% · 4 Auras',
    tip: 'Core slot 4 for general gunplay (+50% reload speed). Run all 4 player aura passives for crisp gun handling.',
  },
  support_orserk_stack: {
    label: 'Pal Stacker · Orserk',
    roleTag: 'Partner ATK/DEF +150%',
    tip: 'Bullets stack up to 30 hits for +150% ATK & DEF on active Pals. Keep pure survival passives (Guardian Aegis, Diamond Body, Mutant, Stronghold Strategist).',
  },
};

export const SKILL_META_EN: Record<string, { badge: string; verdict: string }> = {
  HolyBlast: {
    badge: 'T0 Fruit',
    verdict: 'Universal nuke: huge multi-hit light pillars under the target. Shreds giant and raid bosses with extreme reliability.',
  },
  FlameFunnel: {
    badge: 'T0 Fruit',
    verdict: 'Top-tier fire-and-forget skill: ultra-fast cast; homing fireballs keep dealing damage and stacking Burn even after swapping Pals.',
  },
  AirBlade: {
    badge: 'T0 Fruit',
    verdict: '8s cooldown staple: instant fan blades that smoothly fill gaps between ultimates so Pal AI never stalls.',
  },
  IceAge: {
    badge: 'T0 Fruit',
    verdict: 'Massive Ice multi-hit spike field mirroring Holy Blast. Essential against Dragon and giant bosses.',
  },
  Psychokinesis: {
    badge: 'T0 Fruit',
    verdict: 'Dark P700 fruit king: strong homing lift and slam burst without the long root of Dark beam skills.',
  },
  DarkLegion: {
    badge: 'T1 Fruit',
    verdict: 'Multi-hit homing Dark orbs with vastly higher real-world hit rate than charging Dark Laser.',
  },
  WallSplash: {
    badge: 'T1 Fruit',
    verdict: 'Water 16s mid-short CD geyser wall; multi-hit ticks melt large Fire targets.',
  },
  SeaGush: {
    badge: 'T1 Fruit',
    verdict: 'Sequential giant water spouts right under the boss, landing full elemental ticks on large Fire targets.',
  },
  BeamSlicer: {
    badge: 'T1 Fruit',
    verdict: 'Dragon 16s mid-CD sweep with delayed second detonation; crisp rotation with minimal animation lock.',
  },
  RangeThunder: {
    badge: 'T1 Fruit',
    verdict: 'Instant 8-way lightning arcs; far safer than Thunderbolt channel and great for both adds and big bosses.',
  },
  RockBeat: {
    badge: 'T1 Fruit',
    verdict: 'Multi-hit Ground spikes beneath the enemy; much steadier against agile targets than line projectiles.',
  },
  RipTide: {
    badge: 'T1 Fruit',
    verdict: 'Water wave converging inward to explode; generous hitbox on mid/large targets and great for applying Wet.',
  },
  CrossWind: {
    badge: 'T1 Fruit',
    verdict: 'Grass 24s targeted cross-slash; quick startup and rarely whiffs.',
  },
  WindBurst: {
    badge: 'T1 Fruit',
    verdict: 'Grass P600 wide-area burst; reliable counter against Ground bosses.',
  },
  FireBall: {
    badge: 'T1 Fruit',
    verdict: 'Heavy wide-area Fire orb for slow or giant targets; swap to Flame Funnel against fast bosses.',
  },
  CommetRain: {
    badge: 'Inherit Only',
    verdict: 'No Skill Fruit exists; must be learned natively or passed via breeding. Huge Dragon meteor barrage.',
  },
  DoubleIcicleThrow: {
    badge: 'Inherit Only',
    verdict: 'No Skill Fruit exists; high-power double homing ice spears passed from Frostallion/Frostallion Noct.',
  },
  Railbolt: {
    badge: 'Inherit Only',
    verdict: 'No Skill Fruit exists; heavy Electric volley obtained only natively or via breeding inheritance.',
  },
  SelfExplosion: {
    badge: 'Trap · Suicide',
    verdict: 'P1200 on paper, but instantly knocks the Pal out. Never equip on endgame fighters.',
  },
  HyperBeam: {
    badge: 'Trap · Lockout',
    verdict: 'Inflated 22.5 paper DPS: massive charge root easily whiffs mobile bosses and eats red telegraphs.',
  },
  SolarBeam: {
    badge: 'Trap · Lockout',
    verdict: 'Same long straight-line channel vulnerability; replace with Wind Burst or Cross Wind.',
  },
  DarkLaser: {
    badge: 'Trap · Lockout',
    verdict: 'Line charge frequently misses and roots your Pal. Prefer Psychokinesis or Dark Legion.',
  },
  HydroPump: {
    badge: 'Trap · Lockout',
    verdict: 'Sluggish wind-up sweep outperformed by Sea Gush and Wall Splash in practice.',
  },
  Thunderbolt: {
    badge: 'Trap · Lockout',
    verdict: 'Long standing charge; swap to Range Thunder or low-CD instant Electric fruits.',
  },
  Inferno: {
    badge: 'Trap · Delayed',
    verdict: 'Slow floor detonation lets agile bosses walk out cleanly; use Flame Funnel instead.',
  },
};

export const PASSIVE_ACQ_FILTER_EN: Record<string, string> = {
  all: 'All Sources',
  surgery: 'Surgery Table',
  world_tree: 'World Tree / Relic',
  mutation: 'Mutation / Shining Relic',
  boss: 'Legend / Raid Only',
  wild: 'Wild / Breeding Pool',
};

export const PASSIVE_ACQ_CHANNEL_EN: Record<string, { shortTag: string; implantNote?: string; method?: string }> = {
  surgery_default: {
    shortTag: 'Surgery · Always On',
    implantNote: 'Built-in Surgery Table recipe (ready once built)',
    method: 'Build the Pal Surgery Table (Tech Lv.38) to implant directly for gold—no need to spend breeding slots on it.',
  },
  surgery_bounty: {
    shortTag: 'Surgery · Bounty Chip',
    implantNote: 'Small Settlement Bounty Officer permanent chip',
    method: 'Trade Bounty Tokens with the Bounty Officer at Small Settlement (74, -487) for a permanent reusable Surgery Table chip.',
  },
  surgery_arena: {
    shortTag: 'Surgery · Arena Chip',
    implantNote: 'Arena permanent chip',
    method: 'Trade Battle Tickets at the Pal Arena (633, 16) for a permanent reusable Surgery Table chip.',
  },
  world_tree_implant: {
    shortTag: 'World Tree / Relic',
    implantNote: 'World Tree wild drop / single-use Ancient Relic implant',
    method: '(1) Catch wild Lv.70–80 World Tree Pals or grab wild huge eggs; (2) Recover Ancient Relics for a one-time Surgery Table implant (not transferable via Yakumo, but breeds normally once obtained).',
  },
  mutation_egg: {
    shortTag: 'Mutation Egg / Relic',
    implantNote: 'Mutation Egg / single-use Shining Relic implant',
    method: '(1) Low-chance Mutation Egg when hatching at a Breeding Farm; (2) Recover Shining Ancient Civilization Relics for a one-time Surgery Table implant (breeds normally afterward).',
  },
  boss_exclusive: {
    shortTag: 'Legend / Raid Exclusive',
  },
  wild_rainbow: {
    shortTag: 'Rare Rainbow Pool',
    method: 'Very rare roll from wild captures, eggs, or breeding. Once you own one seed Pal, carry a 4★ Yakumo to target captures or cross-breed down the tree.',
  },
  wild_random: {
    shortTag: 'Wild / Egg Pool',
    method: 'Standard random passive pool from captures, found eggs, or breeding. Inheritable normally once obtained.',
  },
};

export const PASSIVE_ACQ_BOSS_EN: Record<string, string> = {
  Legend: 'Legend exclusive: comes on wild Jetragon, Frostallion, Paladius, and Necromus; pass down via cross-breeding.',
  Witch: 'Raid exclusive: starts on eggs dropped by defeating Bellanoir Libero; inherit onto Dark/Ice carries.',
  EternalFlame: 'Raid exclusive: starts on eggs dropped by defeating Blazamut Ryu; inherit onto Fire/Electric carries.',
  Invader: 'Raid/Meteor exclusive: from Xenolord raid eggs and alien Pals; inherit onto Dragon/Dark carries.',
  Salvation: 'Endgame exclusive: native to high-tier Neutral/Grass apex Pals; cross-breed to target species.',
  Nushi: 'Fishing boss exclusive: comes on giant Lord-tier aquatic catches; breed down once caught.',
  MiniNushi: 'Big Catch exclusive: comes on trophy-size fishing catches; inheritable via breeding.',
  Rare: 'Lucky exclusive: comes on glowing giant Lucky Pals in the wild; inheritable via breeding.',
  Alien: 'Meteor event exclusive: found on alien Pals spawning around fallen meteors.',
  ElementBoost_Fire_2_PAL: 'Alpha innate: found on Blazamut and high-tier Fire alphas; inheritable.',
  ElementBoost_Aqua_2_PAL: 'Alpha innate: found on Jormuntide; inheritable.',
  ElementBoost_Thunder_2_PAL: 'Alpha innate: found on Orserk; inheritable.',
  ElementBoost_Leaf_2_PAL: 'Alpha innate: found on Lyleen; inheritable.',
  ElementBoost_Ice_2_PAL: 'Alpha innate: found on Frostallion; inheritable.',
  ElementBoost_Earth_2_PAL: 'Alpha innate: found on Anubis; inheritable.',
  ElementBoost_Dark_2_PAL: 'Alpha innate: found on Necromus; inheritable.',
  ElementBoost_Dragon_2_PAL: 'Alpha innate: found on Jetragon; inheritable.',
  ElementBoost_Normal_2_PAL: 'Alpha innate: found on Paladius; inheritable.',
};

export const WORK_BOOK_CHANNEL_EN: Array<{ title: string; tag: string; summary: string; tip: string }> = [
  {
    title: 'Feybreak & Outer Island Supply Drops',
    tag: 'Best Solo Source',
    summary: 'Supply crates landing on Feybreak and outer endgame islands drop Applied Technique Books at a very high rate.',
    tip: 'On solo/custom worlds, lower the Meteor/Supply Drop interval to double your farm speed.',
  },
  {
    title: 'Ocean Magnet Salvaging',
    tag: 'Water Mount Farm',
    summary: 'Ride a fast water mount (like Neptilius) through deep Feybreak ocean salvage points for books and rare materials.',
    tip: 'Bring a 4★ Jellroy (+95% salvage loot) to dramatically boost every pull.',
  },
  {
    title: 'Faction Camps & Tier III–V Treasure Maps',
    tag: 'High-Tier Chests',
    summary: 'Clear high-level faction camps for Rare/Epic/Legendary treasure maps; dug-up chests frequently contain work books.',
    tip: 'Pair with a 4★ Mimog to unlock Copper/Silver/Gold chests without keys on the way.',
  },
  {
    title: 'Pal Critic NPCs (Guaranteed)',
    tag: 'Early Must-Do',
    summary: 'Show the requested Pal to Pal Critic NPCs near fast travel points for guaranteed one-time Applied Technique Books.',
    tip: 'Clear these early when short on Handiwork, Kindling, or Mining books with zero RNG.',
  },
  {
    title: 'Expeditions, Arena & Dungeons',
    tag: 'Idle Supplement',
    summary: 'High-tier Expedition stations, Feybreak/World Tree dungeon end chests, and Arena exchanges steadily top up books.',
    tip: 'Feed books first to naturally nocturnal Dark workers (Blazehowl Noct, Ghangler, Helzephyr Lux, Eidrolon).',
  },
];

export const FRUIT_ORCHARD_EN: Record<
  PalElementType,
  { seedHint: string; targets: Record<string, string> }
> = {
  Normal: { seedHint: 'Plant any Neutral fruit (e.g. Air Blade / Air Cannon)', targets: { HolyBlast: 'Holy Blast (T0)' } },
  Fire: { seedHint: 'Plant any Fire fruit (e.g. Ignis Blast / Fire Ball)', targets: { FlameFunnel: 'Flame Funnel (T0)' } },
  Ice: {
    seedHint: 'Plant any Ice fruit (e.g. Icicle Cutter / Blizzard Spike)',
    targets: { IceAge: 'Ice Age (T0)', DiamondFall: 'Diamond Rain' },
  },
  Dark: {
    seedHint: 'Plant any Dark fruit (e.g. Nightmare Ball / Dark Legion)',
    targets: { Psychokinesis: 'Psychokinesis (T0)', DarkLegion: 'Dark Legion (T1)' },
  },
  Water: {
    seedHint: 'Plant any Water fruit',
    targets: { SeaGush: 'Sea Gush (T1)', WallSplash: 'Wall Splash (T1)' },
  },
  Dragon: { seedHint: 'Plant any Dragon fruit', targets: { BeamSlicer: 'Beam Slicer (T1)' } },
  Electricity: { seedHint: 'Plant any Electric fruit', targets: {} },
  Leaf: { seedHint: 'Plant any Grass fruit', targets: {} },
  Earth: { seedHint: 'Plant any Ground fruit', targets: {} },
};

export const TEAM_TRACK_EN: Record<TeamTrack, { label: string; desc: string }> = {
  human: {
    label: 'Player-DPS Track',
    desc: 'Every slot amplifies player weapon damage and reload speed—no Pal carry mixed in.',
  },
  pal: {
    label: 'Pal-DPS Track',
    desc: 'Drops personal player damage to maximize carry Pal power and keep stacks alive.',
  },
};

export const DROP_BOOST_EN: Record<string, { label: string; boost: string; note: string }> = {
  Normal: { label: 'Neutral', boost: 'Up to +160%', note: 'Katress also gives 50% sphere save—top pick for Sacred Water / Dog Coins.' },
  Fire: { label: 'Fire', boost: 'Up to +160%', note: 'Faleris Aqua doubles as a fast flying mount.' },
  Electricity: { label: 'Electric', boost: 'Up to +160%', note: 'Both scorpions add +10% player defense.' },
  Dark: { label: 'Dark', boost: '+80%', note: 'Also boosts flight speed.' },
  Ice: { label: 'Ice', boost: '+80%', note: 'Doubles as fast flying mount.' },
  Dragon: { label: 'Dragon', boost: '+80%', note: 'Great for farming high-tier Dragon mobs.' },
  Water: { label: 'Water', boost: '+80%', note: 'Doubles as double-jump land mount.' },
  Leaf: { label: 'Grass', boost: '+80%', note: 'Grass mob drop boost.' },
  Earth: { label: 'Ground', boost: '+80%', note: 'Drops seeds when grazing at Ranch.' },
};

export const FARMING_CAT_EN: Record<string, string> = {
  配种与捡蛋必备: 'Breeding & Egg Pickup Essentials',
  解体与特产: 'Butchering & Ore Specialties',
  钓鱼与打捞: 'Fishing & Salvaging',
  探索与减重: 'Exploration & Weight Reduction',
};

export const FARMING_INVEST_EN: Record<string, string> = {
  '抓/生满 4★ 浓缩即可': 'Catch/hatch to 4★ only',
  '抓满 4★ 浓缩即可': 'Catch & condense to 4★',
  '单只即用，无需浓缩': '1 copy works (no condensing)',
  '4★ + 育婴师/吸血鬼': '4★ + Babysitter/Vampiric',
  '可兼打工/坐骑': 'Doubles as worker/mount',
};

export const FARMING_UTILITY_EN: Record<string, { roleTag: string; effect: string }> = {
  NaughtyCat: {
    roleTag: '75% Double Egg',
    effect: 'Up to 75% chance to pick up 2 eggs from 1 (non-stacking). Doubles egg output from Veggie Cakes.',
  },
  SakuraSaurus_Water: {
    roleTag: '55% Alpha Egg',
    effect: 'Up to 55% chance picked-up eggs become Alpha eggs with higher HP. Best paired with Grintale.',
  },
  Plesiosaur: {
    roleTag: 'Base Egg Rate +50%',
    effect: 'Speeds up all Breeding Farms in base by 20–50% (non-stacking). Add Babysitter for another +30% egg/hatch speed.',
  },
  ThunderFluffyBird: {
    roleTag: 'Base Hatch +40%',
    effect: 'Speeds up all Egg Incubators in base by 20–40% (non-stacking). Must-have when instant hatch is off.',
  },
  GrimGirl: {
    roleTag: 'Butcher Loot +200%',
    effect: 'Increases Butcher Knife drop count by 100–200% (non-stacking) when culling breedstock for boss cores.',
  },
  BlackPuppy: {
    roleTag: 'Chromite +200%',
    effect: 'Scans nearby Chromite nodes and boosts Chromite mining drops by up to +200%.',
  },
  BlackMetalDragon: {
    roleTag: 'Ore DMG 3300% · +300%',
    effect: 'Massive mounted ore damage and up to +300% Ore yield, while doubling as a top Dark miner.',
  },
  JellyfishGhost: {
    roleTag: 'Salvage Loot +95%',
    effect: 'Up to +95% items from ocean magnet salvaging, including Applied Books and endgame mats.',
  },
  JellyfishFairy: {
    roleTag: 'Fishing Loot +95%',
    effect: 'Up to +95% items from fishing, including World Tree Sacred Water spots.',
  },
  MimicDog: {
    roleTag: 'Keyless Chests',
    effect: 'Unlocks standard Copper, Silver, and Gold locked chests without keys while active.',
  },
  CatBat: {
    roleTag: 'Treasure Radar',
    effect: 'Emits sonar pulses revealing nearby dungeons, chests, and salvage debris.',
  },
  VolcanicMonster_Ice: {
    roleTag: 'Ore Weight -65%',
    effect: 'Cuts all ore weight in inventory by up to 65% (non-stacking) while hauling Chromite or Quartz.',
  },
  PlantSlime: {
    roleTag: 'Lumber +50% · -60% WT',
    effect: 'Boosts logging damage and reduces carried wood weight for early base building.',
  },
  PinkCat: {
    roleTag: 'Carry Cap +200',
    effect: 'Flat +100–200 carry capacity while in party (non-stacking) for effortless early hauling.',
  },
};

export interface TeamPresetEnEntry {
  trackLabel: string;
  shortLabel: string;
  title: string;
  archetypeTag: string;
  mathTag: string;
  mathSummary: string;
  summary: string;
  rotation: string;
  caveat: string;
  members: Array<{
    roleLabel: string;
    why: string;
    flexTitle?: string;
    flexOptions?: Record<string, { tag: string; why: string }>;
  }>;
}

export const TEAM_PRESET_EN: Record<string, TeamPresetEnEntry> = {
  human_monochrome_element: {
    trackLabel: 'Player-DPS',
    shortLabel: 'Solenne Dual-Gobfin Swap',
    title: 'Solenne Dual-Gobfin · Element-Swap Player DPS',
    archetypeTag: '3 Core + 2 Flex',
    mathTag: 'Partner ATK +170% · Base 3.20–4.05×',
    mathSummary: 'Solenne (+80%) + Gobfin (+20%) + Gobfin Ignis (+20%) + Summon Convert (+50%) = +170% partner ATK (+50% from 5× Vanguard): 3.20× additive / 4.05× multiplicative base, beating legacy 4-Gobfin + Frostallion Noct (+120%). Add +40% element-counter buffer for ~6.08–8.51× on weakness.',
    summary: 'Locks Solenne, Gobfin, and Gobfin Ignis (+120% base). Swap slots 4 & 5 directly below to match any boss weakness with +50% conversion and +40% counter amp.',
    rotation: 'Pick the boss-weakness converter and counter buffer below → summon the converter (+50% & keeps mount slot free) → unload with endgame guns.',
    caveat: 'Requires 5 distinct species for Solenne (+80%); Gobfin and Gobfin Ignis count separately. Both additive and multiplicative estimates are shown.',
    members: [
      { roleLabel: 'Core · Player ATK +80%', why: 'Boosts player ATK by 30–80% when all 5 party Pals are distinct species (non-stacking).' },
      { roleLabel: 'Gobfin · Player ATK +20%', why: 'Distinct from Gobfin Ignis, preserving Solenne while stacking +20% player ATK.' },
      { roleLabel: 'Gobfin Ignis · ATK +20%', why: 'Fire variant counts separately to finish the +120% player ATK foundation.' },
      {
        roleLabel: 'Flex Converter (7 choices)',
        why: 'Summon to convert player attacks and boost elemental damage by 30–50% without mounting.',
        flexTitle: 'Match Boss Weakness Element',
        flexOptions: {
          FoxMage: { tag: 'Fire', why: 'Converts attacks to Fire (+30–50%). Great vs Ice & Grass.' },
          FoxMage_Dark: { tag: 'Dark', why: 'Converts attacks to Dark (+30–50%). Great vs Neutral.' },
          IceWitch: { tag: 'Ice', why: 'Converts attacks to Ice (+30–50%). Great vs Dragon.' },
          StuffedShark: { tag: 'Water', why: 'Converts attacks to Water (+30–50%). Great vs Fire.' },
          ScorpionMan_Electric: { tag: 'Elec', why: 'Converts attacks to Electric (+30–50%). Great vs Water.' },
          Anubis: { tag: 'Ground', why: 'Converts attacks to Ground (+30–50%). Great vs Electric.' },
          GrassMinotaur: { tag: 'Grass', why: 'Converts attacks to Grass (+30–50%). Great vs Ground.' },
        },
      },
      {
        roleLabel: 'Flex Counter / Shield',
        why: 'Match a +40% elemental counter buffer to your converter, or slot Silvegis for safety.',
        flexTitle: 'Match Counter or Survival',
        flexOptions: {
          StuffedShark_Fire: { tag: 'Fire +40%', why: 'Fire counter DMG +25–40% plus weapon weight reduction (60–100%).' },
          KendoFrog_Dark: { tag: 'Dark +40%', why: 'Dark counter DMG +25–40% with leap mobility.' },
          VolcanoDragon_Ice: { tag: 'Ice +40%', why: 'Ice counter DMG +25–40%; pairs with Icelyn to melt Dragons.' },
          CaptainPenguin_Black: { tag: 'Water +40%', why: 'Water counter DMG +25–40%; pairs with Finsider vs Fire.' },
          Kirin: { tag: 'Elec +40%', why: 'Electric counter DMG +25–40%; pairs with Prixter Lux vs Water.' },
          TentacleTurtle_Ground: { tag: 'Gnd +40%', why: 'Ground counter DMG +25–40% plus -100% sulfur/coal weight.' },
          PinkRabbit_Grass: { tag: 'Grass +40%', why: 'Grass counter DMG +25–40% plus faster weapon bench crafting.' },
          Umihebi_Fire: { tag: 'Burn +65%', why: 'Deals +50–65% damage to Burned targets and resists lava.' },
          WhiteShieldDragon: { tag: 'Shield', why: 'Cuts shield recharge delay 30–60% and damage taken 65–80%.' },
        },
      },
    ],
  },
  human_monochrome_gun: {
    trackLabel: 'Player-DPS',
    shortLabel: 'Solenne Universal Gun',
    title: 'Solenne Dual-Gobfin · Universal Reload Gun Squad',
    archetypeTag: '4 Core + 1 Flex',
    mathTag: 'Partner ATK +120% · Weapon +35% / Reload +50%',
    mathSummary: 'Solenne (+80%) + Gobfin (+20%) + Gobfin Ignis (+20%) + 5× Vanguard (+50%) = 2.70× base, layered with Frostplume +50% reload and a flexible weapon/shield slot (e.g. Energy +35% → ~3.65× regardless of boss element).',
    summary: 'Best all-purpose gun squad when you do not want to swap elements between bosses. Slot 5 flexes to match your main weapon or survival needs.',
    rotation: 'Keep all 4 core buffers in party for constant +120% ATK & +50% reload, flexing slot 5 for Energy amp, last-round burst, or Silvegis shield.',
    caveat: 'All 5 slots act as backline buffers; slot Holy Blast, Flame Funnel, and Air Blade fruits only if you ever summon one.',
    members: [
      { roleLabel: 'Core · Player ATK +80%', why: 'Boosts player ATK by 30–80% with 5 distinct species (non-stacking).' },
      { roleLabel: 'Gobfin · Player ATK +20%', why: 'Adds +20% player ATK plus 4 player aura passives.' },
      { roleLabel: 'Gobfin Ignis · ATK +20%', why: 'Distinct Fire variant adding another +20% player ATK.' },
      { roleLabel: 'Reload · Speed +50%', why: 'Increases player weapon reload speed by 20–50% (non-stacking).' },
      {
        roleLabel: 'Flex Weapon / Survival',
        why: 'Swap freely based on your main firearm or boss pressure.',
        flexTitle: 'Match Weapon or Survival',
        flexOptions: {
          WhiteAlienDragon: { tag: 'Energy +35%', why: 'Energy weapon damage +10–35% (non-stacking).' },
          DarkAlien: { tag: 'Last +160%', why: 'Last round of automatic magazines deals +100–160% damage.' },
          WhiteShieldDragon: { tag: 'Shield 80%', why: 'Shield delay -30–60% and damage reduction 65–80%.' },
          ClownRabbit: { tag: 'Low HP +50%', why: 'Below 50% HP triggers a shockwave and +30–50% player ATK.' },
          Eagle: { tag: 'Glide Shoot', why: 'High-speed glider allowing right-hand firearm use mid-air.' },
        },
      },
    ],
  },
  pal_wing_golem_fire: {
    trackLabel: 'Pal-DPS',
    shortLabel: 'Knocklem Ignis Iron',
    title: 'Knocklem Ignis · Stress-Free Solo Fire Squad',
    archetypeTag: '4 Core + 1 Flex',
    mathTag: 'Self +210% ATK/DEF · 30 Stacks +150%',
    mathSummary: 'Iron Guard mode (+210% self ATK/DEF = 3.10×) + Orserk 30 stacks (+150% ATK/DEF = 2.50×) + Celesdir Noct (+80% Pal ATK) + Fire Aura (+30%), running Flame Cutter + Holy Blast + Flame Funnel to drop slow Inferno.',
    summary: 'The easiest solo carry team for Hard Towers, daily bosses, and raids. Defaults to Silvegis shield for zero-stress clears; swap to Jormuntide Ignis for speedruns.',
    rotation: 'Tap-fire rapid rounds to max Orserk 30 stacks → deploy Knocklem Ignis, activate Iron Guard, and cycle Flame Cutter, Holy Blast, and Flame Funnel.',
    caveat: 'All 4 supports use pure defensive/player-safety passives (zero player ATK/reload). Against Fire-resistant foes, feed Knocklem Ignis counter Skill Fruits.',
    members: [
      { roleLabel: 'Sole Carry · +210%', why: 'Self-buffs ATK/DEF +210%; Flame Cutter + Flame Funnel + Holy Blast outperform slow Inferno.' },
      { roleLabel: 'Stacker · +150% ATK/DEF', why: 'Gunfire/drones build up to 30 stacks granting +150% ATK & DEF to active Pals.' },
      { roleLabel: 'Berserk · Pal ATK +80%', why: 'Active Pal loses HP over time for +40–80% ATK, easily offset by Immortal lifesteal.' },
      { roleLabel: 'Aura · Fire ATK +30%', why: 'Passive +15–30% Fire Pal ATK with no weakness requirement.' },
      {
        roleLabel: 'Flex Safety / Speedrun',
        why: 'Keep Silvegis for comfy clears or swap in Fire multipliers for speedruns.',
        flexTitle: 'Safety vs Speedrun',
        flexOptions: {
          WhiteShieldDragon: { tag: 'Shield', why: 'Cuts shield delay 30–60% and damage taken 65–80% so stacks never reset.' },
          Umihebi_Fire: { tag: 'Burn +65%', why: '+50–65% damage to Burned targets and lava immunity.' },
          StuffedShark_Fire: { tag: 'Fire +40%', why: 'Extra +25–40% Fire counter damage vs Ice/Grass bosses.' },
        },
      },
    ],
  },
  pal_dark_burst: {
    trackLabel: 'Pal-DPS',
    shortLabel: 'Poison Bellanoir',
    title: 'Bellanoir Libero · 1.1 Poison Debuff Nuke',
    archetypeTag: '4 Core + 1 Flex',
    mathTag: 'Poison +65% · Boss ATK -80% · CD -50%',
    mathSummary: 'Endgame raid & Astralym meta: apply Poison via arrows/Dandilord → Prixter (+65% Poison DMG) + Bakemi (-80% enemy ATK!) + Orserk (+150% ATK/DEF) + Lapure (-50% Partner Skill CD for nonstop 2.5× Nightmare Bloom).',
    summary: 'Unbeatable offense + survival: Bakemi cuts poisoned boss damage by 80% to eliminate one-shots while Lapure halves Nightmare Bloom cooldown.',
    rotation: 'Apply Poison with triple Poison Arrows and build Orserk 30 stacks → spam Bellanoir Libero Nightmare Bloom, Holy Blast, and Psychokinesis (recall every ~15s to prevent AI stalls).',
    caveat: 'All 4 supports avoid player ATK passives. Against poison-immune foes, swap Prixter/Bakemi for Celesdir Noct (+80% Pal ATK), Silvegis, or Dark counter.',
    members: [
      { roleLabel: 'Sole Carry · 2.5× Ult', why: '150 ATK + 2.5× Nightmare Bloom paired with Holy Blast & Psychokinesis, firing twice as often with Lapure.' },
      { roleLabel: 'Stacker · +150% ATK/DEF', why: 'Bullets/drones stack to 30 hits for +150% active Pal ATK & DEF.' },
      { roleLabel: 'Poison Amp · +65%', why: 'Boosts team damage vs poisoned targets by 50–65% (non-stacking).' },
      { roleLabel: 'Safety God · ATK -80%', why: 'Reduces poisoned enemy attack by 40–80%—eliminates Supreme one-shots.' },
      {
        roleLabel: 'Flex CD / ATK / Shield',
        why: 'Defaults to Lapure for halved cooldown; flex to Celesdir Noct, Silvegis, or Hoocrates.',
        flexTitle: 'CD / Berserk / Shield / Dark',
        flexOptions: {
          SleeveRabbit: { tag: 'CD -50%', why: 'Cuts allied Partner Skill cooldowns by 10–50% for rapid Nightmare Bloom casts.' },
          WhiteDeer_Dark: { tag: 'Pal +80%', why: 'Boosts active Pal ATK by 40–80% for speedruns.' },
          WhiteShieldDragon: { tag: 'Shield 80%', why: 'Blocks 65–80% damage so you never drop 30 stacks.' },
          WizardOwl: { tag: 'Dark +30%', why: 'Unconditional +15–30% Dark Pal ATK.' },
        },
      },
    ],
  },
  pal_dragon_blue_sky: {
    trackLabel: 'Pal-DPS',
    shortLabel: 'Shaolong Multi-Dragon',
    title: 'Shaolong · Multi-Dragon Burst Rotation',
    archetypeTag: '4 Core + 1 Flex',
    mathTag: '4-Dragon Stack +32% · Dragon +40%',
    mathSummary: 'All 5 slots Dragon-type: Shaolong gains +32% ATK from 4 Dragon allies, Eidrolon gains +24% attack speed, stacked with Elphidran/Quivern (+30% Dragon ATK) and Orserk (+150% ATK/DEF).',
    summary: 'Pure Pal rotation with nonstop aerial pressure and AoE coverage, cycling Shaolong and Eidrolon through cooldown windows.',
    rotation: 'Tap-fire to keep Orserk at 30 stacks → burst with Shaolong (Drain Storm, Holy Blast, Air Blade) → swap to Eidrolon or slot 5 Dragon sub-DPS.',
    caveat: 'Keep slot 5 Dragon-type to hold full +32% ATK / +24% SPD stacks. Swap in Ice Age or Psychokinesis fruits for specific boss weaknesses.',
    members: [
      { roleLabel: 'Main Carry · Dragon Stack', why: '+32% ATK from 4 Dragon allies at 4★; Drain Storm, Holy Blast, and 8s Air Blade.' },
      { roleLabel: 'Sub-DPS · Dragon/Dark', why: '+24% attack speed from 4 Dragon allies; smooth Beam Slicer + Air Blade cycle.' },
      { roleLabel: 'Aura · Dragon ATK +30%', why: 'Passive +15–30% Dragon Pal ATK with pure defensive passives.' },
      { roleLabel: 'Stacker · +150% ATK/DEF', why: 'Up to 30 bullet hits grant +150% ATK & DEF to active Pals.' },
      {
        roleLabel: 'Flex Dragon Sub / Shield',
        why: 'Retains full 5-Dragon stack while flexing between burst, shield, or speed.',
        flexTitle: 'Must stay Dragon-type',
        flexOptions: {
          KingBahamut_Dragon: { tag: 'Drgn +40%', why: '150 ATK with +25–40% Dragon counter damage vs Dark bosses.' },
          WhiteShieldDragon: { tag: 'Shield', why: 'Dragon-type so stacks never drop, plus 80% shield DR!' },
          JetDragon: { tag: 'Air Mount', why: 'Top traversal speed plus Beam Comet burst without breaking Dragon count.' },
        },
      },
    ],
  },
  pal_dual_centaur: {
    trackLabel: 'Pal-DPS',
    shortLabel: 'Dual-Knight Volley',
    title: 'Necromus & Paladius · Dual-Knight Volley Squad',
    archetypeTag: '4 Core + 1 Flex',
    mathTag: 'Twin Summon · Triple Pal Amp',
    mathSummary: 'Necromus (145 ATK) and Paladius (145 DEF) summon each other for twin-spear volleys, amplified by Celesdir Noct (+80% Pal ATK) and Orserk (+150% ATK/DEF).',
    summary: 'Pure mounted Pal synergy (no Solenne): chain dual-knight summons for double Legendary burst inside every cooldown window.',
    rotation: 'Keep Orserk at 30 stacks → ride Necromus for Twin Spear Flash (summons Paladius) → swap immediately to Paladius for Spear Charge (summons Necromus).',
    caveat: 'Both knights must run Immortal lifesteal to offset Celesdir Noct HP drain; fill non-exclusive slots with Holy Blast and Air Blade / Ice Age.',
    members: [
      { roleLabel: 'Main Knight · Summon Paladius', why: '145 ATK, double jump, Twin Spear Flash summons Paladius with Holy Blast + Air Blade.' },
      { roleLabel: 'Co-Knight · Summon Necromus', why: '145 DEF, triple jump, Spear Charge summons Necromus with Holy Blast + Ice Age.' },
      { roleLabel: 'Berserk · Pal ATK +80%', why: '+40–80% active Pal ATK at the cost of steady HP drain.' },
      { roleLabel: 'Stacker · +150% ATK/DEF', why: 'Rapid gunfire holds 30 stacks for +150% twin-volley ATK & DEF.' },
      {
        roleLabel: 'Flex Aura / Shield',
        why: 'Lean into Dark spear, Neutral spear, or Silvegis survival.',
        flexTitle: 'Dark / Neutral / Shield',
        flexOptions: {
          WizardOwl: { tag: 'Dark +30%', why: 'Passive +15–30% Dark ATK for Necromus volleys.' },
          WoolFox: { tag: 'Neutral +30%', why: 'Passive +15–30% Neutral ATK for Paladius volleys.' },
          WhiteShieldDragon: { tag: 'Shield', why: '65–80% shield DR prevents dying during knight swaps.' },
        },
      },
    ],
  },
};

export const ENDGAME_CAT_EN: Record<EndgameBattleCategory, { label: string; modeTag: string; desc: string }> = {
  tower_hard: {
    label: 'Hard Towers',
    modeTag: '5-Pal Party · 10-Min Timer',
    desc: 'Lv.72–80 Hard Tower Bosses (460K–570K HP). Fresh Lv.80 players with a solid elemental 5-Pal team can clear them one by one for Legendary schematics and Tower cosmetics.',
  },
  raid_slab: {
    label: 'Raid Slabs',
    modeTag: '15-Pal Base Army · Altar',
    desc: 'Base Summoning Altar 15-Pal army battles. Normal slabs focus on elemental counters; Ultra slabs carry 80–91.5% damage reduction and 800–1300% ATK, demanding maxed endgame armies.',
  },
  world_endgame: {
    label: 'World Tree & Supreme',
    modeTag: 'Story Normal vs Lv.100/120 Supreme',
    desc: 'Panthalus and Astralym split into Normal story clears vs Hard (Lv.100) & Supreme (Lv.80/120, 48M–64M HP). Fresh Lv.80 clears Normal; Hard/Supreme demand fully souled, awakened endgame squads.',
  },
};

export const COMP_ROLE_EN: Record<CompSlotRole, string> = {
  dps_pal: 'Main Carry',
  player_buffer: 'Player Buffer',
  pal_support: 'Support / Shield',
};

export const ENDGAME_COMP_EN: Record<string, { label: string; styleTag: string; summary: string; slotNotes?: string[]; slotTags?: string[] }> = {
  comp_danfeng_iron: {
    label: 'Knocklem Ignis Fire (Comfiest Solo)',
    styleTag: 'Pal Carry Squad',
    summary: 'Self-buffing +210% ATK/DEF with Immortal sustain, backed by Orserk 30 stacks and Silvegis 80% shield.',
    slotTags: ['Iron Carry', '30-Stack +150%', '80% Shield DR', 'Fire +30% Aura', 'Partner CD -50%'],
    slotNotes: [
      'Double-Edged Blade, Demon God, Immortal, Serenity + Flame Funnel / Holy Blast',
      'Backline only; build 30 stacks via gunfire or drones',
      'Prevents player deaths from resetting 30 stacks',
      'Fire ATK +30% aura (flex: Jormuntide Ignis / Celesdir Noct)',
      'Cuts Iron Guard and Ult downtime',
    ],
  },
  comp_poison_bellanoir: {
    label: '1.1 Poison Bellanoir Libero (Burst)',
    styleTag: 'Pal Carry Squad',
    summary: 'Poison arrow + Bakemi (-80% boss ATK) + Prixter (+65% Poison DMG) + Lapure (-50% CD) for safe, nonstop Nightmare Bloom spam.',
    slotTags: ['Poison Carry', '30-Stack +150%', 'Poison +65%', 'Boss ATK -80%', 'Partner CD -50%'],
    slotNotes: [
      'Lv.80 + 4★ + max souls + Awakening with Holy Blast / Psychokinesis',
      'Pure defensive passives; tap-fire to hold 30 stacks',
      '+65% team damage vs poisoned targets',
      'Cuts poisoned boss attack by 80% to stop one-shots',
      'Halves Partner Skill CD (flex: Silvegis)',
    ],
  },
  comp_legend_deer: {
    label: 'Awakened Hartalis Barrier (Astralym Pick)',
    styleTag: 'Pal Carry Squad',
    summary: 'Sacred Shield + teleport Light Rain burst, then recall to dodge star bombardments—safest clear vs Hard/Supreme Astralym.',
    slotTags: ['Awakened Carry', '30-Stack +150%', '80% Shield DR', 'Boss ATK -80%', 'Partner CD -50%'],
    slotNotes: [
      'Hard/Supreme require max souls, Awakening, IVs, and Double-Edged Blade / Demon God',
      'Sustained gunfire stacks 30 hits to amp Light Rain',
      'Mandatory 4★ shield safety for endgame pressure',
      'Use Poison Arrows to cut Astralym ATK by 80%',
      'Speeds up Barrier & Light Rain cycle',
    ],
  },
  comp_dual_worldtree: {
    label: '1.1 Dual Astralym Swap (Endgame Apex)',
    styleTag: 'Pal Carry Squad',
    summary: 'After hatching two 4★ max-soul Astralyms, alternate ultimates nonstop to eliminate cooldown downtime.',
    slotTags: ['Astralym #1', 'Astralym #2', '30-Stack +150%', '80% Shield DR', 'Boss ATK -80%'],
    slotNotes: [
      '200 base stat ceiling; recall after Ult to swap to #2',
      'Second maxed Astralym (or Awakened Hartalis placeholder)',
      'Keeps 30 stacks active for dual-dragon nukes',
      '80% shield DR protects stack uptime',
      'Poison Arrows + Bakemi cuts Lv.100/120 burst',
    ],
  },
  comp_whale_human_elec: {
    label: 'Player-DPS Electric Swap (Sea/Air Pick)',
    styleTag: 'Player-DPS Squad',
    summary: 'Panthalus is pure Water in sea/air where grounded Pals drown in tsunamis; Prixter Lux + Univolt + Plasma Cannon kiting is safest.',
  },
  comp_whale_air_elec: {
    label: 'Mounted Helzephyr Lux Air Squad',
    styleTag: 'Pal Carry Squad',
    summary: 'Ride Helzephyr Lux up tsunami updrafts to dodge twin water rings and punish landings (never bring grounded Electric turrets).',
    slotTags: ['Air Elec Carry', 'Sub Air Carry', 'Elec +40%', '80% Shield DR', 'Boss ATK -80%'],
    slotNotes: [
      'Hover above tsunamis with Electric conversion & ranged skills',
      'Swap mid-air if primary gets low—never touch the water rings',
      'Backline +40% Electric counter amp vs Water',
      'Prevents homing bubble pop one-shots',
      'Optional Poison Arrow safety against 48.65M HP Supreme',
    ],
  },
  comp_dragon_bluesky: {
    label: 'Shaolong Multi-Dragon (vs Dark)',
    styleTag: 'Pal Carry Squad',
    summary: 'High-tempo Dragon rotation tailored for Victor and Saya Hard Towers.',
    slotTags: ['Shaolong Carry', 'Jetragon Sub', '30-Stack +150%', '80% Shield DR', 'Partner CD -50%'],
    slotNotes: [
      'Fast Dragon carry backed by Orserk and Silvegis',
      'Swap between bursts and recall right after Ult',
      'Backline stacker fed by player gunfire',
      'Protects player from losing stacks',
      'Cuts rotation downtime',
    ],
  },
  comp_zoe_norm_earth: {
    label: 'Solenne Dual-Gobfin · Anubis Ground',
    styleTag: 'Player-DPS Squad',
    summary: 'Overkills cleanly when built; for early story prog a single Digtoise or Rushoar gets the job done.',
  },
  comp_zoe_human_earth: {
    label: 'Solenne Dual-Gobfin · Anubis Ground',
    styleTag: 'Player-DPS Squad',
    summary: 'Anubis (+50% Ground convert) + Turtacle Terra (+40% Ground amp) melts 464K HP Hard Grizzbolt.',
  },
  comp_lily_human_fire: {
    label: 'Solenne Dual-Gobfin · Wixen Fire',
    styleTag: 'Player-DPS Squad',
    summary: 'Wixen (+50% Fire convert) + Finsider Ignis (+40% Fire amp) melts Hard Lyleen in a few mags.',
  },
  comp_axel_human_ice: {
    label: 'Solenne Dual-Gobfin · Icelyn Ice',
    styleTag: 'Player-DPS Squad',
    summary: 'Icelyn (+50% Ice convert) + Moldron Cryst (+40% Ice amp) safely kites Dragon/Electric Orserk.',
  },
  comp_marcus_human_water: {
    label: 'Solenne Dual-Gobfin · Finsider Water',
    styleTag: 'Player-DPS Squad',
    summary: 'Finsider (+50% Water convert) + Penking Lux (+40% Water amp) tracks airborne Faleris effortlessly.',
  },
  comp_bjorn_human_fire: {
    label: 'Solenne Dual-Gobfin · Wixen Fire',
    styleTag: 'Player-DPS Squad',
    summary: 'Wixen (+50% Fire convert) + Finsider Ignis (+40% Fire amp) kites Hard Bastigor cleanly.',
  },
};

const HUMAN_SLOT_NOTES_EN = [
  'Requires 5 unique species; 4★ sets max buff',
  'Backline only: Vanguard / Stronghold / Reload / Mutant',
  'Distinct species from Gobfin to hit +120% base',
  'Summon to convert player damage +50% on foot',
  '+40% counter amp (flex: Silvegis 80% shield)',
];

export function getCompSlotNotesEn(compId: string, idx: number, fallback: string): string {
  const entry = ENDGAME_COMP_EN[compId];
  if (entry?.slotNotes?.[idx]) return entry.slotNotes[idx];
  if (compId.includes('_human_') || compId.includes('_norm_') || compId === 'comp_whale_human_elec') {
    return HUMAN_SLOT_NOTES_EN[idx] ?? fallback;
  }
  return fallback;
}

export function getCompSlotTagEn(compId: string, idx: number, fallback: string): string {
  const entry = ENDGAME_COMP_EN[compId];
  if (entry?.slotTags?.[idx]) return entry.slotTags[idx];
  if (compId.includes('_human_') || compId.includes('_norm_') || compId === 'comp_whale_human_elec') {
    if (idx === 0) return 'Player ATK +80%';
    if (idx === 1 || idx === 2) return 'Player ATK +20%';
    if (idx === 3) return fallback.replace('转地', 'Gnd Convert').replace('转火', 'Fire Convert').replace('转冰', 'Ice Convert').replace('转水', 'Water Convert').replace('转雷', 'Elec Convert');
    if (idx === 4) return fallback.replace('地克', 'Gnd').replace('火克', 'Fire').replace('冰克', 'Ice').replace('水克', 'Water').replace('雷克', 'Elec');
  }
  return fallback;
}

export const EXTERNAL_CHECK_EN: Record<string, string[]> = {
  tower_normal: [
    'Match the tier armor to the region temperature (Heat/Cold Resistant or Plasteel)',
    'Bring type-advantage Pals or an elemental conversion gun squad to comfortably beat the 10-minute timer',
    'Recall your Pal (press E) before telegraphed boss laser/slam bursts so it stays healthy',
  ],
  tower_hard: [
    'Weapons: Legendary/Epic Plasma Rifle, Sky Assault Rifle, or Rocket Launcher',
    'Armor: Gold Ancient / Plasteel Armor + endgame shield + elemental accessories',
    'Food: Mammorest Curry (+25% ATK) to clear inside the 10-minute timer',
  ],
  raid_normal: [
    'Dedicated empty raid base (never summon slabs in your main factory base)',
    'Feed ATK food to all 15 starters and keep 10–15 backup Pals ready in Palbox',
    'Bring Legendary Rocket Launcher or Plasma Rifle to clear adds and add DPS',
  ],
  raid_ultra: [
    'Max-Soul Gate: +60% ATK/DEF/HP Pal Souls (fresh Lv.80 without souls gets one-shot at 1000% ATK)',
    'Army Depth: 91% DR requires 15 starters + 15–30 4★ backups with zero trap skills',
    'Player Kit: Gold Ancient Armor + Legendary endgame gun + DEF/ATK accessories + Mammorest Curry',
  ],
  supreme: [
    'Max Souls + Max Trust: Carry Pals need +60% Pal Souls—Lv.80 alone is nowhere near enough',
    'Gear Floor: Gold Ancient Armor + Ancient Shield + Legendary Plasma Cannon / Sky Assault Rifle',
    'Consumables & Habits: Mammorest Curry + Poison Arrows (for Bakemi -80% ATK) + recall during transitions',
  ],
  whale_normal: [
    'Key Item: Gather 4 Echo Bones and craft the Echo Flute at a workbench',
    'Weapons: Plasma Rifle / Plasma Cannon + Ancient Shield + Electric accessories',
    'Mechanic: Take flight immediately at whirlpool telegraphs to dodge twin jump rings',
  ],
};

export interface EndgameBossEnEntry {
  shortName: string;
  fullName: string;
  location: string;
  rewardSummary: string;
  tiers: Record<
    string,
    {
      label: string;
      badge: string;
      hpLabel: string;
      stageVerdict: string;
      mechanics: string;
      checklistKey: keyof typeof EXTERNAL_CHECK_EN;
      armyTags?: Record<string, string>;
    }
  >;
}

export const ENDGAME_BOSS_EN: Record<string, EndgameBossEnEntry> = {
  tower_hard_zoe: {
    shortName: 'Zoe · Grizzbolt',
    fullName: 'Hard · Zoe & Grizzbolt (Rayne Tower)',
    location: 'Rayne Syndicate Tower · Normal / Hard',
    rewardSummary: 'Hard Zoe Hat · High-tier schematics · Tower achievement',
    tiers: {
      normal: {
        label: 'Normal Mode',
        badge: 'Rayne Story Tower',
        hpLabel: '12.9K',
        stageVerdict: 'First story tower (Lv.10 · 12.9K HP)—any Ground Pal like Dumud or Rushoar plus a Crossbow clears easily.',
        mechanics: 'Pure Electric (2× weak to Ground); dodge telegraphed lasers around the stone pillars.',
        checklistKey: 'tower_normal',
      },
      hard: {
        label: 'Hard Mode',
        badge: 'Entry Hard Tower',
        hpLabel: '464K',
        stageVerdict: 'Most approachable Hard Tower—fresh Lv.75–80 teams can test the waters here.',
        mechanics: 'Pure Electric (2× weak to Ground). Use pillars to block lasers and kite with Ground conversion.',
        checklistKey: 'tower_hard',
      },
    },
  },
  tower_hard_lily: {
    shortName: 'Lily · Lyleen',
    fullName: 'Hard · Lily & Lyleen (South Snow)',
    location: 'Free Pal Alliance Tower · Normal / Hard',
    rewardSummary: 'Hard Lily Hat · Legendary schematic pool',
    tiers: {
      normal: {
        label: 'Normal Mode',
        badge: 'Alliance Story Tower',
        hpLabel: '42.5K',
        stageVerdict: 'Mid-game temperature check (Lv.20 · 42.5K HP); wear Cold Resistant Metal Armor and bring Fire Pals.',
        mechanics: 'Pure Grass (2× weak to Fire); watch out for tracking seeds and Grass Tornado.',
        checklistKey: 'tower_normal',
      },
      hard: {
        label: 'Hard Mode',
        badge: 'Fire Speed-clear',
        hpLabel: '494K',
        stageVerdict: 'Pure Grass (2× weak to Fire). Knocklem Ignis or Wixen Fire shreds her easily.',
        mechanics: 'Heavy vine attacks and healing; Burn pressure keeps the 10-minute clock comfortable.',
        checklistKey: 'tower_hard',
      },
    },
  },
  tower_hard_axel: {
    shortName: 'Axel · Orserk',
    fullName: 'Hard · Axel & Orserk (Volcano)',
    location: 'Brothers of the Eternal Pyre Tower · Normal / Hard',
    rewardSummary: 'Hard Axel Hat · Legendary schematic pool',
    tiers: {
      normal: {
        label: 'Normal Mode',
        badge: 'Volcano Story Tower',
        hpLabel: '53.8K',
        stageVerdict: 'Mt. Obsidian story tower (Lv.30 · 53.8K HP); Anubis or Ice Pals plus Heat Resistant Refined Armor breeze through.',
        mechanics: 'Dragon/Electric (weak to Ice & Ground); recall your Pal when he winds up leaping spear slams.',
        checklistKey: 'tower_normal',
      },
      hard: {
        label: 'Hard Mode',
        badge: 'Dual Weak Ice/Gnd',
        hpLabel: '515K',
        stageVerdict: 'Mid-tier step up; triple spear dashes hit hard—bring Lv.78+ 4★ carries.',
        mechanics: 'Dragon/Electric (weak to Ice & Ground). Kite triple spear thrusts with Icelyn or Poison Bellanoir.',
        checklistKey: 'tower_hard',
      },
    },
  },
  tower_hard_marcus: {
    shortName: 'Marcus · Faleris',
    fullName: 'Hard · Marcus & Faleris (Desert)',
    location: 'PIDF Tower · Normal / Hard',
    rewardSummary: 'Hard Marcus Hat · Legendary schematic pool',
    tiers: {
      normal: {
        label: 'Normal Mode',
        badge: 'Desert Story Tower',
        hpLabel: '72.9K',
        stageVerdict: 'Desiccated Desert story tower (Lv.40 · 72.9K HP); Jormuntide or Gobfin Water conversion clears quickly.',
        mechanics: 'Pure Fire (2× weak to Water); dodge dive-bombs and spinning fire tornadoes.',
        checklistKey: 'tower_normal',
      },
      hard: {
        label: 'Hard Mode',
        badge: 'Mobile Air Fight',
        hpLabel: '527K',
        stageVerdict: 'Constantly flies and dives so melee Pals whiff; Water player-DPS gunplay is much steadier.',
        mechanics: 'Pure Fire (2× weak to Water). Dodge fire tornadoes and track mid-air with Finsider Water swap.',
        checklistKey: 'tower_hard',
      },
    },
  },
  tower_hard_victor: {
    shortName: 'Victor · Shadowbeak',
    fullName: 'Hard · Victor & Shadowbeak (Astral Mts)',
    location: 'PAL Genetic Research Unit Tower · Normal / Hard',
    rewardSummary: 'Hard Victor Hat · Legendary schematic pool',
    tiers: {
      normal: {
        label: 'Normal Mode',
        badge: 'Pre-Sakurajima Finale',
        hpLabel: '105K',
        stageVerdict: 'Original Palpagos finale tower (Lv.50 · 105K HP); Chillet Dragon conversion or Jetragon melts him.',
        mechanics: 'Pure Dark (2× weak to Dragon); recall your Pal right before Divine Disaster sweeps the arena.',
        checklistKey: 'tower_normal',
      },
      hard: {
        label: 'Hard Mode',
        badge: 'Lv.80 Heavy Tower',
        hpLabel: '570K',
        stageVerdict: 'Highest HP of all 8 Hard Towers (570K) with lethal Divine Disaster dashes.',
        mechanics: 'Pure Dark (2× weak to Dragon). Answer double charge telegraphs with Shaolong or Silvegis shield.',
        checklistKey: 'tower_hard',
      },
    },
  },
  tower_hard_saya: {
    shortName: 'Saya · Selyne',
    fullName: 'Hard · Saya & Selyne (Sakurajima)',
    location: 'Moonflower Tower · Normal / Hard',
    rewardSummary: 'Hard Saya Hat · High-tier schematic pool',
    tiers: {
      normal: {
        label: 'Normal Mode',
        badge: 'Sakurajima Story Tower',
        hpLabel: '235K',
        stageVerdict: 'Sakurajima story tower (Lv.55 · 235K HP); Plasteel Armor + Laser/Plasma Rifle with Dragon carries clears smoothly.',
        mechanics: 'Dark/Neutral (weak to Dragon & Dark); kite cross-beams and crescent lunar slashes.',
        checklistKey: 'tower_normal',
      },
      hard: {
        label: 'Hard Mode',
        badge: 'Bullet Hell',
        hpLabel: '567K',
        stageVerdict: 'Dense lunar beams and blades; demands a complete Lv.80 4★ team.',
        mechanics: 'Dark/Neutral (weak to Dragon & Dark). Poison Bellanoir (-80% ATK) or Shaolong excels.',
        checklistKey: 'tower_hard',
      },
    },
  },
  tower_hard_bjorn: {
    shortName: 'Bjorn · Bastigor',
    fullName: 'Hard · Bjorn & Bastigor (Feybreak)',
    location: 'Feybreak Tower · Normal / Hard',
    rewardSummary: 'Hard Bjorn Hat · Feybreak high-tier schematics',
    tiers: {
      normal: {
        label: 'Normal Mode',
        badge: 'Feybreak Story Tower',
        hpLabel: '310K',
        stageVerdict: 'Feybreak story tower (Lv.60 · 310K HP); disable anti-air missiles first, then burn him with Knocklem Ignis or Wixen.',
        mechanics: 'Pure Ice (2× weak to Fire); dodge Ice Hammer slams and recall Pals before Ice Age.',
        checklistKey: 'tower_normal',
      },
      hard: {
        label: 'Hard Mode',
        badge: 'Freeze Control',
        hpLabel: '488K',
        stageVerdict: 'Brutal melee burst, yet pure Ice melts 2× to Knocklem Ignis or Wixen Fire.',
        mechanics: 'Pure Ice (2× weak to Fire). Pillar-dodge Ice Hammer slams and recall Pals before Ice Age.',
        checklistKey: 'tower_hard',
      },
    },
  },
  tower_hard_auri: {
    shortName: 'Cangli · Shaolong',
    fullName: 'Hard · Cangli & Shaolong (Covenant)',
    location: 'Covenant Tower · Normal / Hard',
    rewardSummary: 'Hard Cangli Hat · 1.0/1.1 endgame schematics',
    tiers: {
      normal: {
        label: 'Normal Mode',
        badge: 'Sunlit Isles Story Tower',
        hpLabel: '328K',
        stageVerdict: 'Sunlit Isles story tower (Lv.68 · 328K HP); shut down all 6 defense turrets beforehand and push with Electric/Ice.',
        mechanics: 'Dragon/Water (weak to Ice & Electric); overlapping water cyclones and dragon breath fill the room.',
        checklistKey: 'tower_normal',
      },
      hard: {
        label: 'Hard Mode',
        badge: '1.0 Sky Final Tower',
        hpLabel: '502K',
        stageVerdict: '1.0 finale tower with heavy Dragon/Water burst; demands a full Lv.80 squad.',
        mechanics: 'Dragon/Water (weak to Ice & Electric). Player-DPS Electric swap or Poison Bellanoir clears cleanly.',
        checklistKey: 'tower_hard',
      },
    },
  },
  raid_bellanoir_libero: {
    shortName: 'Bellanoir Libero',
    fullName: 'Raid Slab · Bellanoir Libero',
    location: 'Base Summoning Altar · Dark Witch Slab',
    rewardSummary: 'Bellanoir Libero Egg · Siren of the Void · IV Fruits · Cores',
    tiers: {
      normal: {
        label: 'Normal Slab',
        badge: 'Lv.45 · 411K HP',
        hpLabel: '411K',
        stageVerdict: 'First dual-phase raid slab; 10–15 Lv.55+ Dragon/Fire Pals clear reliably.',
        mechanics: '60% DR / 200% ATK. Recovers 1/3 HP and shifts to Ice (weak Fire) in phase 2—Dragon opener, Fire closer.',
        checklistKey: 'raid_normal',
        armyTags: { Umihebi_Fire: 'Both phases (Drgn/Fire)', WingGolem_Fire: 'Phase 2 Fire core', JetDragon: 'Phase 1 Dragon', KingBahamut_Dragon: 'Dual Drgn/Fire' },
      },
      ultra: {
        label: 'Ultra Slab',
        badge: 'Lv.80 · 2.39M HP · 91% DR',
        hpLabel: '2.39M',
        stageVerdict: 'Endgame wall! 91% DR + 1000% ATK wipes fresh Lv.80 squads lacking stars and souls.',
        mechanics: 'Phase 1 Dark (weak Dragon) → Phase 2 Ice (weak Fire). Requires 4★ max-soul Pals with Immortal/Vampiric and wave-2 backups.',
        checklistKey: 'raid_ultra',
        armyTags: { KingBahamut_Dragon: 'Top Drgn/Fire army', Umihebi_Fire: 'Mass Drgn/Fire', WingGolem_Fire: 'P2 Ice-resist Fire', KingWhale: 'Base air turret' },
      },
    },
  },
  raid_blazamut_ryu: {
    shortName: 'Blazamut Ryu',
    fullName: 'Raid Slab · Blazamut Ryu',
    location: 'Base Summoning Altar · Blazamut Slab',
    rewardSummary: 'Blazamut Ryu Egg · Eternal Flame · IV Fruits · Cores',
    tiers: {
      normal: {
        label: 'Normal Slab',
        badge: 'Lv.55 · 513K HP',
        hpLabel: '513K',
        stageVerdict: 'Pre-/early-World Tree classic raid; Jormuntide + Anubis handle both phases smoothly.',
        mechanics: '60% DR / 200% ATK. Phase 1 Dragon/Fire (weak Water/Ice) → Phase 2 Dragon/Electric (weak Ground/Ice).',
        checklistKey: 'raid_normal',
        armyTags: { Umihebi: 'P1 Water core', Anubis: 'P2 Ground closer', SnowTigerBeastMan: 'Both phases Ice', IceHorse: 'Ice stat stick' },
      },
      ultra: {
        label: 'Ultra Slab',
        badge: 'Lv.80 · 2.55M HP · 91% DR',
        hpLabel: '2.55M',
        stageVerdict: 'Endgame raid! 91% DR equals ~28M effective HP—bring 15 maxed Water/Ice/Ground fighters.',
        mechanics: '800% ATK fire/lightning storms melt Grass/Water glass cannons in phase 2; stage a Ground/Ice backup wave.',
        checklistKey: 'raid_ultra',
        armyTags: { SnowTigerBeastMan: 'Both phases Ice', Umihebi: 'P1 Water army', Anubis: 'P2 Ground closer', KingWhale: 'Water base turret' },
      },
    },
  },
  raid_xenolord: {
    shortName: 'Xenolord',
    fullName: 'Raid Slab · Xenolord',
    location: 'Base Summoning Altar · Alien Slab',
    rewardSummary: 'Xenolord Egg · Invader · High-tier Cores',
    tiers: {
      normal: {
        label: 'Normal Slab',
        badge: 'Lv.65 · 1.41M HP',
        hpLabel: '1.41M',
        stageVerdict: 'Even Normal packs 1.41M HP and 500% ATK—run Lv.70+ Ice/Dragon armies with AoE fruits.',
        mechanics: 'Dark/Dragon (weak Ice/Dragon). Spawns two waves of agile adds—clear with Ice Age + Holy Blast.',
        checklistKey: 'raid_normal',
        armyTags: { SnowTigerBeastMan: 'Top Ice army', IceHorse: 'Ice frontline', BlueSkyDragon: 'Fast Dragon DPS', JetDragon: 'AoE add clear' },
      },
      ultra: {
        label: 'Ultra Slab',
        badge: 'Lv.80 · 2.56M HP · 1300% ATK',
        hpLabel: '2.56M',
        stageVerdict: 'Peak raid difficulty! 91.5% DR + 1300% ATK destroys fresh Lv.80s—bring two max-soul waves.',
        mechanics: '1300% ATK beams + double add waves one-shot low-soul Pals; need 15 starters + 15 backups with sustain.',
        checklistKey: 'raid_ultra',
        armyTags: { SnowTigerBeastMan: '4★ Max-soul Ice', IceHorse: 'Ice tank army', WorldTreeDragon: '200-stat apex', KingWhale: 'Base AoE turret' },
      },
    },
  },
  raid_legend_deer: {
    shortName: 'Hartalis',
    fullName: 'Raid Slab · Hartalis',
    location: 'Base Summoning Altar · Salvation Slab',
    rewardSummary: 'Hartalis Egg · Awakened Light Rain Core · Endgame Mats',
    tiers: {
      normal: {
        label: 'Normal Slab',
        badge: 'Lv.70 · 972K HP',
        hpLabel: '972K',
        stageVerdict: 'Key 1.0/1.1 two-phase slab (drops the Astralym-killer mount); Lv.75+ Electric/Dark army clears cleanly.',
        mechanics: 'Phase 1 Water+Grass (2× weak Electric) → Phase 2 Neutral (2× weak Dark). Open with Electric, swap to Dark for Phase 2.',
        checklistKey: 'raid_normal',
        armyTags: { ThunderDragonMan: 'P1 Electric carry', NightLady_Dark: 'P2 Dark carry', BlackGriffon: 'P2 bulky Dark', IceHorse_Dark: 'High-stat Dark' },
      },
      ultra: {
        label: 'Ultra Slab',
        badge: 'Lv.80 · 1.95M HP · 1300% ATK',
        hpLabel: '1.95M',
        stageVerdict: 'Endgame two-phase graduation test! 1300% ATK Light Rain deletes under-souled Pals instantly.',
        mechanics: 'P1 Water+Grass (weak Electric) → P2 Neutral (weak Dark), 80% DR + 1300% ATK. Stack Immortal/Guardian Aegis and prepare a P2 Dark wave.',
        checklistKey: 'raid_ultra',
        armyTags: { ThunderDragonMan: 'P1 4★ Electric', NightLady_Dark: 'P2 4★ Dark core', BlackGriffon: 'Disaster tank', WorldTreeDragon: 'Endgame bulk' },
      },
    },
  },
  endgame_king_whale: {
    shortName: 'Panthalus',
    fullName: 'Lord of the Sea · Panthalus (Water Air Battle)',
    location: 'Offshore Forgotten Island · Echo Flute',
    rewardSummary: 'Normal: Unlocks Panthalus & World Tree crossing · Supreme: Endgame Prestige & Mats',
    tiers: {
      normal: {
        label: 'Normal · Gate Key',
        badge: 'Lv.70 · 353K HP',
        hpLabel: '353K',
        stageVerdict: 'Required story key to cross into the World Tree (353K HP). Lv.68–70 Helzephyr Lux or Electric player-DPS clears.',
        mechanics: 'Pure Water sea/air battle (weak Electric only). Ride updrafts over water rings; locks at 1 HP for capture.',
        checklistKey: 'whale_normal',
      },
      supreme: {
        label: 'Supreme Endgame',
        badge: 'Lv.80 · 48.65M HP · Late',
        hpLabel: '48.65M',
        stageVerdict: 'True endgame DPS check! HP jumps 137× from 353K to 48.65M—requires maxed souls, stars, and rainbow passives.',
        mechanics: 'Keep airborne with Legendary Plasma Cannon Electric-swap or maxed Helzephyr Lux air rotation.',
        checklistKey: 'supreme',
      },
    },
  },
  endgame_world_tree_dragon: {
    shortName: 'Zenara · Astralym',
    fullName: 'Starfall / Supreme Calamity · Zenara & Astralym',
    location: 'Apex of the World Tree',
    rewardSummary: 'Normal: Clears 1.1 story & Astralym hatching · Hard/Supreme: Ultimate certification',
    tiers: {
      normal: {
        label: 'Normal · Story',
        badge: 'Lv.80 · 420K HP',
        hpLabel: '420K',
        stageVerdict: 'Fresh Lv.80 story clear (only 420K HP) that unlocks Astralym egg hatching!',
        mechanics: 'Typeless boss with no elemental weakness (rely on raw burst & survivability). Clear telegraphs—recall Pals behind cover during phase transitions.',
        checklistKey: 'tower_hard',
      },
      hard: {
        label: 'Hard · Calamity',
        badge: 'Lv.100 · 6.24M HP · Maxed',
        hpLabel: '6.24M',
        stageVerdict: 'The real endgame divide! Lv.100 scaling and 15× HP (6.24M) wipe fresh Lv.80s lacking souls & synergy.',
        mechanics: 'Full-screen star bombardments require Awakened Hartalis, Poison Bellanoir (-80% ATK), or Dual Astralym.',
        checklistKey: 'supreme',
      },
      supreme: {
        label: 'Supreme Calamity',
        badge: 'Lv.120 · 64.33M HP · Apex',
        hpLabel: '64.33M',
        stageVerdict: 'Absolute peak! Lv.120 & 64.33M HP (153× Normal)—tests maxed souls, 300 IVs, full rainbows, Awakening, and execution.',
        mechanics: 'Zero margin for error: 4★ max souls, Poison Arrow + Bakemi (-80% ATK), and Silvegis 80% shield uptime.',
        checklistKey: 'supreme',
      },
    },
  },
};

export const GUIDE_CHAPTER_EN: Record<GuideChapterId, string> = {
  roadmap: 'Progression & Boss Prep',
  resource_plan: 'Resources & Butcher Pigs',
  breeding_pipeline: 'Breeding & Double-Egg Pipeline',
  combat_matrix: 'Elements & Meta Archetypes',
  base_books: 'Nocturnal Workers & Books',
};

export const GUIDE_INVEST_EN: Record<PalInvestmentTier, string> = {
  catch_use: 'Catch & Use',
  condense_4: '4★ Only',
  breed_4_passives: 'Breed 4 Passives',
};

export const GUIDE_CAKE_EN: Record<string, { name: string; effect: string; useCase: string }> = {
  普通蛋糕: { name: 'Cake', effect: '1 Egg', useCase: 'Early-game filler' },
  蔬菜蛋糕: { name: 'Veggie Cake', effect: '2 Eggs / Bake', useCase: 'Pairs with 4★ Grintale for 3–4 eggs' },
  蘑菇蛋糕: { name: 'Mushroom Cake', effect: 'Boosts IVs', useCase: 'Pushing 300 IV parents' },
  豪华蔬菜蛋糕: { name: 'Deluxe Veggie Cake', effect: 'High Mutation', useCase: 'Farming Alpha size + Mutation rainbows' },
  特制蛋糕: { name: 'Special Cake', effect: 'High Inherit', useCase: 'Final step locking all 4 target passives' },
};

export const GUIDE_ELEMENT_RULE_EN: Record<PalElementType, string> = {
  Fire: 'Dual counter · Burn amp',
  Water: 'Wet boosts Electric',
  Electricity: 'Core vs Panthalus',
  Earth: 'Rayne, Volcano & Ryu P2',
  Leaf: 'Tangle burst combos',
  Ice: 'Jetragon & Xenolord',
  Dragon: 'Victor, Saya & Libero P1',
  Dark: 'Paladius & Astralym',
  Normal: 'Holy Blast / Air Blade T0',
};

export const GUIDE_ARCHETYPES_EN = [
  {
    title: 'Player-DPS Element-Swap',
    badge: 'General / Panthalus / Towers',
    points: [
      'Core: Solenne (+80%) + Gobfin & Ignis (+40%) = +120% player ATK',
      'Flex slots 4 & 5: +50% converter + +40% counter (or Frostplume reload)',
      'Passives: Vanguard, Stronghold Strategist, Reload Master, Mutant',
    ],
  },
  {
    title: '1.1 Poison Bellanoir Libero',
    badge: 'Astralym / Endgame Raids',
    points: [
      'Poison Arrows + Bakemi (-80% boss ATK) + Prixter (+65% Poison DMG)',
      'Lapure halves Partner Skill CD for nonstop 2.5× Nightmare Bloom',
      'Pure DEF supports; tap-fire to hold Orserk 30 stacks (+150%)',
    ],
  },
  {
    title: 'Knocklem Ignis / Awakened Hartalis',
    badge: 'Comfiest Solo / Astralym Clear',
    points: [
      'Knocklem Ignis self-buffs +210% ATK/DEF with Immortal sustain',
      'Awakened Hartalis teleports in with Light Rain + invulnerable barrier',
      'Keep Silvegis (80% shield DR) in slot 5 to protect 30-stack uptime',
    ],
  },
];

export const SURGERY_CHIPS_EN = {
  default: ['Work Slave', 'Nocturnal', 'Philanthropist', 'Ferocious', 'Serious', 'Workaholic', 'Mercy Hit', 'Sleek Stroke', 'Mine/Logging Foreman', 'Fine Furs'],
  chips: ['Bounty: Artisan', 'Bounty: Burly Body', 'Bounty: Musclehead', 'Bounty: Vanguard/Stronghold/Motivational', 'Arena: Serenity', 'Arena: Runner', 'Arena: Infinite Stamina', 'Arena: Ace Swimmer', 'Arena: Noble/Reload Master'],
  breedOnly: ['Double-Edged Blade', 'Demon Hand', 'Dimensional Leap', 'God of Destruction', 'Immortal', 'Mutant', 'Babysitter', 'Demon God', 'Remarkable Craftsmanship', 'Swift', 'Vampiric', 'Legend/Witch/Flame/Invader'],
};

export interface GuideStageEnEntry {
  stageCode: string;
  levelRange: string;
  shortTitle: string;
  title: string;
  goalLine: string;
  actions: Array<{ title: string; cue: string; jumpLabel?: string }>;
  keyPals: string[];
  bosses: Record<
    string,
    {
      name: string;
      levelLabel: string;
      location: string;
      gear: string[];
      palTags: Record<string, string>;
      tactics: string[];
      reward: string;
    }
  >;
}

export const GUIDE_STAGE_EN: Record<string, GuideStageEnEntry> = {
  pre_1: {
    stageCode: 'Stage 1',
    levelRange: 'Lv.1–20',
    shortTitle: 'Early & Rayne',
    title: 'Pre-World Tree · Leveling & Rayne Tower',
    goalLine: 'Milestone: Lv.20 · Ore base #2 running · Zoe cleared · Breeding & Incubator unlocked',
    actions: [
      { title: 'Hit 12-capture bonus + gather Effigies', cue: 'Fastest early XP while raising catch power', jumpLabel: 'Codex' },
      { title: 'Place base #2 on an ore cluster at Lv.10', cue: 'Automate Ingots early to skip hand mining', jumpLabel: 'Base Check' },
      { title: 'Tame Nitewing + grab Grintale', cue: 'Lv.15 flying unlocks waypoints; Lv.19 opens Breeding Farm', jumpLabel: 'Map' },
      { title: 'Clear Rayne Tower for Incubator & Grapple', cue: 'First batch of Ancient Tech Points' },
    ],
    keyPals: ['Mounted Ice-swap carry', 'First flyer for waypoints', '75% double-egg pickup', 'Ranch Milk (Cake core)'],
    bosses: {
      boss_zoe: {
        name: 'Zoe & Grizzbolt',
        levelLabel: 'Lv.10–15',
        location: 'Rayne Syndicate Tower · Windswept Hills',
        gear: ['Crossbow / Three-Shot Bow', 'Metal Armor'],
        palTags: { DrillGame: 'Ground tank', Boar: 'Ground charge', WeaselDragon: 'Early carry' },
        tactics: ['Use pillars to block lasers; recall Pals during red charge glow.', 'Aim bow headshots to trigger stagger windows.'],
        reward: '5 Ancient Tech Points · Zoe recruit prereq',
      },
      boss_chillet_penking: {
        name: 'Chillet & Penking',
        levelLabel: 'Lv.11 / Lv.15',
        location: 'Northern Plateau / Sealed Realm',
        gear: ['Fire Crossbow', 'Metal Armor'],
        palTags: { FoxMage: 'Fire swap vs Ice', ElecCat: 'Electric vs Penking', DreamDemon: 'Collar DPS' },
        tactics: ['Press 4 ("Don\'t Attack") at low HP and throw spheres from behind.', 'Penking covers early Watering/Handiwork/Mining/Transport all at once.'],
        reward: 'Early Ice-swap mount + versatile base alpha',
      },
    },
  },
  pre_2: {
    stageCode: 'Stage 2',
    levelRange: 'Lv.20–38',
    shortTitle: 'Industry & Surgery',
    title: 'Pre-World Tree · Industry, Orchard & Lv.38 Surgery Table',
    goalLine: 'Milestone: Lv.38 Surgery Table built · Bounty/Arena chips unlocked · Lily & Axel cleared',
    actions: [
      { title: 'Cross-breed Anubis + Braloha', cue: 'Anubis solves Handiwork; Braloha speeds Breeding Farms by 50%', jumpLabel: 'Recipes' },
      { title: 'Build Skill Fruit Orchard for T0 fruits', cue: 'Plant Normal/Fire/Ice seeds to roll Holy Blast, Flame Funnel, Ice Age', jumpLabel: 'Orchard' },
      { title: 'Clear Lily (Grass) & Axel (Dragon/Elec)', cue: 'Bring Cold/Heat Metal Armor and Fire/Ground counters' },
      { title: 'Build Lv.38 Surgery Table + buy chips', cue: 'Small Settlement (Artisan/Musclehead) & Arena (Serenity/Runner)', jumpLabel: 'Save Cakes' },
    ],
    keyPals: ['Mid-game Handiwork king', 'Double-jump dungeon mount', 'Base egg +50% (+Babysitter)', '55% Alpha egg pickup'],
    bosses: {
      boss_lily: {
        name: 'Lily & Lyleen',
        levelLabel: 'Lv.25–30',
        location: 'Free Pal Alliance Tower · Snowfoot',
        gear: ['Handgun / Single-Shot Rifle', 'Cold Resistant Metal Armor'],
        palTags: { FoxMage: 'Summon Fire +50%', Umihebi_Fire: 'Fire carry', Ronin: 'Budget Fire DPS' },
        tactics: ['Wear Cold Armor; Wixen Fire conversion melts Lily with Burn.', 'Dash laterally to dodge Grass tornadoes and homing seeds.'],
        reward: '5 Ancient Tech Points · Lily recruit prereq',
      },
      boss_axel: {
        name: 'Axel & Orserk',
        levelLabel: 'Lv.38–40',
        location: 'Eternal Pyre Tower · Mt. Obsidian',
        gear: ['Pump-Action Shotgun', 'Heat Resistant Refined Armor'],
        palTags: { Anubis: 'Ground dodge carry', IceWitch: 'Summon Ice +50%', WeaselDragon: 'Ice backup' },
        tactics: ['Anubis dodges Electric swings cleanly; Icelyn Ice shreds Dragon weakness.', 'Recall immediately when Orserk raises its spear to avoid burst ticks.'],
        reward: '5 Ancient Tech Points · Axel recruit prereq',
      },
    },
  },
  pre_3: {
    stageCode: 'Stage 3',
    levelRange: 'Lv.38–52',
    shortTitle: 'Dual Towers & Legends',
    title: 'Pre-World Tree · Desert/Snow Towers, 4 Legends & First Raid',
    goalLine: 'Milestone: All 4 Legends caught · Empty raid base built · First Bellanoir Libero egg',
    actions: [
      { title: 'Upgrade to Assault Rifle + Pal Metal Armor', cue: 'Farm first Legendary schematics (Rifle / Rocket / Pal Armor)', jumpLabel: 'Schematics' },
      { title: 'Clear Marcus (Desert) & Victor (Snow)', cue: 'Finishes all 5 main-island towers & recruit prereqs' },
      { title: 'Catch the 4 Legends in counter order', cue: 'Fire → Frostallion → Ice → Jetragon → sleep-pull Twin Knights at night', jumpLabel: 'Map' },
      { title: 'Build an empty Raid base for Bellanoir', cue: 'Never summon in main base; fill spare bag slots with gold coins', jumpLabel: 'Raid Check' },
    ],
    keyPals: ['Fastest flyer + Legend gene', 'Poison carry + Witch gene', 'Player ATK +20% buffer', 'Distinct variant +20%'],
    bosses: {
      boss_marcus_victor: {
        name: 'Marcus (Desert) & Victor (Snow)',
        levelLabel: 'Lv.45 / Lv.50',
        location: 'PIDF Tower / Genetic Research Tower',
        gear: ['Assault Rifle', 'Cold Resistant Pal Metal Armor'],
        palTags: { StuffedShark: 'Water swap vs Desert', Umihebi: 'Water DPS', Umihebi_Fire: 'Dragon/Fire vs Snow', JetDragon: 'Dragon pressure' },
        tactics: ['Marcus (Fire): Finsider Water swap + Jormuntide. Victor (Dark): tight clock—headshot with Assault Rifle.', 'Watch Victor\'s laser and Shadow Burst wind-ups; pillar-dodge and recall Dragons.'],
        reward: 'Ancient Tech Points · Main island 5/5 towers cleared',
      },
      boss_four_legends: {
        name: 'The Four Legends (Frostallion → Jetragon → Knights)',
        levelLabel: 'Lv.50–60',
        location: 'Astral Mts / West Volcano / North Desert',
        gear: ['Rocket Launcher (Stagger)', 'Pal Metal Armor'],
        palTags: { Umihebi_Fire: 'Fire vs Frostallion', IceHorse: 'Ice vs Jetragon', JetDragon: 'Vs Twin Knights' },
        tactics: ['Rocket Launcher reliably knocks down & interrupts Legend ultimates.', 'Visit the Twin Knights at NIGHT while Necromus sleeps and pull Paladius away solo.'],
        reward: 'Legend passive parents · Legendary Rocket/Armor schematics · Fastest flyer',
      },
      boss_bellanoir: {
        name: 'Raid Slab · Bellanoir Libero',
        levelLabel: 'Lv.50–55',
        location: 'Dedicated Empty Base (15-Pal Army)',
        gear: ['Assault Rifle', 'Rocket Launcher', 'Pal Metal Armor'],
        palTags: { JetDragon: 'P1 Dragon army', Umihebi_Fire: 'P2 Fire army', FoxMage: 'Fire swap finisher' },
        tactics: ['Shifts to Ice in phase 2: open with 15 Dragons, then swap to Fire army at the Palbox.', 'Fill spare bag slots with gold coins before pulling so loot never over-encumbers you.'],
        reward: 'Siren of the Void egg · Ancient Civilization Cores · IV Fruits',
      },
    },
  },
  pre_4: {
    stageCode: 'Stage 4',
    levelRange: 'Lv.52–68',
    shortTitle: 'Sakurajima & Key',
    title: 'Pre-World Tree · Sakurajima, Feybreak & Panthalus Gate Key',
    goalLine: 'Milestone: Lv.70 · Normal Panthalus caught · Cross Sakurajima north red wall to World Tree',
    actions: [
      { title: 'Plasteel/Hexolite + Ocean Book Farming', cue: 'Neptilius + 4★ Jellroy salvaging + Feybreak supply drops', jumpLabel: 'Book Farms' },
      { title: 'Finish your first 4★ endgame squad', cue: 'Pick one to max first: Solenne Gun / Knocklem Ignis / Poison Bellanoir', jumpLabel: 'Teams' },
      { title: 'Clear Sakurajima, Feybreak & Covenant Towers', cue: 'Disable Feybreak AA guns & Covenant defense modules first' },
      { title: 'Blow Echo Flute for Panthalus', cue: 'Fly past the red wall north of Sakurajima with Panthalus + flyer' },
    ],
    keyPals: ['Air Elec carry vs Panthalus', 'Dark Lv.8 Handiwork + +80% core', 'Ocean salvage speed mount', '+95% salvage loot partner'],
    bosses: {
      boss_saya_bjorn: {
        name: 'Saya (Sakurajima) & Bjorn · Bastigor',
        levelLabel: 'Lv.55 / Lv.60',
        location: 'Moonflower Tower / Feybreak Tower',
        gear: ['Laser Rifle / Gatling', 'Hexolite Armor', 'Plasteel Armor'],
        palTags: { WingGolem_Fire: 'Fire carry DPS', MonochromeQueen: 'Solenne +80%', FoxMage: 'Fire vs Bastigor', WhiteShieldDragon: '80% shield DR' },
        tactics: ['Bjorn\'s partner is pure Ice Bastigor—Fire takes 2× advantage.', 'Roll or recall on two-handed slam wind-ups to prevent freeze combos.'],
        reward: 'Ancient Tech Points · 1.1 Bjorn/Saya recruit questlines',
      },
      boss_ryu_xenolord: {
        name: 'Normal Raid Slabs · Blazamut Ryu & Xenolord',
        levelLabel: 'Lv.55 / Lv.65 · 513K / 1.41M HP',
        location: 'Dedicated Empty Base (15-Pal Army)',
        gear: ['Plasma Rifle', 'Multi-Guided Missile', 'Hexolite Armor'],
        palTags: { SnowTigerBeastMan: 'Ice raid army', IceHorse: 'Ice frontline', Anubis: 'Ryu P2 Ground', Umihebi: 'Ryu P1 Water' },
        tactics: ['Grab Eternal Flame & Invader eggs from Normal slabs; save 91% DR Ultra slabs for Stage 6.', 'Swap to Ground/Ice for Ryu P2; clear Xenolord\'s two add waves fast.'],
        reward: 'Eternal Flame & Invader eggs · Ancient Civilization Cores',
      },
      boss_whale_unlock: {
        name: 'Cangli · Shaolong & Normal Panthalus',
        levelLabel: 'Lv.68 / Lv.70 · 353K HP',
        location: 'Covenant Tower & Offshore Forgotten Island',
        gear: ['Echo Flute (Summon)', 'Plasma Cannon', 'Plasma Rifle', 'Hexolite Armor'],
        palTags: { HadesBird_Electric: 'Air Elec carry', ScorpionMan_Electric: 'Elec convert +50%', Kirin: 'Elec +40%', WhiteShieldDragon: 'Shield DR' },
        tactics: ['Normal Panthalus (353K HP) is your World Tree key! Stay airborne on Helzephyr Lux or swap Electric on foot.', 'Ride tsunami updrafts over water rings; capture when locked at 1 HP.'],
        reward: 'Capture Panthalus → cross red wall to unlock the World Tree!',
      },
    },
  },
  post_1: {
    stageCode: 'Stage 5',
    levelRange: 'Lv.68–80',
    shortTitle: 'Normal Astralym & Towers',
    title: 'World Tree · 7 Rainbows, Normal Astralym & 8 Hard Towers',
    goalLine: 'Milestone: Lv.80 · Normal Astralym cleared + Hard Towers swept · Max souls & Gold Ancient gear',
    actions: [
      { title: 'Carry Sacred Water + farm 7 World Tree passives', cue: 'Bring Dimensional Leap & collect Ancient Relics for Double-Edged Blade / Demon Hand', jumpLabel: 'Tree Map' },
      { title: 'Build Double-Egg + Babysitter & Nocturnal workforce', cue: 'Braloha (75% egg pickup rate) + Dynamoff + Grintale (2× egg drop) + Demon Hand Dark workers', jumpLabel: 'Presets' },
      { title: 'Clear Normal Astralym & 8 Hard Towers at Lv.80', cue: '420K Normal Astralym & 464K–570K Hard Towers drop Astralym egg & blueprints', jumpLabel: 'Audit' },
      { title: 'Farm Normal Hartalis slab + Gold Ancient gear', cue: 'Lv.80 is only the entry ticket—stack +60% souls before Hard/Ultra/Supreme', jumpLabel: 'Schematics' },
    ],
    keyPals: ['Normal Hartalis drop; Astralym killer', '75% Alpha egg rate (Philanthropist)', 'Base hatch +40% (+Babysitter)', 'Breeding Farm double eggs (+Philanthropist)'],
    bosses: {
      boss_normal_worldtree_dragon: {
        name: 'Normal · Zenara & Astralym',
        levelLabel: 'Lv.80 · 420K HP (Story Clear)',
        location: 'Apex of the World Tree (Normal)',
        gear: ['Sky Assault Rifle', 'Plasma Rifle', 'Ancient Armor'],
        palTags: { LegendDeer: 'Barrier Light Rain', NightLady_Dark: 'Dark carry', WingGolem_Fire: 'Solo Fire carry', WhiteShieldDragon: '80% shield DR' },
        tactics: ['Only 420K HP on Normal—do not confuse with Lv.100 Hard or Lv.120 Supreme!', 'Recall Pals behind cover during phase blasts; unlock Astralym egg quest afterward.'],
        reward: 'Clears 1.1 main story · Unlocks Astralym hatching & endgame tiers',
      },
      boss_hard_towers_ladder: {
        name: '8 Hard Tower Bosses (Zoe Lv.72 → Cangli Lv.80)',
        levelLabel: 'Lv.72–80 · 464K–570K HP',
        location: 'All 8 Towers · Hard Mode (5-Pal · 10 Min)',
        gear: ['Plasma Rifle', 'Sky Assault Rifle', 'Ancient Armor'],
        palTags: { MonochromeQueen: 'Element-swap +80%', WingGolem_Fire: 'Vs Grass/Ice', BlueSkyDragon: 'Vs Dark', NightLady_Dark: 'Universal Poison' },
        tactics: ['Climb steadily from Zoe (Lv.72) & Lily (Lv.74) up to Victor, Saya, Bjorn, and Cangli (Lv.80).', 'Audit each Hard Tower individually in Teams & Prep → Endgame Readiness.'],
        reward: '8 Hard Tower hats · Legendary weapon/armor schematics',
      },
    },
  },
  post_2: {
    stageCode: 'Stage 6',
    levelRange: 'Endgame Lv.80+',
    shortTitle: 'Ultra Slabs & Supreme',
    title: 'True Endgame · Ultra Slabs, Lv.100 Hard Astralym & Dual Supremes',
    goalLine: 'Milestone: Ultra Slab 15-Pal armies, Lv.100/120 Astralym, and Supreme Panthalus cleared',
    actions: [
      { title: 'Max +60% Souls · 300 IVs · 4★ · Awakening', cue: 'Huge gap between fresh Lv.80 and maxed endgame—purge all trap skills', jumpLabel: 'Audit' },
      { title: 'Field 15+15 max-soul army for Ultra Slabs', cue: '91% DR & 800–1300% ATK demand two full 4★ waves' },
      { title: 'Clear Lv.100 Hard & Lv.120 Supreme Astralym', cue: '6.24M → 64.33M HP via Hartalis, Poison Bellanoir, or Dual Astralym' },
      { title: 'Defeat Supreme Panthalus (48.65M HP)', cue: 'Legendary Plasma Cannon Electric-swap or maxed Helzephyr Lux air battle', jumpLabel: 'Overview' },
    ],
    keyPals: ['Core vs Hard/Supreme Astralym', 'Dual-swap 200-stat carry', 'Poison burst carry', 'Boss ATK -80% safety god'],
    bosses: {
      boss_ultra_slabs: {
        name: 'Ultra Raid Slabs (Libero / Ryu / Xenolord / Hartalis)',
        levelLabel: 'Lv.80 · 1.95M–2.56M HP · 80–91.5% DR',
        location: 'Dedicated Raid Base (15 + 15–30 Backups)',
        gear: ['Legendary Plasma Rifle', 'Multi-Guided Missile', 'Gold Ancient Armor'],
        palTags: { SnowTigerBeastMan: 'Ice vs Xeno/Ryu', KingBahamut_Dragon: 'Drgn/Fire vs Libero', NightLady_Dark: 'Dark vs Hartalis', KingWhale: 'Base air turret' },
        tactics: ['91% DR + 800–1300% ATK wipes un-souled teams instantly. Every starter needs 4★ + max souls + lifesteal.', 'Use Holy Blast / Flame Funnel / Ice Age fruits only—strip all charge beams and Implode.'],
        reward: 'Top-tier raid eggs · IV Fruits · Ancient Cores',
      },
      boss_supreme_dragon: {
        name: 'Hard (Lv.100) & Supreme Calamity · Astralym',
        levelLabel: 'Lv.100 (6.24M) → Lv.120 (64.33M HP)',
        location: 'Apex of the World Tree (Endgame 5-Pal)',
        gear: ['Legendary Plasma Rifle', 'Poison Arrows (-80% ATK)', 'Gold Ancient Armor', 'DEF/HP Pendant'],
        palTags: { LegendDeer: 'Awakened Light Rain', WorldTreeDragon: 'Dual Astralym swap', NightLady_Dark: 'Poison burst carry', OniGhostGirl: 'Boss ATK -80%', WhiteShieldDragon: '80% shield DR' },
        tactics: ['Hard (6.24M) is 15× Normal; Supreme (64.33M) is 153×! Full 4★ max-soul rainbow teams only.', 'Three proven clears: Awakened Hartalis Light Rain, Poison Bellanoir + Bakemi, or Dual Astralym swap.'],
        reward: '1.1 Ultimate Difficulty Completion Mark',
      },
      boss_supreme_whale: {
        name: 'Supreme Lord of the Sea · Panthalus',
        levelLabel: 'Lv.80 · 48.65M HP (Water Air Endgame)',
        location: 'Sea/Air Endgame (137× Normal HP)',
        gear: ['Legendary Plasma Cannon', 'Sky Assault Rifle', 'Gold Ancient Armor', 'Electric Charm'],
        palTags: { HadesBird_Electric: 'Air Elec carry', ScorpionMan_Electric: 'Elec convert +50%', Kirin: 'Elec +40%', MonochromeQueen: 'Solenne +80%', WhiteShieldDragon: '80% shield' },
        tactics: ['48.65M HP demands nonstop DPS—never use grounded Pals. Kite on Helzephyr Lux or swap Electric with Plasma Cannon.', 'Ride updrafts over twin water rings, eat Mammorest Curry, and rotate recalls cleanly.'],
        reward: 'Supreme sea-air prestige & endgame materials',
      },
    },
  },
};
