# 迷乱奇境图鉴 — 数据维护与一键更新指南（DATA_GUIDE）

本站全部游戏数据与前端视图彻底解耦，统一存放在 `src/data/` 目录中，由 `src/types/game.ts` 中的 TypeScript 接口与 `scripts/validate-data.mjs` 双重校验。当前全站数据已对齐 **Dota 2 7.42b · 官方客户端 7023** 与社区权威图鉴交叉核验结果。

---

## 一、全站数据文件总览（`src/data/`）

| 文件路径 | 用途与内容 | 对应 TypeScript 类型 |
| :--- | :--- | :--- |
| `src/data/meta.json` | 版本号（`patchVersion`）、客户端版本、最近同步时间（`lastSyncedAt`）、数据源状态、各模块统计数与纪念品强化全局配置 | `SiteMeta` |
| `src/data/difficulties.json` | 6 档难度（含新增「木偶王」与无尽「疯魔」）精确血攻倍率、金币结转、齿轮加成、额外生命售价、近战格挡与首领规则 | `Difficulty[]` |
| `src/data/heroes.json` | 全 31 位英雄、官方中英文名与外号、分难度评级与评语、209 条技能（含常规 vs 迷乱奇境参数对照表）、商店四类物品池与专属纪念品列表 | `Hero[]` |
| `src/data/antiques.json` | 61 件基础商店散件 + 全 39 件可合成古董（含 26 选 22 成就池、多路线替代配方与精确可刷英雄池） | `AntiquesDataset` |
| `src/data/souvenirs.json` | 全 184 件现网可收集纪念品（125 件英雄专属 + 59 件通用/共享）与全部 238 条 4 档纪念品强化（普通 / 罕见 / 稀有 / 传说） | `Souvenir[]` |
| `src/data/comps.json` | 13 套精选 4 人打法蓝图（含 7.42b 难 4–6 公开战报实证队，双向关联核心古董与核心纪念品） | `TeamComp[]` |
| `src/data/teamStats.json` | OpenDota 67,522 场公开实测 4 人组合（13,540 组）与四岗位自动补位权重矩阵 | `TeamStatsDataset` |
| `src/data/achievements.json` | 客户端全部 28 项官方活动成就（含隐藏首领「巅峰法师阿哈利姆」与「收集每种纪念品」） | `GameAchievement[]` |
| `src/data/overrides.json` | 个人手动覆盖配置文件（不会被 `npm run sync-data` 覆盖） | 自由增量对象 |

> **存档兼容铁律**：严禁修改既有难度、英雄与古董的 `id` 字段，以确保浏览器 `localStorage` 中已保存的个人通关记录（`mom_codex_progress_v1` 与 `mom_unlocked_souvenirs`）100% 无损继承。

---

## 二、新补丁一键同步与校验流程

当 Dota 2 推送新的平衡补丁、新增英雄、新增难度、古董或纪念品时，只需在项目根目录依次运行：

```bash
# 1. 一键从官方客户端追踪仓库与社区权威图鉴同步并交叉核验全部数据
npm run sync-data

# 2. 运行全站 Schema、跨模块引用、图标资产与未核实字段审计
npm run validate-data

# 3. 执行 TypeScript 类型检查与生产构建
npx tsc --noEmit
npm run build
```

### 数据源优先级与防幻觉机制
`scripts/sync-all-data.mjs` 按以下优先级拉取并交叉核验：
1. **官方客户端真源（最高优先级）**：
   - 线上：`https://github.com/SteamDatabase/GameTracking-Dota2`（读取 `steam.inf`、`dark_carnival_game_mode.vdata`、`dark_carnival_game_mode_item_pool.vdata`、`blessings.vdata`、`herolist.txt`、`npc_items_relics.txt`、`npc_items_souvenir_affixes.txt`、`npc_items_custom.txt`、`npc_items_levels_override.txt`、`npc_abilities_override.txt` 与 `items.txt`）。
   - 可选本地回退：自动探测环境变量 `DOTA_GAME_DIR` 或默认 Windows / macOS Steam 库路径（如 `C:\Program Files (x86)\Steam\steamapps\common\dota 2 beta\game\` 或 `~/Library/Application Support/Steam/steamapps/common/dota 2 beta/game/`），若本机已安装 Dota 2 将优先读取本地文件。
2. **社区权威图鉴交叉核验**：
   - `https://miluantujian.com/`（官方简体中文 VPK 解包：全量纪念品与纪念品强化中文名称、说明与属性标签）
   - `https://github.com/lOOTc/midway-of-madness-atlas-zh`（自动浅克隆至 `.tmp-ref/` 核验并同步缺失的 `.webp` 图标，完成后自动删除 `.tmp-ref/`）
   - `https://midwaymadness.org/zh/` 与 `https://dota2aid.com/`（核验版本号、实战战报阵容与梯队信息）
3. **零幻觉规则**：
   - 脚本绝不编造任何数值、技能倍率、胜率或配方；如果新补丁出现尚未能从官方或社区核实的字段，会自动显式标注 `"待补充 (未核实)"` 或评级 `"TBD"`，并由 `npm run validate-data` 汇总统计。

---

## 三、使用 `src/data/overrides.json` 保留手动微调

如果你希望自定义某位英雄的分难度评级、补充开黑实测打法笔记，或添加自己车队刚打出的新阵容，请直接编辑 `src/data/overrides.json`（而非仅改生成后的目标文件）。每次执行 `npm run sync-data` 结束前，脚本都会按 `id` 将 `overrides.json` 深度合并进最终 JSON，确保你的手动微调永远不会被新补丁同步冲掉。

### 示例配置

```json
{
  "_readme": "手动覆盖配置文件",
  "difficulties": {},
  "heroes": {
    "bex_and_bogg": {
      "tiers": {
        "puppet_king": "S",
        "insanity": "S"
      },
      "buildNote": "车队实测优先抢诅咒口哨与胆囊肿胀，前期几乎不会掉血。"
    }
  },
  "antiques": {},
  "souvenirs": {
    "curse_whistle": {
      "tags": ["英雄专属", "贝格至友", "吸血", "治疗续航", "团队核心"]
    }
  },
  "comps": [
    {
      "id": "custom_comp_1",
      "name": "我的车队疯魔冲层阵",
      "tier": "S",
      "difficulties": ["puppet_king", "insanity"],
      "winRate": "车队自测 5 胜 0 负",
      "isZeroCog": false,
      "heroes": [
        { "heroId": "mars", "roleInComp": "主坦控场", "keyAntiques": ["arcanists_armor"] },
        { "heroId": "troll_warlord", "roleInComp": "首领主核", "keyAntiques": ["paladin_sword"] },
        { "heroId": "sniper", "roleInComp": "远程压制", "keyAntiques": ["ballista"] },
        { "heroId": "bex_and_bogg", "roleInComp": "清波吸血", "keyAntiques": ["timeless_relic"] }
      ],
      "keyAntiques": ["arcanists_armor", "paladin_sword", "ballista"],
      "keySouvenirs": ["curse_whistle", "colosseum"],
      "coreStrategy": "玛尔斯框人、贝格清波回血、狙击手拔队长、巨魔收割首领。",
      "synergyNotes": ["优先保证巨魔战将与贝格至友的生存与攻速装。"],
      "bossTips": "木偶王与高层疯魔切忌扎堆站位，留竞技场隔断精英。"
    }
  ]
}
```

编辑 `overrides.json` 后运行 `npm run sync-data && npm run validate-data` 即可生效并校验引用合法性。

---

## 四、核心数据集 Schema 速查

### 1. `src/data/souvenirs.json`（纪念品与强化）

- **品质档位映射（零编造）**：严格依据客户端 `npc_items_relics.txt` 的官方 `ItemCost` 映射：`3600` → `Uncommon`（精良）、`4000` → `Rare`（稀有 / 英雄专属）、`4400` → `Epic`（史诗）、`5200` → `Legendary`（传说）。
- **已禁用条目处理**：客户端中带有 `RelicDisabled = 1` 的 2 件未开放纪念品（`monkeys_paw`、`riftshadow_crystal`）不会混入可收集图鉴，而是记录在 `meta.json` 的 `souvenirMeta.disabledExcludedIds` 中。
- **单条结构示例**：

```json
{
  "id": "adepts_talon",
  "valveId": "item_dark_carnival_relic_adepts_talon",
  "name": "能手之爪",
  "enName": "Adept's Talon",
  "image": "./assets/souvenirs/item_dark_carnival_relic_adepts_talon.webp",
  "cdnImage": "https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/dark_carnival_game_mode/dark_carnival_relic_adepts_talon.png",
  "heroId": "kez",
  "ownershipType": "exclusive",
  "eligibleHeroIds": ["kez"],
  "mainPoolHeroIds": ["kez"],
  "flexPoolHeroIds": [],
  "rarity": "Rare",
  "cost": 4000,
  "cooldown": null,
  "isActivatable": false,
  "excludeFromDoorPrize": false,
  "restriction": null,
  "description": "翔影之钗可以招架任何类型的伤害。触发招架标记的攻击拥有50%的吸血。",
  "stats": [{ "label": "招架标记吸血", "value": "50%" }],
  "unlockCondition": "所属英雄「凯」初始可用；局内通过门奖、炸毛怪、商店限时特惠或关底奖励刷出（难 3 宫廷小丑起可附带邪异修正）。",
  "augments": [
    {
      "id": "item_dark_carnival_affix_relic_adepts_talon_lifesteal",
      "name": "招架标记吸血强化",
      "rows": [
        {
          "key": "lifesteal_pct",
          "label": "招架标记吸血",
          "tiers": ["0", "0", "30%", "45%"],
          "minActiveTier": "Rare"
        }
      ],
      "goldCosts": [250, 500, 800, 1200]
    }
  ],
  "tags": ["英雄专属", "凯", "吸血", "保命无敌"],
  "searchAliases": ["Adept's Talon", "adepts talon", "Kez"]
}
```

### 2. `src/data/antiques.json`（古董与多路线配方）
支持在 `recipes[]` 中配置多条替代合成路线（如「极」「三叉戟」「臂甲」），逆向合成引擎 `src/utils/craftingEngine.ts` 会自动递归计算并择优高亮。

### 3. 本地个人存档（`localStorage`）
- 主存档键：`mom_codex_progress_v1`（包含 `heroClears`、`insanityLevels`、`unlockedAntiques`、`unlockedSouvenirs`、`completedAchievements`）
- 纪念品独立同步键：`mom_unlocked_souvenirs`（与主存档双向自动同步）
- 在「通关追踪」页点击「导出 JSON」即可获得覆盖英雄、难度、疯魔层数、古董、纪念品与官方成就的一份统一备份文件，且 100% 兼容旧版未含纪念品字段的 JSON 导入。
