#!/usr/bin/env node
/**
 * 迷乱奇境图鉴（Midway of Madness Codex）全站数据完整性与 Schema 校验脚本
 *
 * 校验范围：
 *   1. JSON 语法与 TypeScript 接口字段合规性（meta / difficulties / heroes / antiques / souvenirs / comps / achievements / teamStats）
 *   2. 跨模块引用完整性（古董配方组件、英雄推荐与池内古董/纪念品、纪念品 heroId/eligibleHeroIds、阵容英雄/古董/纪念品/难度）
 *   3. 文本洁净度（无未替换的 %var% 占位符、无残留 HTML 标签、可见名称与描述含简体中文）
 *   4. 本地图片资产存在性检查（public/assets/...）
 *   5. 输出各模块总数、同步变更计数与 "待补充 (未核实)" 统计
 *
 * 用法：
 *   npm run validate-data
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');
const PUBLIC_DIR = path.join(ROOT, 'public');

const UNVERIFIED_TOKEN = '待补充 (未核实)';
const VALID_TIERS = new Set(['S', 'A', 'B', 'C', 'D', 'TBD']);
const VALID_ATTRS = new Set(['Strength', 'Agility', 'Intelligence', 'Universal']);
const VALID_ROLES = new Set([
  'Tank',
  'Support',
  'Wave Clear',
  'Boss DPS',
  'Control',
  'Burst',
]);
const VALID_RARITIES = new Set(['Uncommon', 'Rare', 'Epic', 'Legendary']);
const VALID_STAGES = new Set(['Intermediate', 'Final', 'Additional']);
const VALID_OWNERSHIP = new Set(['exclusive', 'shared', 'universal']);
const HAS_ZH = /[\u4e00-\u9fff]/;
const RAW_HTML = /<\/?[a-z][^>]*>/i;
const RAW_PCT_VAR = /%[a-zA-Z][a-zA-Z0-9_]*%/;

const errors = [];
const warnings = [];

function err(moduleName, msg) {
  errors.push(`[${moduleName}] ${msg}`);
}

function warn(moduleName, msg) {
  warnings.push(`[${moduleName}] ${msg}`);
}

function loadJsonStrict(filename) {
  const fullPath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    err(filename, `文件不存在：${fullPath}`);
    return null;
  }
  try {
    const raw = fs.readFileSync(fullPath, 'utf8');
    return { data: JSON.parse(raw), raw };
  } catch (e) {
    err(filename, `JSON 语法错误：${e.message}`);
    return null;
  }
}

function countUnverified(obj) {
  let count = 0;
  function walk(node) {
    if (typeof node === 'string') {
      if (node.includes(UNVERIFIED_TOKEN)) count++;
    } else if (Array.isArray(node)) {
      for (const item of node) walk(item);
    } else if (node && typeof node === 'object') {
      for (const val of Object.values(node)) walk(val);
    }
  }
  walk(obj);
  return count;
}

function checkLocalAsset(moduleName, itemId, relPath) {
  if (!relPath || typeof relPath !== 'string') return;
  if (relPath.startsWith('http://') || relPath.startsWith('https://')) return;
  const normalized = relPath.replace(/^\.\//, '');
  const full = path.join(PUBLIC_DIR, normalized);
  if (!fs.existsSync(full)) {
    err(moduleName, `${itemId} 引用的本地图标不存在：${relPath}`);
  }
}

function main() {
  console.log('=== 迷乱奇境图鉴 · 全站数据完整性校验 ===\n');

  const metaRes = loadJsonStrict('meta.json');
  const diffsRes = loadJsonStrict('difficulties.json');
  const heroesRes = loadJsonStrict('heroes.json');
  const antiquesRes = loadJsonStrict('antiques.json');
  const souvenirsRes = loadJsonStrict('souvenirs.json');
  const compsRes = loadJsonStrict('comps.json');
  const achievementsRes = loadJsonStrict('achievements.json');
  const teamStatsRes = loadJsonStrict('teamStats.json');

  if (
    !metaRes ||
    !diffsRes ||
    !heroesRes ||
    !antiquesRes ||
    !souvenirsRes ||
    !compsRes ||
    !achievementsRes ||
    !teamStatsRes
  ) {
    console.error('❌ 核心数据文件缺失或 JSON 解析失败，校验终止。');
    for (const e of errors) console.error('  -', e);
    process.exit(1);
  }

  const meta = metaRes.data;
  const difficulties = diffsRes.data;
  const heroes = heroesRes.data;
  const antiquesDataset = antiquesRes.data;
  const souvenirs = souvenirsRes.data;
  const comps = compsRes.data;
  const achievements = achievementsRes.data;
  const teamStats = teamStatsRes.data;

  // -------------------------------------------------------------------------
  // 1. 校验 difficulties.json
  // -------------------------------------------------------------------------
  const diffIds = new Set();
  if (!Array.isArray(difficulties) || difficulties.length < 6) {
    err('difficulties.json', `应为不少于 6 档难度的数组，当前为 ${difficulties?.length}`);
  } else {
    for (const d of difficulties) {
      if (!d.id || !d.name || typeof d.level !== 'number') {
        err('difficulties.json', `缺少必需字段 id/name/level：${JSON.stringify(d).slice(0, 80)}`);
      }
      if (diffIds.has(d.id)) err('difficulties.json', `存在重复难度 ID：${d.id}`);
      diffIds.add(d.id);
      if (!HAS_ZH.test(d.name)) err('difficulties.json', `难度名称非中文：${d.id} (${d.name})`);
      if (typeof d.healthBonusPct !== 'number' || typeof d.damageBonusPct !== 'number') {
        err('difficulties.json', `难度 ${d.id} 数值倍率字段类型非法`);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 2. 收集 ID 集合供交叉引用校验
  // -------------------------------------------------------------------------
  const heroIds = new Set();
  if (!Array.isArray(heroes) || heroes.length === 0) {
    err('heroes.json', '应为非空数组');
  } else {
    for (const h of heroes) {
      if (!h.id) {
        err('heroes.json', '存在缺少 id 的英雄条目');
        continue;
      }
      if (heroIds.has(h.id)) err('heroes.json', `存在重复英雄 ID：${h.id}`);
      heroIds.add(h.id);
    }
  }

  const baseItemIds = new Set();
  const antiqueIds = new Set();
  if (!Array.isArray(antiquesDataset.baseItems) || !Array.isArray(antiquesDataset.antiques)) {
    err('antiques.json', '缺少 baseItems 或 antiques 数组');
  } else {
    for (const b of antiquesDataset.baseItems) {
      if (!b.id || !b.name) err('antiques.json', `基础配件缺少 id/name：${b?.id}`);
      if (baseItemIds.has(b.id)) err('antiques.json', `重复基础件 ID：${b.id}`);
      baseItemIds.add(b.id);
      checkLocalAsset('antiques.json', `baseItem:${b.id}`, b.image);
    }
    for (const a of antiquesDataset.antiques) {
      if (!a.id || !a.name) err('antiques.json', `古董缺少 id/name：${a?.id}`);
      if (antiqueIds.has(a.id)) err('antiques.json', `重复古董 ID：${a.id}`);
      antiqueIds.add(a.id);
      checkLocalAsset('antiques.json', `antique:${a.id}`, a.image);
    }
  }
  const allCraftComponentIds = new Set([...baseItemIds, ...antiqueIds]);

  const souvenirIds = new Set();
  if (!Array.isArray(souvenirs) || souvenirs.length === 0) {
    err('souvenirs.json', '应为非空数组');
  } else {
    for (const s of souvenirs) {
      if (!s.id || !s.name) err('souvenirs.json', `纪念品缺少 id/name：${s?.id}`);
      if (souvenirIds.has(s.id)) err('souvenirs.json', `重复纪念品 ID：${s.id}`);
      souvenirIds.add(s.id);
    }
  }

  // -------------------------------------------------------------------------
  // 3. 详细校验 antiques.json（配方组件 + 英雄池引用）
  // -------------------------------------------------------------------------
  for (const a of antiquesDataset.antiques || []) {
    if (!VALID_RARITIES.has(a.rarity)) {
      err('antiques.json', `${a.id} 稀有度非法：${a.rarity}`);
    }
    if (!VALID_STAGES.has(a.stage)) {
      err('antiques.json', `${a.id} 阶段非法：${a.stage}`);
    }
    if (!HAS_ZH.test(a.name)) {
      err('antiques.json', `${a.id} 名称缺少中文：${a.name}`);
    }
    if (!Array.isArray(a.components) || a.components.length === 0) {
      err('antiques.json', `${a.id} 缺少 components`);
    } else {
      for (const compId of a.components) {
        if (!allCraftComponentIds.has(compId)) {
          err('antiques.json', `${a.id} 主配方组件 ID 不存在：${compId}`);
        }
      }
    }
    for (const route of a.recipes || []) {
      if (!Array.isArray(route.ingredients) || route.ingredients.length === 0) {
        err('antiques.json', `${a.id} 存在空合成路线`);
        continue;
      }
      for (const ingId of route.ingredients) {
        if (!allCraftComponentIds.has(ingId)) {
          err('antiques.json', `${a.id} 替代路线组件 ID 不存在：${ingId}`);
        }
      }
    }
    for (const hId of a.eligibleHeroIds || []) {
      if (!heroIds.has(hId)) {
        err('antiques.json', `${a.id} eligibleHeroIds 含无效英雄 ID：${hId}`);
      }
    }
    for (const hId of a.recommendedFor || []) {
      if (!heroIds.has(hId)) {
        err('antiques.json', `${a.id} recommendedFor 含无效英雄 ID：${hId}`);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4. 详细校验 souvenirs.json（归属英雄 + 4 档纪念品强化 + 文本洁净）
  // -------------------------------------------------------------------------
  let totalSouvenirAugments = 0;
  for (const s of souvenirs || []) {
    if (s.heroId !== '通用' && !heroIds.has(s.heroId)) {
      err('souvenirs.json', `${s.id} heroId 非法：${s.heroId}`);
    }
    if (!VALID_OWNERSHIP.has(s.ownershipType)) {
      err('souvenirs.json', `${s.id} ownershipType 非法：${s.ownershipType}`);
    }
    if (!VALID_RARITIES.has(s.rarity)) {
      err('souvenirs.json', `${s.id} rarity 非法：${s.rarity}`);
    }
    if (!HAS_ZH.test(s.name)) {
      err('souvenirs.json', `${s.id} 名称缺少中文：${s.name}`);
    }
    if (!HAS_ZH.test(s.description || '')) {
      err('souvenirs.json', `${s.id} 描述缺少中文`);
    }
    if (RAW_HTML.test(s.description || '')) {
      err('souvenirs.json', `${s.id} 描述残留 HTML 标签`);
    }
    if (RAW_PCT_VAR.test(s.description || '')) {
      err('souvenirs.json', `${s.id} 描述残留未解析占位符`);
    }
    if (!s.unlockCondition || !HAS_ZH.test(s.unlockCondition)) {
      err('souvenirs.json', `${s.id} 缺少中文 unlockCondition`);
    }
    checkLocalAsset('souvenirs.json', `souvenir:${s.id}`, s.image);

    for (const hId of s.eligibleHeroIds || []) {
      if (!heroIds.has(hId)) {
        err('souvenirs.json', `${s.id} eligibleHeroIds 含无效英雄 ID：${hId}`);
      }
    }

    if (!Array.isArray(s.augments) || s.augments.length === 0) {
      warn('souvenirs.json', `${s.id} (${s.name}) 暂无关联纪念品强化`);
    } else {
      totalSouvenirAugments += s.augments.length;
      for (const aug of s.augments) {
        if (!aug.id || !aug.name) {
          err('souvenirs.json', `${s.id} 存在缺少 id/name 的强化条目`);
        }
        if (!Array.isArray(aug.rows) || aug.rows.length === 0) {
          err('souvenirs.json', `${s.id}/${aug.id} 强化缺少 rows 数值行`);
          continue;
        }
        for (const row of aug.rows) {
          if (!HAS_ZH.test(row.label || '')) {
            err('souvenirs.json', `${s.id}/${aug.id} 强化词条标签缺少中文：${row.label}`);
          }
          if (!Array.isArray(row.tiers) || row.tiers.length !== 4) {
            err('souvenirs.json', `${s.id}/${aug.id}/${row.key} tiers 应为 4 档数组`);
          }
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // 5. 详细校验 heroes.json（全难度评级 + 技能 + 古董与纪念品引用）
  // -------------------------------------------------------------------------
  let totalSkills = 0;
  for (const h of heroes || []) {
    if (!HAS_ZH.test(h.name || '')) {
      err('heroes.json', `${h.id} 英雄名称缺少中文`);
    }
    if (!VALID_ATTRS.has(h.primaryAttribute)) {
      err('heroes.json', `${h.id} primaryAttribute 非法：${h.primaryAttribute}`);
    }
    for (const role of h.roles || []) {
      if (!VALID_ROLES.has(role)) err('heroes.json', `${h.id} roles 非法：${role}`);
    }
    for (const dId of diffIds) {
      const rank = h.tiers?.[dId];
      if (!VALID_TIERS.has(rank)) {
        err('heroes.json', `${h.id} 缺少或非法难度评级：${dId}=${rank}`);
      }
    }
    checkLocalAsset('heroes.json', `hero:${h.id}`, h.image);

    for (const aId of h.recommendedAntiques || []) {
      if (!antiqueIds.has(aId)) {
        err('heroes.json', `${h.id} recommendedAntiques 含无效古董 ID：${aId}`);
      }
    }
    for (const aId of h.antiquePoolIds || []) {
      if (!antiqueIds.has(aId)) {
        err('heroes.json', `${h.id} antiquePoolIds 含无效古董 ID：${aId}`);
      }
    }
    for (const sId of h.exclusiveSouvenirIds || []) {
      if (!souvenirIds.has(sId)) {
        err('heroes.json', `${h.id} exclusiveSouvenirIds 含无效纪念品 ID：${sId}`);
      }
    }
    for (const sId of h.souvenirPoolIds || []) {
      if (!souvenirIds.has(sId)) {
        err('heroes.json', `${h.id} souvenirPoolIds 含无效纪念品 ID：${sId}`);
      }
    }
    for (const sId of h.recommendedSouvenirs || []) {
      if (!souvenirIds.has(sId)) {
        err('heroes.json', `${h.id} recommendedSouvenirs 含无效纪念品 ID：${sId}`);
      }
    }
    totalSkills += (h.skills || []).length;
  }

  // -------------------------------------------------------------------------
  // 6. 详细校验 comps.json（英雄、难度、古董与纪念品引用）
  // -------------------------------------------------------------------------
  const compIds = new Set();
  for (const c of comps || []) {
    if (!c.id || !c.name) err('comps.json', '阵容缺少 id/name');
    if (compIds.has(c.id)) err('comps.json', `重复阵容 ID：${c.id}`);
    compIds.add(c.id);
    if (!VALID_TIERS.has(c.tier)) err('comps.json', `${c.id} tier 非法：${c.tier}`);
    for (const dId of c.difficulties || []) {
      if (!diffIds.has(dId)) err('comps.json', `${c.id} 含无效难度 ID：${dId}`);
    }
    if (!Array.isArray(c.heroes) || c.heroes.length !== 4) {
      err('comps.json', `${c.id} 英雄槽位数量应为 4，当前为 ${c.heroes?.length}`);
    }
    for (const slot of c.heroes || []) {
      if (!heroIds.has(slot.heroId)) {
        err('comps.json', `${c.id} 英雄槽位 ID 不存在：${slot.heroId}`);
      }
      for (const aId of slot.keyAntiques || []) {
        if (!antiqueIds.has(aId)) {
          err('comps.json', `${c.id}/${slot.heroId} keyAntiques ID 不存在：${aId}`);
        }
      }
    }
    for (const aId of c.keyAntiques || []) {
      if (!antiqueIds.has(aId)) {
        err('comps.json', `${c.id} 顶层 keyAntiques ID 不存在：${aId}`);
      }
    }
    for (const sId of c.keySouvenirs || []) {
      if (!souvenirIds.has(sId)) {
        err('comps.json', `${c.id} keySouvenirs ID 不存在：${sId}`);
      }
    }
    if (c.swapTip) {
      if (!heroIds.has(c.swapTip.fromHeroId)) {
        err('comps.json', `${c.id} swapTip.fromHeroId 无效：${c.swapTip.fromHeroId}`);
      }
      if (!heroIds.has(c.swapTip.toHeroId)) {
        err('comps.json', `${c.id} swapTip.toHeroId 无效：${c.swapTip.toHeroId}`);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 7. 校验 achievements.json / teamStats.json / meta.json 一致性
  // -------------------------------------------------------------------------
  for (const ach of achievements || []) {
    if (ach.minDifficultyId && !diffIds.has(ach.minDifficultyId)) {
      err('achievements.json', `${ach.id} minDifficultyId 无效：${ach.minDifficultyId}`);
    }
    for (const aId of ach.antiqueIds || []) {
      if (!antiqueIds.has(aId)) {
        err('achievements.json', `${ach.id} antiqueIds 无效：${aId}`);
      }
    }
  }

  for (const hId of teamStats.heroIndex || []) {
    if (!heroIds.has(hId)) {
      err('teamStats.json', `heroIndex 含无效英雄 ID：${hId}`);
    }
  }

  if (!meta.patchVersion || !meta.lastSyncedAt || !meta.counts) {
    err('meta.json', '缺少 patchVersion / lastSyncedAt / counts');
  } else {
    const checkCount = (key, actual) => {
      if (meta.counts[key] !== actual) {
        err('meta.json', `counts.${key}=${meta.counts[key]} 与实际值 ${actual} 不一致`);
      }
    };
    checkCount('difficulties', difficulties.length);
    checkCount('heroes', heroes.length);
    checkCount('skills', totalSkills);
    checkCount('antiques', antiquesDataset.antiques.length);
    checkCount('baseItems', antiquesDataset.baseItems.length);
    checkCount('souvenirs', souvenirs.length);
    checkCount('souvenirAugments', totalSouvenirAugments);
    checkCount('comps', comps.length);
    checkCount('achievements', achievements.length);
  }

  // -------------------------------------------------------------------------
  // 8. 输出审计汇总表
  // -------------------------------------------------------------------------
  const unverifiedCounts = {
    difficulties: countUnverified(difficulties),
    heroes: countUnverified(heroes),
    antiques: countUnverified(antiquesDataset),
    souvenirs: countUnverified(souvenirs),
    comps: countUnverified(comps),
    achievements: countUnverified(achievements),
  };

  console.log(`版本标识：${meta.patchVersion}（同步时间：${meta.lastSyncedAt}）`);
  console.log('----------------------------------------------------------------');
  console.log(
    `难度模块 (difficulties.json) : ${difficulties.length} 档 | 待补充: ${unverifiedCounts.difficulties}`
  );
  console.log(
    `英雄模块 (heroes.json)       : ${heroes.length} 位 (${totalSkills} 项技能) | 待补充: ${unverifiedCounts.heroes}`
  );
  console.log(
    `古董模块 (antiques.json)     : ${antiquesDataset.antiques.length} 件古董 + ${antiquesDataset.baseItems.length} 散件 | 待补充: ${unverifiedCounts.antiques}`
  );
  console.log(
    `纪念品模块 (souvenirs.json)  : ${souvenirs.length} 件纪念品 + ${totalSouvenirAugments} 条纪念品强化 | 待补充: ${unverifiedCounts.souvenirs}`
  );
  console.log(
    `阵容模块 (comps.json)        : ${comps.length} 套精选蓝图 + ${teamStats.rows?.length || 0} 组 OpenDota 实测 | 待补充: ${unverifiedCounts.comps}`
  );
  console.log(
    `成就模块 (achievements.json) : ${achievements.length} 项官方活动成就 | 待补充: ${unverifiedCounts.achievements}`
  );
  console.log('----------------------------------------------------------------');

  if (meta.auditSummary) {
    console.log(
      `最近同步变更：难度更新 ${meta.auditSummary.difficultiesUpdated ?? 0} | 英雄新增 ${meta.auditSummary.heroesAdded ?? 0} / 更新 ${meta.auditSummary.heroesUpdated ?? 0} | 古董更新 ${meta.auditSummary.antiquesUpdated ?? 0} | 纪念品同步 ${meta.auditSummary.souvenirsSynced ?? 0} (+${meta.auditSummary.souvenirAugmentsSynced ?? 0} 强化) | 阵容新增 ${meta.auditSummary.compsAdded ?? 0}`
    );
  }

  if (warnings.length > 0) {
    console.log(`\n⚠️ 警告（${warnings.length} 条）：`);
    for (const w of warnings.slice(0, 20)) console.log('  -', w);
  }

  if (errors.length > 0) {
    console.error(`\n❌ 校验失败，共发现 ${errors.length} 项错误：`);
    for (const e of errors.slice(0, 50)) console.error('  -', e);
    process.exit(1);
  }

  console.log('\n✅ 全站数据完整性、Schema 与跨模块引用校验全部通过（0 错误）！');
}

main();
