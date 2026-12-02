import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Heart,
  ImagePlus,
  MessageCircle,
  PartyPopper,
  QrCode,
  Sliders,
  Sparkles,
  Users,
} from 'lucide-react';
import { Link } from 'wouter';
import { Button, MobileHeader, PageShell } from '@/components/customer-ui';
import { DualHijriCalendar } from '@/components/DualHijriCalendar';
import { AppLanguageControl, useAppLocale } from '@/i18n/app-locale';
import { useAuth } from '@/auth/AuthProvider';
import { createEvent, publishEventInvitation } from '@/backend/events';
import {
  createGeneralInvitation,
  publishArtwork,
  savePartyConfig,
  saveWeddingConfig,
} from '@/backend/phase2';
import { partyTemplates } from '@/party/model';
import {
  getWhatsAppShareUrl,
  WeddingTemplateRegistry,
  type WeddingVisualTemplateId,
} from '@/wedding/model';
import {
  normalizeWeddingBackground,
  stripBase64BackgroundFromConfig,
  type WeddingUploadedBackground,
} from '@/wedding/upload';
import { invitationUrl } from './operations';
import { buildProjectRoute } from './projects';
import { buildQuickCreateDefaults } from './quick-create-defaults';

type CreatedEventResult = {
  id: string;
  mode: 'wedding' | 'party';
  name: string;
  shareUrl: string;
};

export function QuickCreatePage({
  initialMode = 'wedding',
}: {
  initialMode?: 'wedding' | 'party';
}) {
  const { t, locale } = useAppLocale();
  const auth = useAuth();

  const [mode, setMode] = useState<'wedding' | 'party'>(initialMode);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [venue, setVenue] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [templateId, setTemplateId] = useState<string>(
    initialMode === 'wedding' ? 'soft-floral-garden' : 'luxury-emerald',
  );
  const [uploadedBg, setUploadedBg] = useState<WeddingUploadedBackground | null>(null);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'compressing' | 'ready' | 'error'>('idle');
  const [uploadError, setUploadError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitStep, setSubmitStep] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [touched, setTouched] = useState({ name: false, date: false });
  const [created, setCreated] = useState<CreatedEventResult | null>(null);
  const [copied, setCopied] = useState(false);

  const isAr = locale === 'ar';
  const nameError = touched.name && !name.trim() ? (mode === 'wedding' ? t('weddingNameRequired') : t('partyNameRequired')) : '';
  const dateError = mode === 'wedding' && touched.date && !date.trim() ? t('weddingDateRequired') : '';

  const handleModeSwitch = (nextMode: 'wedding' | 'party') => {
    setMode(nextMode);
    setTemplateId(nextMode === 'wedding' ? 'soft-floral-garden' : 'luxury-emerald');
    setErrorMessage('');
  };

  const handleArtworkSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadStatus('compressing');
    setUploadError('');
    try {
      const prepared = await normalizeWeddingBackground(file);
      setUploadedBg(prepared);
      setUploadStatus('ready');
    } catch (caught) {
      setUploadStatus('error');
      setUploadError(caught instanceof Error ? caught.message : t('operationFailed'));
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setTouched({ name: true, date: true });
    if (!name.trim() || (mode === 'wedding' && !date.trim())) return;

    setSubmitting(true);
    setErrorMessage('');
    try {
      setSubmitStep(isAr ? 'جاري إنشاء المناسبة...' : 'Creating event...');
      const { startsAt, configuration } = buildQuickCreateDefaults({
        mode,
        name,
        date,
        locale,
        venue,
        mapUrl,
        templateId,
      });

      const createdEvent = await createEvent({
        productId: mode,
        title: name.trim(),
        startsAt,
        invitationLocale: locale,
        venueName: venue.trim() || null,
      });

      let artworkId: string | null = null;
      let finalConfig = configuration;

      if (mode === 'wedding' && uploadedBg) {
        setSubmitStep(isAr ? 'جاري رفع الخلفية...' : 'Uploading background...');
        const artwork = await publishArtwork(createdEvent.id, uploadedBg.dataUrl, uploadedBg.mimeType);
        artworkId = artwork.id;
        finalConfig = stripBase64BackgroundFromConfig(
          {
            ...configuration,
            visual: {
              source: 'uploaded-background',
              uploadedBackground: {
                fileName: uploadedBg.fileName,
                mimeType: uploadedBg.mimeType,
                dataUrl: artwork.publicUrl,
              },
              fitMode: 'fill',
              backgroundPosition: { x: 0.5, y: 0.5 },
              backgroundZoom: 1,
              focalPoint: { x: 0.5, y: 0.5 },
            },
          },
          artwork.publicUrl,
        );
      }

      setSubmitStep(isAr ? 'جاري تجهيز رابط المشاركة...' : 'Preparing share link...');
      if (mode === 'wedding') {
        await saveWeddingConfig(createdEvent.id, finalConfig, 0, artworkId);
      } else {
        await savePartyConfig(createdEvent.id, finalConfig, 0);
      }

      await publishEventInvitation(createdEvent.id);
      const generalToken = await createGeneralInvitation(createdEvent.id);
      await auth.refresh();

      setCreated({
        id: createdEvent.id,
        mode,
        name: createdEvent.title,
        shareUrl: invitationUrl(window.location.origin, import.meta.env.BASE_URL, generalToken),
      });
    } catch (caught) {
      setErrorMessage(caught instanceof Error ? caught.message : t('operationFailed'));
    } finally {
      setSubmitting(false);
      setSubmitStep('');
    }
  };

  const handleCopy = async () => {
    if (!created?.shareUrl) return;
    try {
      await navigator.clipboard.writeText(created.shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setErrorMessage(t('operationFailed'));
    }
  };

  if (created) {
    const waUrl = getWhatsAppShareUrl(
      created.mode === 'wedding' ? 'wedding' : 'standard',
      created.name,
      '',
      created.shareUrl,
    );
    return (
      <PageShell>
        <MobileHeader
          back={{ href: created.mode === 'wedding' ? '/planner/wedding' : '/planner/party', label: t('projects') }}
          title={isAr ? 'جاهز للمشاركة' : 'Ready to Share'}
          actions={<AppLanguageControl compact />}
        />
        <main className="qr-container max-w-lg">
          <section className="qr-card p-6 sm:p-8 space-y-6 text-center" data-testid="ready-to-share-bar">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#EBF5F0] text-[#1B6344]">
              <Sparkles size={26} aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[var(--qr-primary)]">{created.name}</h1>
              <p className="mt-1 text-sm text-[#756F66]">
                {isAr
                  ? 'دعوتك جاهزة ومنشورة الآن. جرّبها أو أرسلها مباشرة عبر واتساب.'
                  : 'Your invitation is live and published. Preview or send it on WhatsApp.'}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E8E2D8] bg-[#FAF8F4] p-3 text-xs font-mono text-[#17251F] break-all" dir="ltr">
              {created.shareUrl}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                data-testid="button-test-whatsapp"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#1B6344] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#144E35]"
              >
                <MessageCircle size={18} aria-hidden="true" />
                <span>{isAr ? 'تجربة على واتساب' : 'Test on WhatsApp'}</span>
              </a>
              <button
                type="button"
                onClick={() => void handleCopy()}
                data-testid="button-copy-share-link"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[#D9D2C5] bg-white px-4 py-3 text-sm font-bold text-[#17251F] transition hover:border-[#0C2D24]"
              >
                {copied ? <Check size={18} className="text-[#1B6344]" /> : <Copy size={18} />}
                <span>{copied ? t('linkCopied') : t('copyLink')}</span>
              </button>
            </div>

            <a
              href={created.shareUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-[#C29B61]/40 bg-[#FAF7F2] px-4 py-2.5 text-xs font-bold text-[#0C2D24]"
            >
              <ExternalLink size={15} aria-hidden="true" />
              <span>{isAr ? 'معاينة رابط الضيف' : 'Open Live Guest Preview'}</span>
            </a>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F0EBE1]">
              <Link
                href={buildProjectRoute(created.mode, created.id, 'invitation')}
                className="inline-flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-[#E8E2D8] bg-white p-2 text-[11px] font-semibold text-[#17251F]"
              >
                <Sliders size={15} aria-hidden="true" />
                <span>{isAr ? 'تخصيص' : 'Studio'}</span>
              </Link>
              <Link
                href={buildProjectRoute(created.mode, created.id, 'guests')}
                className="inline-flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-[#E8E2D8] bg-white p-2 text-[11px] font-semibold text-[#17251F]"
              >
                <Users size={15} aria-hidden="true" />
                <span>{t('guests')}</span>
              </Link>
              <Link
                href={buildProjectRoute(created.mode, created.id, 'scanner')}
                className="inline-flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-[#E8E2D8] bg-white p-2 text-[11px] font-semibold text-[#17251F]"
              >
                <QrCode size={15} aria-hidden="true" />
                <span>{t('doorScanner')}</span>
              </Link>
            </div>
          </section>
        </main>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <MobileHeader
        back={{ href: '/dashboard', label: t('myEvents') }}
        title={isAr ? 'إنشاء دعوة سريعة' : 'Quick Create'}
        actions={<AppLanguageControl compact />}
      />

      <main className="qr-container max-w-lg">
        <section className="qr-card p-6 sm:p-8 shadow-sm space-y-6">
          {/* Top Mode Switch: Wedding vs Party */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#FAF7F2] p-1.5 border border-[rgba(194,155,97,0.22)]">
            <button
              type="button"
              onClick={() => handleModeSwitch('wedding')}
              className={`min-h-11 flex items-center justify-center gap-2 rounded-xl text-xs font-bold transition ${
                mode === 'wedding' ? 'bg-[#0C2D24] text-white shadow-xs' : 'text-[#564F46]'
              }`}
            >
              <Heart size={15} aria-hidden="true" />
              <span>{t('wedding')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('party')}
              className={`min-h-11 flex items-center justify-center gap-2 rounded-xl text-xs font-bold transition ${
                mode === 'party' ? 'bg-[#0C2D24] text-white shadow-xs' : 'text-[#564F46]'
              }`}
            >
              <PartyPopper size={15} aria-hidden="true" />
              <span>{t('party')}</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {/* 1. Couple / Event Name */}
            <div>
              <label className="qr-label" htmlFor="quick-event-name">
                <span>{mode === 'wedding' ? t('weddingNameLabel') : t('partyNameLabel')}</span>
                <span className="qr-gold-text ms-1" aria-hidden="true">*</span>
              </label>
              <input
                id="quick-event-name"
                data-testid="input-quick-name"
                type="text"
                required
                maxLength={200}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
                placeholder={mode === 'wedding' ? t('weddingNamePlaceholder') : t('partyNamePlaceholder')}
                aria-invalid={Boolean(nameError)}
                className="qr-field mt-2"
                disabled={submitting}
              />
              {nameError && <p className="qr-field-error" role="alert">{nameError}</p>}
            </div>

            {/* 2. Event Date (Auto Hijri + Saudi Defaults) */}
            <div>
              <label className="qr-label block mb-2" htmlFor="quick-event-date">
                <span>{mode === 'wedding' ? t('weddingDateLabel') : t('partyDateLabel')}</span>
                {mode === 'wedding' && <span className="qr-gold-text ms-1" aria-hidden="true">*</span>}
              </label>
              <DualHijriCalendar
                id="quick-event-date"
                testId="input-quick-date"
                value={date}
                onChange={(newDate) => {
                  setDate(newDate);
                  setTouched((prev) => ({ ...prev, date: true }));
                }}
                locale={locale}
                showHijri={true}
                disabled={submitting}
              />
              {dateError && <p className="qr-field-error" role="alert">{dateError}</p>}
            </div>

            {/* 3. Optional Venue & Map Link */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="qr-label text-xs" htmlFor="quick-venue">
                  {isAr ? 'القاعة / الموقع (اختياري)' : 'Venue Name (optional)'}
                </label>
                <input
                  id="quick-venue"
                  type="text"
                  maxLength={140}
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder={isAr ? 'قاعة الريتز كارلتون' : 'The Ritz-Carlton'}
                  className="qr-field mt-1.5"
                  disabled={submitting}
                />
              </div>
              <div>
                <label className="qr-label text-xs" htmlFor="quick-map">
                  {isAr ? 'رابط الخريطة (اختياري)' : 'Map Link (optional)'}
                </label>
                <input
                  id="quick-map"
                  type="url"
                  dir="ltr"
                  value={mapUrl}
                  onChange={(e) => setMapUrl(e.target.value)}
                  placeholder="https://maps.google.com/..."
                  className="qr-field mt-1.5"
                  disabled={submitting}
                />
              </div>
            </div>

            {/* Optional Template / Background Upload */}
            <div className="space-y-2.5 pt-1">
              <span className="qr-label block text-xs">
                {isAr ? 'التصميم أو الخلفية (اختياري)' : 'Style or Background (optional)'}
              </span>
              <div className="flex flex-wrap gap-2">
                {mode === 'wedding'
                  ? (Object.keys(WeddingTemplateRegistry) as WeddingVisualTemplateId[]).map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setTemplateId(id);
                          setUploadedBg(null);
                          setUploadStatus('idle');
                        }}
                        className={`min-h-10 rounded-full px-3 text-xs font-semibold border transition ${
                          !uploadedBg && templateId === id
                            ? 'bg-[#0C2D24] text-white border-[#0C2D24]'
                            : 'bg-white text-[#17251F] border-[#E8E2D8]'
                        }`}
                      >
                        {isAr ? WeddingTemplateRegistry[id].nameAr : WeddingTemplateRegistry[id].name}
                      </button>
                    ))
                  : Object.values(partyTemplates).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setTemplateId(tpl.id)}
                        className={`min-h-10 rounded-full px-3 text-xs font-semibold border transition ${
                          templateId === tpl.id
                            ? 'bg-[#0C2D24] text-white border-[#0C2D24]'
                            : 'bg-white text-[#17251F] border-[#E8E2D8]'
                        }`}
                      >
                        {isAr ? tpl.nameAr : tpl.name}
                      </button>
                    ))}
              </div>

              {mode === 'wedding' && (
                <div>
                  <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#C29B61]/60 bg-[#FAF7F2] px-3.5 text-xs font-semibold text-[#0C2D24]">
                    <ImagePlus size={15} aria-hidden="true" />
                    <span>
                      {uploadStatus === 'compressing'
                        ? (isAr ? 'جاري تجهيز الصورة...' : 'Preparing image...')
                        : uploadedBg
                          ? uploadedBg.fileName
                          : (isAr ? 'رفع صورة خلفية مخصصة' : 'Upload custom background')}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={submitting || uploadStatus === 'compressing'}
                      onChange={(e) => void handleArtworkSelect(e)}
                    />
                  </label>
                  {uploadError && (
                    <p className="mt-1.5 text-xs text-[#8c302b]" role="alert">
                      {uploadError}
                    </p>
                  )}
                </div>
              )}
            </div>

            {errorMessage && (
              <p className="rounded-xl bg-[#FDF0ED] p-3 text-xs font-semibold text-[#8c302b]" role="alert">
                {errorMessage}
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              className="w-full min-h-12 text-sm font-bold"
              disabled={submitting}
              data-testid="button-quick-create-submit"
            >
              {submitting
                ? submitStep || t('loading')
                : isAr
                  ? 'إنشاء ونشر الدعوة فوراً'
                  : 'Create & Publish Invite'}
            </Button>
          </form>
        </section>
      </main>
    </PageShell>
  );
}
