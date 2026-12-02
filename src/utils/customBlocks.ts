import { sanitizeExternalUrl } from '../wedding/model.ts';
import type { BlockKey, StudioBlock } from '../party/model.ts';

export type CustomBlockIconId =
  | 'none'
  | 'sparkles'
  | 'calendar'
  | 'clock'
  | 'map-pin'
  | 'utensils'
  | 'shirt'
  | 'gift'
  | 'car'
  | 'heart'
  | 'music'
  | 'shield'
  | 'info';

export type CustomBoxStyle = 'glass' | 'bordered' | 'accent' | 'pill';
export type CustomBoxAlign = 'start' | 'center';

export type CustomBoxBlock = {
  id: string;
  enabled: boolean;
  title: string;
  body: string;
  icon?: CustomBlockIconId | string;
  boxStyle?: CustomBoxStyle;
  align?: CustomBoxAlign;
  actionLabel?: string;
  actionUrl?: string;
};

export const CUSTOM_BLOCK_ICONS: readonly CustomBlockIconId[] = [
  'none',
  'sparkles',
  'calendar',
  'clock',
  'map-pin',
  'utensils',
  'shirt',
  'gift',
  'car',
  'heart',
  'music',
  'shield',
  'info',
];

export const CUSTOM_BOX_STYLES: readonly { id: CustomBoxStyle; labelEn: string; labelAr: string }[] = [
  { id: 'glass', labelEn: 'Glass', labelAr: 'زجاجي' },
  { id: 'bordered', labelEn: 'Bordered', labelAr: 'مؤطر' },
  { id: 'accent', labelEn: 'Accent', labelAr: 'مميز' },
  { id: 'pill', labelEn: 'Pill', labelAr: 'كبسولة' },
];

export type BlockPresetDefinition = {
  id: string;
  partyKey: BlockKey;
  icon: CustomBlockIconId;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  boxStyle: CustomBoxStyle;
};

export const CUSTOM_BLOCK_PRESETS: readonly BlockPresetDefinition[] = [
  {
    id: 'schedule',
    partyKey: 'schedule',
    icon: 'clock',
    titleEn: 'Schedule & Timeline',
    titleAr: 'برنامج الحفل والجدول الزمني',
    bodyEn: '7:30 PM Doors Open · 8:30 PM Ceremony · 9:30 PM Dinner',
    bodyAr: '٧:٣٠ مساءً الاستقبال · ٨:٣٠ مساءً المراسم · ٩:٣٠ مساءً العشاء',
    boxStyle: 'glass',
  },
  {
    id: 'dress',
    partyKey: 'dress',
    icon: 'shirt',
    titleEn: 'Dress Code',
    titleAr: 'الزي المعتمد',
    bodyEn: 'Formal / Traditional Evening Attire',
    bodyAr: 'ملابس رسمية / سهرة أنيقة',
    boxStyle: 'bordered',
  },
  {
    id: 'catering',
    partyKey: 'catering',
    icon: 'utensils',
    titleEn: 'Dinner & Hospitality',
    titleAr: 'العشاء والضيافة',
    bodyEn: 'Curated dinner & Arabic coffee hospitality will be served.',
    bodyAr: 'تُقدم الضيافة العربية الفاخرة ومأدبة العشاء في القاعة.',
    boxStyle: 'glass',
  },
  {
    id: 'registry',
    partyKey: 'registry',
    icon: 'gift',
    titleEn: 'Gift Registry',
    titleAr: 'قائمة الهدايا',
    bodyEn: 'Your presence is the greatest gift of all.',
    bodyAr: 'حضوركم ومشاركتكم فرحتنا هي أجمل هدية.',
    boxStyle: 'accent',
  },
  {
    id: 'etiquette',
    partyKey: 'faq',
    icon: 'shield',
    titleEn: 'Etiquette & Kids Policy',
    titleAr: 'الخصوصية والأطفال',
    bodyEn: 'No photography please · Adults-only celebration.',
    bodyAr: 'يُمنع التصوير حفاظاً على الخصوصية · جنة الأطفال منازلهم.',
    boxStyle: 'bordered',
  },
  {
    id: 'valet',
    partyKey: 'venue',
    icon: 'car',
    titleEn: 'Parking & Valet',
    titleAr: 'المواقف وخدمة صف السيارات',
    bodyEn: 'Complimentary valet parking is available at the main gate.',
    bodyAr: 'تتوفر خدمة صف السيارات مجاناً عند البوابة الرئيسية.',
    boxStyle: 'pill',
  },
];

export function sanitizeCustomBlockInput(input: {
  id?: string;
  title: string;
  body: string;
  icon?: string;
  boxStyle?: CustomBoxStyle;
  align?: CustomBoxAlign;
  actionLabel?: string;
  actionUrl?: string;
}): CustomBoxBlock {
  const safeUrl = input.actionUrl ? sanitizeExternalUrl(input.actionUrl) ?? undefined : undefined;
  const safeIcon = CUSTOM_BLOCK_ICONS.includes(input.icon as CustomBlockIconId)
    ? (input.icon as CustomBlockIconId)
    : 'none';
  const safeStyle: CustomBoxStyle =
    input.boxStyle === 'bordered' || input.boxStyle === 'accent' || input.boxStyle === 'pill'
      ? input.boxStyle
      : 'glass';
  const safeAlign: CustomBoxAlign = input.align === 'center' ? 'center' : 'start';

  return {
    id: input.id || `custom-${Date.now().toString(36)}`,
    enabled: true,
    title: input.title.trim(),
    body: input.body.trim(),
    icon: safeIcon,
    boxStyle: safeStyle,
    align: safeAlign,
    actionLabel: safeUrl && input.actionLabel?.trim() ? input.actionLabel.trim() : undefined,
    actionUrl: safeUrl,
  };
}

export function customBoxToStudioBlock(box: CustomBoxBlock, isArabic: boolean): StudioBlock {
  return {
    id: box.id,
    key: 'text',
    enabled: box.enabled,
    label: box.title || (isArabic ? 'صندوق مخصص' : 'Custom Box'),
    eyebrow: isArabic ? 'تفاصيل' : 'Details',
    content: {
      heading: box.title,
      note: box.body,
      icon: box.icon,
      boxStyle: box.boxStyle,
      align: box.align,
      actionLabel: box.actionLabel,
      actionUrl: box.actionUrl,
      url: box.actionUrl,
      buttonLabel: box.actionLabel,
    },
  };
}

export function normalizeLegacyBlock<T extends { id: string; key: string; enabled: boolean; content: Record<string, unknown> }>(
  block: T,
): T {
  const rawUrl = typeof block.content?.actionUrl === 'string' ? block.content.actionUrl : undefined;
  if (!rawUrl) return block;
  const safeUrl = sanitizeExternalUrl(rawUrl) ?? undefined;
  return {
    ...block,
    content: {
      ...block.content,
      actionUrl: safeUrl,
    },
  };
}
