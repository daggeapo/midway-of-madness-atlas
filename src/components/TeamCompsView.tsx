// 模块二：OpenDota 67,522 场实测胜率排行（支持锁定 1–3 名队友 + 自动补位）与 9 套精选打法蓝图

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flame,
  Gem,
  Plus,
  ShieldCheck,
  Sparkles,
  Swords,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type { DifficultyId, Hero, TierRank } from '../types/game';
import {
  ANTIQUE_MAP,
  DIFFICULTY_MAP,
  HERO_MAP,
  HEROES,
  SOUVENIR_MAP,
  TEAM_COMPS,
  TEAM_STATS,
} from '../utils/gameData';
import { copyToClipboard } from '../utils/storage';
import {
  RARITY_STYLES,
  SOUVENIR_RARITY_STYLES,
  TIER_STYLES,
} from '../utils/theme';
import { DifficultySelector, HeroMonogram, ItemIcon, TierBadge } from './Badges';

interface TeamCompsViewProps {
  onOpenHero: (hero: Hero) => void;
  onJumpToAntique: (antiqueId: string) => void;
  onJumpToSouvenir: (souvenirId: string) => void;
  preselectedHeroId: string | null;
  onConsumePreselectedHero: () => void;
}

type SortOrder = 'rate' | 'lower' | 'games' | 'wins';

const PAGE_SIZE = 10;

/** Wilson 95% 二项分布置信区间下限（防止少量对局样本虚高） */
function wilsonLower95(wins: number, games: number): number {
  const p = wins / games;
  const z2 = 1.96 ** 2;
  return (
    (p +
      z2 / (2 * games) -
      1.96 * Math.sqrt((p * (1 - p) + z2 / (4 * games)) / games)) /
    (1 + z2 / games)
  );
}

/** 固定已选 1–3 名英雄，按 4 个岗位适配度矩阵推演补齐最优 4 人小队 */
function computeAutoFillTeam(lockedIds: string[]): string[] {
  if (lockedIds.length === 0 || lockedIds.length >= 4) return [];
  const roles = TEAM_STATS.roleMatrix;
  const exemplars = TEAM_COMPS.map((c) => c.heroes.map((h) => h.heroId));
  const candidates = Array.from(
    new Set([...lockedIds, ...exemplars.flat()])
  ).filter((id) => Boolean(roles[id]));

  let best: { members: string[]; score: number } | null = null;

  function assign(lineup: string[], score: number) {
    if (lineup.length === 4) {
      if (!lockedIds.every((id) => lineup.includes(id))) return;
      const overlap = Math.max(
        0,
        ...exemplars.map(
          (team) => lineup.filter((id) => team.includes(id)).length
        )
      );
      const total = score + overlap;
      if (!best || total > best.score) {
        best = { members: [...lineup], score: total };
      }
      return;
    }

    const slot = lineup.length;
    const slotsLeft = 4 - slot;
    const awaiting = lockedIds.filter((id) => !lineup.includes(id));
    const pool = awaiting.length === slotsLeft ? awaiting : candidates;

    for (const id of pool) {
      if (lineup.includes(id)) continue;
      const fit = roles[id]?.[slot] ?? 0;
      assign([...lineup, id], score + (fit ? fit * 5 : -30));
    }
  }

  assign([], 0);
  return best ? (best as { members: string[]; score: number }).members : [];
}

export function TeamCompsView({
  onOpenHero,
  onJumpToAntique,
  onJumpToSouvenir,
  preselectedHeroId,
  onConsumePreselectedHero,
}: TeamCompsViewProps) {
  const [sectionTab, setSectionTab] = useState<'stats' | 'guides'>('stats');
  const [lockedHeroes, setLockedHeroes] = useState<string[]>([]);
  const [minGames, setMinGames] = useState<number>(30);
  const [sortOrder, setSortOrder] = useState<SortOrder>('rate');
  const [page, setPage] = useState(1);

  const [selectedDifficulty, setSelectedDifficulty] = useState<
    DifficultyId | 'all'
  >('all');
  const [zeroCogOnly, setZeroCogOnly] = useState(false);
  const [tierFilter, setTierFilter] = useState<TierRank | 'All'>('All');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // 支持从英雄详情抽屉点击“用此英雄查实测配队”直接预锁定该英雄
  useEffect(() => {
    if (!preselectedHeroId) return;
    setLockedHeroes([preselectedHeroId]);
    setSectionTab('stats');
    setPage(1);
    onConsumePreselectedHero();
  }, [preselectedHeroId, onConsumePreselectedHero]);

  const sortedHeroOptions = useMemo(
    () =>
      [...HEROES].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
    []
  );

  // 预计算全部 13,540 条 OpenDota 实测组合统计
  const parsedStatRows = useMemo(() => {
    return TEAM_STATS.rows.map(([i1, i2, i3, i4, games, wins]) => ({
      heroIds: [
        TEAM_STATS.heroIndex[i1],
        TEAM_STATS.heroIndex[i2],
        TEAM_STATS.heroIndex[i3],
        TEAM_STATS.heroIndex[i4],
      ],
      games,
      wins,
      rate: wins / games,
      lower: wilsonLower95(wins, games),
    }));
  }, []);

  const filteredStatRows = useMemo(() => {
    const list = parsedStatRows.filter(
      (r) =>
        r.games >= minGames &&
        lockedHeroes.every((hId) => r.heroIds.includes(hId))
    );
    list.sort((a, b) => {
      const diff = b[sortOrder] - a[sortOrder];
      if (diff !== 0) return diff;
      return b.games - a.games || b.wins - a.wins;
    });
    return list;
  }, [parsedStatRows, minGames, lockedHeroes, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filteredStatRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedStatRows = filteredStatRows.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  // 根据锁定英雄推演岗位补齐建议
  const autoFillMembers = useMemo(
    () => computeAutoFillTeam(lockedHeroes),
    [lockedHeroes]
  );

  const filteredGuides = useMemo(() => {
    return TEAM_COMPS.filter((comp) => {
      if (
        selectedDifficulty !== 'all' &&
        !comp.difficulties.includes(selectedDifficulty)
      ) {
        return false;
      }
      if (zeroCogOnly && !comp.isZeroCog) return false;
      if (tierFilter !== 'All' && comp.tier !== tierFilter) return false;
      if (
        lockedHeroes.length > 0 &&
        !lockedHeroes.every((id) =>
          comp.heroes.some((slot) => slot.heroId === id)
        )
      ) {
        return false;
      }
      return true;
    });
  }, [selectedDifficulty, zeroCogOnly, tierFilter, lockedHeroes]);

  const addLockedHero = (heroId: string) => {
    if (!heroId || lockedHeroes.includes(heroId) || lockedHeroes.length >= 3) {
      return;
    }
    setLockedHeroes((prev) => [...prev, heroId]);
    setPage(1);
  };

  const removeLockedHero = (heroId: string) => {
    setLockedHeroes((prev) => prev.filter((id) => id !== heroId));
    setPage(1);
  };

  const handleCopyText = async (key: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  return (
    <div className="space-y-5">
      {/* 顶部抬头与视图切换 */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#F4E6C3] tracking-wide">
            4 人阵容实测胜率榜与配队蓝图
          </h1>
          <p className="text-xs sm:text-sm text-[#9BA4B5]">
            收录 OpenDota {TEAM_STATS.games.toLocaleString()} 场公开对局（
            {TEAM_STATS.rows.length.toLocaleString()} 套 4 人组合）与 {TEAM_COMPS.length} 套精选打法蓝图（含 7.42b 难 4–6 实证战报队）。锁定 1–3 名队友即可反查最优配队。
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-[#131822] border border-[#2A3241] p-1 self-start">
          <button
            type="button"
            onClick={() => setSectionTab('stats')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              sectionTab === 'stats'
                ? 'bg-[#C8A86B]/20 text-[#F4E6C3] border border-[#C8A86B]/50'
                : 'text-[#9BA4B5] hover:text-[#EFE6D2]'
            }`}
          >
            <BarChart3 className="w-4 h-4 text-[#C8A86B]" />
            OpenDota 实测胜率榜
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('guides')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              sectionTab === 'guides'
                ? 'bg-[#C8A86B]/20 text-[#F4E6C3] border border-[#C8A86B]/50'
                : 'text-[#9BA4B5] hover:text-[#EFE6D2]'
            }`}
          >
            <Users className="w-4 h-4 text-[#C8A86B]" />
            精选打法蓝图 ({TEAM_COMPS.length})
          </button>
        </div>
      </section>

      {/* 公共锁定队友选择器（同时联动实测榜与精选蓝图） */}
      <section className="card-fantasy rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#C8A86B] flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              锁定已选队友（最多 3 名）：
            </span>
            <select
              value=""
              disabled={lockedHeroes.length >= 3}
              onChange={(e) => addLockedHero(e.target.value)}
              aria-label="添加锁定队友"
              className="px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-[#2A3241] text-xs sm:text-sm text-[#EFE6D2] focus:outline-none focus:border-[#C8A86B] disabled:opacity-50"
            >
              <option value="">
                {lockedHeroes.length >= 3
                  ? '已锁定 3 名英雄'
                  : '选择一名英雄加入队内…'}
              </option>
              {sortedHeroOptions
                .filter((h) => !lockedHeroes.includes(h.id))
                .map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}（{h.enName}）
                  </option>
                ))}
            </select>
          </div>

          {lockedHeroes.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setLockedHeroes([]);
                setPage(1);
              }}
              className="self-start sm:self-auto text-xs text-[#F08C8C] hover:text-[#FFA8A8] underline cursor-pointer"
            >
              清空已锁定英雄
            </button>
          )}
        </div>

        {/* 已锁定英雄标签与智能补位建议 */}
        {lockedHeroes.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-[#2A3241]/70">
            <div className="flex flex-wrap items-center gap-2">
              {lockedHeroes.map((hId) => {
                const hero = HERO_MAP[hId];
                if (!hero) return null;
                return (
                  <div
                    key={hId}
                    className="inline-flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-lg bg-[#C8A86B]/18 border border-[#C8A86B]/60 text-xs text-[#F4E6C3]"
                  >
                    <HeroMonogram hero={hero} size="xs" />
                    <span className="font-semibold">{hero.name}</span>
                    <button
                      type="button"
                      onClick={() => removeLockedHero(hId)}
                      aria-label={`移除 ${hero.name}`}
                      className="text-[#C8A86B] hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {autoFillMembers.length === 4 && (
              <div className="rounded-lg bg-[#0B0E14]/90 border border-[#2A3241] p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#E5C98B] flex items-center gap-1.5">
                    <Wand2 className="w-3.5 h-3.5" />
                    按四岗位自动推演补齐（前排 / 清怪 / 首领输出 / 救援控场）
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {autoFillMembers.map((hId, slotIdx) => {
                      const hero = HERO_MAP[hId];
                      if (!hero) return null;
                      const isLocked = lockedHeroes.includes(hId);
                      return (
                        <button
                          key={hId}
                          type="button"
                          onClick={() => onOpenHero(hero)}
                          className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs cursor-pointer ${
                            isLocked
                              ? 'bg-[#C8A86B]/15 border-[#C8A86B]/60 text-[#F4E6C3]'
                              : 'bg-[#171D29] border-[#2A3241] hover:border-[#C8A86B]/50 text-[#DCE3EF]'
                          }`}
                        >
                          <HeroMonogram hero={hero} size="xs" />
                          <span>{hero.name}</span>
                          <span className="text-[10px] text-[#8C96A8]">
                            {TEAM_STATS.roleNames[slotIdx]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      'autofill',
                      `迷乱奇境推演4人队：${autoFillMembers
                        .map((id, i) => `${HERO_MAP[id]?.name}(${TEAM_STATS.roleNames[i]})`)
                        .join(' + ')}`
                    )
                  }
                  className="self-start md:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171D29] border border-[#2A3241] hover:border-[#C8A86B]/60 text-xs text-[#E5C98B] shrink-0 cursor-pointer"
                >
                  {copiedKey === 'autofill' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#5BD69D]" />
                      已复制
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      复制配队
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 视图 A：OpenDota 实测胜率榜 */}
      {sectionTab === 'stats' ? (
        <section className="card-fantasy rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#2A3241] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#F4E6C3]">
                OpenDota 实测 4 人组合胜率排行
              </h2>
              <p className="text-xs text-[#8C96A8] mt-0.5">
                全难度公开对局 · 总样本 {TEAM_STATS.games.toLocaleString()} 场（
                {TEAM_STATS.wins.toLocaleString()} 胜，平均通关率{' '}
                {((TEAM_STATS.wins * 100) / TEAM_STATS.games).toFixed(1)}%）
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 text-[#9BA4B5]">
                样本门槛
                <select
                  value={minGames}
                  onChange={(e) => {
                    setMinGames(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0B0E14] border border-[#2A3241] text-[#EFE6D2] focus:outline-none focus:border-[#C8A86B]"
                >
                  {[1, 5, 10, 30, 50, 100].map((n) => (
                    <option key={n} value={n}>
                      至少 {n} 场
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-[#9BA4B5]">
                排序
                <select
                  value={sortOrder}
                  onChange={(e) => {
                    setSortOrder(e.target.value as SortOrder);
                    setPage(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0B0E14] border border-[#2A3241] text-[#EFE6D2] focus:outline-none focus:border-[#C8A86B]"
                >
                  <option value="rate">实测通关率</option>
                  <option value="lower">Wilson 95% 区间下限</option>
                  <option value="games">总对局场数</option>
                  <option value="wins">通关场数</option>
                </select>
              </label>
            </div>
          </div>

          {pagedStatRows.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="font-display text-base text-[#F4E6C3]">
                当前样本门槛下暂无匹配的 4 人组合
              </p>
              <p className="text-xs text-[#9BA4B5]">
                请尝试将「样本门槛」调低至 5 场或 1 场，或减少锁定的队友数量。
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-[#0F141D] border-b border-[#2A3241] text-[11px] text-[#9BA4B5]">
                    <th className="px-4 py-3 font-semibold w-14">排名</th>
                    <th className="px-4 py-3 font-semibold">4 人英雄组合</th>
                    <th className="px-4 py-3 font-semibold text-right w-28">
                      实测通关率
                    </th>
                    <th className="px-4 py-3 font-semibold text-right w-32">
                      通关 / 总场
                    </th>
                    <th className="px-4 py-3 font-semibold text-right w-24">
                      快捷操作
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A3241]/60 text-sm">
                  {pagedStatRows.map((row, idx) => {
                    const rank = (safePage - 1) * PAGE_SIZE + idx + 1;
                    const rowKey = row.heroIds.join('-');
                    const wrPct = (row.rate * 100).toFixed(1);
                    return (
                      <tr
                        key={rowKey}
                        className="hover:bg-[#192030]/65 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono text-xs font-bold text-[#C8A86B]">
                          #{rank}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            {row.heroIds.map((hId) => {
                              const hero = HERO_MAP[hId];
                              if (!hero) return null;
                              const isLocked = lockedHeroes.includes(hId);
                              return (
                                <button
                                  key={hId}
                                  type="button"
                                  onClick={() => onOpenHero(hero)}
                                  className={`inline-flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-lg border text-xs transition-colors cursor-pointer ${
                                    isLocked
                                      ? 'bg-[#C8A86B]/18 border-[#C8A86B]/65 text-[#F4E6C3]'
                                      : 'bg-[#0E131C] border-[#2A3241] hover:border-[#C8A86B]/55 text-[#DCE3EF]'
                                  }`}
                                >
                                  <HeroMonogram hero={hero} size="xs" />
                                  <span className="font-medium">
                                    {hero.name}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={`font-mono text-sm font-bold ${
                              row.rate >= 0.55
                                ? 'text-[#7BF0A7]'
                                : row.rate >= 0.45
                                  ? 'text-[#E5C98B]'
                                  : 'text-[#DCE3EF]'
                            }`}
                          >
                            {wrPct}%
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[#9BA4B5]">
                          {row.wins} / {row.games}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(
                                rowKey,
                                `迷乱奇境实测阵容（${wrPct}% · ${row.wins}/${row.games}）：${row.heroIds
                                  .map((id) => HERO_MAP[id]?.name)
                                  .join(' + ')}`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0B0E14] border border-[#2A3241] hover:border-[#C8A86B]/60 text-[11px] text-[#C8A86B] cursor-pointer"
                          >
                            {copiedKey === rowKey ? (
                              <>
                                <Check className="w-3 h-3 text-[#5BD69D]" />
                                已复制
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                复制
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* 分页栏 */}
          <div className="px-4 py-3 border-t border-[#2A3241] bg-[#0F141D] flex items-center justify-between text-xs text-[#9BA4B5]">
            <span>
              共匹配 <b className="text-[#F4E6C3]">{filteredStatRows.length.toLocaleString()}</b>{' '}
              组 · 第 {safePage} / {totalPages} 页
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#131822] border border-[#2A3241] disabled:opacity-40 hover:border-[#C8A86B]/55 text-[#EFE6D2] cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                上一页
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#131822] border border-[#2A3241] disabled:opacity-40 hover:border-[#C8A86B]/55 text-[#EFE6D2] cursor-pointer disabled:cursor-not-allowed"
              >
                下一页
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* 视图 B：9 套精选打法蓝图 */
        <div className="space-y-4">
          <div className="card-fantasy rounded-xl p-4 space-y-3">
            <DifficultySelector
              selected={selectedDifficulty}
              onSelect={setSelectedDifficulty}
              allowAll
              compact
            />

            <div className="pt-2.5 border-t border-[#2A3241]/70 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[#8C96A8]">阵容评级：</span>
                {(['All', 'S', 'A'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setTierFilter(tier)}
                    className={`px-2.5 py-1 rounded-md border font-semibold transition-colors cursor-pointer ${
                      tierFilter === tier
                        ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3]'
                        : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                    }`}
                  >
                    {tier === 'All' ? '全部' : `${tier} 级`}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setZeroCogOnly((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium transition-colors cursor-pointer ${
                  zeroCogOnly
                    ? 'bg-[#1D352B]/60 border-[#3A8A68] text-[#7AD6AE]'
                    : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                仅看零齿轮全免费阵容
              </button>
            </div>
          </div>

          {filteredGuides.length === 0 ? (
            <div className="card-fantasy rounded-xl p-10 text-center space-y-2">
              <p className="font-display text-lg text-[#F4E6C3]">
                当前筛选条件下暂无精选蓝图
              </p>
              <p className="text-sm text-[#9BA4B5]">
                可切换到「OpenDota 实测胜率榜」查看这组英雄的真实战绩与自动补位建议。
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {filteredGuides.map((comp) => (
                <article
                  key={comp.id}
                  className={`card-fantasy rounded-xl overflow-hidden ${TIER_STYLES[comp.tier].glow}`}
                >
                  <div className="px-4 sm:px-5 py-4 border-b border-[#2A3241]/80 bg-gradient-to-r from-[#171D29] via-[#131822] to-[#171D29]">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                      <div className="flex items-start sm:items-center gap-3">
                        <TierBadge tier={comp.tier} size="lg" />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg sm:text-xl font-bold text-[#F4E6C3]">
                              {comp.name}
                            </h2>
                            {comp.isZeroCog && (
                              <span className="px-2 py-0.5 rounded bg-[#2B5F47]/30 border border-[#3A8A68]/60 text-[11px] font-semibold text-[#7AD6AE]">
                                100% 免费 / 零齿轮
                              </span>
                            )}
                            {comp.isNewPatch && (
                              <span className="px-2 py-0.5 rounded bg-[#A83232]/30 border border-[#A83232]/65 text-[11px] font-semibold text-[#F7A1A1]">
                                含第二批英雄
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            {comp.difficulties.map((dId) => (
                              <span
                                key={dId}
                                className="px-2 py-0.5 rounded bg-[#0B0E14] border border-[#2A3241] text-[10px] font-medium text-[#C8A86B]"
                              >
                                {DIFFICULTY_MAP[dId].name}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="rounded-lg bg-[#0B0E14]/85 border border-[#2A3241] px-3.5 py-2 shrink-0">
                          <div className="text-[10px] tracking-wider text-[#8C96A8]">
                            OpenDota 实测参考
                          </div>
                          <div className="text-xs sm:text-sm font-semibold text-[#E5C98B] mt-0.5">
                            {comp.winRate}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              comp.id,
                              `【${comp.name}】${comp.heroes
                                .map((s) => `${HERO_MAP[s.heroId]?.name}(${s.roleInComp})`)
                                .join(' + ')} | 打法：${comp.coreStrategy}`
                            )
                          }
                          title="复制阵容与打法摘要"
                          className="p-2.5 rounded-lg bg-[#0B0E14] border border-[#2A3241] hover:border-[#C8A86B]/60 text-[#C8A86B] cursor-pointer"
                        >
                          {copiedKey === comp.id ? (
                            <Check className="w-4 h-4 text-[#5BD69D]" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 sm:p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                      {comp.heroes.map((slot) => {
                        const hero = HERO_MAP[slot.heroId];
                        if (!hero) return null;
                        return (
                          <div
                            key={slot.heroId}
                            className="rounded-lg bg-[#0F141D] border border-[#2A3241] hover:border-[#C8A86B]/55 transition-colors p-3 flex flex-col justify-between gap-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenHero(hero)}
                              className="flex items-center gap-2.5 text-left group cursor-pointer"
                            >
                              <HeroMonogram hero={hero} size="sm" />
                              <div className="min-w-0">
                                <div className="font-display text-sm font-bold text-[#F4E6C3] group-hover:text-[#E5C98B] truncate">
                                  {hero.name}
                                </div>
                                <div className="text-[11px] text-[#9BA4B5] line-clamp-1">
                                  {slot.roleInComp}
                                </div>
                              </div>
                            </button>

                            <div className="flex flex-wrap gap-1 pt-1.5 border-t border-[#2A3241]/60">
                              {slot.keyAntiques.map((aId) => {
                                const antique = ANTIQUE_MAP[aId];
                                if (!antique) return null;
                                return (
                                  <button
                                    key={aId}
                                    type="button"
                                    onClick={() => onJumpToAntique(aId)}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#171D29] border border-[#2A3241] hover:border-[#C8A86B]/60 text-[10px] text-[#D8D1C2] transition-colors cursor-pointer"
                                  >
                                    <ItemIcon
                                      src={antique.image}
                                      name={antique.name}
                                      size="xs"
                                    />
                                    <span>{antique.name}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
                      <div className="lg:col-span-2 space-y-3">
                        <div>
                          <div className="text-[11px] tracking-wider font-semibold text-[#C8A86B] flex items-center gap-1.5 mb-1">
                            <Users className="w-3.5 h-3.5" />
                            核心打法思路
                          </div>
                          <p className="text-xs sm:text-sm text-[#D6DCE6] leading-relaxed">
                            {comp.coreStrategy}
                          </p>
                        </div>

                        <div>
                          <div className="text-[11px] tracking-wider font-semibold text-[#C8A86B] flex items-center gap-1.5 mb-1">
                            <Swords className="w-3.5 h-3.5" />
                            配合要点与替换方案
                          </div>
                          <ul className="space-y-1 text-xs text-[#C4CCD9]">
                            {comp.synergyNotes.map((note, idx) => (
                              <li key={idx} className="flex items-start gap-2">
                                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#C8A86B] shrink-0" />
                                <span>{note}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {comp.swapTip && (
                          <div className="rounded-lg bg-[#131822] border border-[#2A3241] p-2.5 text-xs text-[#C7CFDC] flex items-start gap-2">
                            <ArrowLeftRight className="w-3.5 h-3.5 text-[#C8A86B] mt-0.5 shrink-0" />
                            <div>
                              <span className="font-semibold text-[#E5C98B]">
                                替换方案（{HERO_MAP[comp.swapTip.fromHeroId]?.name} →{' '}
                                {HERO_MAP[comp.swapTip.toHeroId]?.name}）：
                              </span>
                              <span>{comp.swapTip.note}</span>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="space-y-3">
                        <div className="rounded-lg bg-[#0B0E14]/85 border border-[#2A3241] p-3">
                          <div className="text-[11px] tracking-wider font-semibold text-[#C8A86B] flex items-center gap-1.5 mb-2">
                            <Sparkles className="w-3.5 h-3.5" />
                            团队高频优先古董
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {comp.keyAntiques.map((aId) => {
                              const antique = ANTIQUE_MAP[aId];
                              if (!antique) return null;
                              return (
                                <button
                                  key={aId}
                                  type="button"
                                  onClick={() => onJumpToAntique(aId)}
                                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-medium transition-opacity hover:opacity-85 cursor-pointer ${RARITY_STYLES[antique.rarity].badge}`}
                                >
                                  <ItemIcon
                                    src={antique.image}
                                    name={antique.name}
                                    size="xs"
                                  />
                                  <span>{antique.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {comp.keySouvenirs && comp.keySouvenirs.length > 0 && (
                          <div className="rounded-lg bg-[#0B0E14]/85 border border-[#2A3241] p-3">
                            <div className="text-[11px] tracking-wider font-semibold text-[#D4A8FA] flex items-center gap-1.5 mb-2">
                              <Gem className="w-3.5 h-3.5" />
                              核心搭配纪念品
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {comp.keySouvenirs.map((sId) => {
                                const souv = SOUVENIR_MAP[sId];
                                if (!souv) return null;
                                return (
                                  <button
                                    key={sId}
                                    type="button"
                                    onClick={() => onJumpToSouvenir(sId)}
                                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-medium transition-opacity hover:opacity-85 cursor-pointer ${SOUVENIR_RARITY_STYLES[souv.rarity].badge}`}
                                  >
                                    <ItemIcon
                                      src={souv.image}
                                      fallbackSrc={souv.cdnImage}
                                      name={souv.name}
                                      size="xs"
                                    />
                                    <span>{souv.name}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="rounded-lg bg-[#A83232]/12 border border-[#A83232]/40 p-3">
                          <div className="text-[11px] tracking-wider font-semibold text-[#F08C8C] flex items-center gap-1.5 mb-1">
                            <Flame className="w-3.5 h-3.5" />
                            关卡风险与应对
                          </div>
                          <p className="text-xs text-[#E4CDD0] leading-relaxed">
                            {comp.bossTips}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
