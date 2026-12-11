// 模块一：英雄强度榜与技能改动百科（官方立绘、分难度机制评语、多维筛选与词条检索）

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Filter,
  LayoutGrid,
  List,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  DifficultyId,
  Hero,
  HeroRole,
  PrimaryAttribute,
  TierRank,
} from '../types/game';
import {
  DIFFICULTY_MAP,
  HEROES,
  normalizeQuery,
  SITE_META,
  SOUVENIR_MAP,
} from '../utils/gameData';
import {
  ATTACK_TYPE_LABELS,
  ATTRIBUTE_STYLES,
  ROLE_LABELS,
  TIER_STYLES,
} from '../utils/theme';
import {
  DifficultyBanner,
  DifficultySelector,
  HeroMonogram,
  TierBadge,
} from './Badges';

interface HeroTierListProps {
  selectedDifficulty: DifficultyId;
  onSelectDifficulty: (id: DifficultyId) => void;
  clearedHeroIdsForDifficulty: string[];
  onToggleClear: (heroId: string, difficultyId: DifficultyId) => void;
  onOpenHero: (hero: Hero) => void;
}

const ALL_ROLES: HeroRole[] = [
  'Tank',
  'Support',
  'Wave Clear',
  'Boss DPS',
  'Control',
  'Burst',
];

const ALL_TIERS: TierRank[] = ['S', 'A', 'B', 'C', 'D'];

const ALL_ATTRIBUTES: PrimaryAttribute[] = [
  'Strength',
  'Agility',
  'Intelligence',
  'Universal',
];

const QUICK_KEYWORDS = [
  '护甲',
  '吸血',
  '分裂',
  '眩晕',
  '驱散',
  '纯粹',
  '护盾',
  '冷却',
  '召唤',
  '疯狂',
];

export function HeroTierList({
  selectedDifficulty,
  onSelectDifficulty,
  clearedHeroIdsForDifficulty,
  onToggleClear,
  onOpenHero,
}: HeroTierListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState<HeroRole | 'All'>('All');
  const [selectedTier, setSelectedTier] = useState<TierRank | 'All'>('All');
  const [selectedAttr, setSelectedAttr] = useState<PrimaryAttribute | 'All'>(
    'All'
  );
  const [waveFilter, setWaveFilter] = useState<'all' | '1' | '2'>('all');
  const [viewMode, setViewMode] = useState<'tiers' | 'grid'>('tiers');
  const [showDifficultyDetails, setShowDifficultyDetails] = useState(true);

  const activeDifficultyObj = DIFFICULTY_MAP[selectedDifficulty];

  const filteredHeroes = useMemo(() => {
    const q = normalizeQuery(searchQuery);

    return HEROES.filter((hero) => {
      if (selectedRole !== 'All' && !hero.roles.includes(selectedRole)) {
        return false;
      }
      if (
        selectedTier !== 'All' &&
        hero.tiers[selectedDifficulty] !== selectedTier
      ) {
        return false;
      }
      if (selectedAttr !== 'All' && hero.primaryAttribute !== selectedAttr) {
        return false;
      }
      if (waveFilter !== 'all' && String(hero.wave) !== waveFilter) {
        return false;
      }
      if (!q) return true;

      const heroText = normalizeQuery(
        [
          hero.name,
          hero.enName,
          hero.title,
          hero.summary,
          hero.buildNote,
          hero.unlockMethod,
          hero.tierReasons?.[selectedDifficulty],
          ...hero.roles.map((r) => ROLE_LABELS[r]),
          ...hero.tags,
          ...(hero.exclusiveSouvenirIds || []).map(
            (sid) => `${SOUVENIR_MAP[sid]?.name || ''} ${SOUVENIR_MAP[sid]?.enName || ''}`
          ),
          ...hero.skills.flatMap((s) => [
            s.name,
            s.description,
            s.vanillaComparison,
            ...s.keywords,
            ...(s.diffRows || []).map((r) => `${r.label} ${r.midway}`),
          ]),
        ].join(' ')
      );

      return heroText.includes(q);
    });
  }, [
    searchQuery,
    selectedRole,
    selectedTier,
    selectedAttr,
    waveFilter,
    selectedDifficulty,
  ]);

  const groupedByTier = useMemo(() => {
    const groups: Record<TierRank, Hero[]> = {
      S: [],
      A: [],
      B: [],
      C: [],
      D: [],
      TBD: [],
    };
    for (const hero of filteredHeroes) {
      groups[hero.tiers[selectedDifficulty]].push(hero);
    }
    return groups;
  }, [filteredHeroes, selectedDifficulty]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedRole !== 'All' ||
    selectedTier !== 'All' ||
    selectedAttr !== 'All' ||
    waveFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedRole('All');
    setSelectedTier('All');
    setSelectedAttr('All');
    setWaveFilter('all');
  };

  const renderHeroCard = (hero: Hero) => {
    const tier = hero.tiers[selectedDifficulty];
    const attr = ATTRIBUTE_STYLES[hero.primaryAttribute];
    const isCleared = clearedHeroIdsForDifficulty.includes(hero.id);
    const q = normalizeQuery(searchQuery);

    const matchedSkill = q
      ? hero.skills.find((s) =>
          normalizeQuery(
            [s.name, s.description, s.vanillaComparison, ...s.keywords].join(' ')
          ).includes(q)
        )
      : undefined;

    const diffSkillCount = hero.skills.filter((s) => s.diffRows?.length).length;
    const reasonText = hero.tierReasons?.[selectedDifficulty] || hero.summary;

    return (
      <div
        key={hero.id}
        onClick={() => onOpenHero(hero)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenHero(hero);
          }
        }}
        className={`card-fantasy group rounded-xl p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-3 ${TIER_STYLES[tier].glow}`}
      >
        <div className="space-y-2.5">
          {/* 顶部：官方立绘 + 名称 + 评级 + 快捷通关勾选 */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <HeroMonogram hero={hero} size="md" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#F4E6C3] group-hover:text-[#E5C98B] transition-colors truncate">
                    {hero.name}
                  </h3>
                  {hero.isNew && (
                    <span className="px-1.5 py-0.2 rounded bg-[#A83232]/85 text-[9px] font-bold tracking-wider text-white">
                      新增
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#9BA4B5] line-clamp-1">
                  {hero.title}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                title={
                  isCleared
                    ? `已标记通关「${activeDifficultyObj.name}」（点击取消）`
                    : `标记已通关「${activeDifficultyObj.name}」`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleClear(hero.id, selectedDifficulty);
                }}
                className={`p-1 rounded-md border transition-colors cursor-pointer ${
                  isCleared
                    ? 'bg-[#1D352B]/60 border-[#3A8A68]/70 text-[#5BD69D]'
                    : 'bg-[#0B0E14]/70 border-[#2A3241] text-[#647087] hover:text-[#C8A86B] hover:border-[#C8A86B]/50'
                }`}
              >
                {isCleared ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Circle className="w-4 h-4" />
                )}
              </button>
              <TierBadge tier={tier} size="sm" />
            </div>
          </div>

          {/* 定位与属性标签 */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${attr.badge}`}
            >
              {attr.short}
            </span>
            <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#0B0E14] border border-[#2A3241] text-[#9BA4B5]">
              {ATTACK_TYPE_LABELS[hero.attackType]}
            </span>
            {hero.roles.map((role) => (
              <span
                key={role}
                className="px-1.5 py-0.5 rounded text-[10px] bg-[#1D2433] text-[#C7CFDC]"
              >
                {ROLE_LABELS[role]}
              </span>
            ))}
          </div>

          {/* 命中技能预览或当前难度评语 */}
          {matchedSkill ? (
            <div className="rounded-lg bg-[#C8A86B]/10 border border-[#C8A86B]/35 px-2.5 py-2 text-[11px] text-[#EFE0BD]">
              <div className="font-semibold text-[#E5C98B] flex items-center gap-1 mb-0.5">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="truncate">技能命中：{matchedSkill.name}</span>
              </div>
              <p className="line-clamp-2 text-[#DDD3BC]">
                {matchedSkill.description}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[#AEB7C7] line-clamp-2 leading-relaxed">
              {reasonText}
            </p>
          )}
        </div>

        {/* 底部元信息：解锁方式 + 数值改动与古董池计数 */}
        <div className="pt-2 border-t border-[#2A3241]/70 flex items-center justify-between text-[11px] text-[#8C96A8]">
          <span
            className={
              hero.unlockMethod === '初始可用'
                ? 'text-[#7AD6AE] font-medium'
                : 'text-[#9BA4B5] truncate max-w-[55%]'
            }
          >
            {hero.unlockMethod}
          </span>
          <span className="text-[#C8A86B] group-hover:translate-x-0.5 transition-transform font-medium shrink-0">
            {diffSkillCount > 0
              ? `${diffSkillCount} 项改动`
              : `${hero.skills.length} 技能`}{' '}
            · {hero.exclusiveSouvenirIds?.length || 0} 专属纪念品 →
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 顶部难度选择栏 */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#F4E6C3] tracking-wide">
              英雄强度榜与技能改动百科
            </h1>
            <p className="text-xs sm:text-sm text-[#9BA4B5]">
              对齐 {SITE_META.patchVersion}：切换 {SITE_META.counts.difficulties} 档难度查看评级理由、常规 vs 迷乱奇境参数对照、专属纪念品与商店古董池。
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowDifficultyDetails((prev) => !prev)}
            className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-[#131822] border border-[#2A3241] text-xs text-[#C8A86B] hover:border-[#C8A86B]/55 transition-colors cursor-pointer"
          >
            {showDifficultyDetails ? '收起难度数值与规则' : '展开难度数值与规则'}
          </button>
        </div>

        <DifficultySelector
          selected={selectedDifficulty}
          onSelect={(id) => {
            if (id !== 'all') onSelectDifficulty(id);
          }}
        />

        {showDifficultyDetails && (
          <DifficultyBanner difficulty={activeDifficultyObj} />
        )}
      </section>

      {/* 多维筛选与技能关键词搜索面板 */}
      <section className="card-fantasy rounded-xl p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8C96A8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='搜索英雄名/外号或技能机制（如“护甲”“吸血”“分裂”“奶绿”“疯狂”）...'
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

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-[#0B0E14] border border-[#2A3241] p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: `全部英雄 (${HEROES.length})` },
                  {
                    id: '1',
                    label: `第一批 (${HEROES.filter((h) => h.wave === 1).length})`,
                  },
                  {
                    id: '2',
                    label: `第二批新增 (${HEROES.filter((h) => h.wave === 2).length})`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setWaveFilter(opt.id)}
                  className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                    waveFilter === opt.id
                      ? 'bg-[#C8A86B]/20 text-[#F4E6C3]'
                      : 'text-[#8C96A8] hover:text-[#E6E1D6]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-lg bg-[#0B0E14] border border-[#2A3241] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('tiers')}
                title="按强度分级显示"
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'tiers'
                    ? 'bg-[#C8A86B]/20 text-[#E5C98B]'
                    : 'text-[#8C96A8] hover:text-[#E6E1D6]'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="紧凑网格显示"
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[#C8A86B]/20 text-[#E5C98B]'
                    : 'text-[#8C96A8] hover:text-[#E6E1D6]'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 快捷技能关键词标签 */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#8C96A8] mr-1">快捷词条：</span>
          {QUICK_KEYWORDS.map((kw) => {
            const active = searchQuery.trim().toLowerCase() === kw;
            return (
              <button
                key={kw}
                type="button"
                onClick={() => setSearchQuery(active ? '' : kw)}
                className={`px-2.5 py-0.5 rounded-full text-[11px] border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#C8A86B]/25 border-[#C8A86B] text-[#F4E6C3]'
                    : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:border-[#C8A86B]/45 hover:text-[#EFE6D2]'
                }`}
              >
                #{kw}
              </button>
            );
          })}
        </div>

        {/* 定位、评级、主属性精细筛选条 */}
        <div className="pt-2.5 border-t border-[#2A3241]/70 flex flex-wrap items-center gap-y-2.5 gap-x-4 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#8C96A8] flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> 定位：
            </span>
            {(['All', ...ALL_ROLES] as const).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setSelectedRole(role)}
                className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                  selectedRole === role
                    ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3]'
                    : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                }`}
              >
                {role === 'All' ? '全部' : ROLE_LABELS[role]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#8C96A8]">评级：</span>
            {(['All', ...ALL_TIERS] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setSelectedTier(tier)}
                className={`px-2 py-1 rounded-md border font-semibold transition-colors cursor-pointer ${
                  selectedTier === tier
                    ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3]'
                    : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                }`}
              >
                {tier === 'All' ? '全部' : tier}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#8C96A8]">属性：</span>
            {(['All', ...ALL_ATTRIBUTES] as const).map((attr) => (
              <button
                key={attr}
                type="button"
                onClick={() => setSelectedAttr(attr)}
                className={`px-2 py-1 rounded-md border transition-colors cursor-pointer ${
                  selectedAttr === attr
                    ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3]'
                    : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                }`}
              >
                {attr === 'All' ? '全部' : ATTRIBUTE_STYLES[attr].short}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto text-xs text-[#F08C8C] hover:text-[#FFA8A8] underline underline-offset-2 cursor-pointer"
            >
              重置筛选 ({filteredHeroes.length}/{HEROES.length})
            </button>
          )}
        </div>
      </section>

      {/* 结果展示区 */}
      {filteredHeroes.length === 0 ? (
        <div className="card-fantasy rounded-xl p-10 text-center space-y-3">
          <p className="font-display text-lg text-[#F4E6C3]">
            未找到符合条件的英雄
          </p>
          <p className="text-sm text-[#9BA4B5]">
            请尝试清空关键词或放宽定位、评级与批次筛选条件。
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
          {filteredHeroes.map(renderHeroCard)}
        </div>
      ) : (
        <div className="space-y-6">
          {(['S', 'A', 'B', 'C', 'D', 'TBD'] as TierRank[]).map((tier) => {
            const list = groupedByTier[tier];
            if (list.length === 0) return null;
            return (
              <div key={tier} className="space-y-3">
                <div className="flex items-center gap-3">
                  <TierBadge tier={tier} size="md" />
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-[#F4E6C3] tracking-wide">
                      {TIER_STYLES[tier].label}
                    </h2>
                    <div className="text-[11px] text-[#8C96A8]">
                      当前难度「{activeDifficultyObj.name}」共 {list.length} 位英雄
                    </div>
                  </div>
                  <div className="flex-1 gilded-divider ml-2" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {list.map(renderHeroCard)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
