// 全局 "/" 快捷键命令搜索弹窗：跨英雄、古董、基础散件、阵容与 28 项官方成就一键直达

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Gem,
  Search,
  Sparkles,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { Hero } from '../types/game';
import {
  ANTIQUES,
  BASE_ITEMS,
  GAME_ACHIEVEMENTS,
  HERO_MAP,
  HEROES,
  normalizeQuery,
  SOUVENIRS,
  TEAM_COMPS,
} from '../utils/gameData';
import { HeroMonogram, ItemIcon } from './Badges';

interface CommandSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectHero: (hero: Hero) => void;
  onSelectAntique: (antiqueId: string) => void;
  onSelectSouvenir: (souvenirId: string) => void;
  onSelectComp: () => void;
  onSelectAchievement: () => void;
}

interface SearchHit {
  key: string;
  kind: 'hero' | 'antique' | 'souvenir' | 'base' | 'comp' | 'achievement';
  title: string;
  subtitle: string;
  hero?: Hero;
  iconSrc?: string;
  fallbackSrc?: string;
  onPick: () => void;
}

export function CommandSearchModal({
  open,
  onClose,
  onSelectHero,
  onSelectAntique,
  onSelectSouvenir,
  onSelectComp,
  onSelectAchievement,
}: CommandSearchModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const hits = useMemo<SearchHit[]>(() => {
    const q = normalizeQuery(query);
    if (!q) return [];
    const results: SearchHit[] = [];

    // 1. 英雄匹配（含中文名、英文名、外号与技能名称）
    for (const h of HEROES) {
      const hay = normalizeQuery(
        [h.name, h.enName, h.title, ...h.tags, ...h.skills.map((s) => s.name)].join(' ')
      );
      if (hay.includes(q)) {
        results.push({
          key: `hero-${h.id}`,
          kind: 'hero',
          title: h.name,
          subtitle: `${h.enName || ''} · ${h.unlockMethod}`,
          hero: h,
          onPick: () => {
            onClose();
            onSelectHero(h);
          },
        });
      }
    }

    // 2. 古董匹配
    for (const a of ANTIQUES) {
      const hay = normalizeQuery(
        [a.name, a.enName, ...a.tags, ...a.stats, ...a.effects.map((e) => e.description)].join(' ')
      );
      if (hay.includes(q)) {
        results.push({
          key: `ant-${a.id}`,
          kind: 'antique',
          title: a.name,
          subtitle: `${a.enName || ''} · ${typeof a.totalCost === 'number' ? `${a.totalCost.toLocaleString()} 金` : a.totalCost} · ${a.poolBias}`,
          iconSrc: a.image,
          onPick: () => {
            onClose();
            onSelectAntique(a.id);
          },
        });
      }
    }

    // 2.5 纪念品与纪念品强化匹配
    for (const s of SOUVENIRS) {
      const ownerName =
        s.heroId === '通用' ? '通用 共享' : HERO_MAP[s.heroId]?.name || s.heroId;
      const hay = normalizeQuery(
        [
          s.name,
          s.enName,
          ownerName,
          s.description,
          ...s.tags,
          ...(s.searchAliases || []),
          ...s.augments.flatMap((a) => [a.name, ...a.rows.map((r) => r.label)]),
        ].join(' ')
      );
      if (hay.includes(q)) {
        results.push({
          key: `souv-${s.id}`,
          kind: 'souvenir',
          title: s.name,
          subtitle: `${s.enName} · ${s.heroId === '通用' ? `通用（${s.eligibleHeroIds.length}英雄）` : `${ownerName}专属`} · ${s.cost.toLocaleString()}金 · ${s.augments.length}项强化`,
          iconSrc: s.image,
          fallbackSrc: s.cdnImage,
          onPick: () => {
            onClose();
            onSelectSouvenir(s.id);
          },
        });
      }
    }

    // 3. 基础散件匹配（定位至首个需要该散件的古董）
    for (const b of BASE_ITEMS) {
      const hay = normalizeQuery([b.name, b.enName].join(' '));
      if (hay.includes(q)) {
        const target = ANTIQUES.find((a) =>
          (a.recipes || [{ ingredients: a.components }]).some((r) =>
            r.ingredients.includes(b.id)
          )
        );
        if (target) {
          results.push({
            key: `base-${b.id}`,
            kind: 'base',
            title: b.name,
            subtitle: `散件（${b.enName || ''}）→ 可合成「${target.name}」等`,
            iconSrc: b.image,
            onPick: () => {
              onClose();
              onSelectAntique(target.id);
            },
          });
        }
      }
    }

    // 4. 精选阵容匹配
    for (const c of TEAM_COMPS) {
      const hay = normalizeQuery([c.name, c.coreStrategy, c.bossTips].join(' '));
      if (hay.includes(q)) {
        results.push({
          key: `comp-${c.id}`,
          kind: 'comp',
          title: c.name,
          subtitle: `4 人精选阵容 · ${c.winRate}`,
          onPick: () => {
            onClose();
            onSelectComp();
          },
        });
      }
    }

    // 5. 官方 28 项成就匹配
    for (const ach of GAME_ACHIEVEMENTS) {
      const hay = normalizeQuery(
        [ach.name, ach.enName, ach.category, ach.summary, ach.tip].join(' ')
      );
      if (hay.includes(q)) {
        results.push({
          key: `ach-${ach.id}`,
          kind: 'achievement',
          title: ach.name,
          subtitle: `活动成就 · ${ach.category}`,
          onPick: () => {
            onClose();
            onSelectAchievement();
          },
        });
      }
    }

    // 名称前缀命中优先置顶
    results.sort(
      (a, b) =>
        Number(!normalizeQuery(a.title).startsWith(q)) -
        Number(!normalizeQuery(b.title).startsWith(q))
    );

    return results.slice(0, 28);
  }, [query, onClose, onSelectHero, onSelectAntique, onSelectSouvenir, onSelectComp, onSelectAchievement]);

  if (!open) return null;

  const KIND_BADGE: Record<SearchHit['kind'], { label: string; cls: string }> = {
    hero: { label: '英雄', cls: 'bg-[#C8A86B]/20 text-[#E5C98B]' },
    antique: { label: '古董', cls: 'bg-[#C8A86B]/25 text-[#F4D896]' },
    souvenir: { label: '纪念品', cls: 'bg-[#9357C9]/25 text-[#D4A8FA]' },
    base: { label: '散件', cls: 'bg-[#2B5D96]/25 text-[#89C2FA]' },
    comp: { label: '阵容', cls: 'bg-[#2E7D4A]/25 text-[#7AE09B]' },
    achievement: { label: '成就', cls: 'bg-[#A83232]/25 text-[#F7A1A1]' },
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="全局搜索图鉴"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-[#111620] border border-[#C8A86B]/50 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 搜索输入框 */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#2A3241]">
          <Search className="w-5 h-5 text-[#C8A86B] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && hits[0]) {
                e.preventDefault();
                hits[0].onPick();
              }
            }}
            placeholder="快速检索全站：英雄名/外号（如“飞机”“奶绿”）、古董（如“极”）、纪念品（如“诅咒口哨”“侧翼机枪”）或成就..."
            className="flex-1 bg-transparent text-sm sm:text-base text-[#F4E6C3] placeholder-[#6F7B91] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭搜索"
            className="p-1.5 rounded-lg text-[#8C96A8] hover:text-[#F4E6C3] hover:bg-[#1B2230] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 搜索结果列表 */}
        <div className="max-h-[60vh] overflow-y-auto p-2.5">
          {!query.trim() ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-xs text-[#9BA4B5]">
                输入任意中文名、英文名或外号即可直达详情；按{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-[#0B0E14] border border-[#2A3241] font-mono text-[#E5C98B]">
                  Enter
                </kbd>{' '}
                打开首条结果
              </p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {['贝格至友', '诅咒口哨', '侧翼机枪', '极', '三叉戟', '阿哈利姆'].map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQuery(preset)}
                      className="px-2.5 py-1 rounded-full bg-[#171D29] border border-[#2A3241] hover:border-[#C8A86B]/60 text-xs text-[#D8D1C2] cursor-pointer"
                    >
                      {preset}
                    </button>
                  )
                )}
              </div>
            </div>
          ) : hits.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#8C96A8]">
              未找到匹配「{query}」的图鉴条目，可尝试换用简称或英文名。
            </div>
          ) : (
            <div className="space-y-1">
              {hits.map((hit) => {
                const badge = KIND_BADGE[hit.kind];
                return (
                  <button
                    key={hit.key}
                    type="button"
                    onClick={hit.onPick}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[#1B2333] text-left transition-colors group cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {hit.hero ? (
                        <HeroMonogram hero={hit.hero} size="xs" />
                      ) : hit.iconSrc ? (
                        <ItemIcon
                          src={hit.iconSrc}
                          fallbackSrc={hit.fallbackSrc}
                          name={hit.title}
                          size="sm"
                        />
                      ) : (
                        <span className="w-8 h-7 rounded-md bg-[#0B0E14] border border-[#2A3241] flex items-center justify-center shrink-0">
                          {hit.kind === 'comp' ? (
                            <Users className="w-3.5 h-3.5 text-[#7AE09B]" />
                          ) : hit.kind === 'achievement' ? (
                            <Trophy className="w-3.5 h-3.5 text-[#F08C8C]" />
                          ) : hit.kind === 'souvenir' ? (
                            <Gem className="w-3.5 h-3.5 text-[#D4A8FA]" />
                          ) : hit.kind === 'hero' ? (
                            <Swords className="w-3.5 h-3.5 text-[#C8A86B]" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-[#CFA3F7]" />
                          )}
                        </span>
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-[#F4E6C3] group-hover:text-[#E5C98B] truncate">
                            {hit.title}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-semibold shrink-0 ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#9BA4B5] truncate">
                          {hit.subtitle}
                        </div>
                      </div>
                    </div>

                    <ArrowRight className="w-4 h-4 text-[#647087] group-hover:text-[#C8A86B] shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
