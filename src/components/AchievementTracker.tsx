// 模块四：个人成就与全难度通关追踪器（31x6 矩阵 + 疯魔最高层数 + 26 选 22 古董成就 + 官方 28 项活动成就 + JSON 导入导出）

import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Gem,
  Infinity as InfinityIcon,
  RotateCcw,
  Search,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import type { DifficultyId, Hero, UserProgress } from '../types/game';
import {
  ACHIEVEMENT_ANTIQUES,
  ACHIEVEMENT_TARGET_COUNT,
  ANTIQUES,
  DIFFICULTIES,
  DIFFICULTY_MAP,
  EXCLUSIVE_SOUVENIRS,
  GAME_ACHIEVEMENTS,
  HERO_MAP,
  HEROES,
  normalizeQuery,
  resolveComponentName,
  SHARED_SOUVENIRS,
  SOUVENIRS,
} from '../utils/gameData';
import {
  copyToClipboard,
  exportProgressJson,
  parseImportedProgress,
} from '../utils/storage';
import { RARITY_STYLES, SOUVENIR_RARITY_STYLES } from '../utils/theme';
import { HeroMonogram, ItemIcon } from './Badges';

interface AchievementTrackerProps {
  progress: UserProgress;
  onToggleHeroClear: (heroId: string, difficultyId: DifficultyId) => void;
  onSetInsanityLevel: (heroId: string, floor: number) => void;
  onToggleAntiqueUnlocked: (antiqueId: string) => void;
  onToggleSouvenirUnlocked: (souvenirId: string) => void;
  onToggleAchievementCompleted: (achievementId: string) => void;
  onReplaceProgress: (next: UserProgress) => void;
  onResetProgress: () => void;
  onOpenHero: (hero: Hero) => void;
  onJumpToSouvenir: (souvenirId: string) => void;
  initialSubTab?: 'heroes' | 'antiques' | 'souvenirs' | 'achievements';
}

export function AchievementTracker({
  progress,
  onToggleHeroClear,
  onSetInsanityLevel,
  onToggleAntiqueUnlocked,
  onToggleSouvenirUnlocked,
  onToggleAchievementCompleted,
  onReplaceProgress,
  onResetProgress,
  onOpenHero,
  onJumpToSouvenir,
  initialSubTab,
}: AchievementTrackerProps) {
  const [subTab, setSubTab] = useState<
    'heroes' | 'antiques' | 'souvenirs' | 'achievements'
  >(initialSubTab || 'heroes');
  const [summaryDifficulty, setSummaryDifficulty] =
    useState<DifficultyId>('puppet_king');
  const [heroSearch, setHeroSearch] = useState('');
  const [heroFilter, setHeroFilter] = useState<
    'all' | 'cleared' | 'uncleared' | 'wave2'
  >('all');
  const [antiqueFilter, setAntiqueFilter] = useState<
    'achievement' | 'all' | 'missing' | 'unlocked'
  >('achievement');
  const [souvenirSearch, setSouvenirSearch] = useState('');
  const [souvenirFilter, setSouvenirFilter] = useState<
    'all' | 'missing' | 'unlocked' | 'exclusive' | 'shared'
  >('all');
  const [achCategory, setAchCategory] = useState<string>('全部');
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeDifficulty = DIFFICULTY_MAP[summaryDifficulty];
  const clearedForActiveDiff = progress.heroClears[summaryDifficulty] ?? [];
  const activeDiffPct = Math.round(
    (clearedForActiveDiff.length / HEROES.length) * 100
  );

  const totalHeroClears = useMemo(
    () =>
      DIFFICULTIES.reduce(
        (sum, d) => sum + (progress.heroClears[d.id]?.length ?? 0),
        0
      ),
    [progress.heroClears]
  );

  const totalPossibleClears = HEROES.length * DIFFICULTIES.length;

  const unlockedAchievementCount = useMemo(
    () =>
      ACHIEVEMENT_ANTIQUES.filter((a) =>
        progress.unlockedAntiques.includes(a.id)
      ).length,
    [progress.unlockedAntiques]
  );

  const achievementPct = Math.min(
    100,
    Math.round((unlockedAchievementCount / ACHIEVEMENT_TARGET_COUNT) * 100)
  );

  const completedAchIds = progress.completedAchievements ?? [];
  const unlockedSouvenirIds = progress.unlockedSouvenirs ?? [];
  const insanityLevels = progress.insanityLevels ?? {};

  const unlockedSouvenirsCount = useMemo(
    () => SOUVENIRS.filter((s) => unlockedSouvenirIds.includes(s.id)).length,
    [unlockedSouvenirIds]
  );

  const unlockedExclusiveSouvsCount = useMemo(
    () =>
      EXCLUSIVE_SOUVENIRS.filter((s) => unlockedSouvenirIds.includes(s.id))
        .length,
    [unlockedSouvenirIds]
  );

  const souvenirPct =
    SOUVENIRS.length > 0
      ? Math.round((unlockedSouvenirsCount / SOUVENIRS.length) * 100)
      : 0;

  const maxInsanityFloor = useMemo(
    () => Math.max(0, ...Object.values(insanityLevels)),
    [insanityLevels]
  );

  const achCategories = useMemo(
    () => [
      '全部',
      '待完成',
      ...Array.from(new Set(GAME_ACHIEVEMENTS.map((a) => a.category))),
    ],
    []
  );

  const filteredHeroes = useMemo(() => {
    const q = heroSearch.trim().toLowerCase();
    return HEROES.filter((hero) => {
      if (
        q &&
        ![hero.name, hero.enName, ...hero.tags]
          .join(' ')
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      const isClearedOnActive = clearedForActiveDiff.includes(hero.id);
      if (heroFilter === 'cleared' && !isClearedOnActive) return false;
      if (heroFilter === 'uncleared' && isClearedOnActive) return false;
      if (heroFilter === 'wave2' && hero.wave !== 2) return false;
      return true;
    });
  }, [heroSearch, heroFilter, clearedForActiveDiff]);

  const filteredAntiques = useMemo(() => {
    return ANTIQUES.filter((a) => {
      const unlocked = progress.unlockedAntiques.includes(a.id);
      if (antiqueFilter === 'achievement') return a.countsForAchievement;
      if (antiqueFilter === 'missing') return a.countsForAchievement && !unlocked;
      if (antiqueFilter === 'unlocked') return unlocked;
      return true;
    });
  }, [antiqueFilter, progress.unlockedAntiques]);

  const filteredSouvenirs = useMemo(() => {
    const q = normalizeQuery(souvenirSearch);
    return SOUVENIRS.filter((s) => {
      const unlocked = unlockedSouvenirIds.includes(s.id);
      if (souvenirFilter === 'missing' && unlocked) return false;
      if (souvenirFilter === 'unlocked' && !unlocked) return false;
      if (souvenirFilter === 'exclusive' && s.ownershipType !== 'exclusive') {
        return false;
      }
      if (souvenirFilter === 'shared' && s.ownershipType === 'exclusive') {
        return false;
      }
      if (!q) return true;
      const ownerName = s.heroId === '通用' ? '通用 共享' : HERO_MAP[s.heroId]?.name || '';
      return normalizeQuery(
        [s.name, s.enName, ownerName, s.description, ...s.tags].join(' ')
      ).includes(q);
    });
  }, [souvenirSearch, souvenirFilter, unlockedSouvenirIds]);

  const filteredAchievements = useMemo(() => {
    return GAME_ACHIEVEMENTS.filter((a) => {
      if (achCategory === '全部') return true;
      if (achCategory === '待完成') return !completedAchIds.includes(a.id);
      return a.category === achCategory;
    });
  }, [achCategory, completedAchIds]);

  const handleExport = () => {
    exportProgressJson(progress);
    setFeedback({
      type: 'success',
      message:
        '已成功导出统一 JSON 进度备份（含英雄难度通关、疯魔层数、古董、纪念品与官方成就）。',
    });
  };

  const handleCopySummary = async () => {
    const missingAnts = ACHIEVEMENT_ANTIQUES.filter(
      (a) => !progress.unlockedAntiques.includes(a.id)
    ).map((a) => a.name);
    const lines = [
      `【迷乱奇境个人进度简报】`,
      `• ${activeDifficulty.name}通关：${clearedForActiveDiff.length}/${HEROES.length} 英雄`,
      `• 疯魔最高层数：${maxInsanityFloor > 0 ? `第 ${maxInsanityFloor} 层` : '暂未记录'}`,
      `• 古董成就（26选22）：${unlockedAchievementCount}/${ACHIEVEMENT_TARGET_COUNT}${
        unlockedAchievementCount >= ACHIEVEMENT_TARGET_COUNT ? '（已达标！）' : ''
      }`,
      `• 纪念品收集：${unlockedSouvenirsCount}/${SOUVENIRS.length}（专属 ${unlockedExclusiveSouvsCount}/${EXCLUSIVE_SOUVENIRS.length}）`,
      `• 官方活动成就：${completedAchIds.length}/${GAME_ACHIEVEMENTS.length}`,
      missingAnts.length > 0 && unlockedAchievementCount < ACHIEVEMENT_TARGET_COUNT
        ? `• 尚缺成就池古董：${missingAnts.slice(0, 10).join('、')}${
            missingAnts.length > 10 ? ` 等 ${missingAnts.length} 件` : ''
          }`
        : '',
    ].filter(Boolean);
    const ok = await copyToClipboard(lines.join('\n'));
    setFeedback({
      type: ok ? 'success' : 'error',
      message: ok ? '已复制进度简报到剪贴板，可直接粘贴给开黑队友。' : '复制失败，请手动复制。',
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseImportedProgress(text);
      if (!result.ok) {
        setFeedback({ type: 'error', message: result.error });
      } else {
        onReplaceProgress(result.data);
        setFeedback({
          type: 'success',
          message: `导入备份成功（已恢复 ${result.data.unlockedAntiques.length} 件古董、${result.data.unlockedSouvenirs.length} 件纪念品与 ${result.data.completedAchievements?.length ?? 0} 项成就记录）。`,
        });
      }
    } catch {
      setFeedback({
        type: 'error',
        message: '无法读取所选文件，请重试。',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 4500);
      return;
    }
    onResetProgress();
    setConfirmReset(false);
    setFeedback({
      type: 'success',
      message: '已清空全部个人通关、疯魔层数、古董、纪念品与活动成就记录。',
    });
  };

  return (
    <div className="space-y-5">
      {/* 顶部标题与备份/快捷复制工具栏 */}
      <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#F4E6C3] tracking-wide">
            个人通关与官方成就追踪器
          </h1>
          <p className="text-xs sm:text-sm text-[#9BA4B5]">
            本地自动保存（向后兼容旧版 JSON 存档并同步 <code className="text-[#D4A8FA] font-mono">mom_unlocked_souvenirs</code>）。一份 JSON 备份统一覆盖英雄通关、疯魔层数、古董、纪念品与 {GAME_ACHIEVEMENTS.length} 项官方成就。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#131822] border border-[#2A3241] text-xs sm:text-sm font-medium text-[#E5C98B] hover:border-[#C8A86B]/60 transition-colors cursor-pointer"
          >
            <Copy className="w-4 h-4" />
            复制简报
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C8A86B]/18 border border-[#C8A86B]/65 text-xs sm:text-sm font-semibold text-[#F4E6C3] hover:bg-[#C8A86B]/28 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#E5C98B]" />
            导出 JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#131822] border border-[#2A3241] text-xs sm:text-sm font-medium text-[#DCE3EF] hover:border-[#C8A86B]/60 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#C8A86B]" />
            导入 JSON
          </button>
          <button
            type="button"
            onClick={handleReset}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
              confirmReset
                ? 'bg-[#A83232] border-[#DC4C4C] text-white'
                : 'bg-[#131822] border-[#2A3241] text-[#F08C8C] hover:border-[#A83232]'
            }`}
          >
            {confirmReset ? (
              <>
                <RotateCcw className="w-4 h-4" />
                再次点击确认清空
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4" />
                重置
              </>
            )}
          </button>
        </div>
      </section>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs sm:text-sm flex items-center justify-between gap-3 border ${
            feedback.type === 'success'
              ? 'bg-[#1D352B]/50 border-[#3A8A68]/70 text-[#B8F2D2]'
              : 'bg-[#A83232]/20 border-[#A83232]/65 text-[#F7A1A1]'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            关闭
          </button>
        </div>
      )}

      {/* 进度总览进度条区 */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card-fantasy rounded-xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#C8A86B]" />
              <span className="font-display text-sm sm:text-base font-bold text-[#F4E6C3]">
                「{activeDifficulty.name}」已通关 {clearedForActiveDiff.length} /{' '}
                {HEROES.length} 位英雄
              </span>
            </div>
            <span className="font-mono text-sm font-bold text-[#E5C98B]">
              {activeDiffPct}%
            </span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-[#0B0E14] border border-[#2A3241] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#9A7434] via-[#C8A86B] to-[#F0D594] transition-all duration-300"
              style={{ width: `${activeDiffPct}%` }}
            />
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 pt-1">
            {DIFFICULTIES.map((diff) => {
              const count = progress.heroClears[diff.id]?.length ?? 0;
              const isSelected = diff.id === summaryDifficulty;
              return (
                <button
                  key={diff.id}
                  type="button"
                  onClick={() => setSummaryDifficulty(diff.id)}
                  className={`p-2 rounded-lg border text-center transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#C8A86B]/18 border-[#C8A86B] text-[#F4E6C3]'
                      : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:border-[#C8A86B]/45'
                  }`}
                >
                  <div className="text-[10px] font-medium truncate">
                    {diff.name}
                  </div>
                  <div className="font-mono text-xs font-bold text-[#E5C98B] mt-0.5">
                    {count}/{HEROES.length}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 古董 26 选 22 成就条 + 纪念品收集进度条 + 综合指标 */}
        <div className="card-fantasy rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#C8A86B]" />
                  <span className="font-display text-sm font-bold text-[#F4E6C3]">
                    古董成就（26 选 22）：{unlockedAchievementCount} /{' '}
                    {ACHIEVEMENT_TARGET_COUNT}
                  </span>
                </div>
                <span className="font-mono text-xs font-bold text-[#7AD6AE]">
                  {achievementPct}%
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-[#0B0E14] border border-[#2A3241] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2E7D4A] via-[#46B86D] to-[#7BF0A7] transition-all duration-300"
                  style={{ width: `${achievementPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Gem className="w-4 h-4 text-[#D4A8FA]" />
                  <span className="font-display text-sm font-bold text-[#F4E6C3]">
                    纪念品图鉴收集：{unlockedSouvenirsCount} / {SOUVENIRS.length}
                  </span>
                  <span className="hidden sm:inline text-[11px] text-[#8C96A8]">
                    （专属 {unlockedExclusiveSouvsCount}/{EXCLUSIVE_SOUVENIRS.length}）
                  </span>
                </div>
                <span className="font-mono text-xs font-bold text-[#D4A8FA]">
                  {souvenirPct}%
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-[#0B0E14] border border-[#2A3241] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#6D2880] via-[#9357C9] to-[#D4A8FA] transition-all duration-300"
                  style={{ width: `${souvenirPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-1">
            <div className="rounded-lg bg-[#0B0E14] border border-[#2A3241] px-3 py-2">
              <div className="text-[10px] text-[#8C96A8]">矩阵总通关</div>
              <div className="font-mono text-sm sm:text-base font-bold text-[#F4E6C3] mt-0.5">
                {totalHeroClears}
                <span className="text-[11px] font-normal text-[#7D879A]">
                  /{totalPossibleClears}
                </span>
              </div>
            </div>
            <div className="rounded-lg bg-[#0B0E14] border border-[#2A3241] px-3 py-2">
              <div className="text-[10px] text-[#8C96A8] flex items-center gap-1">
                <InfinityIcon className="w-3 h-3 text-[#D89DF2]" />
                疯魔最高层
              </div>
              <div className="font-mono text-sm sm:text-base font-bold text-[#E2A8F5] mt-0.5">
                {maxInsanityFloor > 0 ? `第 ${maxInsanityFloor} 层` : '—'}
              </div>
            </div>
            <div className="rounded-lg bg-[#0B0E14] border border-[#2A3241] px-3 py-2">
              <div className="text-[10px] text-[#8C96A8]">官方成就</div>
              <div className="font-mono text-sm sm:text-base font-bold text-[#E5C98B] mt-0.5">
                {completedAchIds.length}
                <span className="text-[11px] font-normal text-[#7D879A]">
                  /{GAME_ACHIEVEMENTS.length}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 三级切换：英雄通关矩阵 vs 古董成就清单 vs 官方 28 项成就 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl bg-[#131822] border border-[#2A3241] p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubTab('heroes')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              subTab === 'heroes'
                ? 'bg-[#C8A86B]/20 text-[#F4E6C3] border border-[#C8A86B]/50'
                : 'text-[#9BA4B5] hover:text-[#EFE6D2]'
            }`}
          >
            <Swords className="w-4 h-4 text-[#C8A86B]" />
            英雄通关与疯魔层数
          </button>
          <button
            type="button"
            onClick={() => setSubTab('antiques')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              subTab === 'antiques'
                ? 'bg-[#C8A86B]/20 text-[#F4E6C3] border border-[#C8A86B]/50'
                : 'text-[#9BA4B5] hover:text-[#EFE6D2]'
            }`}
          >
            <Sparkles className="w-4 h-4 text-[#C8A86B]" />
            古董清单 ({unlockedAchievementCount}/{ACHIEVEMENT_TARGET_COUNT})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('souvenirs')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              subTab === 'souvenirs'
                ? 'bg-[#9357C9]/25 text-[#F4E6C3] border border-[#9357C9]/60'
                : 'text-[#9BA4B5] hover:text-[#EFE6D2]'
            }`}
          >
            <Gem className="w-4 h-4 text-[#D4A8FA]" />
            纪念品清单 ({unlockedSouvenirsCount}/{SOUVENIRS.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('achievements')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
              subTab === 'achievements'
                ? 'bg-[#C8A86B]/20 text-[#F4E6C3] border border-[#C8A86B]/50'
                : 'text-[#9BA4B5] hover:text-[#EFE6D2]'
            }`}
          >
            <Award className="w-4 h-4 text-[#C8A86B]" />
            官方 {GAME_ACHIEVEMENTS.length} 项成就 ({completedAchIds.length}/
            {GAME_ACHIEVEMENTS.length})
          </button>
        </div>

        <div className="text-[11px] text-[#7D879A]">
          上次保存：{new Date(progress.updatedAt).toLocaleString('zh-CN')}
        </div>
      </div>

      {/* 视图 A：英雄全难度通关矩阵 + 疯魔最高层数 */}
      {subTab === 'heroes' && (
        <section className="card-fantasy rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#2A3241] flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#8C96A8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={heroSearch}
                onChange={(e) => setHeroSearch(e.target.value)}
                placeholder="按英雄名称或外号筛选..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3241] text-xs sm:text-sm text-[#EFE6D2] placeholder-[#6F7B91] focus:outline-none focus:border-[#C8A86B]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  { id: 'all', label: `全部 (${HEROES.length})` },
                  {
                    id: 'uncleared',
                    label: `未通关「${activeDifficulty.name}」`,
                  },
                  {
                    id: 'cleared',
                    label: `已通关「${activeDifficulty.name}」`,
                  },
                  {
                    id: 'wave2',
                    label: `第二批新增 (${HEROES.filter((h) => h.wave === 2).length})`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setHeroFilter(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                    heroFilter === opt.id
                      ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3]'
                      : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-[#0F141D] border-b border-[#2A3241] text-[11px] tracking-wider text-[#9BA4B5]">
                  <th className="sticky left-0 z-10 bg-[#0F141D] px-4 py-3 font-semibold min-w-[210px]">
                    英雄
                  </th>
                  {DIFFICULTIES.map((diff) => (
                    <th
                      key={diff.id}
                      className={`px-2 py-3 text-center font-semibold ${
                        diff.id === summaryDifficulty ? 'text-[#E5C98B]' : ''
                      }`}
                    >
                      <div>{diff.name}</div>
                      <div className="font-mono text-[10px] font-normal opacity-75">
                        D{diff.level}
                        {diff.isEndless ? '+' : ''}
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-3 text-center font-semibold text-[#E2A8F5]">
                    疯魔最高层
                  </th>
                  <th className="px-3 py-3 text-center font-semibold">小计</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A3241]/60 text-sm">
                {filteredHeroes.map((hero) => {
                  const heroClearCount = DIFFICULTIES.filter((d) =>
                    (progress.heroClears[d.id] ?? []).includes(hero.id)
                  ).length;
                  const floor = insanityLevels[hero.id] ?? 0;

                  return (
                    <tr
                      key={hero.id}
                      className="hover:bg-[#192030]/60 transition-colors"
                    >
                      <td className="sticky left-0 z-10 bg-[#131822] px-4 py-2.5 border-r border-[#2A3241]/60">
                        <button
                          type="button"
                          onClick={() => onOpenHero(hero)}
                          className="flex items-center gap-2.5 text-left group cursor-pointer"
                        >
                          <HeroMonogram hero={hero} size="sm" />
                          <div className="min-w-0">
                            <div className="font-semibold text-xs sm:text-sm text-[#F4E6C3] group-hover:text-[#E5C98B] flex items-center gap-1.5">
                              <span className="truncate">{hero.name}</span>
                              {hero.isNew && (
                                <span className="px-1 py-0.2 rounded bg-[#A83232]/85 text-[8px] font-bold text-white">
                                  新增
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#8C96A8]">
                              {hero.unlockMethod}
                            </div>
                          </div>
                        </button>
                      </td>

                      {DIFFICULTIES.map((diff) => {
                        const checked = (
                          progress.heroClears[diff.id] ?? []
                        ).includes(hero.id);
                        return (
                          <td
                            key={diff.id}
                            className={`px-2 py-2.5 text-center ${
                              diff.id === summaryDifficulty
                                ? 'bg-[#C8A86B]/5'
                                : ''
                            }`}
                          >
                            <button
                              type="button"
                              aria-label={`${hero.name} - ${diff.name} 通关标记`}
                              onClick={() => onToggleHeroClear(hero.id, diff.id)}
                              className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center transition-all cursor-pointer ${
                                checked
                                  ? 'bg-[#2E7D4A]/45 border-[#46B86D] text-[#7BF0A7] shadow-[0_0_10px_rgba(70,184,109,0.25)]'
                                  : 'bg-[#0B0E14] border-[#2A3241] text-transparent hover:border-[#C8A86B]/60'
                              }`}
                            >
                              <Check className="w-4 h-4 stroke-[3]" />
                            </button>
                          </td>
                        );
                      })}

                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="number"
                          min={0}
                          max={999999}
                          value={floor}
                          aria-label={`${hero.name} 疯魔最高层数`}
                          onChange={(e) => {
                            const val = Math.max(
                              0,
                              Math.min(999999, Math.floor(Number(e.target.value) || 0))
                            );
                            onSetInsanityLevel(hero.id, val);
                          }}
                          className={`w-16 px-2 py-1 rounded-md border text-center font-mono text-xs focus:outline-none focus:border-[#A855C7] ${
                            floor > 0
                              ? 'bg-[#6D2880]/25 border-[#A855C7]/60 text-[#E2A8F5] font-bold'
                              : 'bg-[#0B0E14] border-[#2A3241] text-[#8C96A8]'
                          }`}
                        />
                      </td>

                      <td className="px-3 py-2.5 text-center font-mono text-xs text-[#C8A86B] font-semibold">
                        {heroClearCount}/{DIFFICULTIES.length}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 视图 B：26 选 22 古董成就清单 */}
      {subTab === 'antiques' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(
              [
                {
                  id: 'achievement',
                  label: `26 件成就池古董（达标 22）`,
                },
                {
                  id: 'missing',
                  label: `池内未点亮 (${
                    ACHIEVEMENT_ANTIQUES.length - unlockedAchievementCount
                  })`,
                },
                {
                  id: 'unlocked',
                  label: `已点亮 (${progress.unlockedAntiques.length})`,
                },
                { id: 'all', label: `全部可合成 (${ANTIQUES.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAntiqueFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg border font-medium transition-colors cursor-pointer ${
                  antiqueFilter === opt.id
                    ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3]'
                    : 'bg-[#131822] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredAntiques.map((antique) => {
              const unlocked = progress.unlockedAntiques.includes(antique.id);
              const rarity = RARITY_STYLES[antique.rarity];
              return (
                <button
                  key={antique.id}
                  type="button"
                  onClick={() => onToggleAntiqueUnlocked(antique.id)}
                  className={`rounded-xl p-3.5 border text-left transition-all cursor-pointer flex items-start gap-3 ${
                    unlocked
                      ? 'bg-[#192F26]/55 border-[#3A8A68]/75'
                      : 'card-fantasy hover:border-[#C8A86B]/55'
                  }`}
                >
                  <span
                    className={`mt-1 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      unlocked
                        ? 'bg-[#46B86D] border-[#46B86D] text-[#0B0E14]'
                        : 'bg-[#0B0E14] border-[#3D475B] text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>

                  <ItemIcon
                    src={antique.image}
                    name={antique.name}
                    size="md"
                    highlight={antique.countsForAchievement}
                  />

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-display text-sm font-bold truncate ${
                          unlocked ? 'text-[#C5F2DC]' : 'text-[#F4E6C3]'
                        }`}
                      >
                        {antique.name}
                      </span>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[9px] font-semibold shrink-0 ${rarity.badge}`}
                      >
                        {rarity.label}
                      </span>
                    </div>

                    <div className="text-[11px] text-[#AEB7C7] line-clamp-1">
                      {antique.components.map(resolveComponentName).join(' + ')}
                      {antique.recipes && antique.recipes.length > 1
                        ? ` 等 ${antique.recipes.length} 路线`
                        : ''}
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-[#8C96A8]">
                      <span className="truncate">{antique.poolBias}</span>
                      {antique.countsForAchievement ? (
                        <span className="text-[#C8A86B] font-semibold shrink-0 ml-2">
                          成就池
                        </span>
                      ) : (
                        <span className="text-[#7D879A] shrink-0 ml-2">
                          过渡/额外
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 视图 C：184 件纪念品收集清单（同步 mom_unlocked_souvenirs） */}
      {subTab === 'souvenirs' && (
        <section className="space-y-4">
          <div className="card-fantasy rounded-xl p-4 flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#8C96A8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={souvenirSearch}
                onChange={(e) => setSouvenirSearch(e.target.value)}
                placeholder="筛选纪念品名、英文别名、所属英雄或效果..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#0B0E14] border border-[#2A3241] text-xs sm:text-sm text-[#EFE6D2] placeholder-[#6F7B91] focus:outline-none focus:border-[#C8A86B]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  { id: 'all', label: `全部 (${SOUVENIRS.length})` },
                  {
                    id: 'missing',
                    label: `未解锁 (${SOUVENIRS.length - unlockedSouvenirsCount})`,
                  },
                  { id: 'unlocked', label: `已解锁 (${unlockedSouvenirsCount})` },
                  {
                    id: 'exclusive',
                    label: `英雄专属 (${EXCLUSIVE_SOUVENIRS.length})`,
                  },
                  {
                    id: 'shared',
                    label: `通用 / 共享 (${SHARED_SOUVENIRS.length})`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSouvenirFilter(opt.id)}
                  className={`px-2.5 py-1.5 rounded-lg border font-medium transition-colors cursor-pointer ${
                    souvenirFilter === opt.id
                      ? 'bg-[#9357C9]/25 border-[#9357C9] text-[#F4E6C3]'
                      : 'bg-[#0B0E14] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredSouvenirs.map((souv) => {
              const unlocked = unlockedSouvenirIds.includes(souv.id);
              const rarity = SOUVENIR_RARITY_STYLES[souv.rarity];
              const ownerLabel =
                souv.heroId === '通用'
                  ? `通用（${souv.eligibleHeroIds.length} 英雄）`
                  : `${HERO_MAP[souv.heroId]?.name || souv.heroId} 专属`;
              return (
                <div
                  key={souv.id}
                  className={`rounded-xl p-3.5 border transition-all flex items-start gap-3 ${
                    unlocked
                      ? 'bg-[#192F26]/55 border-[#3A8A68]/75'
                      : 'card-fantasy hover:border-[#9357C9]/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleSouvenirUnlocked(souv.id)}
                    aria-label={`${souv.name} 切换已解锁状态`}
                    className={`mt-1 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                      unlocked
                        ? 'bg-[#46B86D] border-[#46B86D] text-[#0B0E14]'
                        : 'bg-[#0B0E14] border-[#3D475B] text-transparent hover:border-[#C8A86B]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </button>

                  <ItemIcon
                    src={souv.image}
                    fallbackSrc={souv.cdnImage}
                    name={souv.name}
                    size="md"
                    highlight={unlocked}
                  />

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleSouvenirUnlocked(souv.id)}
                        className={`font-display text-sm font-bold truncate text-left cursor-pointer ${
                          unlocked ? 'text-[#C5F2DC]' : 'text-[#F4E6C3]'
                        }`}
                      >
                        {souv.name}
                      </button>
                      <span
                        className={`px-1.5 py-0.2 rounded text-[9px] font-semibold shrink-0 ${rarity.badge}`}
                      >
                        {rarity.label}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#AEB7C7] line-clamp-1">
                      {souv.description}
                    </p>

                    <div className="flex items-center justify-between text-[10px] text-[#8C96A8]">
                      <span className="truncate">{ownerLabel}</span>
                      <button
                        type="button"
                        onClick={() => onJumpToSouvenir(souv.id)}
                        className="inline-flex items-center gap-0.5 text-[#D4A8FA] hover:underline shrink-0 ml-2 cursor-pointer"
                      >
                        <span>强化</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 视图 D：客户端官方 28 项活动成就（含隐藏首领巅峰法师阿哈利姆） */}
      {subTab === 'achievements' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {achCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setAchCategory(cat)}
                className={`px-3 py-1.5 rounded-lg border font-medium transition-colors cursor-pointer ${
                  achCategory === cat
                    ? 'bg-[#C8A86B]/20 border-[#C8A86B] text-[#F4E6C3]'
                    : 'bg-[#131822] border-[#2A3241] text-[#9BA4B5] hover:text-[#EFE6D2]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredAchievements.map((ach) => {
              const done = completedAchIds.includes(ach.id);
              const isAghanim = ach.id.includes('aghanim');
              return (
                <div
                  key={ach.id}
                  onClick={() => onToggleAchievementCompleted(ach.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onToggleAchievementCompleted(ach.id);
                    }
                  }}
                  className={`rounded-xl p-4 border text-left transition-all cursor-pointer flex items-start gap-3 ${
                    done
                      ? 'bg-[#192F26]/55 border-[#3A8A68]/75'
                      : isAghanim
                        ? 'card-fantasy border-[#A855C7]/55'
                        : 'card-fantasy hover:border-[#C8A86B]/55'
                  }`}
                >
                  <span
                    className={`mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${
                      done
                        ? 'bg-[#46B86D] border-[#46B86D] text-[#0B0E14]'
                        : 'bg-[#0B0E14] border-[#3D475B] text-transparent'
                    }`}
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                  </span>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`font-display text-sm sm:text-base font-bold ${
                          done ? 'text-[#C5F2DC]' : 'text-[#F4E6C3]'
                        }`}
                      >
                        {ach.name}
                      </span>
                      <span className="px-2 py-0.2 rounded bg-[#0B0E14] border border-[#2A3241] text-[10px] text-[#C8A86B]">
                        {ach.category}
                      </span>
                      {ach.chapterGate && (
                        <span className="px-1.5 py-0.2 rounded bg-[#A83232]/25 border border-[#A83232]/55 text-[10px] text-[#F7A1A1]">
                          第二章
                        </span>
                      )}
                      {ach.minDifficultyId && (
                        <span className="px-1.5 py-0.2 rounded bg-[#2B5D96]/25 text-[10px] text-[#89C2FA]">
                          ≥ {DIFFICULTY_MAP[ach.minDifficultyId].name}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#C7CFDC] leading-relaxed">
                      {ach.tip}
                    </p>

                    {ach.requirements.length > 1 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {ach.requirements.slice(1).map((req, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] text-[#8C96A8] bg-[#0B0E14]/80 px-2 py-0.5 rounded border border-[#2A3241]"
                          >
                            {req}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
