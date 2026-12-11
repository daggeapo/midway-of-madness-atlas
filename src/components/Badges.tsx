// 通用暗黑奇幻徽章、官方立绘头像、官方装备图标与难度切换栏组件

import { useState } from 'react';
import {
  Coins,
  Flame,
  Infinity as InfinityIcon,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { Difficulty, DifficultyId, Hero, TierRank } from '../types/game';
import { DIFFICULTIES } from '../utils/gameData';
import {
  ATTRIBUTE_STYLES,
  DANGER_STYLES,
  TIER_STYLES,
} from '../utils/theme';

interface TierBadgeProps {
  tier: TierRank;
  size?: 'sm' | 'md' | 'lg';
}

export function TierBadge({ tier, size = 'md' }: TierBadgeProps) {
  const style = TIER_STYLES[tier];
  const displayTier = tier === 'TBD' ? '待定' : tier;
  const sizeClass =
    size === 'sm'
      ? 'min-w-[28px] h-6 px-1.5 text-xs'
      : size === 'lg'
        ? 'min-w-[42px] h-10 px-3 text-base'
        : 'min-w-[34px] h-8 px-2 text-sm';

  return (
    <span
      title={style.label}
      className={`inline-flex items-center justify-center rounded-md font-display tracking-wider ${sizeClass} ${style.badge}`}
    >
      {displayTier}
    </span>
  );
}

interface HeroMonogramProps {
  hero: Hero;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

/** 英雄立绘徽章：优先渲染本地官方 .webp 立绘，失败回退 Steam CDN，最终优雅降级为暗黑奇幻纹章 */
export function HeroMonogram({ hero, size = 'md' }: HeroMonogramProps) {
  const [stage, setStage] = useState<'local' | 'cdn' | 'fallback'>('local');
  const attr = ATTRIBUTE_STYLES[hero.primaryAttribute];
  const trimmed = hero.name.trim();
  const emblemText = trimmed.length <= 2 ? trimmed : trimmed.slice(0, 2);

  // Valve CDN 文件名映射（保留既有英雄 ID 不变）
  const valveHeroKey =
    hero.id === 'bex_and_bogg'
      ? 'bex'
      : hero.id === 'timbersaw'
        ? 'shredder'
        : hero.id === 'windranger'
          ? 'windrunner'
          : hero.id;
  const cdnPortrait = `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/${valveHeroKey}.png`;

  const activeSrc =
    stage === 'local' ? hero.image || cdnPortrait : stage === 'cdn' ? cdnPortrait : null;

  const dimensions =
    size === 'xs'
      ? 'w-7 h-7 text-[10px]'
      : size === 'sm'
        ? 'w-10 h-10 text-xs'
        : size === 'lg'
          ? 'w-16 h-16 text-lg'
          : 'w-12 h-12 text-sm';

  const dotSize =
    size === 'xs'
      ? 'w-2.5 h-2.5'
      : size === 'lg'
        ? 'w-3.5 h-3.5'
        : 'w-3 h-3';

  return (
    <div
      className={`relative shrink-0 rounded-lg border bg-gradient-to-br from-[#1C2332] to-[#0E121B] flex items-center justify-center font-display font-bold tracking-tight text-[#EFE6D2] shadow-inner overflow-visible ${dimensions} ${
        hero.isNew ? 'border-[#C8A86B]/75' : 'border-[#2A3241]'
      }`}
    >
      {activeSrc ? (
        <img
          src={activeSrc}
          alt={hero.name}
          loading="lazy"
          decoding="async"
          onError={() =>
            setStage((prev) =>
              prev === 'local' && hero.image ? 'cdn' : 'fallback'
            )
          }
          className="w-full h-full object-cover rounded-[7px]"
        />
      ) : (
        <span>{emblemText}</span>
      )}
      <span
        title={attr.label}
        className={`absolute -bottom-1 -right-1 ${dotSize} rounded-full border-2 border-[#0B0E14] ${attr.dot}`}
      />
    </div>
  );
}

interface ItemIconProps {
  src?: string;
  fallbackSrc?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  highlight?: boolean;
}

/** 装备/古董/纪念品官方图标组件，支持本地 .webp → Steam CDN → 占位图标三级优雅降级 */
export function ItemIcon({
  src,
  fallbackSrc,
  name,
  size = 'sm',
  highlight = false,
}: ItemIconProps) {
  const [stage, setStage] = useState<'primary' | 'fallback' | 'none'>('primary');
  const activeSrc =
    stage === 'primary'
      ? src || fallbackSrc
      : stage === 'fallback'
        ? fallbackSrc
        : undefined;

  const dim =
    size === 'xs'
      ? 'w-6 h-4.5 rounded-[4px]'
      : size === 'sm'
        ? 'w-8 h-6 rounded-[5px]'
        : size === 'lg'
          ? 'w-14 h-10 rounded-lg'
          : 'w-11 h-8 rounded-md';

  return (
    <span
      className={`relative shrink-0 inline-flex items-center justify-center overflow-hidden bg-[#0B0E14] border ${dim} ${
        highlight ? 'border-[#C8A86B]/80' : 'border-[#2A3241]'
      }`}
    >
      {activeSrc ? (
        <img
          src={activeSrc}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() =>
            setStage((prev) =>
              prev === 'primary' && fallbackSrc && fallbackSrc !== src
                ? 'fallback'
                : 'none'
            )
          }
          className="w-full h-full object-cover"
        />
      ) : (
        <Sparkles className="w-3 h-3 text-[#C8A86B]/70" />
      )}
    </span>
  );
}

interface DifficultySelectorProps {
  selected: DifficultyId | 'all';
  onSelect: (id: DifficultyId | 'all') => void;
  allowAll?: boolean;
  compact?: boolean;
}

export function DifficultySelector({
  selected,
  onSelect,
  allowAll = false,
  compact = false,
}: DifficultySelectorProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {allowAll && (
        <button
          type="button"
          onClick={() => onSelect('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
            selected === 'all'
              ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3] shadow-[0_0_12px_rgba(200,168,107,0.2)]'
              : 'bg-[#131822] border-[#2A3241] text-[#9BA4B5] hover:border-[#C8A86B]/40 hover:text-[#E6E1D6]'
          }`}
        >
          全部难度
        </button>
      )}
      {DIFFICULTIES.map((diff: Difficulty) => {
        const isActive = selected === diff.id;
        return (
          <button
            key={diff.id}
            type="button"
            onClick={() => onSelect(diff.id)}
            className={`group relative flex items-center gap-1.5 rounded-lg border transition-all cursor-pointer ${
              compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
            } ${
              isActive
                ? 'bg-gradient-to-b from-[#262018] to-[#171412] border-[#C8A86B] text-[#F4E6C3] shadow-[0_0_16px_rgba(200,168,107,0.22)]'
                : 'bg-[#131822] border-[#2A3241] text-[#A4AEBF] hover:border-[#C8A86B]/45 hover:text-[#EFE6D2]'
            }`}
          >
            <span className="font-mono text-[10px] opacity-65">
              D{diff.level}
              {diff.isEndless ? '+' : ''}
            </span>
            <span className="font-semibold">{diff.name}</span>
            {diff.isEndless && (
              <InfinityIcon className="w-3.5 h-3.5 text-[#D89DF2]" />
            )}
            {diff.isNew && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded bg-[#A83232]/85 text-[9px] font-bold tracking-wider text-[#FFF3F3]">
                新增
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface DifficultyBannerProps {
  difficulty: Difficulty;
}

/** 当前选中难度的客户端 7023 精确数值、机制与首领提示横幅 */
export function DifficultyBanner({ difficulty }: DifficultyBannerProps) {
  const danger = DANGER_STYLES[difficulty.dangerLevel];

  return (
    <div className="card-fantasy rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono tracking-wider text-[#C8A86B]">
              {difficulty.tierLabel}
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-[#F4E6C3] tracking-wide">
              {difficulty.name}
            </h2>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-semibold ${danger.className}`}
            >
              {danger.label}
            </span>
            {difficulty.isNew && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#A83232]/25 border border-[#A83232]/60 text-[11px] font-semibold text-[#F7A1A1]">
                <Sparkles className="w-3 h-3" />
                最新更新
              </span>
            )}
          </div>
          <p className="text-sm text-[#B7C0CE] max-w-3xl">
            {difficulty.shortDescription}
          </p>
        </div>

        {/* 客户端 7023 精确倍率指标带 */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
          <div className="bg-[#0B0E14]/85 border border-[#2A3241] rounded-lg px-3 py-2">
            <div className="text-[10px] text-[#8C96A8] flex items-center gap-1">
              <ShieldAlert className="w-3 h-3 text-[#E87A7A]" />
              敌人生命 / 攻击
            </div>
            <div className="font-mono text-xs sm:text-sm font-bold text-[#EFE6D2] mt-0.5">
              +{difficulty.healthBonusPct}% / +{difficulty.damageBonusPct}%
            </div>
          </div>

          <div className="bg-[#0B0E14]/85 border border-[#2A3241] rounded-lg px-3 py-2">
            <div className="text-[10px] text-[#8C96A8] flex items-center gap-1">
              <Flame className="w-3 h-3 text-[#C8A86B]" />
              额外生命售价
            </div>
            <div className="font-mono text-xs sm:text-sm font-bold text-[#E5C98B] mt-0.5">
              {difficulty.extraLifeCost}
            </div>
          </div>

          <div className="bg-[#0B0E14]/85 border border-[#2A3241] rounded-lg px-3 py-2">
            <div className="text-[10px] text-[#8C96A8] flex items-center gap-1">
              <Coins className="w-3 h-3 text-[#C8A86B]" />
              金币结转比例
            </div>
            <div className="font-mono text-xs sm:text-sm font-bold text-[#EFE6D2] mt-0.5">
              {difficulty.rolloverPct}%
            </div>
          </div>

          <div className="bg-[#0B0E14]/85 border border-[#2A3241] rounded-lg px-3 py-2">
            <div className="text-[10px] text-[#8C96A8]">齿轮奖励加成</div>
            <div className="font-mono text-xs sm:text-sm font-bold text-[#7AD6AE] mt-0.5">
              +{difficulty.cogBonusPct}%
            </div>
          </div>
        </div>
      </div>

      <div className="pt-3.5 border-t border-[#2A3241]/80 grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2">
          <div className="text-[11px] tracking-wider font-semibold text-[#C8A86B] mb-1.5 flex items-center justify-between gap-2">
            <span>当前难度规则与新增词条</span>
            {difficulty.meleeBlockNote && (
              <span className="font-mono text-[10px] text-[#8C96A8] font-normal">
                {difficulty.meleeBlockNote}
              </span>
            )}
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-[#C7CFDC]">
            {difficulty.modifiers.map((mod, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#C8A86B] shrink-0" />
                <span>{mod}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg bg-[#A83232]/10 border border-[#A83232]/35 p-3">
          <div className="text-[11px] tracking-wider font-semibold text-[#F08C8C] mb-1">
            首领与高难预警
          </div>
          <p className="text-xs text-[#E4CDD0] leading-relaxed">
            {difficulty.bossNote}
          </p>
        </div>
      </div>
    </div>
  );
}
