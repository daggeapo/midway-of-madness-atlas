// 暗黑奇幻（Dark Fantasy / Dota 2）配色映射、中文标签与徽章样式工具

import type {
  AntiqueRarity,
  AntiqueStage,
  AugmentTier,
  BaseItemCategory,
  Difficulty,
  HeroRole,
  PrimaryAttribute,
  SouvenirRarity,
  TierRank,
} from '../types/game';

/** 强度评级徽章样式（S/A/B/C/D/TBD） */
export const TIER_STYLES: Record<
  TierRank,
  { badge: string; border: string; text: string; glow: string; label: string }
> = {
  S: {
    badge: 'bg-gradient-to-br from-[#D9B56F] via-[#C8A86B] to-[#9A7434] text-[#0B0E14] font-bold shadow-[0_0_16px_rgba(200,168,107,0.35)]',
    border: 'border-[#C8A86B]/70',
    text: 'text-[#E5C98B]',
    glow: 'shadow-[0_0_20px_-6px_rgba(200,168,107,0.3)]',
    label: 'S 级 — 版本答案 / 建队基石',
  },
  A: {
    badge: 'bg-gradient-to-br from-[#C84B4B] to-[#8C2323] text-[#FAF5EE] font-bold',
    border: 'border-[#A83232]/60',
    text: 'text-[#E87A7A]',
    glow: 'shadow-[0_0_18px_-6px_rgba(168,50,50,0.28)]',
    label: 'A 级 — 高强度主力核心',
  },
  B: {
    badge: 'bg-gradient-to-br from-[#3D6EA8] to-[#264770] text-[#EFF5FF] font-bold',
    border: 'border-[#4C82C4]/50',
    text: 'text-[#7AB0EE]',
    glow: '',
    label: 'B 级 — 扎实稳健 / 吃胡牌流派',
  },
  C: {
    badge: 'bg-gradient-to-br from-[#525E75] to-[#363E4F] text-[#E6EBF5] font-bold',
    border: 'border-[#525E75]/50',
    text: 'text-[#9BA6BA]',
    glow: '',
    label: 'C 级 — 特定阵容与难度适用',
  },
  D: {
    badge: 'bg-gradient-to-br from-[#38333D] to-[#232028] text-[#B0A3BA] font-bold',
    border: 'border-[#473E52]/50',
    text: 'text-[#9689A1]',
    glow: '',
    label: 'D 级 — 高风险 / 绝活挑战',
  },
  TBD: {
    badge: 'bg-[#1D2433] border border-[#C8A86B]/40 text-[#C8A86B] font-semibold',
    border: 'border-[#2A3241]',
    text: 'text-[#B5A88F]',
    glow: '',
    label: '待定 — 新批英雄 / 统计待核实',
  },
};

/** 古董稀有度样式与中文名称 */
export const RARITY_STYLES: Record<
  AntiqueRarity,
  { badge: string; border: string; text: string; label: string }
> = {
  Legendary: {
    badge: 'bg-[#C8A86B]/20 text-[#E8CE96] border border-[#C8A86B]/60',
    border: 'border-[#C8A86B]/45',
    text: 'text-[#E8CE96]',
    label: '传说',
  },
  Epic: {
    badge: 'bg-[#9357C9]/20 text-[#CFA3F7] border border-[#9357C9]/55',
    border: 'border-[#9357C9]/40',
    text: 'text-[#CFA3F7]',
    label: '史诗',
  },
  Rare: {
    badge: 'bg-[#3D74B8]/20 text-[#86BCF7] border border-[#3D74B8]/55',
    border: 'border-[#3D74B8]/40',
    text: 'text-[#86BCF7]',
    label: '稀有',
  },
  Uncommon: {
    badge: 'bg-[#3A8A68]/20 text-[#7AD6AE] border border-[#3A8A68]/50',
    border: 'border-[#3A8A68]/35',
    text: 'text-[#7AD6AE]',
    label: '精良',
  },
};

/** 英雄主属性色标与中文名称 */
export const ATTRIBUTE_STYLES: Record<
  PrimaryAttribute,
  { dot: string; badge: string; short: string; label: string }
> = {
  Strength: {
    dot: 'bg-[#D94B4B]',
    badge: 'bg-[#A83232]/20 text-[#F08C8C] border border-[#A83232]/45',
    short: '力量',
    label: '力量英雄',
  },
  Agility: {
    dot: 'bg-[#46B86D]',
    badge: 'bg-[#2E7D4A]/20 text-[#7AE09B] border border-[#2E7D4A]/45',
    short: '敏捷',
    label: '敏捷英雄',
  },
  Intelligence: {
    dot: 'bg-[#4D98E8]',
    badge: 'bg-[#2B5D96]/20 text-[#89C2FA] border border-[#2B5D96]/45',
    short: '智力',
    label: '智力英雄',
  },
  Universal: {
    dot: 'bg-[#D8A850]',
    badge: 'bg-[#99732E]/20 text-[#ECCB82] border border-[#C8A86B]/45',
    short: '全才',
    label: '全才英雄',
  },
};

/** 难度危险等级标签样式与中文名称 */
export const DANGER_STYLES: Record<
  Difficulty['dangerLevel'],
  { className: string; label: string }
> = {
  Low: {
    className: 'bg-[#2B5F47]/25 text-[#7AD6AE] border border-[#3A8A68]/45',
    label: '低危入门',
  },
  Moderate: {
    className: 'bg-[#325785]/25 text-[#8ABCF5] border border-[#4475B0]/45',
    label: '中危进阶',
  },
  High: {
    className: 'bg-[#8F6422]/25 text-[#E8C073] border border-[#C8A86B]/50',
    label: '高危挑战',
  },
  Extreme: {
    className: 'bg-[#9E3535]/25 text-[#F08585] border border-[#C94A4A]/55',
    label: '极危终局',
  },
  Lethal: {
    className: 'bg-[#A83232]/35 text-[#FFA3A3] border border-[#DC4C4C]/65',
    label: '致命首领',
  },
  Endless: {
    className: 'bg-[#6D2880]/30 text-[#E2A8F5] border border-[#A855C7]/60',
    label: '无尽递增',
  },
};

/** 英雄定位中文标签 */
export const ROLE_LABELS: Record<HeroRole, string> = {
  Tank: '前排坦克',
  Support: '辅助治疗',
  'Wave Clear': '范围清怪',
  'Boss DPS': '首领输出',
  Control: '团队控制',
  Burst: '高额爆发',
};

/** 攻击类型中文标签 */
export const ATTACK_TYPE_LABELS: Record<'Melee' | 'Ranged', string> = {
  Melee: '近战',
  Ranged: '远程',
};

/** 古董阶段中文标签 */
export const STAGE_LABELS: Record<AntiqueStage, string> = {
  Final: '终极古董',
  Intermediate: '过渡古董',
  Additional: '额外古董',
};

/** 基础组件分类中文标签 */
export const BASE_CATEGORY_LABELS: Record<
  BaseItemCategory | 'All' | 'Intermediate',
  string
> = {
  All: '全部',
  Upgraded: '成品配件',
  Attribute: '属性件',
  Weapon: '攻击装',
  Armor: '防具闪避',
  Caster: '法系回蓝',
  Mobility: '鞋类移速',
  Regen: '吸血恢复',
  Intermediate: '过渡古董',
};

/** 纪念品品质档位样式（依据客户端 npc_items_relics.txt 官方售价 3600 / 4000 / 4400 / 5200 划分） */
export const SOUVENIR_RARITY_STYLES: Record<
  SouvenirRarity,
  { badge: string; border: string; text: string; label: string; costNote: string }
> = {
  Legendary: {
    badge: 'bg-[#C8A86B]/22 text-[#F4D896] border border-[#C8A86B]/65',
    border: 'border-[#C8A86B]/50',
    text: 'text-[#F4D896]',
    label: '传说',
    costNote: '5200 金档',
  },
  Epic: {
    badge: 'bg-[#9357C9]/22 text-[#D4A8FA] border border-[#9357C9]/60',
    border: 'border-[#9357C9]/45',
    text: 'text-[#D4A8FA]',
    label: '史诗',
    costNote: '4400 金档',
  },
  Rare: {
    badge: 'bg-[#3D74B8]/22 text-[#8EC2FA] border border-[#3D74B8]/60',
    border: 'border-[#3D74B8]/40',
    text: 'text-[#8EC2FA]',
    label: '稀有',
    costNote: '4000 金档',
  },
  Uncommon: {
    badge: 'bg-[#3A8A68]/22 text-[#7AD6AE] border border-[#3A8A68]/55',
    border: 'border-[#3A8A68]/38',
    text: 'text-[#7AD6AE]',
    label: '精良',
    costNote: '3600 金档',
  },
};

/** 纪念品强化 4 档实机色带样式（普通翠绿 / 罕见湛蓝 / 稀有紫晶 / 传说鎏金琥珀） */
export const AUGMENT_TIER_STYLES: Record<
  AugmentTier,
  { label: string; badge: string; text: string; bar: string }
> = {
  Common: {
    label: '普通',
    badge: 'bg-[#2E7D4A]/25 text-[#7AE09B] border border-[#3A8A68]/55',
    text: 'text-[#7AE09B]',
    bar: 'bg-[#46B86D]',
  },
  Uncommon: {
    label: '罕见',
    badge: 'bg-[#2B5D96]/25 text-[#89C2FA] border border-[#3D74B8]/55',
    text: 'text-[#89C2FA]',
    bar: 'bg-[#4D98E8]',
  },
  Rare: {
    label: '稀有',
    badge: 'bg-[#7A44B5]/28 text-[#D4A8FA] border border-[#9357C9]/60',
    text: 'text-[#D4A8FA]',
    bar: 'bg-[#A66CE0]',
  },
  Legendary: {
    label: '传说',
    badge: 'bg-[#C8A86B]/25 text-[#F4D896] border border-[#C8A86B]/65',
    text: 'text-[#F4D896]',
    bar: 'bg-[#D9B56F]',
  },
};
