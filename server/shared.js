'use strict';
// =============================================================
// Código do jogo que roda nos dois lados: dados (famílias, habilidades,
// locais, itens), geração de monstros e o motor de batalha.
// O servidor carrega EXATAMENTE os mesmos arquivos que o aparelho, num
// contexto isolado do Node: a luta decidida aqui é a mesma que o
// aparelho reproduz (ver battleChecksum em js/battle.js).
// =============================================================

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const FILES = [
  'js/util.js',
  'js/data/elements.js',
  'js/data/traits.js',
  'js/data/abilities.js',
  'js/data/families.js',
  'js/data/racial.js',
  'js/data/biomes.js',
  'js/data/items.js',
  'js/data/abtext.js',
  'js/data/bosses.js',
  'js/data/tips.js',
  'js/data/world.js',
  'js/data/avatar.js',
  'js/data/jobs.js',
  'js/data/events.js',
  'js/monster.js',
  'js/battle.js',
  'js/path.js',
];

// o que o servidor usa do código compartilhado
const EXPORTS = [
  'makeRng', 'hashString', 'clamp', 'round2',
  'ELEMENTS', 'ELEMENT_IDS', 'TRAITS', 'TRAIT_IDS', 'BOND_TUNING', 'BATTLE_TRAITS', 'BATTLE_TRAIT_IDS', 'BTRAIT_SLOTS', 'DEED_KEYS', 'btraitKey', 'battleTraitFx', 'battleTraitText', 'deedProgress', 'ABILITIES',
  'FAMILIES', 'FAMILY_IDS', 'PART_SLOTS', 'SLOT_ABILITY', 'STAT_KEYS', 'MAX_LEVEL',
  'BIOMES', 'BIOME_IDS', 'REACTIONS', 'POTIONS', 'POTION_IDS', 'WILD_POTION_IDS', 'potionEfficacy', 'potionShopLevel', 'potionStageMult', 'POTION_STAGE', 'isRareWild', 'RARE_RARITIES', 'bossPotions', 'ECONOMY', 'mutationCost',
  'GENE_STEP', 'GENE_MAX', 'PART_LV_MAX', 'PART_LV_SLOTS', 'PART_LV', 'geneLevel', 'partLv', 'migratePartLv', 'geneCost', 'partLvCost', 'traitCost', 'skillCost', 'partPool',
  'releaseDna', 'battleDna', 'battleGold', 'winCrystals', 'questLevelRewards', 'levelPoly', 'dropRates', 'cleanUpgrades', 'monsterAbilities', 'STAT_DEFS',
  'CRYSTAL_SHOP', 'CRYSTAL_SHOP_IDS', 'ENERGY', 'energyInfo', 'STATUS_TUNING', 'RACE_VARIANTS', 'RACE_STYLE', 'raceAbility', 'abilityBaseId', 'abTextOf', 'energyBuyInfo', 'DAILY_MISSIONS', 'DAILY_MISSION_IDS', 'dailyMissionView', 'subActive', 'PAID_XP', 'paidXpParts', 'SUBSCRIPTION', 'TRAVEL', 'COSMETICS', 'COSMETIC_IDS', 'COSMETIC_KINDS', 'ownsCosmetic', 'cosmeticOn', 'BOOST_KINDS', 'BOOST_MAX_WINS', 'DYE_HUES', 'MARKET_FEE', 'marketFee', 'TIPS', 'TIP_IDS',
  'generateMonster', 'generateWild', 'trainerInfo', 'generateTrainerTeam', 'spawnWeights', 'withAffinityTrait', 'teamPlanScore', 'planTeam', 'TRAINER_PLAN', 'RARITY', 'computeStats', 'familyStatDef', 'round1', 'familyRanges', 'familySizeRange',
  'docilityChance', 'TAME_LEVEL', 'tameLevelMult', 'tameChance', 'tameSucceeds', 'xpToNext', 'alphaWinXp', 'xpWinsAt', 'CAPTURE_MAX_LEVEL', 'capturedLevel', 'TRADE_LEVEL_GAP', 'caughtTop', 'tradeLevelMax', 'addXp', 'xpShare', 'mutatePart', 'xpForEnemy', 'XP_LEVEL', 'levelXpMult',
  'Battle', 'runToEnd', 'simulateBattle', 'battleChecksum', 'SIM_DT', 'MAX_FIGHT_TIME', 'CHALLENGE',
  'KNOCK', 'THROW', 'BODY', 'bodyRadius', 'knockDistance', 'pullDistance', 'throwDistance', 'fighterPreview',
  'ARENA', 'ARENA_W', 'ARENA_H', 'PROP_DEFS', 'ZONE_DEFS',
  'TERRAIN', 'TERRAIN_IDS', 'WORLD_OBJECTS', 'WORLD_OBJECT_IDS', 'OBJECT_STYLES', 'HOME_STYLE_OF', 'objectVariants', 'WORLD_TILE', 'WORLD_SPEED', 'MONSTER_SPEED', 'BOSS_SPEED',
  'TALK_RANGE', 'ENGAGE_RANGE', 'BOSS_RANGE', 'BOSS_ROAM', 'MAX_PATH', 'CHANNEL_COOLDOWN', 'MUSIC_AREAS', 'CHALLENGE_PLAYERS', 'CHALLENGE_NEAR', 'EMOTES', 'EMOTE_IDS', 'buildWalkGrid', 'buildWaterGrid', 'buildFlyGrid', 'cellDist', 'pathTimes', 'FREE_TICK', 'FREE_DIR_N', 'FREE_SEND', 'FREE_DIRS', 'freeDirOf', 'freeOk', 'freeMove',
  'AVATAR_OPTIONS', 'AVATAR_KEYS', 'validLook', 'lookFromSeed', 'DEFAULT_LOOK', 'AVATAR_SKIN_OPTS', 'avatarChoices',
  'JOB_MAX', 'JOBS', 'JOB_IDS', 'GATHER_JOB_IDS', 'CRAFT_JOB_IDS', 'NODE_JOB_IDS', 'JOB_RARITY', 'JOB_RARITY_IDS', 'JOB_TUNING', 'RES_CATS', 'RES_CAT_IDS', 'JOB_RES_POOL',
  'resId', 'toolId', 'bestTool', 'toolFor', 'topToolOwned', 'DYE_NAMES', 'BOOST_NAMES', 'jobXpToNext', 'gatherSeconds', 'gatherEnergy', 'gatherXp', 'avgGatherXp', 'trapperXp', 'resCost', 'recipeXp', 'jobGrayMult', 'resLevelOfMonster', 'jobLevel', 'addJobXp',
  'JOB_RECIPES', 'JOB_RECIPE_IDS', 'JOB_SHOP_IDS', 'JOB_ITEMS', 'TRAINER_FX', 'TRAINER_FX_IDS', 'fxText', 'FOOD_STATS', 'FOOD_STAT_IDS', 'foodText', 'effectiveLook',
  'GEAR_SLOTS', 'GEAR_KIND', 'gearOf', 'trainerFx', 'mountOf', 'mountWater', 'familyAquatic', 'ownsItem',
  'FISH_TPS', 'FISH_GAME', 'FISH_MOTIONS', 'FISH_BITE', 'FISH_QUALITY', 'FISH_SPECIES', 'FISH_IDS', 'EVENT_ITEMS', 'fishRoll', 'fishGame', 'fishGameRun', 'fishTogglesOk', 'fishPoints', 'fishBarSize',
  'ITEMS', 'ITEM_IDS', 'FAMILY_DROP', 'ELEMENT_DROP', 'DROP_RATES',
  'KEY_FUNCTIONS', 'KEY_IDS', 'ABILITY_KEYS', 'abilityKeys', 'monsterKeys', 'fitPools', 'familyWeaknesses', 'familiesWithKey', 'mechKeys',
  'ROLES', 'ROLE_IDS', 'ROLE_ORDER', 'GENE_ROLE', 'BUILD_ROLE', 'DODGE_ABILITIES', 'FORMATION', 'formationOf', 'DAMAGE_ROLES', 'RESONANCE', 'COMBOS', 'comboKey', 'DR_TUNING', 'STATUS_DEFS',
  'traitFx', 'hasAffinity', 'TRAIT_AFFINITY', 'monsterRole', 'roleScores', 'dodgeSources', 'LEVEL_GAP', 'LEVEL_CAP', 'levelGapMult', 'levelCapIssue', 'teamSynergy', 'monsterRating', 'PERFECTION_GRADES', 'PERFECTION_MEAN', 'GROWTH_RANGE', 'birthRange', 'birthStats', 'statPotential', 'monsterPerfection', 'regionTier', 'packTierOf',
  'PACK', 'PACK_NAMES', 'PACK_SIZES', 'packSize', 'generatePack', 'ALPHA', 'TACTICS',
  'AB_TEXT', 'abilityDetail', 'abilityTextSegments',
  'PathFind',
  'BOSS_PORTES', 'BOSS_MODELS', 'BOSS_MODEL_IDS', 'bossVersion', 'bossModelOf', 'BOSS_TINT', 'rollBossTint', 'bossTintOk',
];

function loadShared() {
  const ctx = vm.createContext({ console });
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  // no servidor, sementes e identificadores vêm do gerador criptográfico (imprevisíveis)
  ctx.__seed = () => crypto.randomBytes(4).readUInt32LE(0);
  ctx.__id = () => crypto.randomBytes(9).toString('base64url');
  vm.runInContext('randomSeed = function () { return __seed(); }; uid = function (p) { return (p || "m") + __id(); };', ctx);
  // declarações const/class do topo dos scripts não viram propriedades do contexto: lê por expressão
  return vm.runInContext('({' + EXPORTS.join(',') + '})', ctx);
}

module.exports = { loadShared, SHARED_FILES: FILES };
