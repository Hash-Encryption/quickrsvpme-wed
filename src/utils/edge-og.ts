const CRAWLER_USER_AGENTS = [
  'whatsapp',
  'facebookexternalhit',
  'twitterbot',
  'telegrambot',
  'slackbot',
  'linkedinbot',
  'discordbot',
  'applebot',
  'imessage',
];

export function isPreviewCrawler(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  const lower = userAgent.toLowerCase();
  return CRAWLER_USER_AGENTS.some((bot) => lower.includes(bot));
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function resolveAbsoluteOgUrl(candidate: string | null | undefined, origin: string): string | null {
  const cleanOrigin = origin.trim();
  if (!cleanOrigin) return null;
  const raw = (candidate ?? '').trim();
  try {
    const resolved = raw ? new URL(raw, cleanOrigin) : new URL('/og-default.png', cleanOrigin);
    if (resolved.protocol === 'http:' && resolved.hostname !== 'localhost' && resolved.hostname !== '127.0.0.1') {
      resolved.protocol = 'https:';
    }
    return resolved.toString();
  } catch {
    try {
      return new URL('/og-default.png', cleanOrigin).toString();
    } catch {
      return null;
    }
  }
}

export type PublicOgMeta = {
  title: string;
  description: string;
  image: string | null;
  url: string;
};

type ResolveInvitationPayload = {
  status?: string;
  event?: {
    product_id?: string;
    title?: string;
    invitation_locale?: string;
    starts_at?: string | null;
    venue_name?: string | null;
    city?: string | null;
  };
  configuration?: {
    title?: string;
    gregorianDate?: string;
    hijriDate?: string;
    date?: string;
    venue?: string;
    city?: string;
    published_artwork?: { bucket?: string; path?: string } | null;
    visual?: {
      source?: string;
      uploadedBackground?: { dataUrl?: string };
    };
  };
};

/**
 * Extracts strictly public event metadata for social/WhatsApp OG tags.
 * Never reads or emits guest names, phone numbers, or private RSVP fields.
 */
export function buildEdgeOgMeta(
  payload: ResolveInvitationPayload | null | undefined,
  supabaseUrl: string,
  origin: string,
  requestUrl?: string,
): PublicOgMeta | null {
  if (!payload || !['active', 'archived_read_only'].includes(payload.status ?? '')) {
    return null;
  }
  const event = payload.event;
  if (!event) return null;

  const config = payload.configuration ?? {};
  const isAr = event.invitation_locale !== 'en';
  const rawTitle = (event.title || config.title || '').trim();
  if (!rawTitle) return null;

  const datePart = (config.hijriDate || config.gregorianDate || config.date || (event.starts_at ? event.starts_at.slice(0, 10) : '')).trim();
  const venuePart = (event.venue_name || config.venue || event.city || config.city || '').trim();

  const descSegments = [
    isAr ? 'دعوة خاصة' : 'Private Invitation',
    datePart,
    venuePart,
  ].filter(Boolean);

  let rawImage: string | null = null;
  const artwork = config.published_artwork;
  if (artwork?.bucket && artwork?.path && supabaseUrl) {
    const base = supabaseUrl.replace(/\/$/, '');
    rawImage = `${base}/storage/v1/object/public/${artwork.bucket}/${artwork.path}`;
  } else if (
    config.visual?.source === 'uploaded-background' &&
    typeof config.visual.uploadedBackground?.dataUrl === 'string' &&
    (config.visual.uploadedBackground.dataUrl.startsWith('https://') ||
      config.visual.uploadedBackground.dataUrl.startsWith('/'))
  ) {
    rawImage = config.visual.uploadedBackground.dataUrl;
  }

  return {
    title: rawTitle,
    description: descSegments.join(' · '),
    image: resolveAbsoluteOgUrl(rawImage || '/og-default.png', origin),
    url: (requestUrl || origin).trim(),
  };
}
