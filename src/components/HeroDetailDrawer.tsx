// 英雄详情抽屉弹窗：展示官方立绘、分难度机制评语、客户端 7022 常规 vs 迷乱奇境技能数值对照表、完整商店古董池与一键配队入口

import { useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Compass,
  Gem,
  Package,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import type { DifficultyId, Hero, HeroSkillModification } from '../types/game';
import {
  ANTIQUE_MAP,
  DIFFICULTIES,
  DIFFICULTY_MAP,
  getSouvenirsForHero,
  SITE_META,
} from '../utils/gameData';
import {
  ATTACK_TYPE_LABELS,
  ATTRIBUTE_STYLES,
  RARITY_STYLES,
  SOUVENIR_RARITY_STYLES,
} from '../utils/theme';
import { HeroMonogram, ItemIcon, TierBadge } from './Badges';

interface HeroDetailDrawerProps {
  hero: Hero | null;
  activeDifficulty: DifficultyId;
  clearedDifficulties: DifficultyId[];
  unlockedSouvenirIds: string[];
  onClose: () => void;
  onToggleClear: (heroId: string, difficultyId: DifficultyId) => void;
  onJumpToAntique: (antiqueId: string) => void;
  onJumpToSouvenir: (souvenirId: string) => void;
  onJumpToTeamWithHero: (heroId: string) => void;
}

const CHANGE_TYPE_MAP: Record<
  HeroSkillModification['changeType'],
  { className: string; label: string }
> = {
  'Custom Hero': {
    className: 'bg-[#6D2880]/30 text-[#E2A8F5] border border-[#A855C7]/55',
    label: '活动新英雄技能',
  },
  'Exclusive Souvenir': {
    className: 'bg-[#C8A86B]/20 text-[#F4E6C3] border border-[#C8A86B]/55',
    label: '专属升级联动',
  },
  'Mode Adjustment': {
    className: 'bg-[#A83232]/25 text-[#F7A1A1] border border-[#A83232]/55',
    label: '迷乱奇境数值改动',
  },
  'Augment Focus': {
    className: 'bg-[#2B5D96]/25 text-[#9BC9FA] border border-[#4475B0]/50',
    label: '强化与机制',
  },
};

const HOTKEY_LABELS: Record<HeroSkillModification['hotkey'], string> = {
  Innate: '先天',
  Q: 'Q',
  W: 'W',
  E: 'E',
  R: 'R',
  Souvenir: '纪念品',
  'Scepter/Shard': '衍生/魔晶',
};

export function HeroDetailDrawer({
  hero,
  activeDifficulty,
  clearedDifficulties,
  unlockedSouvenirIds,
  onClose,
  onToggleClear,
  onJumpToAntique,
  onJumpToSouvenir,
  onJumpToTeamWithHero,
}: HeroDetailDrawerProps) {
  useEffect(() => {
    if (!hero) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [hero, onClose]);

  if (!hero) return null;

  const attrStyle = ATTRIBUTE_STYLES[hero.primaryAttribute];
  const activeDiffObj = DIFFICULTY_MAP[activeDifficulty];
  const activeReason = hero.tierReasons?.[activeDifficulty];
  const poolAntiques = (hero.antiquePoolIds || hero.recommendedAntiques)
    .map((id) => ANTIQUE_MAP[id])
    .filter(Boolean);
  const { exclusive: exclusiveSouvenirs, shared: sharedSouvenirs } =
    getSouvenirsForHero(hero.id);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`${hero.name} 详情`}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl h-full overflow-y-auto bg-[#0F141D] border-l border-[#2A3241] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部固定英雄抬头 */}
        <div className="sticky top-0 z-20 bg-[#0F141D]/96 backdrop-blur-md border-b border-[#2A3241] px-5 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <HeroMonogram hero={hero} size="lg" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl sm:text-2xl font-bold text-[#F4E6C3] truncate">
                    {hero.name}
                  </h2>
                  {hero.enName && (
                    <span className="text-xs font-mono text-[#8C96A8]">
                      {hero.enName}
                    </span>
                  )}
                  <TierBadge tier={hero.tiers[activeDifficulty]} size="md" />
                  {hero.isNew && (
                    <span className="px-2 py-0.5 rounded bg-[#A83232]/85 text-[10px] font-bold tracking-wider text-white">
                      第二批新增
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-[#B7C0CE] mt-0.5 line-clamp-1">
                  {hero.title}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${attrStyle.badge}`}
                  >
                    {attrStyle.label}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] bg-[#171D29] border border-[#2A3241] text-[#C4CCD9]">
                    {ATTACK_TYPE_LABELS[hero.attackType]}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] bg-[#171D29] border border-[#2A3241] text-[#C8A86B]">
                    {hero.unlockMethod}
                  </span>
                  <button
                    type="button"
                    onClick={() => onJumpToTeamWithHero(hero.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-semibold bg-[#C8A86B]/20 border border-[#C8A86B]/60 text-[#F4E6C3] hover:bg-[#C8A86B]/30 transition-colors cursor-pointer"
                  >
                    <Users className="w-3 h-3" />
                    用此英雄查实测配队
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭英雄详情"
              className="p-2 rounded-lg bg-[#171D29] border border-[#2A3241] text-[#9BA4B5] hover:text-[#F4E6C3] hover:border-[#C8A86B]/60 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 主内容区 */}
        <div className="p-5 space-y-6 pb-20 sm:pb-8">
          {/* 当前难度机制评语与出装建议 */}
          <section className="space-y-3">
            {activeReason && (
              <div className="rounded-xl bg-[#C8A86B]/10 border border-[#C8A86B]/40 p-3.5 space-y-1">
                <div className="text-[11px] font-semibold text-[#E5C98B] flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5" />
                  当前难度「{activeDiffObj.name}」评级评语（
                  {hero.tiers[activeDifficulty]} 级）
                </div>
                <p className="text-xs sm:text-sm text-[#EFE3C8] leading-relaxed">
                  {activeReason}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg bg-[#131822] border border-[#2A3241] p-3">
                <div className="text-[11px] tracking-wider text-[#8C96A8] flex items-center gap-1.5 mb-1">
                  <Compass className="w-3.5 h-3.5 text-[#C8A86B]" />
                  出装与团队配合思路
                </div>
                <div className="text-xs text-[#E6E1D6] leading-relaxed">
                  {hero.buildNote || hero.summary}
                </div>
              </div>
              <div className="rounded-lg bg-[#131822] border border-[#2A3241] p-3">
                <div className="text-[11px] tracking-wider text-[#8C96A8] flex items-center gap-1.5 mb-1">
                  <Package className="w-3.5 h-3.5 text-[#C8A86B]" />
                  商店四类随机池与齿轮路线
                </div>
                {hero.poolCounts && (
                  <div className="flex flex-wrap gap-1.5 text-[11px] mb-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-[#0B0E14] border border-[#2A3241] text-[#DCE3EF]">
                      常规装 {hero.poolCounts.items}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#C8A86B]/15 border border-[#C8A86B]/45 text-[#E5C98B]">
                      古董池 {hero.poolCounts.antiques}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#9357C9]/15 border border-[#9357C9]/45 text-[#D4A8FA]">
                      主纪念品 {hero.poolCounts.souvenirs}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#2B5D96]/15 border border-[#3D74B8]/45 text-[#89C2FA]">
                      弹性纪念品 {hero.poolCounts.bonusSouvenirs}
                    </span>
                  </div>
                )}
                <div className="text-[11px] text-[#9BA4B5]">
                  齿轮加点：{hero.cogsRoute}
                </div>
              </div>
            </div>
          </section>

          {/* 全难度评级与通关记录快速勾选 */}
          <section>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-sm font-bold tracking-wider text-[#C8A86B]">
                全难度强度评级 & 个人通关记录
              </h3>
              <span className="text-[11px] text-[#8C96A8]">
                点击任意难度切换通关标记
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DIFFICULTIES.map((diff) => {
                const isCleared = clearedDifficulties.includes(diff.id);
                const isCurrent = diff.id === activeDifficulty;
                return (
                  <button
                    key={diff.id}
                    type="button"
                    onClick={() => onToggleClear(hero.id, diff.id)}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                      isCleared
                        ? 'bg-[#1D352B]/40 border-[#3A8A68]/70 text-[#E6F7EE]'
                        : isCurrent
                          ? 'bg-[#1B1D26] border-[#C8A86B]/55 text-[#EFE6D2]'
                          : 'bg-[#131822] border-[#2A3241] text-[#A4AEBF] hover:border-[#C8A86B]/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {isCleared ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#5BD69D] shrink-0" />
                        ) : (
                          <Circle className="w-3.5 h-3.5 text-[#525E75] shrink-0" />
                        )}
                        <span className="text-xs font-semibold truncate">
                          {diff.name}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#8C96A8] pl-5">
                        {isCleared ? '已通关' : '未通关'}
                      </div>
                    </div>
                    <TierBadge tier={hero.tiers[diff.id]} size="sm" />
                  </button>
                );
              })}
            </div>
          </section>

          {/* 客户端 7022 技能改动与常规 vs 迷乱奇境参数对照表 */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#C8A86B]" />
                <h3 className="text-sm font-bold tracking-wider text-[#C8A86B]">
                  技能改动与数值对照表（{SITE_META.patchVersion} 核实）
                </h3>
              </div>
              <span className="text-[11px] text-[#8C96A8]">
                共 {hero.skills.length} 项技能
              </span>
            </div>

            <div className="space-y-3">
              {hero.skills.map((skill, index) => {
                const changeBadge = CHANGE_TYPE_MAP[skill.changeType];
                return (
                  <div
                    key={index}
                    className="rounded-xl bg-[#131822] border border-[#2A3241] p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#0B0E14] border border-[#C8A86B]/50 font-mono text-xs font-bold text-[#E5C98B]">
                          {HOTKEY_LABELS[skill.hotkey]}
                        </span>
                        <h4 className="font-semibold text-sm sm:text-base text-[#F4E6C3]">
                          {skill.name}
                        </h4>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${changeBadge.className}`}
                      >
                        {changeBadge.label}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-[#D6DCE6] leading-relaxed">
                      {skill.description}
                    </p>

                    {/* 常规 vs 迷乱奇境精确参数差异表 */}
                    {skill.diffRows && skill.diffRows.length > 0 ? (
                      <div className="rounded-lg border border-[#C8A86B]/35 bg-[#0B0E14]/90 overflow-hidden">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-[#171D29] text-[10px] text-[#9BA4B5] border-b border-[#2A3241]">
                              <th className="px-3 py-1.5 font-semibold">参数项</th>
                              <th className="px-3 py-1.5 font-semibold">常规 Dota 2</th>
                              <th className="px-3 py-1.5 font-semibold text-[#E5C98B]">
                                迷乱奇境
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#2A3241]/60 font-mono text-[11px]">
                            {skill.diffRows.map((row, rIdx) => (
                              <tr key={rIdx}>
                                <td className="px-3 py-1.5 font-sans text-[#C7CFDC]">
                                  {row.label}
                                </td>
                                <td className="px-3 py-1.5 text-[#8C96A8]">
                                  {row.vanilla}
                                </td>
                                <td className="px-3 py-1.5 text-[#F4D28A] font-semibold">
                                  {row.midway}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="rounded-lg px-3 py-2 text-xs flex items-start gap-2 bg-[#1A202D] border border-[#2A3241] text-[#B7C0CE]">
                        <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#C8A86B]" />
                        <div>
                          <span className="font-semibold text-[#E5C98B] mr-1">
                            对比原版：
                          </span>
                          <span>{skill.vanillaComparison}</span>
                        </div>
                      </div>
                    )}

                    {/* 魔晶 / 神杖 / 专属强化说明 */}
                    {skill.upgrades && skill.upgrades.length > 0 && (
                      <div className="space-y-1 pt-0.5">
                        {skill.upgrades.map((up, uIdx) => (
                          <div
                            key={uIdx}
                            className="rounded-md bg-[#C8A86B]/10 border border-[#C8A86B]/30 px-2.5 py-1.5 text-xs text-[#EFE0BD]"
                          >
                            <span className="font-semibold text-[#E5C98B] mr-1.5">
                              [{up.name}]
                            </span>
                            <span>{up.effect}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {skill.keywords.map((kw) => (
                        <span
                          key={kw}
                          className="px-2 py-0.5 rounded-full bg-[#0B0E14] border border-[#2A3241] text-[10px] text-[#9BA4B5]"
                        >
                          #{kw}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 该英雄专属纪念品（含官方图标与关联强化计数，点击直达纪念品图鉴） */}
          {exclusiveSouvenirs.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Gem className="w-4 h-4 text-[#D4A8FA]" />
                  <h3 className="text-sm font-bold tracking-wider text-[#D4A8FA]">
                    专属纪念品（{exclusiveSouvenirs.length} 件 · 另可刷 {sharedSouvenirs.length} 件共享纪念品）
                  </h3>
                </div>
                <span className="text-[11px] text-[#8C96A8]">
                  点击查看纪念品与 4 档强化
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {exclusiveSouvenirs.map((souv) => {
                  const sRarity = SOUVENIR_RARITY_STYLES[souv.rarity];
                  const unlocked = unlockedSouvenirIds.includes(souv.id);
                  return (
                    <button
                      key={souv.id}
                      type="button"
                      onClick={() => onJumpToSouvenir(souv.id)}
                      className={`flex items-start justify-between gap-2.5 p-3 rounded-lg bg-[#131822] border text-left hover:bg-[#192030] transition-all cursor-pointer ${
                        unlocked ? 'border-[#3A8A68]/70' : sRarity.border
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <ItemIcon
                          src={souv.image}
                          fallbackSrc={souv.cdnImage}
                          name={souv.name}
                          size="md"
                          highlight={unlocked}
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-[#F4E6C3] truncate">
                              {souv.name}
                            </span>
                            {unlocked && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#5BD69D] shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-[#AEB7C7] line-clamp-2 leading-relaxed">
                            {souv.description}
                          </p>
                          <div className="text-[10px] text-[#8C96A8]">
                            {souv.cost.toLocaleString()} 金 · {souv.augments.length} 项纪念品强化
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 完整商店专属古董池（含官方图标，点击直达合成树） */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C8A86B]" />
                <h3 className="text-sm font-bold tracking-wider text-[#C8A86B]">
                  该英雄专属商店古董池（共 {poolAntiques.length} 件）
                </h3>
              </div>
              <span className="text-[11px] text-[#8C96A8]">
                点击古董跳转查看配方树
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {poolAntiques.map((antique) => {
                const rarity = RARITY_STYLES[antique.rarity];
                return (
                  <button
                    key={antique.id}
                    type="button"
                    onClick={() => onJumpToAntique(antique.id)}
                    className={`flex items-center justify-between gap-2.5 p-2.5 rounded-lg bg-[#131822] border text-left hover:bg-[#192030] transition-all cursor-pointer ${rarity.border}`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ItemIcon
                        src={antique.image}
                        name={antique.name}
                        size="md"
                        highlight={antique.countsForAchievement}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#F4E6C3] truncate">
                          {antique.name}
                        </div>
                        <div className="text-[11px] text-[#9BA4B5] truncate">
                          {typeof antique.totalCost === 'number'
                            ? `${antique.totalCost.toLocaleString()} 金`
                            : antique.totalCost}
                          {antique.recipes && antique.recipes.length > 1
                            ? ` • ${antique.recipes.length} 条路线`
                            : ` • ${antique.components.length} 配件`}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${rarity.badge}`}
                    >
                      {rarity.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
