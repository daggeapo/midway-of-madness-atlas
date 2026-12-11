// 顶部主导航栏（五大简体中文模块 + 版本徽章 + 全局 "/" 搜索触发 + 移动端 5 格固定底部导航）

import {
  Crown,
  Gem,
  Search,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import type { ActiveTab } from '../types/game';
import {
  ACHIEVEMENT_TARGET_COUNT,
  formatSyncDate,
  SITE_META,
  SOUVENIRS,
} from '../utils/gameData';

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onOpenSearch: () => void;
  unlockedAchievementAntiquesCount: number;
  unlockedSouvenirsCount: number;
  totalHeroClearsCount: number;
}

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: typeof Swords;
}[] = [
  { id: 'heroes', label: '英雄与技能', shortLabel: '英雄', icon: Swords },
  { id: 'comps', label: '阵容胜率', shortLabel: '阵容', icon: Users },
  { id: 'antiques', label: '古董合成', shortLabel: '古董', icon: Sparkles },
  { id: 'souvenirs', label: '纪念品图鉴', shortLabel: '纪念品', icon: Gem },
  { id: 'tracker', label: '通关追踪', shortLabel: '追踪', icon: Trophy },
];

export function Navbar({
  activeTab,
  onTabChange,
  onOpenSearch,
  unlockedAchievementAntiquesCount,
  unlockedSouvenirsCount,
  totalHeroClearsCount,
}: NavbarProps) {
  const syncDateLabel = formatSyncDate(SITE_META.lastSyncedAt);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#2A3241] bg-[#0B0E14]/92 backdrop-blur-md">
        <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#C8A86B]/70 to-transparent" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="h-16 flex items-center justify-between gap-2.5">
            {/* 品牌标题与版本同步徽章 */}
            <button
              type="button"
              onClick={() => onTabChange('heroes')}
              className="flex items-center gap-2.5 text-left group cursor-pointer shrink-0"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-gradient-to-br from-[#A83232] via-[#5E1B24] to-[#1A141D] border border-[#C8A86B]/65 flex items-center justify-center shadow-[0_0_20px_rgba(168,50,50,0.35)] group-hover:shadow-[0_0_24px_rgba(200,168,107,0.45)] transition-shadow">
                <Crown className="w-5 h-5 text-[#F4E6C3]" />
              </div>
              <div>
                <div className="font-display text-sm sm:text-base lg:text-lg font-bold tracking-wider text-[#F4E6C3] leading-tight">
                  迷乱奇境图鉴
                </div>
                <div
                  title={`上次数据同步：${new Date(SITE_META.lastSyncedAt).toLocaleString('zh-CN')}`}
                  className="text-[10px] sm:text-[11px] text-[#9BA4B5] tracking-wide flex items-center gap-1.5"
                >
                  <span className="px-1.5 py-0.2 rounded bg-[#C8A86B]/14 border border-[#C8A86B]/35 text-[#E5C98B] font-mono font-medium">
                    {SITE_META.patchVersion}
                  </span>
                  <span className="hidden xl:inline text-[#7D879A]">
                    同步 {syncDateLabel}
                  </span>
                </div>
              </div>
            </button>

            {/* 桌面端主导航 */}
            <nav
              aria-label="主导航"
              className="hidden md:flex items-center gap-1"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={`relative flex items-center gap-1.5 px-2.5 lg:px-3 py-2 rounded-lg text-xs lg:text-sm font-medium transition-all cursor-pointer shrink-0 ${
                      isActive
                        ? 'bg-[#C8A86B]/16 text-[#F4E6C3] border border-[#C8A86B]/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                        : 'text-[#A4AEBF] border border-transparent hover:text-[#EFE6D2] hover:bg-[#171D29]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#C8A86B]' : 'text-[#818C9E]'
                      }`}
                    />
                    <span>{item.label}</span>
                    {item.id === 'souvenirs' && (
                      <span className="hidden xl:inline ml-0.5 px-1.5 py-0.2 rounded-full bg-[#0B0E14] border border-[#2A3241] text-[10px] font-mono text-[#D4A8FA]">
                        {unlockedSouvenirsCount}/{SOUVENIRS.length}
                      </span>
                    )}
                    {item.id === 'tracker' && (
                      <span className="hidden xl:inline ml-0.5 px-1.5 py-0.2 rounded-full bg-[#0B0E14] border border-[#2A3241] text-[10px] font-mono text-[#C8A86B]">
                        {Math.min(
                          unlockedAchievementAntiquesCount,
                          ACHIEVEMENT_TARGET_COUNT
                        )}
                        /{ACHIEVEMENT_TARGET_COUNT}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* 右侧全局快捷搜索按钮与通关简报 */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenSearch}
                title="全局搜索（快捷键 /）"
                className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#131822] border border-[#2A3241] hover:border-[#C8A86B]/60 text-xs text-[#9BA4B5] hover:text-[#F4E6C3] transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-[#C8A86B]" />
                <span className="hidden lg:inline">全站搜索…</span>
                <kbd className="hidden sm:inline px-1.5 py-0.2 rounded bg-[#0B0E14] border border-[#2A3241] font-mono text-[10px] text-[#C8A86B]">
                  /
                </kbd>
              </button>

              <div className="hidden 2xl:flex items-center gap-2 text-xs text-[#9BA4B5] border-l border-[#2A3241] pl-2.5">
                <div>
                  通关{' '}
                  <span className="font-semibold text-[#C8A86B]">
                    {totalHeroClearsCount}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* 移动端固定底部导航栏（5 大模块） */}
      <nav
        aria-label="移动端导航"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#2A3241] bg-[#0B0E14]/96 backdrop-blur-md px-1.5 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#C8A86B]/16 text-[#F4E6C3]'
                    : 'text-[#8C96A8] hover:text-[#E6E1D6]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    isActive ? 'text-[#C8A86B]' : 'text-[#8C96A8]'
                  }`}
                />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
