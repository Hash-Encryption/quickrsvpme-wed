export type SarTierId = 'free' | 'gathering' | 'wedding' | 'royal';

export type SarPackage = {
  id: SarTierId;
  priceSar: number;
  popular?: boolean;
  name: { ar: string; en: string };
  cap: { ar: string; en: string };
  features: { ar: string[]; en: string[] };
};

export const SAR_PACKAGES: SarPackage[] = [
  {
    id: 'free',
    priceSar: 0,
    name: { ar: 'معاينة مجانية', en: 'Free Preview' },
    cap: { ar: 'حتى ١٠ ضيوف مؤكدين', en: 'Up to 10 confirmed guests' },
    features: {
      ar: ['منشئ الدعوات الكامل', 'رابط دعوة مباشر', 'اختبار مسح رمز QR'],
      en: ['Full invitation builder', 'Live shareable link', 'Scannable QR pass test'],
    },
  },
  {
    id: 'gathering',
    priceSar: 149,
    name: { ar: 'باقة الجمعات', en: 'Gathering' },
    cap: { ar: 'حتى ٦٠ ضيفاً مؤكداً · دفعة واحدة', en: 'Up to 60 confirmed guests · one-time' },
    features: {
      ar: ['عربي وإنجليزي', 'مزامنة التاريخ الهجري أم القرى', 'بطاقات QR وماسح البوابة'],
      en: ['Bilingual AR / EN', 'Umm al-Qura Hijri sync', 'QR passes & door scanner'],
    },
  },
  {
    id: 'wedding',
    priceSar: 349,
    popular: true,
    name: { ar: 'باقة الزفاف', en: 'Wedding' },
    cap: { ar: 'حتى ٢٥٠ ضيفاً مؤكداً · دفعة واحدة', en: 'Up to 250 confirmed guests · one-time' },
    features: {
      ar: ['تصميم مخصص وفيديو ٩:١٦', 'ماسح بوابة برقم سري للموظفين', 'تصدير CSV وتعديل فوري بعد الإرسال', 'استبدال مجاني للمعتذرين'],
      en: ['Custom artwork & 9:16 video', 'Staff PIN door scanner', 'CSV export & live post-send edits', 'Free replacement for declined guests'],
    },
  },
  {
    id: 'royal',
    priceSar: 699,
    name: { ar: 'رويال والمنظمين', en: 'Royal & Planners' },
    cap: { ar: '٦٠٠+ ضيف · دفعة واحدة', en: '600+ guests · one-time' },
    features: {
      ar: ['تجهيز كامل عبر واتساب', 'وضع خاص بدون شعار QuickRSVP', 'أولوية دعم يوم الحفل'],
      en: ['Done-For-You WhatsApp setup', 'White-label mode (hide branding)', 'Priority event-day support'],
    },
  },
];

export function getOperatorDetails() {
  const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : ({} as Record<string, string | undefined>);
  return {
    name: (env.VITE_OPERATOR_NAME || 'QuickRSVP Studio').trim(),
    licenseId: (env.VITE_OPERATOR_LICENSE_ID || '').trim(),
    cityAr: 'جدة، المملكة العربية السعودية',
    cityEn: 'Jeddah, Saudi Arabia',
    salesWhatsapp: (env.VITE_SALES_WHATSAPP_NUMBER || '').trim(),
  };
}

export function buildSalesWhatsAppUrl(
  tierName: string,
  locale: 'ar' | 'en',
  rawNumber?: string,
): string | null {
  const digits = (rawNumber ?? getOperatorDetails().salesWhatsapp).replace(/\D/g, '');
  if (!digits || digits.length < 8) return null;
  const text =
    locale === 'ar'
      ? `مرحباً، أرغب بتفعيل باقة "${tierName}" في QuickRSVP.me.`
      : `Hello, I would like to activate the "${tierName}" package on QuickRSVP.me.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
