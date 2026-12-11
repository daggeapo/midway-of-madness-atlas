// 模块三：古董图鉴与多路线递归逆向合成计算器（官方物品图标、按英雄古董池过滤、多替代路线切换、英雄反查与快捷复制）

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  CheckCircle2,
  CircleAlert,
  Copy,
  GitBranch,
  Hammer,
  Minus,
  Plus,
  RotateCcw,
  ScrollText,
  Search,
  Sparkles,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AntiqueEffect,
  BaseItemCategory,
  Hero,
} from '../types/game';
import {
  evaluateAllAntiques,
  type CraftEvaluation,
  type RecipeTreeNode,
} from '../utils/craftingEngine';
import {
  ACHIEVEMENT_ANTIQUES,
  ACHIEVEMENT_TARGET_COUNT,
  ANTIQUES,
  BASE_ITEMS,
  getBuildsInto,
  HERO_MAP,
  HEROES,
  normalizeQuery,
  resolveComponentImage,
  resolveComponentName,
  SITE_META,
} from '../utils/gameData';
import { copyToClipboard } from '../utils/storage';
import {
  BASE_CATEGORY_LABELS,
  RARITY_STYLES,
  STAGE_LABELS,
} from '../utils/theme';
import { ItemIcon } from './Badges';

interface AntiquesCombinerProps {
  unlockedAntiqueIds: string[];
  onToggleAntiqueUnlocked: (antiqueId: string) => void;
  onOpenHero: (hero: Hero) => void;
  focusedAntiqueId: string | null;
  onClearFocusedAntique: () => void;
}

type ComponentCategoryFilter = 'All' | BaseItemCategory | 'Intermediate';
type AntiqueStageFilter =
  | 'all'
  | 'achievement'
  | 'craftable'
  | 'Final'
  | 'Intermediate'
  | 'Additional';

const COMPONENT_CATEGORIES: ComponentCategoryFilter[] = [
  'All',
  'Upgraded',
  'Attribute',
  'Weapon',
  'Armor',
  'Caster',
  'Mobility',
  'Regen',
  'Intermediate',
];

const EFFECT_TYPE_LABELS: Record<AntiqueEffect['type'], string> = {
  Active: '主动',
  Passive: '被动',
  Aura: '光环',
};

/** 递归渲染配方树分支（含官方 .webp 装备图标） */
function RecipeTreeBranch({
  node,
  depth = 0,
  onQuickAddItem,
}: {
  node: RecipeTreeNode;
  depth?: number;
  onQuickAddItem: (id: string) => void;
}) {
  return (
    <div className={depth > 0 ? 'ml-4 pl-3 border-l border-[#2A3241] mt-1.5' : ''}>
      <div
        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-xs ${
          node.ownedDirectly
            ? 'bg-[#1D352B]/45 border-[#3A8A68]/65 text-[#C5F2DC]'
            : node.craftableFromChildren
              ? 'bg-[#C8A86B]/15 border-[#C8A86B]/60 text-[#F4E6C3]'
              : 'bg-[#0B0E14]/80 border-[#2A3241] text-[#C4CCD9]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {node.ownedDirectly ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-[#5BD69D] shrink-0" />
          ) : node.craftableFromChildren ? (
            <Hammer className="w-3.5 h-3.5 text-[#E5C98B] shrink-0" />
          ) : (
            <span className="w-2 h-2 rounded-full bg-[#5B667D] shrink-0 ml-0.5" />
          )}
          <ItemIcon src={node.image} name={node.name} size="xs" />
          <span className="font-medium truncate">{node.name}</span>
          {node.isAntique && (
            <span className="px-1.5 py-0.2 rounded bg-[#171D29] border border-[#C8A86B]/40 text-[9px] tracking-wider text-[#C8A86B] shrink-0">
              过渡古董
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {node.ownedDirectly ? (
            <span className="text-[10px] font-semibold text-[#5BD69D]">
              背包已有
            </span>
          ) : node.craftableFromChildren ? (
            <span className="text-[10px] font-semibold text-[#E5C98B]">
              可先合成
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onQuickAddItem(node.id)}
              title={`将「${node.name}」加入当前背包`}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#171D29] border border-[#2A3241] hover:border-[#C8A86B] text-[10px] text-[#C8A86B] transition-colors cursor-pointer"
            >
              <Plus className="w-2.5 h-2.5" />
              加入
            </button>
          )}
        </div>
      </div>

      {node.children.length > 0 && (
        <div className="space-y-1">
          {node.children.map((child, idx) => (
            <RecipeTreeBranch
              key={`${child.id}-${idx}`}
              node={child}
              depth={depth + 1}
              onQuickAddItem={onQuickAddItem}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function AntiquesCombiner({
  unlockedAntiqueIds,
  onToggleAntiqueUnlocked,
  onOpenHero,
  focusedAntiqueId,
  onClearFocusedAntique,
}: AntiquesCombinerProps) {
  const [inventory, setInventory] = useState<Record<string, number>>({});
  const [componentSearch, setComponentSearch] = useState('');
  const [componentCategory, setComponentCategory] =
    useState<ComponentCategoryFilter>('All');

  const [antiqueSearch, setAntiqueSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<AntiqueStageFilter>('all');
  // 支持按当前正在游玩的英雄过滤商店古董池
  const [heroPoolFilter, setHeroPoolFilter] = useState<string>('all');
  // 每张多路线古董卡片用户手动选中的路线下标（默认自动高亮最优路线）
  const [selectedRouteByAntique, setSelectedRouteByAntique] = useState<
    Record<string, number>
  >({});
  const [expandedPoolCard, setExpandedPoolCard] = useState<
    Record<string, boolean>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (!focusedAntiqueId) return;
    setStageFilter('all');
    setHeroPoolFilter('all');
    setAntiqueSearch('');
    const timer = window.setTimeout(() => {
      const el = cardRefs.current[focusedAntiqueId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusedAntiqueId]);

  const sortedHeroOptions = useMemo(
    () => [...HEROES].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
    []
  );

  const intermediateAntiques = useMemo(
    () => ANTIQUES.filter((a) => a.stage === 'Intermediate'),
    []
  );

  const selectableComponents = useMemo(() => {
    const q = normalizeQuery(componentSearch);
    const baseEntries = BASE_ITEMS.map((item) => ({
      id: item.id,
      name: item.name,
      enName: item.enName || '',
      image: item.image,
      category: item.category as ComponentCategoryFilter,
      isIntermediate: false,
    }));
    const interEntries = intermediateAntiques.map((a) => ({
      id: a.id,
      name: a.name,
      enName: a.enName || '',
      image: a.image,
      category: 'Intermediate' as ComponentCategoryFilter,
      isIntermediate: true,
    }));
    const merged = [...baseEntries, ...interEntries];

    return merged.filter((entry) => {
      if (componentCategory !== 'All' && entry.category !== componentCategory) {
        return false;
      }
      if (!q) return true;
      return normalizeQuery(
        `${entry.name} ${entry.enName} ${BASE_CATEGORY_LABELS[entry.category]}`
      ).includes(q);
    });
  }, [componentSearch, componentCategory, intermediateAntiques]);

  const adjustInventory = (id: string, delta: number) => {
    setInventory((prev) => {
      const nextCount = Math.max(0, (prev[id] ?? 0) + delta);
      const next = { ...prev };
      if (nextCount === 0) {
        delete next[id];
      } else {
        next[id] = nextCount;
      }
      return next;
    });
  };

  // 示例背包：同时演示递归合成（骑士剑/吸血鬼獠牙/魔力箭袋）、缺1件（弩炮）与多路线（三叉戟/臂甲/极）
  const loadSampleLoadout = () => {
    setInventory({
      sange: 1,
      morbid_mask: 1,
      voodoo_mask: 1,
      broadsword: 1,
      staff_of_wizardry: 1,
      bracer: 2,
      sange_and_yasha: 1,
    });
  };

  const clearInventory = () => setInventory({});

  const totalItemsInBag = useMemo(
    () => Object.values(inventory).reduce((sum, count) => sum + count, 0),
    [inventory]
  );

  const allEvaluations = useMemo(
    () => evaluateAllAntiques(ANTIQUES, inventory),
    [inventory]
  );

  const readyCount = useMemo(
    () => allEvaluations.filter((ev) => ev.status === 'ready').length,
    [allEvaluations]
  );
  const almostCount = useMemo(
    () => allEvaluations.filter((ev) => ev.status === 'almost').length,
    [allEvaluations]
  );

  const visibleEvaluations = useMemo(() => {
    const q = normalizeQuery(antiqueSearch);
    return allEvaluations.filter((ev) => {
      const { antique } = ev;
      if (heroPoolFilter !== 'all') {
        const eligible = antique.eligibleHeroIds || [];
        // 选中某英雄时：保留该英雄古董池中的古董 + 过渡古董（因为可做材料）
        if (
          !eligible.includes(heroPoolFilter) &&
          antique.stage !== 'Intermediate'
        ) {
          return false;
        }
      }
      if (stageFilter === 'achievement' && !antique.countsForAchievement) {
        return false;
      }
      if (
        stageFilter === 'craftable' &&
        ev.status !== 'ready' &&
        ev.status !== 'almost'
      ) {
        return false;
      }
      if (
        (stageFilter === 'Final' ||
          stageFilter === 'Intermediate' ||
          stageFilter === 'Additional') &&
        antique.stage !== stageFilter
      ) {
        return false;
      }
      if (!q) return true;

      const searchable = normalizeQuery(
        [
          antique.name,
          antique.enName,
          RARITY_STYLES[antique.rarity].label,
          STAGE_LABELS[antique.stage],
          antique.poolBias,
          ...antique.stats,
          ...antique.tags,
          ...antique.components.map(resolveComponentName),
          ...antique.effects.flatMap((ef) => [ef.name, ef.description]),
        ].join(' ')
      );

      return searchable.includes(q);
    });
  }, [allEvaluations, stageFilter, antiqueSearch, heroPoolFilter]);

  const unlockedAchievementCount = useMemo(
    () =>
      ACHIEVEMENT_ANTIQUES.filter((a) => unlockedAntiqueIds.includes(a.id))
        .length,
    [unlockedAntiqueIds]
  );

  const handleCopyRecipe = async (antiqueId: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(antiqueId);
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const renderAntiqueCard = (ev: CraftEvaluation) => {
    const { antique, status, missingComponentIds, routes, bestRouteIndex } = ev;
    const rarity = RARITY_STYLES[antique.rarity];
    const isDiscovered = unlockedAntiqueIds.includes(antique.id);
    const isFocused = focusedAntiqueId === antique.id;
    const buildsInto = getBuildsInto(antique.id);

    const activeRouteIdx =
      selectedRouteByAntique[antique.id] !== undefined &&
      selectedRouteByAntique[antique.id] < routes.length
        ? selectedRouteByAntique[antique.id]
        : bestRouteIndex;
    const displayedRoute = routes[activeRouteIdx] || routes[0];
    const eligibleHeroes = (antique.eligibleHeroIds || [])
      .map((id) => HERO_MAP[id])
      .filter(Boolean);
    const showAllPoolHeroes = Boolean(expandedPoolCard[antique.id]);
    const inSelectedHeroPool =
      heroPoolFilter !== 'all' &&
      (antique.eligibleHeroIds || []).includes(heroPoolFilter);

    const statusBorderClass = isFocused
      ? 'border-[#E5C98B] ring-2 ring-[#C8A86B]/55'
      : status === 'ready'
        ? 'border-[#46B86D]/80 shadow-[0_0_24px_-6px_rgba(70,184,109,0.32)]'
        : status === 'almost'
          ? 'border-[#C8A86B]/80 shadow-[0_0_22px_-6px_rgba(200,168,107,0.28)]'
          : rarity.border;

    const recipeSummaryText = `${antique.name}（总价 ${antique.totalCost} 金）配方：${displayedRoute.tree
      .map((n) => n.name)
      .join(' + ')}${
      displayedRoute.scrollCost > 0
        ? ` + 卷轴(${displayedRoute.scrollCost}金)`
        : '（无需卷轴）'
    }`;

    return (
      <article
        key={antique.id}
        ref={(node) => {
          cardRefs.current[antique.id] = node;
        }}
        className={`card-fantasy rounded-xl overflow-hidden transition-all flex flex-col justify-between ${statusBorderClass}`}
      >
        {/* 逆向合成匹配状态顶条 */}
        {totalItemsInBag > 0 && status !== 'none' && (
          <div
            className={`px-4 py-2 text-xs font-semibold flex items-center justify-between gap-2 ${
              status === 'ready'
                ? 'bg-[#1D3B2C] text-[#7BF0A7] border-b border-[#3A8A68]/60'
                : status === 'almost'
                  ? 'bg-[#332714] text-[#F4D28A] border-b border-[#C8A86B]/50'
                  : 'bg-[#1A2538] text-[#9BC4F5] border-b border-[#3D6EA8]/45'
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0">
              {status === 'ready' ? (
                <>
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    100% 可直接合成
                    {routes.length > 1 ? `（路线 ${bestRouteIndex + 1}）` : ''}
                    {displayedRoute.scrollCost > 0
                      ? ` · 卷轴 ${displayedRoute.scrollCost}金`
                      : ' · 免卷轴'}
                  </span>
                </>
              ) : status === 'almost' ? (
                <>
                  <CircleAlert className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    仅差 1 件：{resolveComponentName(missingComponentIds[0])}
                    {routes.length > 1 ? `（路线 ${bestRouteIndex + 1}）` : ''}
                  </span>
                </>
              ) : (
                <>
                  <Hammer className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    部分匹配（已备 {ev.matchedCount}/{ev.totalCount} 件）
                  </span>
                </>
              )}
            </span>
            <span className="font-mono text-[11px] shrink-0">
              {Math.round(ev.progress * 100)}%
            </span>
          </div>
        )}

        <div className="p-4 space-y-3.5 flex-1">
          {/* 古董图标、名称、稀有度、费用与收藏/复制按钮 */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <ItemIcon
                src={antique.image}
                name={antique.name}
                size="lg"
                highlight={antique.countsForAchievement}
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="font-display text-base sm:text-lg font-bold text-[#F4E6C3]">
                    {antique.name}
                  </h3>
                  {antique.isNew && (
                    <span className="px-1.5 py-0.2 rounded bg-[#A83232]/85 text-[9px] font-bold tracking-wider text-white">
                      新增
                    </span>
                  )}
                  {antique.countsForAchievement && (
                    <span
                      title="计入「合成 22 件不同古董（26 选 22）」成就池"
                      className="px-1.5 py-0.2 rounded bg-[#C8A86B]/18 border border-[#C8A86B]/45 text-[9px] font-semibold tracking-wider text-[#E5C98B]"
                    >
                      成就池
                    </span>
                  )}
                  {inSelectedHeroPool && (
                    <span className="px-1.5 py-0.2 rounded bg-[#1D352B]/70 border border-[#3A8A68]/70 text-[9px] font-semibold text-[#7BF0A7]">
                      当前英雄池可刷
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className={`px-2 py-0.5 rounded font-semibold ${rarity.badge}`}
                  >
                    {rarity.label}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#0B0E14] border border-[#2A3241] text-[#9BA4B5]">
                    {STAGE_LABELS[antique.stage]}
                  </span>
                  <span className="text-[#C8A86B] font-mono">
                    {typeof antique.totalCost === 'number'
                      ? `${antique.totalCost.toLocaleString()} 金`
                      : `总价：${antique.totalCost}`}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {isFocused && (
                <button
                  type="button"
                  onClick={onClearFocusedAntique}
                  className="px-2 py-1 rounded-md bg-[#C8A86B]/20 text-[10px] text-[#F4E6C3] cursor-pointer"
                >
                  取消高亮
                </button>
              )}
              <button
                type="button"
                onClick={() => handleCopyRecipe(antique.id, recipeSummaryText)}
                title="复制当前配方文本"
                className="p-1.5 rounded-lg bg-[#0B0E14] border border-[#2A3241] hover:border-[#C8A86B]/55 text-[#9BA4B5] hover:text-[#E5C98B] transition-colors cursor-pointer"
              >
                {copiedId === antique.id ? (
                  <Check className="w-3.5 h-3.5 text-[#5BD69D]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onToggleAntiqueUnlocked(antique.id)}
                title={
                  isDiscovered
                    ? '已记录至个人图鉴（点击取消）'
                    : '标记为已合成/解锁'
                }
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  isDiscovered
                    ? 'bg-[#1D352B]/65 border-[#3A8A68] text-[#7AD6AE]'
                    : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:border-[#C8A86B]/55 hover:text-[#F4E6C3]'
                }`}
              >
                {isDiscovered ? (
                  <BookmarkCheck className="w-3.5 h-3.5" />
                ) : (
                  <BookmarkPlus className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* 属性面板 */}
          <div className="flex flex-wrap gap-1.5">
            {antique.stats.map((stat, idx) => (
              <span
                key={idx}
                className="px-2 py-0.5 rounded bg-[#0B0E14]/90 border border-[#2A3241] text-[11px] text-[#DCE3EF]"
              >
                {stat}
              </span>
            ))}
          </div>

          {/* 主动/被动效果 */}
          <div className="space-y-2">
            {antique.effects.map((ef, idx) => (
              <div
                key={idx}
                className="rounded-lg bg-[#0F141D] border border-[#2A3241]/80 p-2.5 text-xs space-y-1"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                      ef.type === 'Active'
                        ? 'bg-[#A83232]/30 text-[#F7A1A1]'
                        : ef.type === 'Aura'
                          ? 'bg-[#2B5D96]/30 text-[#89C2FA]'
                          : 'bg-[#C8A86B]/20 text-[#E5C98B]'
                    }`}
                  >
                    {EFFECT_TYPE_LABELS[ef.type]}
                  </span>
                  <span className="font-semibold text-[#F4E6C3]">{ef.name}</span>
                </div>
                <p className="text-[#C4CCD9] leading-relaxed">{ef.description}</p>
              </div>
            ))}
          </div>

          {/* 多路线切换与完整递归配方树 */}
          <div className="pt-1 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="tracking-wider font-semibold text-[#C8A86B] flex items-center gap-1.5">
                <ScrollText className="w-3.5 h-3.5" />
                递归合成配方树
                {routes.length > 1 && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-[#C8A86B]/15 text-[10px] text-[#E5C98B]">
                    <GitBranch className="w-3 h-3" />
                    {routes.length} 条路线
                  </span>
                )}
              </span>
              <span className="text-[#9BA4B5] font-mono">
                {displayedRoute.scrollCost > 0
                  ? `卷轴：${displayedRoute.scrollCost.toLocaleString()} 金`
                  : '无需配方卷轴'}
              </span>
            </div>

            {routes.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {routes.map((rt) => {
                  const isSel = rt.routeIndex === activeRouteIdx;
                  return (
                    <button
                      key={rt.routeIndex}
                      type="button"
                      onClick={() =>
                        setSelectedRouteByAntique((prev) => ({
                          ...prev,
                          [antique.id]: rt.routeIndex,
                        }))
                      }
                      className={`px-2 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3]'
                          : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                      }`}
                    >
                      路线 {rt.routeIndex + 1}
                      {totalItemsInBag > 0 && rt.status === 'ready'
                        ? ' ✓'
                        : totalItemsInBag > 0 && rt.status === 'almost'
                          ? ' (-1)'
                          : ''}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-1.5">
              {displayedRoute.tree.map((node, idx) => (
                <RecipeTreeBranch
                  key={`${node.id}-${idx}`}
                  node={node}
                  onQuickAddItem={(id) => adjustInventory(id, 1)}
                />
              ))}
            </div>
          </div>

          {buildsInto.length > 0 && (
            <div className="rounded-lg bg-[#C8A86B]/10 border border-[#C8A86B]/30 px-3 py-2 text-xs flex flex-wrap items-center gap-2">
              <span className="text-[#E5C98B] font-semibold">可进阶合成：</span>
              {buildsInto.map((target) => (
                <span
                  key={target.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0B0E14] border border-[#C8A86B]/50 text-[#F4E6C3] font-medium"
                >
                  <ItemIcon src={target.image} name={target.name} size="xs" />
                  {target.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 底部精确可随机英雄反查（客户端 7022 英雄古董池） */}
        <div className="px-4 py-3 border-t border-[#2A3241]/70 bg-[#0E131C] space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[#9BA4B5]">
            <span>
              <span className="text-[#C8A86B] font-medium">商店古董池：</span>
              {antique.poolBias}
            </span>
            {eligibleHeroes.length > 8 && (
              <button
                type="button"
                onClick={() =>
                  setExpandedPoolCard((prev) => ({
                    ...prev,
                    [antique.id]: !prev[antique.id],
                  }))
                }
                className="text-[10px] text-[#C8A86B] hover:underline cursor-pointer shrink-0 ml-2"
              >
                {showAllPoolHeroes
                  ? '收起英雄'
                  : `展开全部 ${eligibleHeroes.length} 名`}
              </button>
            )}
          </div>

          {eligibleHeroes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {(showAllPoolHeroes
                ? eligibleHeroes
                : eligibleHeroes.slice(0, 8)
              ).map((hero) => (
                <button
                  key={hero.id}
                  type="button"
                  onClick={() => onOpenHero(hero)}
                  className={`px-2 py-0.5 rounded border text-[10px] transition-colors cursor-pointer ${
                    hero.id === heroPoolFilter
                      ? 'bg-[#C8A86B]/25 border-[#C8A86B] text-[#F4E6C3] font-semibold'
                      : 'bg-[#171D29] border-[#2A3241] hover:border-[#C8A86B]/60 text-[#D8D1C2]'
                  }`}
                >
                  {hero.name}
                </button>
              ))}
              {!showAllPoolHeroes && eligibleHeroes.length > 8 && (
                <span className="text-[10px] text-[#7D879A] px-1">
                  +{eligibleHeroes.length - 8}
                </span>
              )}
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-5">
      {/* 标题与实时概览 */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#F4E6C3] tracking-wide">
            古董图鉴与多路线逆向合成计算器
          </h1>
          <p className="text-xs sm:text-sm text-[#9BA4B5]">
            对齐 {SITE_META.patchVersion}，覆盖全部 {ANTIQUES.length} 件可合成古董（含极、秘术师铠甲、绝刃、朱红长袍、正义之斧与多路线配方）。点选局内背包散件自动递归高亮可合成目标。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="px-3 py-1.5 rounded-lg bg-[#1D352B]/45 border border-[#3A8A68]/60 text-[#7AD6AE]">
            可直接合成 <span className="font-bold">{readyCount}</span> 件
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-[#332714]/70 border border-[#C8A86B]/55 text-[#F4D28A]">
            差 1 件即可 <span className="font-bold">{almostCount}</span> 件
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-[#131822] border border-[#2A3241] text-[#C8A86B]">
            成就（26 选 22）：
            <span className="font-bold">
              {unlockedAchievementCount}/{ACHIEVEMENT_TARGET_COUNT}
            </span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 左侧：交互式局内背包选择器 */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 card-fantasy rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Backpack className="w-4 h-4 text-[#C8A86B]" />
              <h2 className="font-display text-sm sm:text-base font-bold text-[#F4E6C3]">
                当前局内背包
              </h2>
              {totalItemsInBag > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#C8A86B]/20 text-[11px] font-mono font-bold text-[#E5C98B]">
                  {totalItemsInBag}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={loadSampleLoadout}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#1D2433] border border-[#2A3241] hover:border-[#C8A86B]/60 text-[11px] text-[#E5C98B] transition-colors cursor-pointer"
              >
                <Wand2 className="w-3 h-3" />
                一键示例
              </button>
              {totalItemsInBag > 0 && (
                <button
                  type="button"
                  onClick={clearInventory}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#A83232]/20 border border-[#A83232]/50 hover:bg-[#A83232]/30 text-[11px] text-[#F7A1A1] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  清空
                </button>
              )}
            </div>
          </div>

          {totalItemsInBag > 0 ? (
            <div className="rounded-lg bg-[#0B0E14] border border-[#C8A86B]/35 p-2.5 space-y-1.5">
              <div className="text-[10px] tracking-wider text-[#C8A86B] font-semibold">
                已选散件（{Object.keys(inventory).length} 种）
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(inventory).map(([itemId, count]) => (
                  <div
                    key={itemId}
                    className="inline-flex items-center gap-1 pl-1.5 pr-1 py-1 rounded-md bg-[#1C2230] border border-[#C8A86B]/55 text-xs text-[#F4E6C3]"
                  >
                    <ItemIcon
                      src={resolveComponentImage(itemId)}
                      name={resolveComponentName(itemId)}
                      size="xs"
                    />
                    <span className="max-w-[115px] truncate">
                      {resolveComponentName(itemId)}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustInventory(itemId, -1)}
                      aria-label={`减少一件 ${resolveComponentName(itemId)}`}
                      className="p-0.5 rounded hover:bg-[#0B0E14] text-[#C8A86B] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono text-[11px] font-bold px-0.5 text-[#E5C98B]">
                      {count}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustInventory(itemId, 1)}
                      aria-label={`增加一件 ${resolveComponentName(itemId)}`}
                      className="p-0.5 rounded hover:bg-[#0B0E14] text-[#C8A86B] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-lg bg-[#0B0E14]/70 border border-dashed border-[#2A3241] p-3 text-xs text-[#8C96A8] leading-relaxed">
              点选下方基础散件或过渡古董加入背包，系统将自动计算全部替代路线并置顶高亮可直接合成与仅缺 1 件的目标古董。
            </div>
          )}

          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8C96A8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={componentSearch}
                onChange={(e) => setComponentSearch(e.target.value)}
                placeholder="筛选散件（如：散华、护腕、辉耀、魔龙枪）..."
                className="w-full pl-8 pr-8 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3241] text-xs text-[#EFE6D2] placeholder-[#6F7B91] focus:outline-none focus:border-[#C8A86B]"
              />
              {componentSearch && (
                <button
                  type="button"
                  onClick={() => setComponentSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8C96A8] hover:text-[#F4E6C3] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              {COMPONENT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setComponentCategory(cat)}
                  className={`px-2 py-1 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
                    componentCategory === cat
                      ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3]'
                      : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                  }`}
                >
                  {BASE_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[380px] lg:max-h-[460px] overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
            {selectableComponents.map((entry) => {
              const count = inventory[entry.id] ?? 0;
              const selected = count > 0;
              return (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-xs transition-all ${
                    selected
                      ? 'bg-[#C8A86B]/16 border-[#C8A86B]/75 text-[#F4E6C3]'
                      : 'bg-[#0E131C] border-[#2A3241] text-[#C4CCD9] hover:border-[#C8A86B]/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => adjustInventory(entry.id, 1)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                        selected
                          ? 'bg-[#C8A86B] border-[#C8A86B] text-[#0B0E14]'
                          : 'border-[#3D475B] bg-[#0B0E14]'
                      }`}
                    >
                      {selected ? (
                        <Check className="w-3 h-3 stroke-[3]" />
                      ) : (
                        <Plus className="w-2.5 h-2.5 text-[#7B869B]" />
                      )}
                    </span>
                    <ItemIcon src={entry.image} name={entry.name} size="xs" />
                    <span className="truncate font-medium">{entry.name}</span>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {selected ? (
                      <div className="inline-flex items-center gap-1 bg-[#0B0E14] border border-[#C8A86B]/50 rounded px-1 py-0.5">
                        <button
                          type="button"
                          onClick={() => adjustInventory(entry.id, -1)}
                          className="text-[#C8A86B] hover:text-white cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono text-[11px] font-bold text-[#F4E6C3] min-w-[14px] text-center">
                          {count}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustInventory(entry.id, 1)}
                          className="text-[#C8A86B] hover:text-white cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[10px] text-[#6F7B91]">
                        {BASE_CATEGORY_LABELS[entry.category]}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* 右侧：古董图鉴筛选与结果网格 */}
        <div className="lg:col-span-8 space-y-4">
          <div className="card-fantasy rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#8C96A8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={antiqueSearch}
                  onChange={(e) => setAntiqueSearch(e.target.value)}
                  placeholder='搜索古董名、属性或特效（如“极”“三叉戟”“吸血”“无敌”“减甲”）...'
                  className="w-full pl-10 pr-9 py-2.5 rounded-lg bg-[#0B0E14] border border-[#2A3241] text-sm text-[#EFE6D2] placeholder-[#6F7B91] focus:outline-none focus:border-[#C8A86B]"
                />
                {antiqueSearch && (
                  <button
                    type="button"
                    onClick={() => setAntiqueSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8C96A8] hover:text-[#F4E6C3] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* 按当前游玩英雄筛选专属古董池 */}
              <div className="flex items-center gap-1.5 bg-[#0B0E14] border border-[#2A3241] rounded-lg px-2.5 py-1.5 shrink-0">
                <UserCheck className="w-4 h-4 text-[#C8A86B] shrink-0" />
                <select
                  value={heroPoolFilter}
                  onChange={(e) => setHeroPoolFilter(e.target.value)}
                  aria-label="按当前游玩英雄过滤古董池"
                  className="bg-transparent text-xs sm:text-sm text-[#EFE6D2] focus:outline-none max-w-[175px]"
                >
                  <option value="all" className="bg-[#0B0E14]">
                    全部英雄古董池
                  </option>
                  {sortedHeroOptions.map((h) => (
                    <option key={h.id} value={h.id} className="bg-[#0B0E14]">
                      仅看 {h.name} 可刷
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  { id: 'all', label: `全部可合成 (${ANTIQUES.length})` },
                  {
                    id: 'achievement',
                    label: `26 件成就池 (${ACHIEVEMENT_ANTIQUES.length})`,
                  },
                  {
                    id: 'craftable',
                    label: `可合成 / 差 1 件 (${readyCount + almostCount})`,
                  },
                  { id: 'Final', label: '终极古董' },
                  { id: 'Intermediate', label: '过渡古董' },
                  { id: 'Additional', label: '隐藏额外配方' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStageFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded-lg border font-medium transition-colors cursor-pointer ${
                    stageFilter === tab.id
                      ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3]'
                      : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {visibleEvaluations.length === 0 ? (
            <div className="card-fantasy rounded-xl p-10 text-center space-y-2">
              <Sparkles className="w-6 h-6 text-[#C8A86B] mx-auto" />
              <p className="font-display text-lg text-[#F4E6C3]">
                未找到匹配的古董
              </p>
              <p className="text-sm text-[#9BA4B5]">
                请在左侧添加背包散件，或放宽英雄古董池与分类筛选条件。
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {visibleEvaluations.map(renderAntiqueCard)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
