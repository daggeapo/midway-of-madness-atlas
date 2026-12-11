// 模块四（新增）：纪念品与纪念品强化图鉴（184 纪念品 + 238 条 4 档强化、双视图切换、多维筛选与解锁追踪）

import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Filter,
  Gem,
  Info,
  Layers,
  LayoutGrid,
  Search,
  Sparkles,
  Tag,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import type {
  AugmentTier,
  Hero,
  Souvenir,
  SouvenirRarity,
} from '../types/game';
import {
  EXCLUSIVE_SOUVENIRS,
  HERO_MAP,
  HEROES,
  normalizeQuery,
  SHARED_SOUVENIRS,
  SITE_META,
  SOUVENIR_MAP,
  SOUVENIRS,
  TOTAL_SOUVENIR_AUGMENTS,
} from '../utils/gameData';
import { copyToClipboard } from '../utils/storage';
import {
  AUGMENT_TIER_STYLES,
  SOUVENIR_RARITY_STYLES,
} from '../utils/theme';
import { HeroMonogram, ItemIcon } from './Badges';

interface SouvenirsAtlasProps {
  unlockedSouvenirIds: string[];
  onToggleSouvenirUnlocked: (souvenirId: string) => void;
  onOpenHero: (hero: Hero) => void;
  focusedSouvenirId: string | null;
  onClearFocusedSouvenir: () => void;
}

const ALL_RARITIES: SouvenirRarity[] = ['Legendary', 'Epic', 'Rare', 'Uncommon'];
const AUGMENT_TIERS: AugmentTier[] = ['Common', 'Uncommon', 'Rare', 'Legendary'];

const EFFECT_TAG_FILTERS = [
  '治疗续航',
  '吸血',
  '护盾减伤',
  '控制眩晕',
  '暴击分裂',
  '攻速输出',
  '法术爆发',
  '纯粹伤害',
  '召唤幻象',
  '机动移速',
  '减甲削弱',
  '经济成长',
  '保命无敌',
  '范围清怪',
  '主动触发',
  '近战限定',
  '远程限定',
];

const RARITY_ORDER: Record<SouvenirRarity, number> = {
  Legendary: 0,
  Epic: 1,
  Rare: 2,
  Uncommon: 3,
};

/** 纪念品详情弹窗：完整展示效果、精确数值、关联 4 档纪念品强化、解锁条件与适用英雄池 */
function SouvenirDetailModal({
  souvenir,
  unlocked,
  onClose,
  onToggleUnlocked,
  onOpenHero,
}: {
  souvenir: Souvenir | null;
  unlocked: boolean;
  onClose: () => void;
  onToggleUnlocked: (souvenirId: string) => void;
  onOpenHero: (hero: Hero) => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!souvenir) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [souvenir, onClose]);

  if (!souvenir) return null;

  const rarity = SOUVENIR_RARITY_STYLES[souvenir.rarity];
  const ownerHero = souvenir.heroId !== '通用' ? HERO_MAP[souvenir.heroId] : null;
  const mainPoolHeroes = souvenir.mainPoolHeroIds
    .map((id) => HERO_MAP[id])
    .filter(Boolean);
  const flexPoolHeroes = souvenir.flexPoolHeroIds
    .map((id) => HERO_MAP[id])
    .filter(Boolean);

  const handleCopy = async () => {
    const augSummary = souvenir.augments
      .map(
        (a) =>
          `${a.name}（${a.rows
            .map((r) => `${r.label}: ${r.tiers.join('/')}`)
            .join('；')}）`
      )
      .join(' | ');
    const text = `【${souvenir.name} / ${souvenir.enName}】${
      ownerHero ? `${ownerHero.name}专属` : `通用（${souvenir.eligibleHeroIds.length}英雄）`
    } · ${souvenir.cost}金\n效果：${souvenir.description}\n强化：${augSummary}`;
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${souvenir.name} 详情`}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl h-full overflow-y-auto bg-[#0F141D] border-l border-[#2A3241] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部固定抬头 */}
        <div className="sticky top-0 z-20 bg-[#0F141D]/96 backdrop-blur-md border-b border-[#2A3241] px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              <ItemIcon
                src={souvenir.image}
                fallbackSrc={souvenir.cdnImage}
                name={souvenir.name}
                size="lg"
                highlight={unlocked}
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-bold text-[#F4E6C3]">
                    {souvenir.name}
                  </h2>
                  <span className="text-xs font-mono text-[#8C96A8]">
                    {souvenir.enName}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className={`px-2 py-0.5 rounded font-semibold ${rarity.badge}`}
                  >
                    {rarity.label} · {rarity.costNote}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#171D29] border border-[#2A3241] text-[#E5C98B] font-mono">
                    <Coins className="w-3 h-3" />
                    {souvenir.cost.toLocaleString()} 金
                  </span>
                  {ownerHero ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenHero(ownerHero);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#9357C9]/22 border border-[#9357C9]/55 text-[#E1C0FF] hover:bg-[#9357C9]/35 transition-colors cursor-pointer"
                    >
                      <span>{ownerHero.name} 专属</span>
                    </button>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-[#2B5D96]/22 border border-[#3D74B8]/55 text-[#9BC9FA]">
                      {souvenir.ownershipType === 'universal'
                        ? `全英雄通用池（${souvenir.eligibleHeroIds.length} 英雄）`
                        : `多英雄共享池（${souvenir.eligibleHeroIds.length} 英雄）`}
                    </span>
                  )}
                  {souvenir.cooldown && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0B0E14] border border-[#2A3241] text-[#C4CCD9] font-mono">
                      <Clock className="w-3 h-3 text-[#C8A86B]" />
                      冷却 {souvenir.cooldown} 秒
                    </span>
                  )}
                  {souvenir.isActivatable && (
                    <span className="px-2 py-0.5 rounded bg-[#A83232]/25 border border-[#A83232]/55 text-[#F7A1A1] font-semibold">
                      主动触发
                    </span>
                  )}
                  {souvenir.restriction && (
                    <span className="px-2 py-0.5 rounded bg-[#8F6422]/25 border border-[#C8A86B]/55 text-[#F4D28A] font-semibold">
                      {souvenir.restriction}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭纪念品详情"
              className="p-2 rounded-lg bg-[#171D29] border border-[#2A3241] text-[#9BA4B5] hover:text-[#F4E6C3] hover:border-[#C8A86B]/60 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 快捷操作栏 */}
          <div className="mt-3 pt-3 border-t border-[#2A3241]/70 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleUnlocked(souvenir.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                unlocked
                  ? 'bg-[#1D352B]/65 border-[#3A8A68] text-[#7BF0A7]'
                  : 'bg-[#171D29] border-[#2A3241] hover:border-[#C8A86B]/60 text-[#EFE6D2]'
              }`}
            >
              {unlocked ? (
                <>
                  <BookmarkCheck className="w-4 h-4" />
                  已标记解锁（同步至通关追踪）
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-4 h-4 text-[#C8A86B]" />
                  标记为已解锁收集
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171D29] border border-[#2A3241] hover:border-[#C8A86B]/60 text-xs text-[#C8A86B] transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#5BD69D]" />
                  已复制简报
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  复制效果与强化
                </>
              )}
            </button>
          </div>
        </div>

        {/* 主内容区 */}
        <div className="p-5 space-y-6 pb-20 sm:pb-10">
          {/* 1. 完整效果描述与精确参数 */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Gem className="w-4 h-4 text-[#D4A8FA]" />
              <h3 className="text-sm font-bold tracking-wider text-[#F4E6C3]">
                完整效果说明
              </h3>
            </div>
            <div className="rounded-xl bg-[#131822] border border-[#2A3241] p-4 space-y-3">
              <p className="text-sm text-[#E6E1D6] leading-relaxed whitespace-pre-line">
                {souvenir.description}
              </p>

              {souvenir.stats.length > 0 && (
                <div className="pt-3 border-t border-[#2A3241]/70 grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {souvenir.stats.map((st, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg bg-[#0B0E14] border border-[#2A3241] px-2.5 py-2"
                    >
                      <div className="text-[10px] text-[#8C96A8] truncate">
                        {st.label}
                      </div>
                      <div className="font-mono text-xs sm:text-sm font-bold text-[#E5C98B] mt-0.5">
                        {st.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* 2. 关联纪念品强化（Souvenir Augments）4 档精确数值表 */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C8A86B]" />
                <h3 className="text-sm font-bold tracking-wider text-[#C8A86B]">
                  关联纪念品强化（共 {souvenir.augments.length} 项）
                </h3>
              </div>
              <span className="text-[11px] text-[#8C96A8]">
                客户端 {SITE_META.clientVersion} 精确四档强化数值
              </span>
            </div>

            {souvenir.augments.length === 0 ? (
              <div className="rounded-xl bg-[#131822] border border-[#2A3241] p-4 text-xs text-[#9BA4B5]">
                该纪念品当前版本暂无独立纪念品强化词条。
              </div>
            ) : (
              <div className="space-y-3">
                {souvenir.augments.map((aug) => (
                  <div
                    key={aug.id}
                    className="rounded-xl bg-[#131822] border border-[#C8A86B]/35 overflow-hidden"
                  >
                    <div className="px-4 py-2.5 bg-[#171D29] border-b border-[#2A3241] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-[#F4E6C3]">
                          {aug.name}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-[#8C96A8]">
                        商店强化参考价：{aug.goldCosts.join(' / ')} 金
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#0F141D] border-b border-[#2A3241] text-[11px]">
                            <th className="px-3.5 py-2 font-semibold text-[#9BA4B5] min-w-[130px]">
                              强化词条
                            </th>
                            {AUGMENT_TIERS.map((tier, tIdx) => (
                              <th
                                key={tier}
                                className={`px-2.5 py-2 text-center font-semibold ${AUGMENT_TIER_STYLES[tier].text}`}
                              >
                                <div>{AUGMENT_TIER_STYLES[tier].label}</div>
                                <div className="font-mono text-[9px] opacity-70 font-normal">
                                  {aug.goldCosts[tIdx]}金
                                </div>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#2A3241]/60">
                          {aug.rows.map((row) => (
                            <tr key={row.key}>
                              <td className="px-3.5 py-2.5 text-[#DCE3EF] font-medium">
                                {row.label}
                              </td>
                              {row.tiers.map((val, tIdx) => {
                                const isZero =
                                  val === '0' || val === '0%' || val === '';
                                const tStyle =
                                  AUGMENT_TIER_STYLES[AUGMENT_TIERS[tIdx]];
                                return (
                                  <td
                                    key={tIdx}
                                    className={`px-2.5 py-2.5 text-center font-mono ${
                                      isZero
                                        ? 'text-[#4B5568]'
                                        : `font-bold ${tStyle.text}`
                                    }`}
                                  >
                                    {isZero ? '—' : `+${val}`}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-lg bg-[#0B0E14]/85 border border-[#2A3241] px-3 py-2 text-[11px] text-[#9BA4B5] flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-[#C8A86B] mt-0.5 shrink-0" />
              <span>
                纪念品强化仅在持有对应纪念品后刷出，且绝大多数纪念品强化自
                <span className="text-[#D4A8FA] font-semibold"> 稀有 </span>与
                <span className="text-[#F4D896] font-semibold"> 传说 </span>
                档位起生效（表中「—」表示该品质档位不提供此加成）。
              </span>
            </div>
          </section>

          {/* 3. 获取与解锁条件 */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Unlock className="w-4 h-4 text-[#7AD6AE]" />
              <h3 className="text-sm font-bold tracking-wider text-[#F4E6C3]">
                解锁与局内获取条件
              </h3>
            </div>
            <div className="rounded-xl bg-[#131822] border border-[#2A3241] p-4 space-y-2 text-xs sm:text-sm text-[#D6DCE6]">
              <p className="leading-relaxed">{souvenir.unlockCondition}</p>
              <div className="text-[11px] text-[#9BA4B5] pt-1 border-t border-[#2A3241]/60">
                成就提示：持有该纪念品并至少击败第一幕首领，即可计入官方「收集每种纪念品」成就进度。
              </div>
            </div>
          </section>

          {/* 4. 适用英雄物品池 */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#C8A86B]" />
                <h3 className="text-sm font-bold tracking-wider text-[#F4E6C3]">
                  适用英雄池（共 {souvenir.eligibleHeroIds.length} 名英雄）
                </h3>
              </div>
              <span className="text-[11px] text-[#8C96A8]">
                点击英雄查看技能与出装
              </span>
            </div>

            {mainPoolHeroes.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-[#D4A8FA] font-semibold">
                  主纪念品池（{mainPoolHeroes.length} 名）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {mainPoolHeroes.map((hero) => (
                    <button
                      key={`main-${hero.id}`}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenHero(hero);
                      }}
                      className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-lg bg-[#131822] border border-[#9357C9]/45 hover:border-[#C8A86B] text-xs text-[#F4E6C3] transition-colors cursor-pointer"
                    >
                      <HeroMonogram hero={hero} size="xs" />
                      <span>{hero.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {flexPoolHeroes.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] text-[#89C2FA] font-semibold">
                  弹性纪念品池（{flexPoolHeroes.length} 名）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {flexPoolHeroes.map((hero) => (
                    <button
                      key={`flex-${hero.id}`}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenHero(hero);
                      }}
                      className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-lg bg-[#131822] border border-[#2A3241] hover:border-[#C8A86B] text-xs text-[#DCE3EF] transition-colors cursor-pointer"
                    >
                      <HeroMonogram hero={hero} size="xs" />
                      <span>{hero.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 5. 关键词标签 */}
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#2A3241]/70">
            {souvenir.tags.map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded-full bg-[#0B0E14] border border-[#2A3241] text-[10px] text-[#9BA4B5]"
              >
                #{tag}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SouvenirsAtlas({
  unlockedSouvenirIds,
  onToggleSouvenirUnlocked,
  onOpenHero,
  focusedSouvenirId,
  onClearFocusedSouvenir,
}: SouvenirsAtlasProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [heroFilter, setHeroFilter] = useState<string>('all'); // 'all' | 'universal' | heroId
  const [includeHeroSharedPool, setIncludeHeroSharedPool] = useState(true);
  const [rarityFilter, setRarityFilter] = useState<SouvenirRarity | 'All'>('All');
  const [tagFilter, setTagFilter] = useState<string>('全部');
  const [unlockFilter, setUnlockFilter] = useState<'all' | 'unlocked' | 'locked'>(
    'all'
  );
  const [viewMode, setViewMode] = useState<'grid' | 'grouped'>('grid');
  const [selectedSouvenir, setSelectedSouvenir] = useState<Souvenir | null>(null);

  // 支持从英雄抽屉 / 阵容卡片 / 全局搜索直接打开指定纪念品详情
  useEffect(() => {
    if (!focusedSouvenirId) return;
    const target = SOUVENIR_MAP[focusedSouvenirId];
    if (target) {
      setSelectedSouvenir(target);
    }
    onClearFocusedSouvenir();
  }, [focusedSouvenirId, onClearFocusedSouvenir]);

  const sortedHeroes = useMemo(
    () => [...HEROES].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
    []
  );

  const unlockedCount = useMemo(
    () => SOUVENIRS.filter((s) => unlockedSouvenirIds.includes(s.id)).length,
    [unlockedSouvenirIds]
  );

  const unlockedPct =
    SOUVENIRS.length > 0 ? Math.round((unlockedCount / SOUVENIRS.length) * 100) : 0;

  const filteredSouvenirs = useMemo(() => {
    const q = normalizeQuery(searchQuery);

    const list = SOUVENIRS.filter((s) => {
      // 1. 所属英雄过滤
      if (heroFilter === 'universal') {
        if (s.heroId !== '通用') return false;
      } else if (heroFilter !== 'all') {
        if (includeHeroSharedPool) {
          if (s.heroId !== heroFilter && !s.eligibleHeroIds.includes(heroFilter)) {
            return false;
          }
        } else {
          if (s.heroId !== heroFilter) return false;
        }
      }

      // 2. 品质 / 稀有度过滤
      if (rarityFilter !== 'All' && s.rarity !== rarityFilter) return false;

      // 3. 效果标签过滤
      if (tagFilter !== '全部' && !s.tags.includes(tagFilter)) return false;

      // 4. 解锁状态过滤
      const isUnlocked = unlockedSouvenirIds.includes(s.id);
      if (unlockFilter === 'unlocked' && !isUnlocked) return false;
      if (unlockFilter === 'locked' && isUnlocked) return false;

      // 5. 中英文 + 强化词条模糊检索
      if (!q) return true;
      const ownerHero = s.heroId !== '通用' ? HERO_MAP[s.heroId] : null;
      const hay = normalizeQuery(
        [
          s.name,
          s.enName,
          ownerHero?.name || '通用 共享',
          ownerHero?.enName || '',
          ...(ownerHero?.tags || []),
          s.description,
          s.unlockCondition,
          ...s.tags,
          ...(s.searchAliases || []),
          ...s.stats.map((st) => `${st.label} ${st.value}`),
          ...s.augments.flatMap((a) => [
            a.name,
            a.enName || '',
            ...a.rows.map((r) => `${r.label} ${r.tiers.join(' ')}`),
          ]),
        ].join(' ')
      );
      return hay.includes(q);
    });

    // 若选中某特定英雄，把该英雄专属纪念品置顶
    if (heroFilter !== 'all' && heroFilter !== 'universal') {
      list.sort((a, b) => {
        const aOwn = a.heroId === heroFilter ? 0 : 1;
        const bOwn = b.heroId === heroFilter ? 0 : 1;
        if (aOwn !== bOwn) return aOwn - bOwn;
        if (RARITY_ORDER[a.rarity] !== RARITY_ORDER[b.rarity]) {
          return RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity];
        }
        return a.name.localeCompare(b.name, 'zh-CN');
      });
    }

    return list;
  }, [
    searchQuery,
    heroFilter,
    includeHeroSharedPool,
    rarityFilter,
    tagFilter,
    unlockFilter,
    unlockedSouvenirIds,
  ]);

  // 按英雄分组数据（仅在 grouped 视图使用）
  const groupedByHero = useMemo(() => {
    const sharedList: Souvenir[] = [];
    const byHero = new Map<string, Souvenir[]>();

    for (const s of filteredSouvenirs) {
      if (s.heroId === '通用') {
        sharedList.push(s);
      } else {
        const arr = byHero.get(s.heroId) || [];
        arr.push(s);
        byHero.set(s.heroId, arr);
      }
    }

    const heroGroups = Array.from(byHero.entries())
      .map(([hId, items]) => ({
        heroId: hId,
        hero: HERO_MAP[hId],
        items,
      }))
      .sort((a, b) =>
        (a.hero?.name || a.heroId).localeCompare(
          b.hero?.name || b.heroId,
          'zh-CN'
        )
      );

    return { sharedList, heroGroups };
  }, [filteredSouvenirs]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    heroFilter !== 'all' ||
    rarityFilter !== 'All' ||
    tagFilter !== '全部' ||
    unlockFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setHeroFilter('all');
    setRarityFilter('All');
    setTagFilter('全部');
    setUnlockFilter('all');
  };

  const renderSouvenirCard = (souv: Souvenir) => {
    const rarity = SOUVENIR_RARITY_STYLES[souv.rarity];
    const unlocked = unlockedSouvenirIds.includes(souv.id);
    const ownerHero = souv.heroId !== '通用' ? HERO_MAP[souv.heroId] : null;
    const firstAug = souv.augments[0];
    const firstRow = firstAug?.rows[0];
    const activeTierValues = firstRow
      ? firstRow.tiers.filter((t) => t !== '0' && t !== '0%' && t !== '')
      : [];

    return (
      <article
        key={souv.id}
        onClick={() => setSelectedSouvenir(souv)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelectedSouvenir(souv);
          }
        }}
        className={`card-fantasy group rounded-xl p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
          unlocked ? 'border-[#3A8A68]/70 bg-[#15241E]/40' : rarity.border
        }`}
      >
        <div className="space-y-2.5">
          {/* 顶部：官方图标 + 名称 + 品质 + 一键解锁标记 */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <ItemIcon
                src={souv.image}
                fallbackSrc={souv.cdnImage}
                name={souv.name}
                size="md"
                highlight={unlocked}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#F4E6C3] group-hover:text-[#E5C98B] transition-colors truncate">
                    {souv.name}
                  </h3>
                </div>
                <div className="text-[10px] font-mono text-[#7D879A] truncate">
                  {souv.enName}
                </div>
              </div>
            </div>

            <button
              type="button"
              title={unlocked ? '已标记解锁（点击取消）' : '标记为已解锁收集'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSouvenirUnlocked(souv.id);
              }}
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                unlocked
                  ? 'bg-[#1D352B]/70 border-[#3A8A68] text-[#7BF0A7]'
                  : 'bg-[#0B0E14]/80 border-[#2A3241] text-[#6F7B91] hover:text-[#E5C98B] hover:border-[#C8A86B]/55'
              }`}
            >
              {unlocked ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <BookmarkPlus className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* 归属 + 品质 + 价格微标 */}
          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
            <span className={`px-1.5 py-0.5 rounded font-semibold ${rarity.badge}`}>
              {rarity.label}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#0B0E14] border border-[#2A3241] text-[#C8A86B] font-mono">
              {souv.cost.toLocaleString()} 金
            </span>
            {ownerHero ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#9357C9]/18 border border-[#9357C9]/45 text-[#E1C0FF] font-medium">
                {ownerHero.name} 专属
              </span>
            ) : (
              <span className="px-1.5 py-0.5 rounded bg-[#2B5D96]/18 border border-[#3D74B8]/45 text-[#9BC9FA]">
                通用 · {souv.eligibleHeroIds.length} 英雄
              </span>
            )}
            {souv.restriction && (
              <span className="px-1.5 py-0.5 rounded bg-[#8F6422]/25 border border-[#C8A86B]/45 text-[#F4D28A]">
                {souv.restriction}
              </span>
            )}
            {souv.isActivatable && (
              <span className="px-1.5 py-0.5 rounded bg-[#A83232]/25 border border-[#A83232]/50 text-[#F7A1A1]">
                主动
              </span>
            )}
          </div>

          {/* 效果摘要 */}
          <p className="text-xs text-[#C7CFDC] line-clamp-3 leading-relaxed">
            {souv.description}
          </p>

          {/* 纪念品强化速览 */}
          {firstRow && (
            <div className="rounded-lg bg-[#0B0E14]/85 border border-[#2A3241] px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2">
              <span className="text-[#9BA4B5] truncate flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#D4A8FA] shrink-0" />
                <span className="truncate">{firstRow.label}</span>
              </span>
              <span className="font-mono text-[10px] font-semibold text-[#F4D896] shrink-0">
                {activeTierValues.length > 0
                  ? `+${activeTierValues.join(' / ')}`
                  : '查看详情'}
              </span>
            </div>
          )}
        </div>

        {/* 底部元信息 */}
        <div className="pt-2 border-t border-[#2A3241]/70 flex items-center justify-between text-[11px] text-[#8C96A8]">
          <span className="truncate">
            {souv.augments.length} 项纪念品强化
            {souv.excludeFromDoorPrize ? ' · 非门奖' : ''}
          </span>
          <span className="text-[#D4A8FA] group-hover:translate-x-0.5 transition-transform font-medium shrink-0">
            强化与详情 →
          </span>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-5">
      {/* 顶部抬头与收集进度摘要 */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#F4E6C3] tracking-wide">
            纪念品与强化图鉴
          </h1>
          <p className="text-xs sm:text-sm text-[#9BA4B5]">
            对齐 {SITE_META.patchVersion}：完整收录全部 {SOUVENIRS.length} 件现网可收集纪念品（
            {EXCLUSIVE_SOUVENIRS.length} 件英雄专属 + {SHARED_SOUVENIRS.length} 件通用/共享）与{' '}
            {TOTAL_SOUVENIR_AUGMENTS} 条四档纪念品强化。难{' '}
            {SITE_META.souvenirMeta.eldritchStartingLevel} 宫廷小丑起可刷出邪异修正。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="px-3 py-1.5 rounded-lg bg-[#9357C9]/18 border border-[#9357C9]/55 text-[#E1C0FF] flex items-center gap-2">
            <Gem className="w-3.5 h-3.5 text-[#D4A8FA]" />
            <span>
              已解锁 <b className="font-mono">{unlockedCount}</b>/{SOUVENIRS.length}（
              {unlockedPct}%）
            </span>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-[#131822] border border-[#2A3241] text-[#C8A86B]">
            强化词条 <b className="font-mono">{TOTAL_SOUVENIR_AUGMENTS}</b> 项
          </div>
        </div>
      </section>

      {/* 多维筛选与检索面板 */}
      <section className="card-fantasy rounded-xl p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row gap-3">
          {/* 搜索输入框 */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8C96A8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='搜索纪念品名、英雄名、效果关键词、强化词条或英文别名（如“诅咒口哨”“吸血”“侧翼机枪”“cutlass”）...'
              className="w-full pl-10 pr-9 py-2.5 rounded-lg bg-[#0B0E14] border border-[#2A3241] text-sm text-[#EFE6D2] placeholder-[#6F7B91] focus:outline-none focus:border-[#C8A86B]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="清空搜索"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8C96A8] hover:text-[#F4E6C3] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* 所属英雄选择器 + 视图切换 */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-[#0B0E14] border border-[#2A3241] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setHeroFilter('all')}
                className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                  heroFilter === 'all'
                    ? 'bg-[#C8A86B]/20 text-[#F4E6C3]'
                    : 'text-[#8C96A8] hover:text-[#E6E1D6]'
                }`}
              >
                全部
              </button>
              <button
                type="button"
                onClick={() => setHeroFilter('universal')}
                className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                  heroFilter === 'universal'
                    ? 'bg-[#2B5D96]/30 text-[#9BC9FA]'
                    : 'text-[#8C96A8] hover:text-[#E6E1D6]'
                }`}
              >
                通用 ({SHARED_SOUVENIRS.length})
              </button>
            </div>

            <select
              value={
                heroFilter !== 'all' && heroFilter !== 'universal'
                  ? heroFilter
                  : ''
              }
              onChange={(e) => setHeroFilter(e.target.value || 'all')}
              aria-label="按指定英雄筛选纪念品"
              className="px-2.5 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3241] text-xs text-[#EFE6D2] focus:outline-none focus:border-[#C8A86B]"
            >
              <option value="">指定英雄筛选…</option>
              {sortedHeroes.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}（{h.exclusiveSouvenirIds?.length || 0} 专属）
                </option>
              ))}
            </select>

            {/* 网格视图 vs 按英雄分组视图 */}
            <div className="inline-flex rounded-lg bg-[#0B0E14] border border-[#2A3241] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="卡片网格视图"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[#C8A86B]/20 text-[#E5C98B]'
                    : 'text-[#8C96A8] hover:text-[#E6E1D6]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">网格</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grouped')}
                title="按英雄分组视图"
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                  viewMode === 'grouped'
                    ? 'bg-[#C8A86B]/20 text-[#E5C98B]'
                    : 'text-[#8C96A8] hover:text-[#E6E1D6]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">按英雄分组</span>
              </button>
            </div>
          </div>
        </div>

        {/* 选中特定英雄时，提供“仅看专属 / 含可刷共享池”切换 */}
        {heroFilter !== 'all' && heroFilter !== 'universal' && HERO_MAP[heroFilter] && (
          <div className="rounded-lg bg-[#9357C9]/12 border border-[#9357C9]/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <HeroMonogram hero={HERO_MAP[heroFilter]} size="xs" />
              <span className="text-[#F4E6C3] font-semibold">
                当前聚焦：{HERO_MAP[heroFilter].name}
              </span>
              <span className="text-[#AEB7C7]">
                （专属 {HERO_MAP[heroFilter].exclusiveSouvenirIds?.length || 0} 件）
              </span>
            </div>
            <label className="inline-flex items-center gap-2 text-[#DCE3EF] cursor-pointer">
              <input
                type="checkbox"
                checked={includeHeroSharedPool}
                onChange={(e) => setIncludeHeroSharedPool(e.target.checked)}
                className="accent-[#C8A86B]"
              />
              同时显示该英雄局内可刷出的通用 / 共享纪念品
            </label>
          </div>
        )}

        {/* 品质、解锁状态筛选 */}
        <div className="pt-2.5 border-t border-[#2A3241]/70 flex flex-wrap items-center gap-y-2.5 gap-x-4 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#8C96A8] flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> 品质档位：
            </span>
            <button
              type="button"
              onClick={() => setRarityFilter('All')}
              className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                rarityFilter === 'All'
                  ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3]'
                  : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
              }`}
            >
              全部
            </button>
            {ALL_RARITIES.map((r) => {
              const st = SOUVENIR_RARITY_STYLES[r];
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRarityFilter(r)}
                  className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                    rarityFilter === r
                      ? st.badge
                      : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                  }`}
                >
                  {st.label}（{st.costNote.replace('档', '')}）
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#8C96A8]">解锁状态：</span>
            {(
              [
                { id: 'all', label: '全部' },
                { id: 'unlocked', label: `已解锁 (${unlockedCount})` },
                {
                  id: 'locked',
                  label: `未解锁 (${SOUVENIRS.length - unlockedCount})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setUnlockFilter(opt.id)}
                className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                  unlockFilter === opt.id
                    ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3]'
                    : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto text-xs text-[#F08C8C] hover:text-[#FFA8A8] underline underline-offset-2 cursor-pointer"
            >
              重置筛选 ({filteredSouvenirs.length}/{SOUVENIRS.length})
            </button>
          )}
        </div>

        {/* 效果标签筛选 */}
        <div className="pt-2.5 border-t border-[#2A3241]/60 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#8C96A8] mr-1 flex items-center gap-1">
            <Tag className="w-3 h-3" /> 效果标签：
          </span>
          {['全部', ...EFFECT_TAG_FILTERS].map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setTagFilter(tagFilter === tag ? '全部' : tag)}
              className={`px-2.5 py-0.5 rounded-full text-[11px] border transition-colors cursor-pointer ${
                tagFilter === tag
                  ? 'bg-[#9357C9]/28 border-[#9357C9] text-[#F4E6C3]'
                  : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:border-[#C8A86B]/45 hover:text-[#EFE6D2]'
              }`}
            >
              {tag === '全部' ? '全部标签' : `#${tag}`}
            </button>
          ))}
        </div>
      </section>

      {/* 结果统计栏 */}
      <div className="flex items-center justify-between text-xs text-[#9BA4B5]">
        <span>
          当前显示 <b className="text-[#F4E6C3]">{filteredSouvenirs.length}</b> 件纪念品（点击任意卡片展开完整 4 档纪念品强化与英雄池）
        </span>
      </div>

      {/* 结果展示区 */}
      {filteredSouvenirs.length === 0 ? (
        <div className="card-fantasy rounded-xl p-10 text-center space-y-3">
          <Gem className="w-7 h-7 text-[#D4A8FA] mx-auto" />
          <p className="font-display text-lg text-[#F4E6C3]">
            未找到符合条件的纪念品
          </p>
          <p className="text-sm text-[#9BA4B5]">
            可尝试清空关键词，或放宽英雄、品质、效果标签与解锁状态筛选。
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 rounded-lg bg-[#C8A86B]/20 border border-[#C8A86B] text-sm font-medium text-[#F4E6C3] hover:bg-[#C8A86B]/30 transition-colors cursor-pointer"
          >
            重置全部筛选
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredSouvenirs.map(renderSouvenirCard)}
        </div>
      ) : (
        /* 按英雄分组视图 */
        <div className="space-y-7">
          {groupedByHero.sharedList.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#2B5D96]/25 border border-[#3D74B8]/55 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-[#89C2FA]" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#F4E6C3]">
                    通用与多英雄共享纪念品
                  </h2>
                  <div className="text-[11px] text-[#8C96A8]">
                    共 {groupedByHero.sharedList.length} 件（按官方售价档位降序）
                  </div>
                </div>
                <div className="flex-1 gilded-divider ml-2" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {groupedByHero.sharedList.map(renderSouvenirCard)}
              </div>
            </section>
          )}

          {groupedByHero.heroGroups.map(({ heroId, hero, items }) => {
            const heroUnlocked = items.filter((i) =>
              unlockedSouvenirIds.includes(i.id)
            ).length;
            return (
              <section key={heroId} className="space-y-3">
                <div className="flex items-center gap-3">
                  {hero ? (
                    <button
                      type="button"
                      onClick={() => onOpenHero(hero)}
                      className="flex items-center gap-2.5 group cursor-pointer text-left"
                    >
                      <HeroMonogram hero={hero} size="sm" />
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-base font-bold text-[#F4E6C3] group-hover:text-[#E5C98B] transition-colors">
                            {hero.name}
                          </h2>
                          <span className="text-[11px] font-mono text-[#7D879A]">
                            {hero.enName}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8C96A8]">
                          专属纪念品 {items.length} 件 · 已解锁 {heroUnlocked}/
                          {items.length} · {hero.unlockMethod}
                        </div>
                      </div>
                    </button>
                  ) : (
                    <h2 className="text-base font-bold text-[#F4E6C3]">
                      {heroId}
                    </h2>
                  )}
                  <div className="flex-1 gilded-divider ml-2" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {items.map(renderSouvenirCard)}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* 纪念品详情侧滑抽屉弹窗 */}
      <SouvenirDetailModal
        souvenir={selectedSouvenir}
        unlocked={
          selectedSouvenir
            ? unlockedSouvenirIds.includes(selectedSouvenir.id)
            : false
        }
        onClose={() => setSelectedSouvenir(null)}
        onToggleUnlocked={onToggleSouvenirUnlocked}
        onOpenHero={onOpenHero}
      />
    </div>
  );
}
