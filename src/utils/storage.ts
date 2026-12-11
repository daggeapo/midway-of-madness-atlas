// 个人通关、疯魔层数、古董收集、纪念品解锁（mom_unlocked_souvenirs）与官方成就本地持久化工具（100% 向后兼容 v1 存档）

import type { DifficultyId, UserProgress } from '../types/game';
import { DIFFICULTIES } from './gameData';

const STORAGE_KEY = 'mom_codex_progress_v1';
const SOUVENIRS_STORAGE_KEY = 'mom_unlocked_souvenirs';

/** 创建空白默认进度结构 */
export function createEmptyProgress(): UserProgress {
  const heroClears = DIFFICULTIES.reduce((acc, diff) => {
    acc[diff.id] = [];
    return acc;
  }, {} as Record<DifficultyId, string[]>);

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    heroClears,
    unlockedAntiques: [],
    unlockedSouvenirs: [],
    insanityLevels: {},
    completedAchievements: [],
  };
}

/** 读取独立的 mom_unlocked_souvenirs 键（保证独立键与主存档双向同步） */
function loadStandaloneSouvenirs(): string[] {
  try {
    const raw = window.localStorage.getItem(SOUVENIRS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string');
    }
    return [];
  } catch {
    return [];
  }
}

/** 从 localStorage 安全读取进度并自动合并 mom_unlocked_souvenirs 与新增扩展字段 */
export function loadProgress(): UserProgress {
  const fallback = createEmptyProgress();
  const standaloneSouvenirs = loadStandaloneSouvenirs();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...fallback,
        unlockedSouvenirs: Array.from(new Set(standaloneSouvenirs)),
      };
    }
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    const normalized = normalizeProgress(parsed);
    // 合并主存档与独立键中的纪念品记录，避免旧键或跨模块操作丢失
    const mergedSouvenirs = Array.from(
      new Set([...normalized.unlockedSouvenirs, ...standaloneSouvenirs])
    );
    return {
      ...normalized,
      unlockedSouvenirs: mergedSouvenirs,
    };
  } catch {
    return {
      ...fallback,
      unlockedSouvenirs: Array.from(new Set(standaloneSouvenirs)),
    };
  }
}

/** 归一化任意外部输入，确保各难度键、古董、纪念品、疯魔层数与成就数组合法 */
export function normalizeProgress(raw: Partial<UserProgress>): UserProgress {
  const base = createEmptyProgress();
  const nextHeroClears = { ...base.heroClears };

  if (raw.heroClears && typeof raw.heroClears === 'object') {
    for (const diff of DIFFICULTIES) {
      const list = raw.heroClears[diff.id];
      if (Array.isArray(list)) {
        nextHeroClears[diff.id] = Array.from(
          new Set(list.filter((id): id is string => typeof id === 'string'))
        );
      }
    }
  }

  const unlockedAntiques = Array.isArray(raw.unlockedAntiques)
    ? Array.from(
        new Set(raw.unlockedAntiques.filter((id): id is string => typeof id === 'string'))
      )
    : [];

  const unlockedSouvenirs = Array.isArray(raw.unlockedSouvenirs)
    ? Array.from(
        new Set(raw.unlockedSouvenirs.filter((id): id is string => typeof id === 'string'))
      )
    : [];

  const insanityLevels: Record<string, number> = {};
  if (raw.insanityLevels && typeof raw.insanityLevels === 'object') {
    for (const [heroId, floor] of Object.entries(raw.insanityLevels)) {
      if (
        typeof heroId === 'string' &&
        typeof floor === 'number' &&
        Number.isInteger(floor) &&
        floor > 0 &&
        floor <= 999999
      ) {
        insanityLevels[heroId] = floor;
        if (!nextHeroClears.insanity.includes(heroId)) {
          nextHeroClears.insanity.push(heroId);
        }
      }
    }
  }

  const completedAchievements = Array.isArray(raw.completedAchievements)
    ? Array.from(
        new Set(
          raw.completedAchievements.filter((id): id is string => typeof id === 'string')
        )
      )
    : [];

  return {
    version: 1,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    heroClears: nextHeroClears,
    unlockedAntiques,
    unlockedSouvenirs,
    insanityLevels,
    completedAchievements,
  };
}

/** 将进度自动保存至 localStorage（同步写入主存档与 mom_unlocked_souvenirs） */
export function saveProgress(progress: UserProgress): void {
  try {
    const payload: UserProgress = {
      ...progress,
      unlockedSouvenirs: Array.from(new Set(progress.unlockedSouvenirs ?? [])),
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    window.localStorage.setItem(
      SOUVENIRS_STORAGE_KEY,
      JSON.stringify(payload.unlockedSouvenirs)
    );
  } catch {
    // 忽略隐私模式下 localStorage 配额异常
  }
}

/** 导出当前进度为本地统一 JSON 备份文件（覆盖英雄通关、难度、疯魔层数、古董、纪念品与成就） */
export function exportProgressJson(progress: UserProgress): void {
  const payload: UserProgress = {
    ...progress,
    unlockedSouvenirs: Array.from(new Set(progress.unlockedSouvenirs ?? [])),
    updatedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `midway-of-madness-progress-${dateStamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/** 解析并校验用户导入的 JSON 进度文本（100% 兼容旧版未含 unlockedSouvenirs 的存档） */
export function parseImportedProgress(
  jsonText: string
): { ok: true; data: UserProgress } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText) as Partial<UserProgress>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: '无效的 JSON 格式：根节点应为对象。' };
    }
    if (
      !parsed.heroClears &&
      !parsed.unlockedAntiques &&
      !parsed.unlockedSouvenirs &&
      !parsed.completedAchievements
    ) {
      return {
        ok: false,
        error:
          '缺少必需字段（"heroClears"、"unlockedAntiques"、"unlockedSouvenirs" 或 "completedAchievements"）。',
      };
    }
    return { ok: true, data: normalizeProgress(parsed) };
  } catch {
    return { ok: false, error: 'JSON 文件解析失败，请检查文件格式是否正确。' };
  }
}

/** 通用剪贴板复制工具（用于快捷复制阵容、古董或纪念品简报） */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 回退到临时 textarea 复制
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}
