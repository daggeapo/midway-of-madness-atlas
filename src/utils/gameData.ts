// 游戏数据统一加载与索引映射工具（含客户端 7023 全量数据、纪念品与强化、OpenDota 实测与官方成就）

import metaRaw from '../data/meta.json';
import difficultiesRaw from '../data/difficulties.json';
import heroesRaw from '../data/heroes.json';
import antiquesRaw from '../data/antiques.json';
import souvenirsRaw from '../data/souvenirs.json';
import compsRaw from '../data/comps.json';
import teamStatsRaw from '../data/teamStats.json';
import achievementsRaw from '../data/achievements.json';
import type {
  Antique,
  AntiquesDataset,
  BaseItem,
  Difficulty,
  DifficultyId,
  GameAchievement,
  Hero,
  SiteMeta,
  Souvenir,
  TeamComp,
  TeamStatsDataset,
} from '../types/game';

export const SITE_META: SiteMeta = metaRaw as unknown as SiteMeta;
export const DIFFICULTIES: Difficulty[] = difficultiesRaw as Difficulty[];
export const HEROES: Hero[] = heroesRaw as Hero[];
export const ANTIQUES_DATASET: AntiquesDataset = antiquesRaw as AntiquesDataset;
export const BASE_ITEMS: BaseItem[] = ANTIQUES_DATASET.baseItems;
export const ANTIQUES: Antique[] = ANTIQUES_DATASET.antiques;
export const SOUVENIRS: Souvenir[] = souvenirsRaw as Souvenir[];
export const TEAM_COMPS: TeamComp[] = compsRaw as TeamComp[];
export const TEAM_STATS: TeamStatsDataset = teamStatsRaw as unknown as TeamStatsDataset;
export const GAME_ACHIEVEMENTS: GameAchievement[] = achievementsRaw as GameAchievement[];

export const ACHIEVEMENT_ANTIQUES: Antique[] = ANTIQUES.filter(
  (a) => a.countsForAchievement
);

/** 客户端「合成不同古董」成就目标数量（26 选 22） */
export const ACHIEVEMENT_TARGET_COUNT: number =
  ANTIQUES_DATASET.achievementTargetCount || 22;

/** 纪念品统计常量 */
export const EXCLUSIVE_SOUVENIRS: Souvenir[] = SOUVENIRS.filter(
  (s) => s.ownershipType === 'exclusive'
);
export const SHARED_SOUVENIRS: Souvenir[] = SOUVENIRS.filter(
  (s) => s.ownershipType !== 'exclusive'
);
export const TOTAL_SOUVENIR_AUGMENTS: number = SOUVENIRS.reduce(
  (sum, s) => sum + s.augments.length,
  0
);

export const DIFFICULTY_MAP: Record<DifficultyId, Difficulty> = DIFFICULTIES.reduce(
  (acc, diff) => {
    acc[diff.id] = diff;
    return acc;
  },
  {} as Record<DifficultyId, Difficulty>
);

export const HERO_MAP: Record<string, Hero> = HEROES.reduce(
  (acc, hero) => {
    acc[hero.id] = hero;
    return acc;
  },
  {} as Record<string, Hero>
);

export const BASE_ITEM_MAP: Record<string, BaseItem> = BASE_ITEMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, BaseItem>
);

export const ANTIQUE_MAP: Record<string, Antique> = ANTIQUES.reduce(
  (acc, antique) => {
    acc[antique.id] = antique;
    return acc;
  },
  {} as Record<string, Antique>
);

export const SOUVENIR_MAP: Record<string, Souvenir> = SOUVENIRS.reduce(
  (acc, souvenir) => {
    acc[souvenir.id] = souvenir;
    return acc;
  },
  {} as Record<string, Souvenir>
);

/** 获取某英雄的专属纪念品与可刷共享/通用纪念品 */
export function getSouvenirsForHero(heroId: string): {
  exclusive: Souvenir[];
  shared: Souvenir[];
} {
  const exclusive: Souvenir[] = [];
  const shared: Souvenir[] = [];
  for (const s of SOUVENIRS) {
    if (s.heroId === heroId) {
      exclusive.push(s);
    } else if (s.eligibleHeroIds.includes(heroId)) {
      shared.push(s);
    }
  }
  return { exclusive, shared };
}

/** 根据 ID 获取基础件或古董的中文显示名称 */
export function resolveComponentName(id: string): string {
  if (BASE_ITEM_MAP[id]) return BASE_ITEM_MAP[id].name;
  if (ANTIQUE_MAP[id]) return ANTIQUE_MAP[id].name;
  return id;
}

/** 根据 ID 获取基础件或古董的官方 .webp 图标路径 */
export function resolveComponentImage(id: string): string | undefined {
  if (BASE_ITEM_MAP[id]?.image) return BASE_ITEM_MAP[id].image;
  if (ANTIQUE_MAP[id]?.image) return ANTIQUE_MAP[id].image;
  return undefined;
}

/** 计算给定组件或古董可以进一步合成哪些高阶古董（扫描全部替代路线） */
export function getBuildsInto(itemId: string): Antique[] {
  return ANTIQUES.filter((a) => {
    if (a.recipes && a.recipes.length > 0) {
      return a.recipes.some((r) => r.ingredients.includes(itemId));
    }
    return a.components.includes(itemId);
  });
}

/** 归一化检索字符串（忽略空格与标点，方便中英文与外号模糊查找） */
export function normalizeQuery(str: string): string {
  return str.normalize('NFKC').toLowerCase().replace(/[\s_\-’'·・]/g, '');
}

/** 格式化同步时间为简洁中文日期 */
export function formatSyncDate(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  } catch {
    return isoString;
  }
}
