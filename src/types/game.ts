// 迷乱奇境（Midway of Madness）核心游戏数据结构与类型定义（兼容客户端 7022/7023 全量数据与 v1 存档）

/** 难度标识符（严禁改动现有 ID 以确保 localStorage 进度无损兼容） */
export type DifficultyId =
  | 'clown'
  | 'joker'
  | 'jester'
  | 'harlequin'
  | 'puppet_king'
  | 'insanity';

/** 强度评级，TBD 仅用于尚无定论的条目 */
export type TierRank = 'S' | 'A' | 'B' | 'C' | 'D' | 'TBD';

/** 英雄主属性 */
export type PrimaryAttribute = 'Strength' | 'Agility' | 'Intelligence' | 'Universal';

/** 英雄定位标签 */
export type HeroRole =
  | 'Tank'
  | 'Support'
  | 'Wave Clear'
  | 'Boss DPS'
  | 'Control'
  | 'Burst';

/** 古董稀有度分类 */
export type AntiqueRarity = 'Uncommon' | 'Rare' | 'Epic' | 'Legendary';

/** 古董阶段分类（过渡古董 / 终极古董 / 额外古董） */
export type AntiqueStage = 'Intermediate' | 'Final' | 'Additional';

/** 基础商店配件分类 */
export type BaseItemCategory =
  | 'Attribute'
  | 'Weapon'
  | 'Armor'
  | 'Caster'
  | 'Mobility'
  | 'Regen'
  | 'Upgraded';

/** 难度配置数据结构（含客户端 7023 精确倍率与结转比例） */
export interface Difficulty {
  id: DifficultyId;
  name: string;
  level: number;
  tierLabel: string;
  shortDescription: string;
  extraLifeCost: string;
  healthBonusPct: number;
  damageBonusPct: number;
  bossHealthBonusPct: number;
  bossDamageBonusPct: number;
  rolloverPct: number;
  cogBonusPct: number;
  meleeBlockNote?: string;
  modifiers: string[];
  bossNote: string;
  isNew: boolean;
  isEndless?: boolean;
  dangerLevel: 'Low' | 'Moderate' | 'High' | 'Extreme' | 'Lethal' | 'Endless';
}

/** 技能常规模式与迷乱奇境参数对照行 */
export interface SkillParamDiff {
  label: string;
  vanilla: string;
  midway: string;
}

/** 技能强化/A杖/魔晶条目 */
export interface SkillUpgradeNote {
  name: string;
  effect: string;
}

/** 英雄在迷乱奇境中的技能改动或专属纪念品信息 */
export interface HeroSkillModification {
  name: string;
  hotkey: 'Innate' | 'Q' | 'W' | 'E' | 'R' | 'Souvenir' | 'Scepter/Shard';
  changeType: 'Custom Hero' | 'Mode Adjustment' | 'Exclusive Souvenir' | 'Augment Focus';
  description: string;
  vanillaComparison: string;
  keywords: string[];
  /** 客户端解包的常规 vs 迷乱奇境精确数值对照表 */
  diffRows?: SkillParamDiff[];
  /** 技能升级、魔晶与神杖附加说明 */
  upgrades?: SkillUpgradeNote[];
}

/** 英雄完整数据结构 */
export interface Hero {
  id: string;
  name: string;
  enName?: string;
  title: string;
  /** 本地官方 .webp 英雄立绘路径（位于 public/assets/portraits/） */
  image?: string;
  primaryAttribute: PrimaryAttribute;
  attackType: 'Melee' | 'Ranged';
  roles: HeroRole[];
  unlockMethod: string;
  wave: 1 | 2;
  isNew: boolean;
  tiers: Record<DifficultyId, TierRank>;
  /** 各难度下的机制评级理由 */
  tierReasons?: Record<DifficultyId, string>;
  winRateNote: string;
  summary: string;
  buildNote?: string;
  cogsRoute: string;
  skills: HeroSkillModification[];
  recommendedAntiques: string[];
  /** 客户端精确古董池（该英雄局内商店可随机到的全部古董 ID） */
  antiquePoolIds?: string[];
  /** 该英雄专属纪念品 ID 列表（4–5 件） */
  exclusiveSouvenirIds?: string[];
  /** 该英雄纪念品主池 + 弹性池全部纪念品 ID */
  souvenirPoolIds?: string[];
  /** 推荐优先抓取的核心纪念品 ID 列表 */
  recommendedSouvenirs?: string[];
  /** 客户端四类随机物品池容量 */
  poolCounts?: {
    items: number;
    antiques: number;
    souvenirs: number;
    bonusSouvenirs: number;
  };
  tags: string[];
}

/** 基础商店组件数据结构 */
export interface BaseItem {
  id: string;
  name: string;
  enName?: string;
  image?: string;
  category: BaseItemCategory;
  goldCost: number | null;
}

/** 古董单条合成路线（支持多条替代合成路线，如极/三叉戟/臂甲） */
export interface RecipeRoute {
  ingredients: string[];
  scrollCost: number;
}

/** 古董主动/被动/光环效果 */
export interface AntiqueEffect {
  name: string;
  type: 'Active' | 'Passive' | 'Aura';
  description: string;
}

/** 古董数据结构 */
export interface Antique {
  id: string;
  name: string;
  enName?: string;
  /** 本地官方 .webp 装备图标路径（位于 public/assets/equipment/） */
  image?: string;
  rarity: AntiqueRarity;
  stage: AntiqueStage;
  /** 是否计入客户端 7022「合成 22 件不同古董（26 选 22）」成就池 */
  countsForAchievement: boolean;
  isNew?: boolean;
  totalCost: number | string;
  recipeCost: number | string;
  requiresRecipeScroll: boolean;
  stats: string[];
  effects: AntiqueEffect[];
  /** 主路线组件 ID 列表（兼容单路线读取） */
  components: string[];
  /** 全部可用合成路线（支持多条替代路线） */
  recipes?: RecipeRoute[];
  /** 客户端 7022 精确可刷出该古董的英雄 ID 列表 */
  eligibleHeroIds?: string[];
  poolBias: string;
  recommendedFor: string[];
  tags: string[];
}

/** antiques.json 文件整体结构 */
export interface AntiquesDataset {
  patchVersion: string;
  achievementTargetCount: number;
  achievementPoolCount?: number;
  baseItems: BaseItem[];
  antiques: Antique[];
}

/** 阵容中单个英雄槽位信息 */
export interface CompHeroSlot {
  heroId: string;
  roleInComp: string;
  keyAntiques: string[];
}

/** 4 人小队精选打法蓝图数据结构 */
export interface TeamComp {
  id: string;
  name: string;
  tier: TierRank;
  difficulties: DifficultyId[];
  winRate: string;
  isZeroCog: boolean;
  isNewPatch?: boolean;
  heroes: CompHeroSlot[];
  keyAntiques: string[];
  /** 阵容高契合核心纪念品 ID 列表 */
  keySouvenirs?: string[];
  coreStrategy: string;
  synergyNotes: string[];
  bossTips: string;
  /** 替换英雄建议（原英雄、替代英雄、说明） */
  swapTip?: {
    fromHeroId: string;
    toHeroId: string;
    note: string;
  };
}

/** OpenDota 公开对局 4 人阵容实测统计数据集 */
export interface TeamStatsDataset {
  windowStart: string;
  windowEnd: string;
  source: string;
  games: number;
  wins: number;
  /** 索引到本库标准 Hero ID 的映射数组 */
  heroIndex: string[];
  /** [h1Idx, h2Idx, h3Idx, h4Idx, attempts, clears] */
  rows: [number, number, number, number, number, number][];
  /** 用于“锁定 1–3 英雄自动补齐 4 人阵”的岗位适配矩阵（前排/清怪/首领输出/救援控场） */
  roleNames: string[];
  roleMatrix: Record<string, [number, number, number, number]>;
}

/** 客户端 7022 官方活动成就数据结构 */
export interface GameAchievement {
  id: string;
  gameId: number;
  name: string;
  enName: string;
  category: string;
  summary: string;
  tip: string;
  requirements: string[];
  minDifficultyId: DifficultyId | null;
  chapterGate: boolean;
  target: number | null;
  antiqueIds: string[];
}

/** 纪念品稀有度 / 价值档位（严格依据客户端 npc_items_relics.txt ItemCost：3600/4000/4400/5200） */
export type SouvenirRarity = 'Uncommon' | 'Rare' | 'Epic' | 'Legendary';

/** 纪念品归属类型（英雄专属 / 多英雄共享 / 全英雄通用） */
export type SouvenirOwnershipType = 'exclusive' | 'shared' | 'universal';

/** 纪念品强化四档稀有度标识 */
export type AugmentTier = 'Common' | 'Uncommon' | 'Rare' | 'Legendary';

/** 纪念品基础数值条目 */
export interface SouvenirStat {
  label: string;
  value: string;
}

/** 单条纪念品强化词条的四档数值（普通 / 罕见 / 稀有 / 传说） */
export interface SouvenirAugmentRow {
  key: string;
  label: string;
  tiers: [string, string, string, string];
  minActiveTier: AugmentTier;
}

/** 关联纪念品强化（Souvenir Augment）数据结构 */
export interface SouvenirAugment {
  id: string;
  name: string;
  enName?: string;
  rows: SouvenirAugmentRow[];
  goldCosts: [number, number, number, number];
}

/** 纪念品（Souvenir）完整数据结构 */
export interface Souvenir {
  id: string;
  valveId: string;
  name: string;
  enName: string;
  /** 本地官方 .webp 纪念品图标路径（位于 public/assets/souvenirs/） */
  image: string;
  /** Steam 官方 CDN 备用图标地址 */
  cdnImage?: string;
  /** 所属英雄 ID（英雄专属为对应 Hero.id，共享/通用为 "通用"） */
  heroId: string;
  ownershipType: SouvenirOwnershipType;
  eligibleHeroIds: string[];
  mainPoolHeroIds: string[];
  flexPoolHeroIds: string[];
  rarity: SouvenirRarity;
  cost: number;
  cooldown: number | null;
  isActivatable: boolean;
  excludeFromDoorPrize: boolean;
  restriction: '近战限定' | '远程限定' | null;
  description: string;
  stats: SouvenirStat[];
  unlockCondition: string;
  augments: SouvenirAugment[];
  tags: string[];
  searchAliases?: string[];
}

/** 全站同步元信息（src/data/meta.json） */
export interface SiteMeta {
  patchVersion: string;
  clientVersion: string;
  gamePatch: string;
  versionDate?: string;
  lastSyncedAt: string;
  sources: {
    name: string;
    url: string;
    role: string;
    status: string;
  }[];
  counts: {
    difficulties: number;
    heroes: number;
    skills: number;
    antiques: number;
    achievementAntiques: number;
    baseItems: number;
    souvenirs: number;
    exclusiveSouvenirs: number;
    sharedSouvenirs: number;
    souvenirAugments: number;
    disabledSouvenirsExcluded: number;
    comps: number;
    achievements: number;
    openDotaMatches: number;
    openDotaCombos: number;
  };
  souvenirMeta: {
    eldritchStartingDifficulty: DifficultyId;
    eldritchStartingLevel: number;
    augmentTierNames: [string, string, string, string];
    augmentGoldCosts: [number, number, number, number];
    rarityCostMapping: Record<SouvenirRarity, string>;
    disabledExcludedIds: string[];
  };
  auditSummary?: Record<string, number>;
}

/** 本地持久化的个人成就与通关记录结构（严格向后兼容 v1 存档） */
export interface UserProgress {
  version: 1;
  updatedAt: string;
  heroClears: Record<DifficultyId, string[]>;
  unlockedAntiques: string[];
  /** 已解锁/已收集的纪念品 ID 列表（同步持久化至 mom_unlocked_souvenirs 与主存档） */
  unlockedSouvenirs: string[];
  /** 各英雄疯魔最高通关层数（可选扩展，兼容旧版 JSON 导入） */
  insanityLevels?: Record<string, number>;
  /** 官方 28 项活动成就勾选 ID 列表（可选扩展，兼容旧版 JSON 导入） */
  completedAchievements?: string[];
}

/** 主导航标签页标识 */
export type ActiveTab = 'heroes' | 'comps' | 'antiques' | 'souvenirs' | 'tracker';
