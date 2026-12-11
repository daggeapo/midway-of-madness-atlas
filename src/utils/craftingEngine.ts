// 古董多路线递归逆向合成计算引擎：支持多条替代路线（极/三叉戟/臂甲）、多级嵌套树与防重复扣减

import type { Antique, RecipeRoute } from '../types/game';
import {
  ANTIQUE_MAP,
  resolveComponentImage,
  resolveComponentName,
} from './gameData';

/** 配方树节点，用于前端渲染直观的多级合成树 */
export interface RecipeTreeNode {
  id: string;
  name: string;
  image?: string;
  isAntique: boolean;
  /** 背包中是否直接持有该组件 */
  ownedDirectly: boolean;
  /** 若为过渡古董，是否可通过背包中的底层配件递归合成 */
  craftableFromChildren: boolean;
  /** 当前节点是否已满足（直接持有或可递归合成） */
  satisfied: boolean;
  /** 若未满足，当前分支缺失的底层组件 ID 列表 */
  missingLeafIds: string[];
  /** 当前分支已命中的底层组件数量 */
  matchedLeafCount: number;
  /** 当前分支总底层组件数量 */
  totalLeafCount: number;
  children: RecipeTreeNode[];
}

export type CraftStatus = 'ready' | 'almost' | 'partial' | 'none';

/** 单条合成路线的匹配评估结果 */
export interface RouteEvaluation {
  routeIndex: number;
  scrollCost: number;
  status: CraftStatus;
  missingCount: number;
  matchedCount: number;
  totalCount: number;
  progress: number;
  missingComponentIds: string[];
  tree: RecipeTreeNode[];
}

/** 单个古物的综合逆向匹配评估结果（自动择优并保留全部替代路线） */
export interface CraftEvaluation {
  antique: Antique;
  status: CraftStatus;
  missingCount: number;
  matchedCount: number;
  totalCount: number;
  progress: number;
  missingComponentIds: string[];
  tree: RecipeTreeNode[];
  /** 最优匹配路线下标 */
  bestRouteIndex: number;
  /** 全部可用路线的评估结果 */
  routes: RouteEvaluation[];
}

/** 获取古物的所有可用合成路线 */
export function getAntiqueRoutes(antique: Antique): RecipeRoute[] {
  if (antique.recipes && antique.recipes.length > 0) {
    return antique.recipes;
  }
  const scrollCost =
    typeof antique.recipeCost === 'number' ? antique.recipeCost : 0;
  return [{ ingredients: antique.components, scrollCost }];
}

/** 构造纯展示用静态子树（当过渡古董已直接持有时展示其组成来源） */
function buildStaticTree(
  componentIds: string[],
  visited: Set<string>
): RecipeTreeNode[] {
  return componentIds.map((id) => {
    const sub = ANTIQUE_MAP[id];
    const subIngredients = sub ? getAntiqueRoutes(sub)[0].ingredients : [];
    const children =
      sub && !visited.has(id)
        ? buildStaticTree(subIngredients, new Set([...visited, id]))
        : [];
    return {
      id,
      name: resolveComponentName(id),
      image: resolveComponentImage(id),
      isAntique: Boolean(sub),
      ownedDirectly: false,
      craftableFromChildren: false,
      satisfied: true,
      missingLeafIds: [],
      matchedLeafCount: 1,
      totalLeafCount: 1,
      children,
    };
  });
}

/** 递归评估某个组件 ID，支持过渡古董自身的多路线择优，按需从 pool 中扣减 */
function evaluateNode(
  componentId: string,
  pool: Record<string, number>,
  visited: Set<string>
): RecipeTreeNode {
  const name = resolveComponentName(componentId);
  const image = resolveComponentImage(componentId);
  const subAntique = ANTIQUE_MAP[componentId];
  const isAntique = Boolean(subAntique);

  // 1. 优先检查背包中是否直接持有该组件（含直接持有过渡古董）
  if ((pool[componentId] ?? 0) > 0) {
    pool[componentId] -= 1;
    const subIngredients = subAntique
      ? getAntiqueRoutes(subAntique)[0].ingredients
      : [];
    const staticChildren =
      subAntique && !visited.has(componentId)
        ? buildStaticTree(subIngredients, new Set([...visited, componentId]))
        : [];
    return {
      id: componentId,
      name,
      image,
      isAntique,
      ownedDirectly: true,
      craftableFromChildren: false,
      satisfied: true,
      missingLeafIds: [],
      matchedLeafCount: 1,
      totalLeafCount: 1,
      children: staticChildren,
    };
  }

  // 2. 若未直接持有，但它是过渡古董（如臂甲有 3 条路线），尝试其所有路线并择优消耗
  if (subAntique && !visited.has(componentId)) {
    const nextVisited = new Set(visited);
    nextVisited.add(componentId);
    const subRoutes = getAntiqueRoutes(subAntique);

    let bestTrial: {
      children: RecipeTreeNode[];
      missingLeafIds: string[];
      matchedLeafCount: number;
      totalLeafCount: number;
      poolAfter: Record<string, number>;
    } | null = null;

    for (const sr of subRoutes) {
      const trialPool = { ...pool };
      const children = sr.ingredients.map((childId) =>
        evaluateNode(childId, trialPool, nextVisited)
      );
      const missingLeafIds = children.flatMap((c) => c.missingLeafIds);
      const matchedLeafCount = children.reduce(
        (sum, c) => sum + c.matchedLeafCount,
        0
      );
      const totalLeafCount = children.reduce(
        (sum, c) => sum + c.totalLeafCount,
        0
      );
      if (
        !bestTrial ||
        missingLeafIds.length < bestTrial.missingLeafIds.length ||
        (missingLeafIds.length === bestTrial.missingLeafIds.length &&
          matchedLeafCount > bestTrial.matchedLeafCount)
      ) {
        bestTrial = {
          children,
          missingLeafIds,
          matchedLeafCount,
          totalLeafCount,
          poolAfter: trialPool,
        };
      }
    }

    if (bestTrial) {
      // 将最优尝试的扣减写回 pool
      for (const k of Object.keys(pool)) delete pool[k];
      Object.assign(pool, bestTrial.poolAfter);
      const craftableFromChildren = bestTrial.missingLeafIds.length === 0;
      return {
        id: componentId,
        name,
        image,
        isAntique: true,
        ownedDirectly: false,
        craftableFromChildren,
        satisfied: craftableFromChildren,
        missingLeafIds: bestTrial.missingLeafIds,
        matchedLeafCount: bestTrial.matchedLeafCount,
        totalLeafCount: bestTrial.totalLeafCount,
        children: bestTrial.children,
      };
    }
  }

  // 3. 基础散件且未持有
  return {
    id: componentId,
    name,
    image,
    isAntique: false,
    ownedDirectly: false,
    craftableFromChildren: false,
    satisfied: false,
    missingLeafIds: [componentId],
    matchedLeafCount: 0,
    totalLeafCount: 1,
    children: [],
  };
}

/** 评估古物的单条路线 */
function evaluateSingleRoute(
  antiqueId: string,
  route: RecipeRoute,
  routeIndex: number,
  inventory: Record<string, number>
): RouteEvaluation {
  const pool: Record<string, number> = { ...inventory };

  // 先匹配顶层直接持有的组件，防止子配方提前抢占同一件散件
  const directMatchedFlags = route.ingredients.map((compId) => {
    if ((pool[compId] ?? 0) > 0) {
      pool[compId] -= 1;
      return true;
    }
    return false;
  });

  const tree: RecipeTreeNode[] = route.ingredients.map((compId, idx) => {
    if (directMatchedFlags[idx]) {
      const sub = ANTIQUE_MAP[compId];
      const subIngs = sub ? getAntiqueRoutes(sub)[0].ingredients : [];
      return {
        id: compId,
        name: resolveComponentName(compId),
        image: resolveComponentImage(compId),
        isAntique: Boolean(sub),
        ownedDirectly: true,
        craftableFromChildren: false,
        satisfied: true,
        missingLeafIds: [],
        matchedLeafCount: 1,
        totalLeafCount: 1,
        children: sub
          ? buildStaticTree(subIngs, new Set([antiqueId, compId]))
          : [],
      };
    }
    return evaluateNode(compId, pool, new Set([antiqueId]));
  });

  const missingComponentIds = tree.flatMap((n) => n.missingLeafIds);
  const matchedCount = tree.reduce((sum, n) => sum + n.matchedLeafCount, 0);
  const totalCount = Math.max(
    1,
    tree.reduce((sum, n) => sum + n.totalLeafCount, 0)
  );
  const missingCount = missingComponentIds.length;
  const progress = matchedCount / totalCount;

  let status: CraftStatus = 'none';
  if (missingCount === 0) {
    status = 'ready';
  } else if (missingCount === 1 && matchedCount > 0) {
    status = 'almost';
  } else if (matchedCount > 0) {
    status = 'partial';
  }

  return {
    routeIndex,
    scrollCost: route.scrollCost,
    status,
    missingCount,
    matchedCount,
    totalCount,
    progress,
    missingComponentIds,
    tree,
  };
}

const STATUS_WEIGHT: Record<CraftStatus, number> = {
  ready: 0,
  almost: 1,
  partial: 2,
  none: 3,
};

const RARITY_WEIGHT = {
  Legendary: 0,
  Epic: 1,
  Rare: 2,
  Uncommon: 3,
};

/** 评估单个古物的全部替代合成路线，并自动选取完成度最高的最优路线 */
export function evaluateAntiqueCraft(
  antique: Antique,
  inventory: Record<string, number>
): CraftEvaluation {
  const routes = getAntiqueRoutes(antique).map((r, idx) =>
    evaluateSingleRoute(antique.id, r, idx, inventory)
  );

  let best = routes[0];
  for (const r of routes.slice(1)) {
    const statusDiff = STATUS_WEIGHT[r.status] - STATUS_WEIGHT[best.status];
    if (
      statusDiff < 0 ||
      (statusDiff === 0 && r.progress > best.progress) ||
      (statusDiff === 0 &&
        r.progress === best.progress &&
        r.missingCount < best.missingCount) ||
      (statusDiff === 0 &&
        r.progress === best.progress &&
        r.missingCount === best.missingCount &&
        r.scrollCost < best.scrollCost)
    ) {
      best = r;
    }
  }

  return {
    antique,
    status: best.status,
    missingCount: best.missingCount,
    matchedCount: best.matchedCount,
    totalCount: best.totalCount,
    progress: best.progress,
    missingComponentIds: best.missingComponentIds,
    tree: best.tree,
    bestRouteIndex: best.routeIndex,
    routes,
  };
}

/** 批量评估全部古董并按“100%可合成 > 差1件 > 部分匹配 > 未匹配”智能排序 */
export function evaluateAllAntiques(
  antiques: Antique[],
  inventory: Record<string, number>
): CraftEvaluation[] {
  const hasInventory = Object.values(inventory).some((count) => count > 0);
  const evaluations = antiques.map((a) => evaluateAntiqueCraft(a, inventory));

  if (!hasInventory) {
    return evaluations.sort((a, b) => {
      if (a.antique.countsForAchievement !== b.antique.countsForAchievement) {
        return a.antique.countsForAchievement ? -1 : 1;
      }
      const rarityDiff =
        RARITY_WEIGHT[a.antique.rarity] - RARITY_WEIGHT[b.antique.rarity];
      if (rarityDiff !== 0) return rarityDiff;
      return a.antique.name.localeCompare(b.antique.name, 'zh-CN');
    });
  }

  return evaluations.sort((a, b) => {
    const statusDiff = STATUS_WEIGHT[a.status] - STATUS_WEIGHT[b.status];
    if (statusDiff !== 0) return statusDiff;
    if (b.progress !== a.progress) return b.progress - a.progress;
    if (a.missingCount !== b.missingCount) return a.missingCount - b.missingCount;
    if (a.antique.countsForAchievement !== b.antique.countsForAchievement) {
      return a.antique.countsForAchievement ? -1 : 1;
    }
    return a.antique.name.localeCompare(b.antique.name, 'zh-CN');
  });
}
