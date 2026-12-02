import {
  defaultWeddingEvent,
  deriveDayOfWeekFromGregorian,
  deriveHijriDateFromGregorian,
  sanitizeExternalUrl,
  type WeddingEventData,
  type WeddingVisualTemplateId,
} from '../wedding/model.ts';
import { defaultPartyEvent, type PartyEventData } from '../party/model.ts';
import { SAUDI_TIME_ANCHORS } from '../utils/saudiCalendar.ts';
import type { InvitationLocale } from '../i18n/locale.ts';

export const initialQuickPartyBlocks = [
  { id: 'catering', key: 'catering', enabled: true, label: 'Catering', eyebrow: 'YOUR TABLE', content: { heading: 'A seat at our table', entree: ['Rosemary chicken', 'Miso-glazed salmon', 'Garden ravioli'], swatches: ['#6D3F35', '#C48B63', '#34594B'] } },
  { id: 'dress', key: 'dress', enabled: true, label: 'Dress code', eyebrow: 'THE ATTIRE', content: { heading: 'Garden formal', note: 'A little polished, a little effortless. Suits, silk, and evening colors are encouraged.' } },
  { id: 'schedule', key: 'schedule', enabled: true, label: 'Schedule', eyebrow: 'THE EVENING', content: { heading: 'A day in full bloom' } },
  { id: 'faq', key: 'faq', enabled: true, label: 'FAQ', eyebrow: 'GOOD TO KNOW', content: { heading: 'Before you join us', questions: [{ q: 'Can I bring a plus one?', a: 'Your invitation will note your guest count.' }] } },
];

export function buildQuickCreateDefaults(input: {
  mode: 'wedding' | 'party';
  name: string;
  date: string;
  locale: InvitationLocale;
  venue?: string;
  mapUrl?: string;
  templateId?: string;
}): {
  startsAt: string | null;
  configuration: Record<string, unknown>;
} {
  const cleanName = input.name.trim();
  const cleanDate = input.date.trim();
  const cleanVenue = input.venue?.trim() || '';
  const safeMapUrl = sanitizeExternalUrl(input.mapUrl) ?? '';
  const anchor = SAUDI_TIME_ANCHORS.find((a) => a.id === 'after-isha') ?? SAUDI_TIME_ANCHORS[0];
  const startTime = input.locale === 'ar' ? anchor.labelAr : anchor.labelEn;
  const startsAt = cleanDate
    ? new Date(`${cleanDate}T${anchor.time}:00Z`).toISOString()
    : null;

  if (input.mode === 'wedding') {
    const hijriDate = cleanDate ? deriveHijriDateFromGregorian(cleanDate, input.locale) : '';
    const eventDay = cleanDate ? deriveDayOfWeekFromGregorian(cleanDate, input.locale) : '';
    const base = structuredClone(defaultWeddingEvent) as WeddingEventData & Record<string, unknown>;
    const templateId = (input.templateId as WeddingVisualTemplateId) || base.templateId;
    return {
      startsAt,
      configuration: {
        ...base,
        templateId,
        invitationLocale: input.locale,
        title: cleanName,
        gregorianDate: cleanDate,
        hijriDate: hijriDate || base.hijriDate,
        eventDay: eventDay || base.eventDay,
        startTime,
        showHijriDate: true,
        venue: cleanVenue || base.venue,
        mapUrl: safeMapUrl || base.mapUrl,
      },
    };
  }

  const baseParty = structuredClone(defaultPartyEvent) as PartyEventData & Record<string, unknown>;
  return {
    startsAt,
    configuration: {
      ...baseParty,
      templateId: input.templateId || baseParty.templateId,
      invitationLocale: input.locale,
      title: cleanName,
      date: cleanDate,
      startTime,
      venue: cleanVenue || baseParty.venue,
      mapUrl: safeMapUrl || baseParty.mapUrl,
      blocks: structuredClone(initialQuickPartyBlocks),
    },
  };
}
