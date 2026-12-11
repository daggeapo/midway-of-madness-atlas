// 应用主入口组件：协调五大模块、全局 "/" 命令搜索弹窗、跨页英雄/古董/纪念品联动与本地进度持久化

import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Database } from 'lucide-react';
import type { ActiveTab, DifficultyId, Hero, UserProgress } from './types/game';
import {
  ACHIEVEMENT_ANTIQUES,
  DIFFICULTIES,
  formatSyncDate,
  SITE_META,
  SOUVENIRS,
} from './utils/gameData';
import {
  createEmptyProgress,
  loadProgress,
  saveProgress,
} from './utils/storage';
import { AchievementTracker } from './components/AchievementTracker';
import { AntiquesCombiner } from './components/AntiquesCombiner';
import { CommandSearchModal } from './components/CommandSearchModal';
import { HeroDetailDrawer } from './components/HeroDetailDrawer';
import { HeroTierList } from './components/HeroTierList';
import { Navbar } from './components/Navbar';
import { SouvenirsAtlas } from './components/SouvenirsAtlas';
import { TeamCompsView } from './components/TeamCompsView';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('heroes');
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<DifficultyId>('puppet_king');
  const [activeHero, setActiveHero] = useState<Hero | null>(null);
  const [focusedAntiqueId, setFocusedAntiqueId] = useState<string | null>(null);
  const [focusedSouvenirId, setFocusedSouvenirId] = useState<string | null>(null);
  const [preselectedTeamHeroId, setPreselectedTeamHeroId] = useState<
    string | null
  >(null);
  const [trackerInitialSubTab, setTrackerInitialSubTab] = useState<
    'heroes' | 'antiques' | 'souvenirs' | 'achievements' | undefined
  >(undefined);
  const [searchOpen, setSearchOpen] = useState(false);
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());

  // 每次进度更新后自动持久化至 localStorage（含主存档与 mom_unlocked_souvenirs）
  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // 全局监听 "/" 快捷键打开全站命令搜索弹窗
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(
          (document.activeElement?.tagName || '').toUpperCase()
        )
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleHeroClear = useCallback(
    (heroId: string, difficultyId: DifficultyId) => {
      setProgress((prev) => {
        const current = prev.heroClears[difficultyId] ?? [];
        const exists = current.includes(heroId);
        const updatedList = exists
          ? current.filter((id) => id !== heroId)
          : [...current, heroId];
        const nextInsanity = { ...(prev.insanityLevels ?? {}) };
        // 若取消疯魔通关勾选，同步清除该英雄的疯魔层数
        if (difficultyId === 'insanity' && exists) {
          delete nextInsanity[heroId];
        }
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          heroClears: {
            ...prev.heroClears,
            [difficultyId]: updatedList,
          },
          insanityLevels: nextInsanity,
        };
      });
    },
    []
  );

  const setInsanityLevel = useCallback((heroId: string, floor: number) => {
    setProgress((prev) => {
      const nextInsanity = { ...(prev.insanityLevels ?? {}) };
      const currentInsanityClears = prev.heroClears.insanity ?? [];
      let updatedInsanityClears = currentInsanityClears;

      if (floor > 0) {
        nextInsanity[heroId] = floor;
        if (!currentInsanityClears.includes(heroId)) {
          updatedInsanityClears = [...currentInsanityClears, heroId];
        }
      } else {
        delete nextInsanity[heroId];
      }

      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        heroClears: {
          ...prev.heroClears,
          insanity: updatedInsanityClears,
        },
        insanityLevels: nextInsanity,
      };
    });
  }, []);

  const toggleAntiqueUnlocked = useCallback((antiqueId: string) => {
    setProgress((prev) => {
      const exists = prev.unlockedAntiques.includes(antiqueId);
      const updated = exists
        ? prev.unlockedAntiques.filter((id) => id !== antiqueId)
        : [...prev.unlockedAntiques, antiqueId];
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        unlockedAntiques: updated,
      };
    });
  }, []);

  const toggleSouvenirUnlocked = useCallback((souvenirId: string) => {
    setProgress((prev) => {
      const current = prev.unlockedSouvenirs ?? [];
      const exists = current.includes(souvenirId);
      const updated = exists
        ? current.filter((id) => id !== souvenirId)
        : [...current, souvenirId];
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        unlockedSouvenirs: updated,
      };
    });
  }, []);

  const toggleAchievementCompleted = useCallback((achievementId: string) => {
    setProgress((prev) => {
      const current = prev.completedAchievements ?? [];
      const exists = current.includes(achievementId);
      const updated = exists
        ? current.filter((id) => id !== achievementId)
        : [...current, achievementId];
      return {
        ...prev,
        updatedAt: new Date().toISOString(),
        completedAchievements: updated,
      };
    });
  }, []);

  const handleJumpToAntique = useCallback((antiqueId: string) => {
    setActiveHero(null);
    setFocusedAntiqueId(antiqueId);
    setActiveTab('antiques');
  }, []);

  const handleJumpToSouvenir = useCallback((souvenirId: string) => {
    setActiveHero(null);
    setFocusedSouvenirId(souvenirId);
    setActiveTab('souvenirs');
  }, []);

  const handleJumpToTeamWithHero = useCallback((heroId: string) => {
    setActiveHero(null);
    setPreselectedTeamHeroId(heroId);
    setActiveTab('comps');
  }, []);

  const unlockedAchievementAntiquesCount = useMemo(
    () =>
      ACHIEVEMENT_ANTIQUES.filter((a) =>
        progress.unlockedAntiques.includes(a.id)
      ).length,
    [progress.unlockedAntiques]
  );

  const unlockedSouvenirsCount = useMemo(
    () =>
      SOUVENIRS.filter((s) =>
        (progress.unlockedSouvenirs ?? []).includes(s.id)
      ).length,
    [progress.unlockedSouvenirs]
  );

  const totalHeroClearsCount = useMemo(
    () =>
      DIFFICULTIES.reduce(
        (sum, diff) => sum + (progress.heroClears[diff.id]?.length ?? 0),
        0
      ),
    [progress.heroClears]
  );

  const activeHeroClearedDifficulties = useMemo(() => {
    if (!activeHero) return [];
    return DIFFICULTIES.filter((d) =>
      (progress.heroClears[d.id] ?? []).includes(activeHero.id)
    ).map((d) => d.id);
  }, [activeHero, progress.heroClears]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        activeTab={activeTab}
        onTabChange={(tab) => {
          setTrackerInitialSubTab(undefined);
          setActiveTab(tab);
        }}
        onOpenSearch={() => setSearchOpen(true)}
        unlockedAchievementAntiquesCount={unlockedAchievementAntiquesCount}
        unlockedSouvenirsCount={unlockedSouvenirsCount}
        totalHeroClearsCount={totalHeroClearsCount}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-12">
        {activeTab === 'heroes' && (
          <HeroTierList
            selectedDifficulty={selectedDifficulty}
            onSelectDifficulty={setSelectedDifficulty}
            clearedHeroIdsForDifficulty={
              progress.heroClears[selectedDifficulty] ?? []
            }
            onToggleClear={toggleHeroClear}
            onOpenHero={setActiveHero}
          />
        )}

        {activeTab === 'comps' && (
          <TeamCompsView
            onOpenHero={setActiveHero}
            onJumpToAntique={handleJumpToAntique}
            onJumpToSouvenir={handleJumpToSouvenir}
            preselectedHeroId={preselectedTeamHeroId}
            onConsumePreselectedHero={() => setPreselectedTeamHeroId(null)}
          />
        )}

        {activeTab === 'antiques' && (
          <AntiquesCombiner
            unlockedAntiqueIds={progress.unlockedAntiques}
            onToggleAntiqueUnlocked={toggleAntiqueUnlocked}
            onOpenHero={setActiveHero}
            focusedAntiqueId={focusedAntiqueId}
            onClearFocusedAntique={() => setFocusedAntiqueId(null)}
          />
        )}

        {activeTab === 'souvenirs' && (
          <SouvenirsAtlas
            unlockedSouvenirIds={progress.unlockedSouvenirs ?? []}
            onToggleSouvenirUnlocked={toggleSouvenirUnlocked}
            onOpenHero={setActiveHero}
            focusedSouvenirId={focusedSouvenirId}
            onClearFocusedSouvenir={() => setFocusedSouvenirId(null)}
          />
        )}

        {activeTab === 'tracker' && (
          <AchievementTracker
            key={trackerInitialSubTab || 'default'}
            progress={progress}
            onToggleHeroClear={toggleHeroClear}
            onSetInsanityLevel={setInsanityLevel}
            onToggleAntiqueUnlocked={toggleAntiqueUnlocked}
            onToggleSouvenirUnlocked={toggleSouvenirUnlocked}
            onToggleAchievementCompleted={toggleAchievementCompleted}
            onReplaceProgress={(next) => setProgress(next)}
            onResetProgress={() => setProgress(createEmptyProgress())}
            onOpenHero={setActiveHero}
            onJumpToSouvenir={handleJumpToSouvenir}
            initialSubTab={trackerInitialSubTab}
          />
        )}
      </main>

      {/* 底部版本徽章与数据来源说明 */}
      <footer className="border-t border-[#2A3241]/80 bg-[#090C11] pb-20 md:pb-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#7D879A]">
          <div className="flex flex-wrap items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#C8A86B] shrink-0" />
            <span>迷乱奇境图鉴 · Dota 2 暗黑狂欢非官方百科</span>
            <span className="px-2 py-0.5 rounded bg-[#131822] border border-[#C8A86B]/40 text-[#E5C98B] font-mono text-[11px]">
              {SITE_META.patchVersion}
            </span>
            <span className="text-[#6F7B91]">
              最近同步：{formatSyncDate(SITE_META.lastSyncedAt)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Database className="w-3.5 h-3.5 text-[#C8A86B] shrink-0" />
            <span>
              数据对齐 Valve 官方客户端与社区图鉴交叉核验 · 一键同步见{' '}
              <code className="text-[#C8A86B] font-mono">DATA_GUIDE.md</code>
            </span>
          </div>
        </div>
      </footer>

      {/* 全局英雄详情侧滑抽屉 */}
      <HeroDetailDrawer
        hero={activeHero}
        activeDifficulty={selectedDifficulty}
        clearedDifficulties={activeHeroClearedDifficulties}
        unlockedSouvenirIds={progress.unlockedSouvenirs ?? []}
        onClose={() => setActiveHero(null)}
        onToggleClear={toggleHeroClear}
        onJumpToAntique={handleJumpToAntique}
        onJumpToSouvenir={handleJumpToSouvenir}
        onJumpToTeamWithHero={handleJumpToTeamWithHero}
      />

      {/* 全局 "/" 快捷键命令搜索弹窗 */}
      <CommandSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectHero={(hero) => setActiveHero(hero)}
        onSelectAntique={handleJumpToAntique}
        onSelectSouvenir={handleJumpToSouvenir}
        onSelectComp={() => setActiveTab('comps')}
        onSelectAchievement={() => {
          setTrackerInitialSubTab('achievements');
          setActiveTab('tracker');
        }}
      />
    </div>
  );
}

export default App;
