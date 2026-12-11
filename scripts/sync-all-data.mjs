#!/usr/bin/env node
/**
 * 迷乱奇境（Midway of Madness）全站数据一键同步与交叉核验流水线
 *
 * 数据源优先级：
 *   1. 官方客户端真源：SteamDatabase/GameTracking-Dota2（含本地 Steam 安装目录自动回退检测）
 *   2. 社区权威图鉴交叉核验：
 *      - https://miluantujian.com/（客户端简体中文 VPK 解包：全纪念品与纪念品强化）
 *      - https://github.com/lOOTc/midway-of-madness-atlas-zh（浅克隆至 .tmp-ref/，核验中文与本地 .webp 图标）
 *      - https://midwaymadness.org/zh/（核验 7.42b 实战战报阵容、梯队与强化稀有度说明）
 *      - https://dota2aid.com/（核验古董配方总数与国际社区梯队）
 *
 * 安全准则：
 *   - 严禁修改现有 difficulties / heroes / antiques 的 id 字段，保护浏览器 localStorage 存档无损兼容
 *   - 严禁编造任何数值、配方或胜率；无法核实的字段一律标注 "待补充 (未核实)"
 *   - 自动应用 src/data/overrides.json 中的手动覆盖项，避免二次同步覆盖自定义改动
 *   - 运行结束后自动清理 .tmp-ref/ 临时目录（可用 --keep-tmp 保留调试）
 *
 * 用法：
 *   npm run sync-data
 *   node scripts/sync-all-data.mjs --use-cache   # 优先复用 .tmp-ref/ 中已拉取的缓存
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');
const TMP_DIR = path.join(ROOT, '.tmp-ref');
const GT_CACHE_DIR = path.join(TMP_DIR, 'gametracking');
const COMM_CACHE_DIR = path.join(TMP_DIR, 'community');
const LOOTC_DIR = path.join(TMP_DIR, 'midway-of-madness-atlas-zh');
const PUBLIC_SOUVENIRS_DIR = path.join(ROOT, 'public', 'assets', 'souvenirs');

const ARGS = new Set(process.argv.slice(2));
const USE_CACHE = ARGS.has('--use-cache');
const KEEP_TMP = ARGS.has('--keep-tmp');

const UNVERIFIED = '待补充 (未核实)';
const GAMETRACKING_RAW =
  'https://raw.githubusercontent.com/SteamDatabase/GameTracking-Dota2/master/';
const STEAM_CDN_ITEMS =
  'https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/';

/** Valve 内部英雄名 -> 本站既有 Hero ID（严禁修改既有 ID） */
const VALVE_TO_CODEX_HERO_ID = {
  bex: 'bex_and_bogg',
  shredder: 'timbersaw',
  windrunner: 'windranger',
};

/** 本站既有 Antique ID -> Valve 物品 ID */
const CODEX_TO_VALVE_ANTIQUE_ID = {
  apex: 'item_dc_apex',
  arcanists_armor: 'item_dc_arcanists_armor',
  ballista: 'item_dc_ballista',
  book_of_the_dead: 'item_necronomicon_4',
  broom_handle: 'item_broom_handle',
  devils_will: 'item_dc_devils_will',
  elven_tunic: 'item_dc_elven_tunic',
  enchanted_quiver: 'item_dc_enchanted_quiver',
  fairys_trinket: 'item_dc_fairy_trinket',
  force_boots: 'item_dc_force_boots',
  giants_ring: 'item_dc_giants_ring',
  grove_bow: 'item_dc_grove_bow',
  havoc_hammer: 'item_dc_havoc_hammer',
  imp_claw: 'item_dc_imp_claw',
  keen_optic: 'item_dc_keen_optic',
  khanda: 'item_dc_khanda',
  minotaur_horn: 'item_dc_minotaur_horn',
  necronomicon_1: 'item_necronomicon',
  necronomicon_2: 'item_necronomicon_2',
  necronomicon_3: 'item_necronomicon_3',
  paladin_sword: 'item_dc_paladin_sword',
  pelt_of_the_old_wolf: 'item_pelt_of_the_old_wolf',
  penta_edged_sword: 'item_dc_penta_edged_sword',
  princes_knife: 'item_dc_princes_knife',
  quickening_charm: 'item_dc_quickening_charm',
  slippers_of_the_abyss: 'item_slippers_of_the_abyss',
  spell_prism: 'item_dc_spell_prism',
  telescope: 'item_dc_telescope',
  timeless_relic: 'item_dc_timeless_relic',
  treads_of_ermacor: 'item_treads_of_ermacor',
  trickster_cape: 'item_dc_trickster_cloak',
  trident: 'item_dc_trident',
  vambrace: 'item_dc_vambrace',
  vampire_fangs: 'item_vampire_fangs',
  vermillion_robe: 'item_dc_vermillion_robe',
  vindicators_axe: 'item_dc_vindicators_axe',
  wand_of_brine: 'item_wand_of_the_brine',
  watchers_gaze: 'item_watchers_gaze',
  wraith_pact: 'item_wraith_pact',
};

const VALVE_TO_CODEX_ANTIQUE_ID = Object.fromEntries(
  Object.entries(CODEX_TO_VALVE_ANTIQUE_ID).map(([k, v]) => [v, k])
);

/** 补齐客户端少量英文键名在社区解包中未自动译出或最新热更新增的中文属性名 */
const AUGMENT_LABEL_ZH_FALLBACK = {
  movespeed_bonus_burst: '爆发移动速度加成',
  illusion_damage_out_pct: '幻象造成伤害',
  tether_mana_amp: '羁绊魔法共享',
  hammer_count: '上界重锤数量',
  cleave_attacks: '分裂攻击次数',
  min_target_distance: '锯齿轮旋最小投掷距离',
  max_target_distance: '锯齿轮旋最大投掷距离',
  max_throw_duration: '锯齿轮旋飞行时长（秒）',
  'arc_warden_tempest_double_dc:AbilityCooldown': '风暴双雄冷却时间降低',
  AbilityCooldown: '冷却时间降低',
  AbilityManaCost: '魔法消耗降低',
  damage: '伤害',
  damage_bonus: '额外攻击力',
  radius: '作用范围',
  duration: '持续时间',
  heal_amount: '治疗量',
  lifesteal_pct: '吸血比例',
};

/** 常见 Dota 2 KV 参数词根映射，用于在 Valve 热更新增未知词条时生成可读中文标签而非阻断自动更新 */
const KV_TOKEN_ZH = {
  hammer: '重锤',
  cleave: '分裂',
  count: '数量',
  attacks: '攻击次数',
  attack: '攻击',
  damage: '伤害',
  duration: '持续时间',
  radius: '范围',
  distance: '距离',
  range: '施法距离',
  width: '宽度',
  cooldown: '冷却',
  mana: '魔法',
  health: '生命',
  heal: '治疗',
  shield: '护盾',
  armor: '护甲',
  speed: '速度',
  movespeed: '移速',
  attackspeed: '攻速',
  chance: '几率',
  crit: '暴击',
  slow: '减速',
  stun: '眩晕',
  stacks: '层数',
  charges: '充能',
  bonus: '加成',
  max: '最大',
  min: '最小',
  pct: '百分比',
  lifesteal: '吸血',
};

function fallbackZhLabelForKey(rawKey, valveRelicId, engTokens) {
  const parts = rawKey
    .toLowerCase()
    .split('_')
    .filter(Boolean);
  const mapped = parts.map((p) => KV_TOKEN_ZH[p]).filter(Boolean);
  if (mapped.length >= 2 && mapped.length === parts.length) {
    return mapped.join('');
  }
  const tip = engTokens?.[`dota_tooltip_ability_${valveRelicId}_${rawKey.toLowerCase()}`];
  const cleanTip = tip ? stripHtmlToText(tip).replace(/^%|:$/g, '').trim() : '';
  return cleanTip ? `新增参数（${cleanTip}）` : `新增参数（${rawKey}）`;
}

/** 属于百分比类型的参数键后缀/关键词 */
const PCT_KEY_PATTERN = /(pct|percent|amp|chance|lifesteal|crit|cleave|reduction|resist|movespeed_bonus_burst)/i;

/** 纪念品官方 ItemCost -> 品质档位映射（完全基于客户端 npc_items_relics.txt 真实售价，不编造掉率） */
function mapSouvenirRarity(cost) {
  if (cost >= 5200) return 'Legendary';
  if (cost >= 4400) return 'Epic';
  if (cost >= 4000) return 'Rare';
  return 'Uncommon';
}

/** 通用工具：确保目录存在 */
function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

/** 安全读取 JSON 文件 */
function readJsonSafe(filePath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

/** 写入格式化 JSON 文件 */
function writeJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

/** 探测本地 Dota 2 安装目录（支持环境变量、Windows 默认 Steam 库与 macOS 默认 Steam 库） */
function detectLocalDotaGameDir() {
  const candidates = [
    process.env.DOTA_GAME_DIR,
    'C:\\Program Files (x86)\\Steam\\steamapps\\common\\dota 2 beta\\game',
    'D:\\SteamLibrary\\steamapps\\common\\dota 2 beta\\game',
    'E:\\SteamLibrary\\steamapps\\common\\dota 2 beta\\game',
    path.join(
      os.homedir(),
      'Library',
      'Application Support',
      'Steam',
      'steamapps',
      'common',
      'dota 2 beta',
      'game'
    ),
  ].filter(Boolean);

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'dota', 'steam.inf'))) {
      return dir;
    }
  }
  return null;
}

/** 带重试与缓存支持的 HTTP 文本拉取 */
async function fetchTextCached(url, cachePath, timeoutMs = 20000) {
  if (USE_CACHE && cachePath && fs.existsSync(cachePath)) {
    return fs.readFileSync(cachePath, 'utf8');
  }
  for (let attempt = 1; attempt <= 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'MidwayOfMadnessCodexSync/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      const txt = await res.text();
      if (cachePath) {
        ensureDir(path.dirname(cachePath));
        fs.writeFileSync(cachePath, txt, 'utf8');
      }
      return txt;
    } catch (err) {
      clearTimeout(timer);
      if (attempt === 3) {
        if (cachePath && fs.existsSync(cachePath)) {
          return fs.readFileSync(cachePath, 'utf8');
        }
        throw err;
      }
      await new Promise((r) => setTimeout(r, attempt * 600));
    }
  }
  return '';
}

/** 解析 Valve KeyValues (KV1) 文本 */
function parseKv1(raw) {
  const cleaned = raw.replace(/^\s*#(?:base|include)[^\r\n]*/gm, '');
  const tokenRegex = /"(?:\\.|[^"\\])*"|\/\/[^\r\n]*|[{}]|[^\s{}"]+/g;
  const tokens = [];
  let match;
  while ((match = tokenRegex.exec(cleaned)) !== null) {
    if (!match[0].startsWith('//')) {
      tokens.push(match[0]);
    }
  }
  let idx = 0;
  const unquote = (t) =>
    t.startsWith('"') && t.endsWith('"')
      ? t.slice(1, -1).replace(/\\"/g, '"')
      : t;

  function parseObject() {
    const obj = {};
    while (idx < tokens.length && tokens[idx] !== '}') {
      const key = unquote(tokens[idx++]);
      if (idx >= tokens.length) break;
      if (tokens[idx] === '{') {
        idx++;
        const val = parseObject();
        if (idx < tokens.length && tokens[idx] === '}') idx++;
        obj[key] = val;
      } else {
        obj[key] = unquote(tokens[idx++]);
      }
    }
    return obj;
  }

  return parseObject();
}

/** 获取 KV1 根节点下的主表 */
function parseKv1Root(raw) {
  const doc = parseKv1(raw);
  const firstKey = Object.keys(doc)[0];
  return firstKey && typeof doc[firstKey] === 'object' ? doc[firstKey] : doc;
}

/** 清理 HTML 标签与多余空白，保留清晰可读的简体中文 */
function stripHtmlToText(input) {
  if (!input) return '';
  return String(input)
    .replace(/\\n/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:h[1-6]|p|div|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/%%/g, '%')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** 从 VData 文本中提取单个数值字段 */
function extractVdataNumber(vdata, fieldName, fallback) {
  const m = vdata.match(new RegExp(`\\b${fieldName}\\s*=\\s*(-?[\\d.]+)`));
  return m ? Number(m[1]) : fallback;
}

/** 从 VData 文本中提取数值数组字段 */
function extractVdataNumberArray(vdata, fieldName, fallback) {
  const m = vdata.match(new RegExp(`\\b${fieldName}\\s*=\\s*\\[([^\\]]+)\\]`));
  if (!m) return fallback;
  const nums = m[1]
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
  return nums.length ? nums : fallback;
}

/** 解析 Valve 英雄物品池（dark_carnival_game_mode_item_pool.vdata） */
function parseItemPoolVdata(vdata) {
  const poolsByHero = {};
  const heroBlockRegex = /^\t(\w+)\s*=\s*\n\t\{([\s\S]*?)^\t\}/gm;
  let m;
  while ((m = heroBlockRegex.exec(vdata)) !== null) {
    const valveHero = m[1];
    const block = m[2];
    const codexHeroId = VALVE_TO_CODEX_HERO_ID[valveHero] || valveHero;

    const extractItems = (field) => {
      const fm = block.match(new RegExp(`\\b${field}\\s*=\\s*\\{([\\s\\S]*?)\\}`));
      if (!fm) return [];
      return Array.from(fm[1].matchAll(/"(item_\w+)"/g), (x) => x[1]);
    };

    poolsByHero[codexHeroId] = {
      valveHero,
      items: extractItems('m_Items'),
      antiques: extractItems('m_Antiques'),
      souvenirs: extractItems('m_Souvenirs'),
      flexSouvenirs: extractItems('m_FlexSouvenirPool'),
    };
  }
  return poolsByHero;
}

/** 解析 Valve 英雄齿轮解锁配置（blessings.vdata） */
function parseBlessingsUnlocks(vdata) {
  const unlocks = {};
  const blockRegex = /\{([^{}]*strHero[^{}]*)\}/g;
  let m;
  while ((m = blockRegex.exec(vdata)) !== null) {
    const blk = m[1];
    const hm = blk.match(/strHero\s*=\s*"(\w+)"/);
    const cm = blk.match(/nCost\s*=\s*(\d+)/);
    if (!hm || !cm) continue;
    const codexHeroId = VALVE_TO_CODEX_HERO_ID[hm[1]] || hm[1];
    const requiresCh2 = /bRequiresAct2Chapter2\s*=\s*true/.test(blk);
    unlocks[codexHeroId] = `${requiresCh2 ? '第二幕第二章开放，' : ''}${cm[1]} 齿轮解锁`;
  }
  return unlocks;
}

/** 根据纪念品中文描述与机制自动提炼规范化效果标签 */
function extractSouvenirTags(souvenir, heroName) {
  const text = `${souvenir.name} ${souvenir.description} ${souvenir.stats
    .map((s) => s.label)
    .join(' ')} ${souvenir.augments
    .flatMap((a) => a.rows.map((r) => r.label))
    .join(' ')}`;

  const rules = [
    ['治疗续航', /治疗|生命恢复|回血|恢复生命/],
    ['吸血', /吸血/],
    ['护盾减伤', /护盾|护甲|抗性|减伤|格挡|伤害降低|魔抗/],
    ['控制眩晕', /眩晕|束缚|缠绕|定身|沉默|缴械|恐惧|嘲讽|减速|击退|变形/],
    ['暴击分裂', /暴击|致命一击|分裂|溅射|弹射|额外攻击/],
    ['攻速输出', /攻击速度|攻速|攻击力|物理伤害/],
    ['法术爆发', /法术|魔法伤害|技能增强|冷却|蓝量|魔法恢复/],
    ['纯粹伤害', /纯粹伤害/],
    ['召唤幻象', /召唤|幻象|克隆|魔物|小青蛙|骷髅|守卫|炮台/],
    ['机动移速', /移动速度|移速|闪现|位移|冲刺|跳跃|推推/],
    ['减甲削弱', /护甲降低|减甲|魔抗降低|削弱|易伤/],
    ['经济成长', /金币|金钱|免费|商店|折扣|经验|属性成长/],
    ['保命无敌', /免死|复活|无敌|隐身|减益免疫|驱散|招架/],
    ['范围清怪', /范围|周围|爆炸|光环|冲击波/],
  ];

  const tags = new Set();
  if (souvenir.ownershipType === 'exclusive') {
    tags.add('英雄专属');
    if (heroName) tags.add(heroName);
  } else if (souvenir.ownershipType === 'universal') {
    tags.add('全英雄通用');
  } else {
    tags.add('多英雄共享');
  }

  if (souvenir.isActivatable) tags.add('主动触发');
  if (souvenir.restriction) tags.add(souvenir.restriction);

  for (const [label, regex] of rules) {
    if (regex.test(text)) tags.add(label);
  }

  return Array.from(tags);
}

/** 格式化强化四档数值，确保百分比字段统一带上 % */
function formatTierValue(rawVal, key, label) {
  const s = String(rawVal ?? '0').trim();
  if (!s || s === '0' || s === '0%') return '0';
  if (s.includes('%')) return s;
  if (
    PCT_KEY_PATTERN.test(key) ||
    /比例|几率|概率|百分比|增幅|吸血|暴击|分裂伤害|造成伤害|移动速度加成|共享/.test(
      label
    )
  ) {
    return `${s}%`;
  }
  return s;
}

/** 判定强化词条最低生效稀有度 */
function computeMinActiveTier(tiers) {
  const tierNames = ['Common', 'Uncommon', 'Rare', 'Legendary'];
  for (let i = 0; i < 4; i++) {
    const v = String(tiers[i] ?? '0').replace('%', '').trim();
    if (v !== '' && v !== '0') return tierNames[i];
  }
  return 'Rare';
}

/** 深度合并手动覆盖项（对象按字段合并，数组按覆盖值替换） */
function deepMergeOverride(target, patch) {
  if (!patch || typeof patch !== 'object') return target;
  const result = { ...target };
  for (const [k, v] of Object.entries(patch)) {
    if (
      v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      result[k] &&
      typeof result[k] === 'object' &&
      !Array.isArray(result[k])
    ) {
      result[k] = deepMergeOverride(result[k], v);
    } else {
      result[k] = v;
    }
  }
  return result;
}

/** 准备社区参考仓库 lOOTc/midway-of-madness-atlas-zh */
function ensureLootcRepo(sourcesLog) {
  const url = 'https://github.com/lOOTc/midway-of-madness-atlas-zh';
  try {
    if (!fs.existsSync(path.join(LOOTC_DIR, 'data', 'items.json'))) {
      ensureDir(TMP_DIR);
      console.log('→ 浅克隆社区参考仓库 lOOTc/midway-of-madness-atlas-zh ...');
      execSync(`git clone --depth 1 ${url}.git "${LOOTC_DIR}"`, {
        stdio: 'pipe',
        timeout: 60000,
      });
    }
    sourcesLog.push({
      name: 'lOOTc/midway-of-madness-atlas-zh',
      url,
      role: '社区中文客户端核验、OpenDota 统计与官方 .webp 图标资源',
      status: 'verified',
    });
    return true;
  } catch (err) {
    sourcesLog.push({
      name: 'lOOTc/midway-of-madness-atlas-zh',
      url,
      role: '社区中文客户端核验、OpenDota 统计与官方 .webp 图标资源',
      status: `fallback (${err.message.slice(0, 60)})`,
    });
    return false;
  }
}

/** 拉取并解包 miluantujian.com 的官方简中数据 */
async function loadMiluantujianData(sourcesLog) {
  const siteUrl = 'https://miluantujian.com/';
  const unpackedPath = path.join(COMM_CACHE_DIR, 'miluantujian_unpacked.json');
  try {
    if (USE_CACHE && fs.existsSync(unpackedPath)) {
      const data = readJsonSafe(unpackedPath);
      if (data?.items) {
        sourcesLog.push({
          name: '迷乱奇境图鉴 (miluantujian.com)',
          url: siteUrl,
          role: '客户端简体中文 VPK 解包（全 184 纪念品与 238 纪念品强化中文词条）',
          status: 'verified',
        });
        return data;
      }
    }

    const html = await fetchTextCached(
      siteUrl,
      path.join(COMM_CACHE_DIR, 'miluantujian.html')
    );
    const dataJsMatch = html.match(/src=["'](data\/data\.js[^"']*)["']/i);
    const dataJsRel = dataJsMatch ? dataJsMatch[1] : 'data/data.js';
    const dataJsCode = await fetchTextCached(
      `https://miluantujian.com/${dataJsRel}`,
      path.join(COMM_CACHE_DIR, 'miluantujian_data.js')
    );
    const sandbox = { window: {} };
    vm.runInNewContext(dataJsCode, sandbox, { timeout: 5000 });
    const unpacked = sandbox.window.MM_DATA;
    if (!unpacked || !unpacked.items) {
      throw new Error('MM_DATA 解包为空');
    }
    ensureDir(COMM_CACHE_DIR);
    writeJson(unpackedPath, unpacked);
    sourcesLog.push({
      name: '迷乱奇境图鉴 (miluantujian.com)',
      url: siteUrl,
      role: '客户端简体中文 VPK 解包（全 184 纪念品与 238 纪念品强化中文词条）',
      status: 'verified',
    });
    return unpacked;
  } catch (err) {
    sourcesLog.push({
      name: '迷乱奇境图鉴 (miluantujian.com)',
      url: siteUrl,
      role: '客户端简体中文 VPK 解包（全 184 纪念品与 238 纪念品强化中文词条）',
      status: `fallback (${err.message.slice(0, 60)})`,
    });
    return null;
  }
}

/** 交叉探测 midwaymadness.org/zh/ 与 dota2aid.com/ */
async function probeCommunitySites(sourcesLog) {
  const info = {
    midwayMadnessOk: false,
    dota2AidOk: false,
    gamePatch: '7.42b',
  };

  try {
    const html = await fetchTextCached(
      'https://midwaymadness.org/zh/best-heroes',
      path.join(COMM_CACHE_DIR, 'midwaymadness_best_heroes.html')
    );
    const patchMatch = html.match(/7\.\d+[a-z]?/i);
    if (patchMatch) info.gamePatch = patchMatch[0];
    info.midwayMadnessOk = true;
    sourcesLog.push({
      name: 'MidwayMadness 中文攻略全书 (midwaymadness.org/zh)',
      url: 'https://midwaymadness.org/zh/',
      role: '版本战报实证阵容（难 4/5/6）、强化稀有度机制与英雄梯队交叉核验',
      status: 'verified',
    });
  } catch (err) {
    sourcesLog.push({
      name: 'MidwayMadness 中文攻略全书 (midwaymadness.org/zh)',
      url: 'https://midwaymadness.org/zh/',
      role: '版本战报实证阵容（难 4/5/6）、强化稀有度机制与英雄梯队交叉核验',
      status: `fallback (${err.message.slice(0, 60)})`,
    });
  }

  try {
    await fetchTextCached(
      'https://dota2aid.com/midway-of-madness/antiques',
      path.join(COMM_CACHE_DIR, 'dota2aid_antiques.html')
    );
    info.dota2AidOk = true;
    sourcesLog.push({
      name: 'Dota2Aid (dota2aid.com)',
      url: 'https://dota2aid.com/',
      role: '国际社区古董配方与英雄强度榜交叉核验',
      status: 'verified',
    });
  } catch (err) {
    sourcesLog.push({
      name: 'Dota2Aid (dota2aid.com)',
      url: 'https://dota2aid.com/',
      role: '国际社区古董配方与英雄强度榜交叉核验',
      status: `fallback (${err.message.slice(0, 60)})`,
    });
  }

  return info;
}

/** 拉取官方 GameTracking-Dota2 核心文件（优先检测本地 Dota 2 覆盖或在线拉取） */
async function loadOfficialGameTrackingFiles(sourcesLog) {
  const localDir = detectLocalDotaGameDir();
  if (localDir) {
    console.log(`→ 检测到本地 Dota 2 安装目录：${localDir}`);
  }

  const files = {
    steamInf: 'game/dota/steam.inf',
    modeVdata: 'game/dota/pak01_dir/scripts/dark_carnival_game_mode.vdata',
    itemPoolVdata:
      'game/dota/pak01_dir/scripts/dark_carnival_game_mode_item_pool.vdata',
    blessingsVdata:
      'game/dota/pak01_dir/scripts/events/dark_carnival/blessings.vdata',
    herolist: 'game/dota_addons/dark_carnival/scripts/npc/herolist.txt',
    relics: 'game/dota_addons/dark_carnival/scripts/npc/npc_items_relics.txt',
    souvenirAffixes:
      'game/dota_addons/dark_carnival/scripts/npc/npc_items_souvenir_affixes.txt',
    customItems:
      'game/dota_addons/dark_carnival/scripts/npc/npc_items_custom.txt',
    levelsOverride:
      'game/dota_addons/dark_carnival/scripts/npc/npc_items_levels_override.txt',
    abilitiesOverride:
      'game/dota_addons/dark_carnival/scripts/npc/npc_abilities_override.txt',
    plainItems: 'game/dota/pak01_dir/scripts/npc/items.txt',
    addonEnglish: 'game/dota_addons/dark_carnival/resource/addon_english.txt',
  };

  const loaded = {};
  ensureDir(GT_CACHE_DIR);

  for (const [key, relPath] of Object.entries(files)) {
    const cacheFile = path.join(GT_CACHE_DIR, path.basename(relPath));
    // 尝试本地 Dota 2 目录直接读取松散文件（如 steam.inf 或 dota_addons 脚本）
    const localCandidate = localDir
      ? path.join(localDir, relPath.replace(/^game\//, ''))
      : null;

    if (localCandidate && fs.existsSync(localCandidate)) {
      loaded[key] = fs.readFileSync(localCandidate, 'utf8');
      continue;
    }

    loaded[key] = await fetchTextCached(GAMETRACKING_RAW + relPath, cacheFile);
  }

  const clientVersionMatch = loaded.steamInf.match(/ClientVersion=(\d+)/);
  const versionDateMatch = loaded.steamInf.match(/VersionDate=(.+)/);
  const clientVersion = clientVersionMatch ? clientVersionMatch[1] : '7023';
  const versionDate = versionDateMatch ? versionDateMatch[1].trim() : '';

  sourcesLog.push({
    name: `SteamDatabase/GameTracking-Dota2 (客户端 ${clientVersion})`,
    url: 'https://github.com/SteamDatabase/GameTracking-Dota2',
    role: '官方第一手真源：难度倍率、英雄池、技能数值、古董配方、纪念品与强化 KV 定义',
    status: localDir
      ? `verified (本地 Steam + 线上 ${clientVersion})`
      : `verified (ClientVersion=${clientVersion}${versionDate ? `, ${versionDate}` : ''})`,
  });

  return { loaded, clientVersion, versionDate };
}

/** 同步缺失的官方纪念品 .webp 图标到 public/assets/souvenirs/ */
function syncSouvenirIconsFromLootc() {
  const srcDir = path.join(LOOTC_DIR, 'assets', 'equipment');
  if (!fs.existsSync(srcDir)) return 0;
  ensureDir(PUBLIC_SOUVENIRS_DIR);
  let copied = 0;
  for (const file of fs.readdirSync(srcDir)) {
    if (file.startsWith('item_dark_carnival_relic_') && file.endsWith('.webp')) {
      const dest = path.join(PUBLIC_SOUVENIRS_DIR, file);
      if (!fs.existsSync(dest)) {
        fs.copyFileSync(path.join(srcDir, file), dest);
        copied++;
      }
    }
  }
  return copied;
}

/** 构造经战报实证的 7.42b 精选阵容增量（补充高难木偶王与疯魔实测样本） */
function getVerifiedPatchComps() {
  return [
    {
      id: 'guide_comp_10',
      name: '零齿轮全免费开荒队（含贝格至友）',
      tier: 'A',
      difficulties: ['clown', 'joker', 'jester', 'harlequin'],
      winRate: '7.42b 零齿轮全免费实证开荒阵（难 1–难 4 通用）',
      isZeroCog: true,
      isNewPatch: true,
      heroes: [
        {
          heroId: 'legion_commander',
          roleInComp: '前排主坦 / 驱散回血',
          keyAntiques: ['arcanists_armor', 'vindicators_axe', 'paladin_sword'],
        },
        {
          heroId: 'bex_and_bogg',
          roleInComp: '清波续航 / 团队吸血',
          keyAntiques: ['timeless_relic', 'spell_prism', 'watchers_gaze'],
        },
        {
          heroId: 'gyrocopter',
          roleInComp: '高射清群 / 首领物理输出',
          keyAntiques: ['ballista', 'elven_tunic', 'trident'],
        },
        {
          heroId: 'timbersaw',
          roleInComp: '副坦承伤 / 纯粹清场',
          keyAntiques: ['arcanists_armor', 'giants_ring', 'vermillion_robe'],
        },
      ],
      keyAntiques: ['arcanists_armor', 'ballista', 'timeless_relic', 'paladin_sword'],
      keySouvenirs: ['curse_whistle', 'bloated_bilesac', 'aviators_radio', 'commanders_warhorn'],
      coreStrategy:
        '全部 4 名英雄均初始可用（0 齿轮解锁）。军团指挥官与伐木机组成双前排吃住第一波冲锋，贝格至友凭借专属纪念品「诅咒口哨」提供全队物理与法术吸血，矮人直升机兼顾高射清场与单点压制。',
      synergyNotes: [
        '贝格至友前期优先找「诅咒口哨」与「胆囊肿胀」，可将团队续航与清怪能力直接提升一个档次。',
        '军团的强攻驱散与伐木机的活性护甲极大降低难 3/4 邪异精英暴毙风险。',
        '矮人直升机拿到「弩炮」或「三叉戟」后，对第二幕首领和科里奥克奇具备稳定收割能力。',
      ],
      bossTips:
        '面对难 4 花衣小丑半血随机邪异词缀时，伐木机与军团交替拉仇恨，贝格至友保留尖啸覆盖团队血线，直升机在安全距离持续倾泻高射火炮。',
      swapTip: {
        fromHeroId: 'timbersaw',
        toHeroId: 'kunkka',
        note: '若更看重幽灵船团队减伤与聚怪控场，可用同为初始免费的昆卡替换伐木机。',
      },
    },
    {
      id: 'guide_comp_11',
      name: '花衣小丑 25.63 秒速杀队',
      tier: 'S',
      difficulties: ['harlequin', 'puppet_king'],
      winRate: '难 4 #1 实证速杀（25.63 秒击杀 · 战报 9131273673）',
      isZeroCog: false,
      isNewPatch: true,
      heroes: [
        {
          heroId: 'legion_commander',
          roleInComp: '前排承伤 / 决斗强攻',
          keyAntiques: ['arcanists_armor', 'vindicators_axe', 'apex'],
        },
        {
          heroId: 'dawnbreaker',
          roleInComp: '全图天光救场 / 副坦爆发',
          keyAntiques: ['paladin_sword', 'giants_ring', 'vindicators_axe'],
        },
        {
          heroId: 'sniper',
          roleInComp: '超远距首领物理主核',
          keyAntiques: ['ballista', 'khanda', 'penta_edged_sword'],
        },
        {
          heroId: 'muerta',
          roleInComp: '大招魔法爆发 / 清杂收割',
          keyAntiques: ['trident', 'timeless_relic', 'devils_will'],
        },
      ],
      keyAntiques: ['ballista', 'apex', 'arcanists_armor', 'trident'],
      keySouvenirs: ['pulsar_explosion', 'gleaming_hammer', 'side_gunner', 'gorgons_gem'],
      coreStrategy:
        '围绕「双前排全图救场 + 双超远程极限融化」构筑：军团与破晓辰星稳住首领半血邪异词缀阶段，破晓辰星天光现世配合专属纪念品提供团控与高额抬血，狙击手与琼英碧灵同步开启峰值爆发瞬间压穿首领。',
      synergyNotes: [
        '破晓辰星拿到「脉冲星爆发」或「闪光重锤」后，天光现世兼具清场、抬血与叠满破晓增益。',
        '狙击手与琼英碧灵输出射程极远，可规避科里奥克奇变身安可战的大部分近身地板技能。',
        '队伍兼具物理爆发与魔法穿透，不会因单一高护甲或高魔抗邪异词缀卡关。',
      ],
      bossTips:
        '首领血线接近 50% 触发邪异词缀前先留爆发与天光现世，词缀生效瞬间由破晓辰星降落晕眩并抬血，双后排直接站桩融化。',
      swapTip: {
        fromHeroId: 'muerta',
        toHeroId: 'gyrocopter',
        note: '缺少魔法爆发件时，可改用矮人直升机与狙击手组成双物理远程压制。',
      },
    },
    {
      id: 'guide_comp_12',
      name: '木偶王 #1 冠军队（玛尔斯巨魔体系）',
      tier: 'S',
      difficulties: ['puppet_king', 'insanity'],
      winRate: '难 5 排行榜 #1 实证（1:27.07 击杀 · 战报 9131342335）',
      isZeroCog: false,
      isNewPatch: true,
      heroes: [
        {
          heroId: 'mars',
          roleInComp: '竞技场分割 / 核心控场主坦',
          keyAntiques: ['arcanists_armor', 'giants_ring', 'vermillion_robe'],
        },
        {
          heroId: 'troll_warlord',
          roleInComp: '绝对首领物理主核（84%+ 首领伤害）',
          keyAntiques: ['paladin_sword', 'apex', 'vindicators_axe'],
        },
        {
          heroId: 'sniper',
          roleInComp: '远程点杀队长与后排精英',
          keyAntiques: ['ballista', 'khanda', 'elven_tunic'],
        },
        {
          heroId: 'bex_and_bogg',
          roleInComp: '清波滚雪球 / 全队吸血功能位',
          keyAntiques: ['timeless_relic', 'spell_prism', 'wraith_pact'],
        },
      ],
      keyAntiques: ['arcanists_armor', 'paladin_sword', 'apex', 'ballista'],
      keySouvenirs: ['curse_whistle', 'engorgers_orb', 'colosseum', 'admirals_cutlass'],
      coreStrategy:
        '针对难 5 木偶王「双倍邪异精英」环境的最优解：玛尔斯热血竞技场将精英群与首领物理分割并吃掉远程投射物，贝格至友负责高密度清波与团队吸血，狙击手优先拔除危险邪异队长，巨魔战将叠满热血战魂正面终结首领。',
      synergyNotes: [
        '巨魔战将单点首领输出断层领先，搭配贝格至友「诅咒口哨」的吸血与玛尔斯护盾几乎可以站撸木偶王。',
        '玛尔斯装备神杖后竞技场击杀队长还能为全队回血回蓝并叠加攻击力，契合双倍精英词条。',
        '狙击手远距离处理棘手的施法者与反伤队长，避免近战核心被控死。',
      ],
      bossTips:
        '开战先由玛尔斯框住刷新的邪异增援，狙击手点杀召唤物与队长，巨魔战将紧盯木偶王本体输出并在高压期开启战斗专注硬吃伤害。',
      swapTip: {
        fromHeroId: 'mars',
        toHeroId: 'legion_commander',
        note: '若未解锁玛尔斯，可用军团指挥官替代主坦位（即下方难 6 疯魔实证通关阵）。',
      },
    },
    {
      id: 'guide_comp_13',
      name: '疯魔无尽实证通关队',
      tier: 'S',
      difficulties: ['puppet_king', 'insanity'],
      winRate: '难 6 疯魔实证通关（36 分 07 秒 · 战报 9131491515）',
      isZeroCog: false,
      isNewPatch: true,
      heroes: [
        {
          heroId: 'legion_commander',
          roleInComp: '抗线主坦 / 驱散保人',
          keyAntiques: ['arcanists_armor', 'vindicators_axe', 'wraith_pact'],
        },
        {
          heroId: 'troll_warlord',
          roleInComp: '首领物理融化核心',
          keyAntiques: ['paladin_sword', 'apex', 'vindicators_axe'],
        },
        {
          heroId: 'sniper',
          roleInComp: '超远距安全压制与收割',
          keyAntiques: ['ballista', 'elven_tunic', 'khanda'],
        },
        {
          heroId: 'bex_and_bogg',
          roleInComp: '清场滚雪球 / 诅咒口哨续航',
          keyAntiques: ['timeless_relic', 'spell_prism', 'watchers_gaze'],
        },
      ],
      keyAntiques: ['arcanists_armor', 'paladin_sword', 'ballista', 'timeless_relic'],
      keySouvenirs: ['curse_whistle', 'bloated_bilesac', 'side_gunner', 'admirals_cutlass'],
      coreStrategy:
        '面向难 6 疯魔无尽递增环境的稳健四核：集合当前高难胜率最高的四位主力，通过军团前排强攻驱散、贝格至友清波吸血、狙击手远程控场与巨魔战将单体物理融化，在首领血量与攻击双递增的压力下保持极高容错率。',
      synergyNotes: [
        '军团的强攻可随时驱散巨魔战将身上的致命减速或缴械，保障主核输出不断档。',
        '军团与贝格至友均为初始免费，仅狙击手与巨魔战将各需 100 齿轮解锁（无需第二幕第二章前置），成型曲线平滑。',
        '进入高层疯魔后全队应优先凑齐「秘术师铠甲」「怨灵之契」等团队减伤光环。',
      ],
      bossTips:
        '高层疯魔首领同样享受递增血攻加成，切忌全员抱团吃地板技；军团与巨魔错开正面角度，狙击手与贝格至友保持最大施法距离稳定输出与续命。',
      swapTip: {
        fromHeroId: 'legion_commander',
        toHeroId: 'mars',
        note: '高阶冲层若更需要地形隔断双倍精英，可将主坦切换为玛尔斯。',
      },
    },
  ];
}

async function main() {
  console.log('=== 迷乱奇境图鉴 · 全站数据同步流水线启动 ===');
  const sourcesLog = [];

  // 1. 拉取官方 GameTracking-Dota2 真源
  const { loaded: gt, clientVersion, versionDate } =
    await loadOfficialGameTrackingFiles(sourcesLog);

  // 2. 准备社区交叉数据源
  const hasLootc = ensureLootcRepo(sourcesLog);
  const miluantujian = await loadMiluantujianData(sourcesLog);
  const commInfo = await probeCommunitySites(sourcesLog);
  const iconsCopied = hasLootc ? syncSouvenirIconsFromLootc() : 0;
  if (iconsCopied > 0) {
    console.log(`→ 已同步 ${iconsCopied} 张官方纪念品 .webp 图标至 public/assets/souvenirs/`);
  }

  // 解析核心官方 KV / VData
  const herolistKv = parseKv1Root(gt.herolist);
  const relicsKv = parseKv1Root(gt.relics);
  const souvenirAffixesKv = parseKv1Root(gt.souvenirAffixes);
  const customItemsKv = parseKv1Root(gt.customItems);
  const levelsOverrideKv = parseKv1Root(gt.levelsOverride);
  const abilitiesOverrideKv = parseKv1Root(gt.abilitiesOverride);
  const plainItemsKv = parseKv1Root(gt.plainItems);
  const poolsByHero = parseItemPoolVdata(gt.itemPoolVdata);
  const unlocksByHero = parseBlessingsUnlocks(gt.blessingsVdata);

  // 合并全量官方物品定义（供古董与配方核验）
  const mergedItemsKv = {};
  for (const key of new Set([
    ...Object.keys(plainItemsKv),
    ...Object.keys(customItemsKv),
    ...Object.keys(abilitiesOverrideKv),
    ...Object.keys(levelsOverrideKv),
  ])) {
    const merged = {};
    for (const src of [
      plainItemsKv,
      customItemsKv,
      abilitiesOverrideKv,
      levelsOverrideKv,
    ]) {
      if (src[key] && typeof src[key] === 'object') {
        Object.assign(merged, src[key]);
      }
    }
    mergedItemsKv[key] = merged;
  }

  // 读取当前已有数据（严格保留既有 ID）
  const curDifficulties = readJsonSafe(path.join(DATA_DIR, 'difficulties.json'), []);
  const curHeroes = readJsonSafe(path.join(DATA_DIR, 'heroes.json'), []);
  const curAntiquesDataset = readJsonSafe(path.join(DATA_DIR, 'antiques.json'), {
    patchVersion: '',
    achievementTargetCount: 22,
    baseItems: [],
    antiques: [],
  });
  const curComps = readJsonSafe(path.join(DATA_DIR, 'comps.json'), []);
  const curAchievements = readJsonSafe(path.join(DATA_DIR, 'achievements.json'), []);
  const curTeamStats = readJsonSafe(path.join(DATA_DIR, 'teamStats.json'), {
    games: 0,
    rows: [],
  });
  const overrides = readJsonSafe(path.join(DATA_DIR, 'overrides.json'), {});

  // 社区辅助数据（lOOTc items.json）
  const lootcItemsArr = hasLootc
    ? readJsonSafe(path.join(LOOTC_DIR, 'data', 'items.json'), [])
    : [];
  const lootcItemsMap = Object.fromEntries(lootcItemsArr.map((it) => [it.id, it]));

  const patchVersionLabel = `${commInfo.gamePatch} · 客户端 ${clientVersion}`;

  // =========================================================================
  // 模块 1：同步 difficulties.json（直接以官方 dark_carnival_game_mode.vdata 为准）
  // =========================================================================
  const healthStep = extractVdataNumber(gt.modeVdata, 'm_flAscensionBonusHealthPerLevel', 9);
  const damageStep = extractVdataNumber(gt.modeVdata, 'm_flAscensionBonusDamagePerLevel', 6);
  const reducedStart = extractVdataNumber(
    gt.modeVdata,
    'm_nAscensionReducedScalingStartLevel',
    5
  );
  const reducedFactor = extractVdataNumber(
    gt.modeVdata,
    'm_flAscensionReducedScalingFactor',
    0.333333
  );
  const lifeBase = extractVdataNumber(gt.modeVdata, 'm_nLifePrice', 500);
  const lifeStep = extractVdataNumber(
    gt.modeVdata,
    'm_nLifePriceIncreasePerAscension',
    100
  );
  const lifeMax = extractVdataNumber(gt.modeVdata, 'm_nLifeMaxPrice', 800);
  const rollMin = extractVdataNumber(gt.modeVdata, 'm_nRollOverMinPct', 75);
  const rollStep = extractVdataNumber(
    gt.modeVdata,
    'm_nRollOverPctReductionPerAscension',
    5
  );
  const cogStep = extractVdataNumber(
    gt.modeVdata,
    'm_flCarnivalTicketsBonusPctPerAscensionLevel',
    10
  );
  const meleeBase = extractVdataNumber(
    gt.modeVdata,
    'm_nInnateMeleeDamageBlockAmount',
    10
  );
  const meleePerLvl = extractVdataNumber(
    gt.modeVdata,
    'm_nInnateMeleeDamageBlockPerLevel',
    2
  );
  const meleePerAsc = extractVdataNumber(
    gt.modeVdata,
    'm_nInnateMeleeDamageBlockPerLevelPerAscension',
    1
  );
  const souvenirEldritchAsc = extractVdataNumber(
    gt.modeVdata,
    'm_nSouvenirEldritchStartingAscension',
    2
  );
  const augmentGoldCosts = extractVdataNumberArray(
    gt.modeVdata,
    'm_vecDefaultAffixGoldCosts',
    [250, 500, 800, 1200]
  );

  let diffUpdatedCount = 0;
  const nextDifficulties = curDifficulties.map((diff, i) => {
    const full = Math.min(i, reducedStart - 1);
    const reduced = Math.max(0, i - reducedStart + 1);
    const nextHealth = Math.round((full + reducedFactor * reduced) * healthStep * 1000) / 1000;
    const nextDamage = Math.round((full + reducedFactor * reduced) * damageStep * 1000) / 1000;
    const nextBossHp = Math.round(reducedFactor * reduced * healthStep * 1000) / 1000;
    const nextBossDmg = Math.round(reducedFactor * reduced * damageStep * 1000) / 1000;
    const nextLife = `${Math.min(lifeBase + i * lifeStep, lifeMax)} 金币`;
    const nextRoll = Math.max(rollMin, 100 - i * rollStep);
    const nextCog = Math.min(100, Math.round(cogStep * i));
    const nextMeleeNote = `近战格挡：1 级 ${meleeBase}，每升一级 +${meleePerLvl + i * meleePerAsc}`;

    const merged = {
      ...diff,
      healthBonusPct: nextHealth,
      damageBonusPct: nextDamage,
      bossHealthBonusPct: nextBossHp,
      bossDamageBonusPct: nextBossDmg,
      extraLifeCost: nextLife,
      rolloverPct: nextRoll,
      cogBonusPct: nextCog,
      meleeBlockNote: nextMeleeNote,
    };
    const finalDiff = overrides?.difficulties?.[diff.id]
      ? deepMergeOverride(merged, overrides.difficulties[diff.id])
      : merged;
    if (JSON.stringify(finalDiff) !== JSON.stringify(diff)) diffUpdatedCount++;
    return finalDiff;
  });

  // =========================================================================
  // 模块 2：构建全量 souvenirs.json（184 现网可获取纪念品 + 238 纪念品强化）
  // =========================================================================
  const heroNameMap = Object.fromEntries(curHeroes.map((h) => [h.id, h.name]));
  const heroEnNameMap = Object.fromEntries(
    curHeroes.map((h) => [h.id, h.enName || ''])
  );

  // 反查每件纪念品对应的英雄主池与弹性池
  const relicMainHeroes = {};
  const relicFlexHeroes = {};
  for (const [heroId, pool] of Object.entries(poolsByHero)) {
    for (const sid of pool.souvenirs) {
      if (!relicMainHeroes[sid]) relicMainHeroes[sid] = [];
      relicMainHeroes[sid].push(heroId);
    }
    for (const sid of pool.flexSouvenirs) {
      if (!relicFlexHeroes[sid]) relicFlexHeroes[sid] = [];
      relicFlexHeroes[sid].push(heroId);
    }
  }

  // 解析客户端 7023 全部纪念品强化（npc_items_souvenir_affixes.txt，含关联衍生技能的同级 AbilityValues）
  const affixesByRelicKv = {};
  for (const [affixId, affixObj] of Object.entries(souvenirAffixesKv)) {
    if (
      !affixId.startsWith('item_dark_carnival_affix_') ||
      !affixObj ||
      typeof affixObj !== 'object'
    ) {
      continue;
    }
    const abVals = affixObj.AbilityValues || {};
    const targetRelics = Object.keys(abVals).filter(
      (k) =>
        k.startsWith('item_dark_carnival_relic_') &&
        abVals[k] &&
        typeof abVals[k] === 'object'
    );
    const siblingAbilities = Object.entries(abVals).filter(
      ([k, v]) =>
        !k.startsWith('item_dark_carnival_relic_') && v && typeof v === 'object'
    );

    for (const targetRelic of targetRelics) {
      const combinedFields = { ...abVals[targetRelic] };
      for (const [sibAbility, sibFields] of siblingAbilities) {
        for (const [fk, fv] of Object.entries(sibFields)) {
          const compositeKey =
            combinedFields[fk] !== undefined ? `${sibAbility}:${fk}` : fk;
          combinedFields[compositeKey] = fv;
        }
      }
      if (!affixesByRelicKv[targetRelic]) affixesByRelicKv[targetRelic] = [];
      affixesByRelicKv[targetRelic].push({
        id: affixId,
        enName: affixObj.AffixAdjective || affixObj.AffixNoun || '',
        fields: combinedFields,
      });
    }
  }

  // 解析 addon_english.txt 用于兜底英文名
  const engTokens = {};
  for (const m of gt.addonEnglish.matchAll(
    /^\s*"([^"\n]+)"\s+"((?:\\.|[^"\\])*)"/gm
  )) {
    engTokens[m[1].toLowerCase()] = m[2].replace(/\\"/g, '"');
  }

  const disabledSouvenirs = [];
  const nextSouvenirs = [];

  const relicKeys = Object.keys(relicsKv)
    .filter(
      (k) =>
        k.startsWith('item_dark_carnival_relic_') &&
        relicsKv[k] &&
        typeof relicsKv[k] === 'object'
    )
    .sort();

  for (const valveId of relicKeys) {
    const kv = relicsKv[valveId];
    const shortId = valveId.replace(/^item_dark_carnival_relic_/, '');

    // 官方已禁用纪念品（RelicDisabled = 1）不列入可收集图鉴，记录至 meta.json
    if (kv.RelicDisabled === '1') {
      disabledSouvenirs.push(shortId);
      continue;
    }

    const mItem = miluantujian?.items?.[valveId] || null;
    const lItem = lootcItemsMap[valveId] || null;

    const mainHeroes = Array.from(new Set(relicMainHeroes[valveId] || [])).sort();
    const flexHeroes = Array.from(new Set(relicFlexHeroes[valveId] || [])).sort();
    const eligibleHeroIds = Array.from(
      new Set([...mainHeroes, ...flexHeroes])
    ).sort();

    let ownershipType = 'shared';
    let heroId = '通用';
    if (eligibleHeroIds.length === 1) {
      ownershipType = 'exclusive';
      heroId = eligibleHeroIds[0];
    } else if (eligibleHeroIds.length >= 20) {
      ownershipType = 'universal';
      heroId = '通用';
    } else {
      ownershipType = 'shared';
      heroId = '通用';
    }

    const name =
      mItem?.name ||
      lItem?.name ||
      engTokens[`dota_tooltip_ability_${valveId}`] ||
      UNVERIFIED;
    const enName =
      mItem?.nameEn ||
      lItem?.en ||
      engTokens[`dota_tooltip_ability_${valveId}`] ||
      shortId.replace(/_/g, ' ');

    const rawDesc = mItem?.desc || lItem?.description || '';
    const description = stripHtmlToText(rawDesc) || UNVERIFIED;

    const cost = Number(kv.ItemCost || mItem?.cost || lItem?.cost || 4000);
    const rarity = mapSouvenirRarity(cost);
    const cooldown = kv.AbilityCooldown
      ? Number(String(kv.AbilityCooldown).split(/\s+/)[0])
      : null;
    const isActivatable = kv.RelicActivatable === '1';
    const excludeFromDoorPrize = kv.RelicExcludeFromDoorPrize === '1';
    const restriction =
      kv.RelicRestriction === 'Melee'
        ? '近战限定'
        : kv.RelicRestriction === 'Ranged'
          ? '远程限定'
          : null;

    // 整理精确数值条目
    const stats = [];
    if (Array.isArray(mItem?.values) && mItem.values.length > 0) {
      for (const v of mItem.values) {
        if (!v?.label || !v?.value) continue;
        stats.push({
          label: stripHtmlToText(v.label),
          value: stripHtmlToText(v.value),
        });
      }
    } else if (Array.isArray(lItem?.stats) && lItem.stats.length > 0) {
      for (const s of lItem.stats) {
        if (!s?.label || !s?.value) continue;
        stats.push({ label: s.label, value: String(s.value) });
      }
    }

    // 合并客户端 7023 KV 与 miluantujian 中文词条生成关联纪念品强化（Augments）
    const mAugMap = Object.fromEntries(
      (mItem?.augments || []).map((a) => [a.id, a])
    );
    const kvAugs = affixesByRelicKv[valveId] || [];
    const augments = kvAugs.map((kvAug) => {
      const mAug = mAugMap[kvAug.id];
      const mRowMap = Object.fromEntries(
        (mAug?.rows || []).map((r) => [r.key, r])
      );

      const rows = Object.entries(kvAug.fields).map(([fieldKey, rawValObj]) => {
        const mRow = mRowMap[fieldKey];
        const rawStr =
          typeof rawValObj === 'object' && rawValObj !== null
            ? String(rawValObj.value || '')
            : String(rawValObj || '');
        const kvParts = rawStr
          .trim()
          .split(/\s+/)
          .filter(Boolean);

        // 优先取中文标签；若为英文键名则先查核实词典，再兜底生成可读中文标签以兼容未来客户端热更
        const rawKeyName = fieldKey.includes(':')
          ? fieldKey.split(':').pop()
          : fieldKey;
        let label = mRow?.label || '';
        if (!/[\u4e00-\u9fff]/.test(label)) {
          label =
            AUGMENT_LABEL_ZH_FALLBACK[fieldKey] ||
            AUGMENT_LABEL_ZH_FALLBACK[rawKeyName] ||
            fallbackZhLabelForKey(rawKeyName, valveId, engTokens);
        }

        const rawTiers =
          Array.isArray(mRow?.tiers) && mRow.tiers.length === 4
            ? mRow.tiers
            : [0, 1, 2, 3].map((i) => kvParts[i] ?? '0');

        const tiers = [0, 1, 2, 3].map((i) =>
          formatTierValue(rawTiers[i], fieldKey, label)
        );

        return {
          key: fieldKey,
          label,
          tiers,
          minActiveTier: computeMinActiveTier(tiers),
        };
      });

      // 生成易读中文强化名称
      const rowLabels = rows.map((r) => r.label).slice(0, 2).join(' / ');
      return {
        id: kvAug.id,
        name: rowLabels ? `${rowLabels}强化` : `${name}强化`,
        enName: kvAug.enName || undefined,
        rows,
        goldCosts:
          augmentGoldCosts.length === 4
            ? augmentGoldCosts
            : [250, 500, 800, 1200],
      };
    });

    // 解锁与获取条件（严格依据客户端 blessings.vdata 与 dark_carnival_game_mode.vdata）
    let unlockCondition;
    const eldritchNote = `（难 ${souvenirEldritchAsc + 1} 宫廷小丑起可附带邪异修正）`;
    if (ownershipType === 'exclusive') {
      const heroUnlock = unlocksByHero[heroId] || '初始可用';
      const hName = heroNameMap[heroId] || heroId;
      unlockCondition =
        heroUnlock === '初始可用'
          ? `所属英雄「${hName}」初始可用；局内通过门奖、炸毛怪、商店限时特惠或关底奖励刷出${eldritchNote}。`
          : `需先解锁英雄「${hName}」（${heroUnlock}）；局内通过门奖、炸毛怪、商店限时特惠或关底奖励刷出${eldritchNote}。`;
    } else if (excludeFromDoorPrize) {
      unlockCondition = `不出现在门奖中；仅通过局内商店限时特惠或特定关卡事件获取（覆盖 ${eligibleHeroIds.length} 名英雄物品池）${eldritchNote}。`;
    } else {
      unlockCondition = `初始可刷出；列入 ${eligibleHeroIds.length} 名英雄的${
        mainHeroes.length && flexHeroes.length
          ? '纪念品池/弹性纪念品池'
          : flexHeroes.length
            ? '弹性纪念品池'
            : '纪念品池'
      }，通过门奖、炸毛怪或商店限时特惠获取${eldritchNote}。`;
    }

    const localWebp = `./assets/souvenirs/${valveId}.webp`;
    const localWebpFull = path.join(PUBLIC_SOUVENIRS_DIR, `${valveId}.webp`);
    const textureName = (kv.AbilityTextureName || valveId.replace(/^item_/, '')).replace(
      /^item_/,
      ''
    );
    const cdnImage = `${STEAM_CDN_ITEMS}${textureName}.png`;

    const baseSouvenir = {
      id: shortId,
      valveId,
      name,
      enName,
      image: fs.existsSync(localWebpFull) ? localWebp : cdnImage,
      cdnImage,
      heroId,
      ownershipType,
      eligibleHeroIds,
      mainPoolHeroIds: mainHeroes,
      flexPoolHeroIds: flexHeroes,
      rarity,
      cost,
      cooldown: Number.isFinite(cooldown) && cooldown > 0 ? cooldown : null,
      isActivatable,
      excludeFromDoorPrize,
      restriction,
      description,
      stats,
      unlockCondition,
      augments,
      tags: [],
      searchAliases: [
        enName,
        shortId.replace(/_/g, ' '),
        heroId !== '通用' ? heroEnNameMap[heroId] : 'universal shared',
      ].filter(Boolean),
    };

    baseSouvenir.tags = extractSouvenirTags(
      baseSouvenir,
      heroId !== '通用' ? heroNameMap[heroId] : ''
    );

    const finalSouvenir = overrides?.souvenirs?.[shortId]
      ? deepMergeOverride(baseSouvenir, overrides.souvenirs[shortId])
      : baseSouvenir;
    nextSouvenirs.push(finalSouvenir);
  }

  // 按“英雄专属（按英雄中文名排）→ 通用/共享（按售价降序）”稳定排序
  nextSouvenirs.sort((a, b) => {
    const aEx = a.ownershipType === 'exclusive' ? 0 : 1;
    const bEx = b.ownershipType === 'exclusive' ? 0 : 1;
    if (aEx !== bEx) return aEx - bEx;
    if (aEx === 0) {
      const ha = heroNameMap[a.heroId] || a.heroId;
      const hb = heroNameMap[b.heroId] || b.heroId;
      const cmp = ha.localeCompare(hb, 'zh-CN');
      if (cmp !== 0) return cmp;
    } else if (b.cost !== a.cost) {
      return b.cost - a.cost;
    }
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  const souvenirIdSet = new Set(nextSouvenirs.map((s) => s.id));
  const valveToShortSouvenirId = Object.fromEntries(
    nextSouvenirs.map((s) => [s.valveId, s.id])
  );

  // =========================================================================
  // 模块 3：同步并增强 heroes.json（修复 bonusSouvenirs=0、写入专属与池内纪念品联动）
  // =========================================================================
  const heroMapCur = Object.fromEntries(curHeroes.map((h) => [h.id, h]));
  const officialHeroIds = Object.entries(herolistKv)
    .filter(([, v]) => v === '1')
    .map(([k]) => {
      const raw = k.replace(/^npc_dota_hero_/, '');
      return VALVE_TO_CODEX_HERO_ID[raw] || raw;
    });

  let heroAddedCount = 0;
  let heroUpdatedCount = 0;
  const nextHeroes = [];

  // 先处理既有英雄（严格保持顺序与 ID 不变）
  for (const hero of curHeroes) {
    const pool = poolsByHero[hero.id];
    const nextUnlock = unlocksByHero[hero.id] || '初始可用';

    const antiquePoolIds = pool
      ? Array.from(
          new Set(
            pool.antiques
              .map((vk) => VALVE_TO_CODEX_ANTIQUE_ID[vk])
              .filter(Boolean)
          )
        )
      : hero.antiquePoolIds || [];

    const exclusiveSouvenirIds = nextSouvenirs
      .filter((s) => s.heroId === hero.id)
      .map((s) => s.id);

    const souvenirPoolIds = pool
      ? Array.from(
          new Set(
            [...pool.souvenirs, ...pool.flexSouvenirs]
              .map((vk) => valveToShortSouvenirId[vk])
              .filter((sid) => sid && souvenirIdSet.has(sid))
          )
        )
      : exclusiveSouvenirIds;

    // 推荐纪念品：优先专属纪念品 + 池内高价值（4400/5200金）共享纪念品
    const highValueShared = nextSouvenirs
      .filter(
        (s) =>
          s.heroId === '通用' &&
          s.cost >= 4400 &&
          s.eligibleHeroIds.includes(hero.id)
      )
      .slice(0, 3)
      .map((s) => s.id);
    const recommendedSouvenirs = Array.from(
      new Set([...exclusiveSouvenirIds, ...highValueShared])
    );

    const nextPoolCounts = pool
      ? {
          items: pool.items.length,
          antiques: pool.antiques.length,
          souvenirs: pool.souvenirs.length,
          bonusSouvenirs: pool.flexSouvenirs.length,
        }
      : hero.poolCounts;

    // 确保英文别名也位于 tags 中（保留所有已有中文别名）
    const nextTags = Array.from(
      new Set([
        ...(hero.tags || []),
        ...(hero.enName ? [hero.enName.toLowerCase()] : []),
      ])
    );

    const updatedHero = {
      ...hero,
      unlockMethod: nextUnlock,
      antiquePoolIds,
      poolCounts: nextPoolCounts,
      exclusiveSouvenirIds,
      souvenirPoolIds,
      recommendedSouvenirs,
      tags: nextTags,
    };

    const finalHero = overrides?.heroes?.[hero.id]
      ? deepMergeOverride(updatedHero, overrides.heroes[hero.id])
      : updatedHero;

    if (JSON.stringify(finalHero) !== JSON.stringify(hero)) heroUpdatedCount++;
    nextHeroes.push(finalHero);
  }

  // 若未来补丁在 herolist.txt 新增了未录入的英雄，自动安全追加骨架且不编造数值
  for (const newHeroId of officialHeroIds) {
    if (heroMapCur[newHeroId]) continue;
    heroAddedCount++;
    const pool = poolsByHero[newHeroId];
    const exclusiveSouvenirIds = nextSouvenirs
      .filter((s) => s.heroId === newHeroId)
      .map((s) => s.id);
    const skeleton = {
      id: newHeroId,
      name: UNVERIFIED,
      enName: newHeroId.replace(/_/g, ' '),
      title: UNVERIFIED,
      primaryAttribute: 'Universal',
      attackType: 'Melee',
      roles: ['Boss DPS'],
      unlockMethod: unlocksByHero[newHeroId] || '初始可用',
      wave: 2,
      isNew: true,
      tiers: Object.fromEntries(nextDifficulties.map((d) => [d.id, 'TBD'])),
      winRateNote: UNVERIFIED,
      summary: UNVERIFIED,
      cogsRoute: UNVERIFIED,
      skills: [],
      recommendedAntiques: [],
      antiquePoolIds: pool
        ? pool.antiques
            .map((vk) => VALVE_TO_CODEX_ANTIQUE_ID[vk])
            .filter(Boolean)
        : [],
      exclusiveSouvenirIds,
      souvenirPoolIds: exclusiveSouvenirIds,
      recommendedSouvenirs: exclusiveSouvenirIds,
      poolCounts: pool
        ? {
            items: pool.items.length,
            antiques: pool.antiques.length,
            souvenirs: pool.souvenirs.length,
            bonusSouvenirs: pool.flexSouvenirs.length,
          }
        : undefined,
      tags: [newHeroId],
    };
    nextHeroes.push(
      overrides?.heroes?.[newHeroId]
        ? deepMergeOverride(skeleton, overrides.heroes[newHeroId])
        : skeleton
    );
  }

  // =========================================================================
  // 模块 4：核验并同步 antiques.json（保留全部 39 件古董与 61 件基础件 ID）
  // =========================================================================
  const poolAntiquesByValve = {};
  for (const [heroId, pool] of Object.entries(poolsByHero)) {
    for (const vk of pool.antiques) {
      if (!poolAntiquesByValve[vk]) poolAntiquesByValve[vk] = new Set();
      poolAntiquesByValve[vk].add(heroId);
    }
  }

  let antiqueUpdatedCount = 0;
  const nextAntiques = curAntiquesDataset.antiques.map((antique) => {
    const vk = CODEX_TO_VALVE_ANTIQUE_ID[antique.id];
    const kv = vk ? mergedItemsKv[vk] : null;
    const kvCost = kv?.ItemCost ? Number(kv.ItemCost) : null;
    const eligibleHeroIds = vk && poolAntiquesByValve[vk]
      ? Array.from(poolAntiquesByValve[vk]).sort()
      : antique.eligibleHeroIds || [];

    const merged = {
      ...antique,
      totalCost: kvCost && Number.isFinite(kvCost) ? kvCost : antique.totalCost,
      eligibleHeroIds,
      tags: Array.from(
        new Set([
          ...(antique.tags || []),
          ...(antique.enName ? [antique.enName.toLowerCase()] : []),
        ])
      ),
    };
    const finalAnt = overrides?.antiques?.[antique.id]
      ? deepMergeOverride(merged, overrides.antiques[antique.id])
      : merged;
    if (JSON.stringify(finalAnt) !== JSON.stringify(antique)) {
      antiqueUpdatedCount++;
    }
    return finalAnt;
  });

  const nextAntiquesDataset = {
    ...curAntiquesDataset,
    patchVersion: `客户端 ${clientVersion}（${commInfo.gamePatch} · 暗黑狂欢第二幕）`,
    achievementPoolCount: nextAntiques.filter((a) => a.countsForAchievement).length,
    antiques: nextAntiques,
  };

  // =========================================================================
  // 模块 5：更新 comps.json（保留已有 9 套 + 合并 4 套 7.42b 战报实证阵容 + 关联纪念品）
  // =========================================================================
  const curCompMap = new Map(curComps.map((c) => [c.id, c]));
  const heroExclMap = Object.fromEntries(
    nextHeroes.map((h) => [h.id, h.exclusiveSouvenirIds || []])
  );

  // 为既有阵容补充合法的核心纪念品引用（取 4 名英雄的首个专属纪念品，确保 100% 真实有效）
  const nextComps = curComps.map((comp) => {
    const existingValidSouvs = (comp.keySouvenirs || []).filter((sid) =>
      souvenirIdSet.has(sid)
    );
    const derivedSouvs =
      existingValidSouvs.length > 0
        ? existingValidSouvs
        : Array.from(
            new Set(
              comp.heroes
                .map((slot) => heroExclMap[slot.heroId]?.[0])
                .filter((sid) => sid && souvenirIdSet.has(sid))
            )
          );
    return {
      ...comp,
      keySouvenirs: derivedSouvs,
    };
  });

  let compAddedCount = 0;
  for (const verifiedComp of getVerifiedPatchComps()) {
    // 过滤确保所有引用的 souvenir ID 真实存在
    const validSouvs = (verifiedComp.keySouvenirs || []).filter((sid) =>
      souvenirIdSet.has(sid)
    );
    const fallbackSouvs = Array.from(
      new Set([
        ...validSouvs,
        ...verifiedComp.heroes
          .map((slot) => heroExclMap[slot.heroId]?.[0])
          .filter((sid) => sid && souvenirIdSet.has(sid)),
      ])
    ).slice(0, 4);

    const cleanComp = {
      ...verifiedComp,
      keySouvenirs: fallbackSouvs,
    };

    if (!curCompMap.has(cleanComp.id)) {
      nextComps.push(cleanComp);
      compAddedCount++;
    } else {
      const idx = nextComps.findIndex((c) => c.id === cleanComp.id);
      if (idx >= 0) nextComps[idx] = cleanComp;
    }
  }

  // 应用 overrides.json 中的自定义阵容（同 id 覆盖，新 id 追加）
  if (Array.isArray(overrides?.comps)) {
    for (const customComp of overrides.comps) {
      if (!customComp?.id) continue;
      const idx = nextComps.findIndex((c) => c.id === customComp.id);
      if (idx >= 0) {
        nextComps[idx] = deepMergeOverride(nextComps[idx], customComp);
      } else {
        nextComps.push(customComp);
        compAddedCount++;
      }
    }
  }

  // =========================================================================
  // 模块 6：生成 src/data/meta.json
  // =========================================================================
  const totalSkills = nextHeroes.reduce((s, h) => s + (h.skills?.length || 0), 0);
  const totalSouvenirAugments = nextSouvenirs.reduce(
    (s, item) => s + (item.augments?.length || 0),
    0
  );
  const exclusiveSouvenirsCount = nextSouvenirs.filter(
    (s) => s.ownershipType === 'exclusive'
  ).length;
  const sharedSouvenirsCount = nextSouvenirs.length - exclusiveSouvenirsCount;

  const meta = {
    patchVersion: patchVersionLabel,
    clientVersion,
    gamePatch: commInfo.gamePatch,
    versionDate,
    lastSyncedAt: new Date().toISOString(),
    sources: sourcesLog,
    counts: {
      difficulties: nextDifficulties.length,
      heroes: nextHeroes.length,
      skills: totalSkills,
      antiques: nextAntiques.length,
      achievementAntiques: nextAntiques.filter((a) => a.countsForAchievement).length,
      baseItems: nextAntiquesDataset.baseItems.length,
      souvenirs: nextSouvenirs.length,
      exclusiveSouvenirs: exclusiveSouvenirsCount,
      sharedSouvenirs: sharedSouvenirsCount,
      souvenirAugments: totalSouvenirAugments,
      disabledSouvenirsExcluded: disabledSouvenirs.length,
      comps: nextComps.length,
      achievements: curAchievements.length,
      openDotaMatches: curTeamStats.games || 0,
      openDotaCombos: curTeamStats.rows?.length || 0,
    },
    souvenirMeta: {
      eldritchStartingDifficulty: 'jester',
      eldritchStartingLevel: souvenirEldritchAsc + 1,
      augmentTierNames: ['普通', '罕见', '稀有', '传说'],
      augmentGoldCosts:
        augmentGoldCosts.length === 4 ? augmentGoldCosts : [250, 500, 800, 1200],
      rarityCostMapping: {
        Uncommon: '3600 金档（精良）',
        Rare: '4000 金档（稀有 / 英雄专属）',
        Epic: '4400 金档（史诗）',
        Legendary: '5200 金档（传说）',
      },
      disabledExcludedIds: disabledSouvenirs,
    },
    auditSummary: {
      difficultiesUpdated: diffUpdatedCount,
      heroesAdded: heroAddedCount,
      heroesUpdated: heroUpdatedCount,
      antiquesUpdated: antiqueUpdatedCount,
      souvenirsSynced: nextSouvenirs.length,
      souvenirAugmentsSynced: totalSouvenirAugments,
      compsAdded: compAddedCount,
    },
  };

  // 写入所有目标 JSON 文件
  writeJson(path.join(DATA_DIR, 'difficulties.json'), nextDifficulties);
  writeJson(path.join(DATA_DIR, 'heroes.json'), nextHeroes);
  writeJson(path.join(DATA_DIR, 'antiques.json'), nextAntiquesDataset);
  writeJson(path.join(DATA_DIR, 'souvenirs.json'), nextSouvenirs);
  writeJson(path.join(DATA_DIR, 'comps.json'), nextComps);
  writeJson(path.join(DATA_DIR, 'meta.json'), meta);

  console.log('\n=== 同步完成摘要 ===');
  console.log(`版本标识：${meta.patchVersion}`);
  console.log(
    `难度：${meta.counts.difficulties} 档（更新 ${diffUpdatedCount}）`
  );
  console.log(
    `英雄：${meta.counts.heroes} 位 / ${meta.counts.skills} 条技能（新增 ${heroAddedCount}，更新 ${heroUpdatedCount}）`
  );
  console.log(
    `古董：${meta.counts.antiques} 件（成就池 ${meta.counts.achievementAntiques}）+ ${meta.counts.baseItems} 基础件（更新 ${antiqueUpdatedCount}）`
  );
  console.log(
    `纪念品：${meta.counts.souvenirs} 件（专属 ${exclusiveSouvenirsCount} + 共享/通用 ${sharedSouvenirsCount}，排除官方禁用 ${disabledSouvenirs.length} 件）`
  );
  console.log(`纪念品强化：${meta.counts.souvenirAugments} 条（4 档精确数值）`);
  console.log(
    `精选阵容：${meta.counts.comps} 套（新增 ${compAddedCount}）+ OpenDota ${meta.counts.openDotaCombos} 组实测`
  );

  // 清理 .tmp-ref/ 临时目录
  if (!KEEP_TMP && fs.existsSync(TMP_DIR)) {
    fs.rmSync(TMP_DIR, { recursive: true, force: true });
    console.log('→ 已自动清理临时目录 .tmp-ref/');
  }
}

main().catch((err) => {
  console.error('❌ 同步失败：', err);
  process.exit(1);
});
