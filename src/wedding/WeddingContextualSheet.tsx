import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  WeddingTemplateRegistry,
  floralThemes,
  weddingFonts,
  deriveHijriDateFromGregorian,
  deriveDayOfWeekFromGregorian,
  SAUDI_DAWAH_PRESETS,
  SAUDI_ETIQUETTE_OPTIONS,
  WEDDING_ETIQUETTE_PRESETS,
  type ArabicFont,
  type FloralTheme,
  type WeddingEventData,
  type WeddingVariant,
  type WeddingVisualTemplateId,
} from "./model";
import {
  WeddingLayoutPresets,
  WeddingMotionPresets,
  defaultWeddingTransform,
  resetWeddingLayoutTransforms,
  selectWeddingLayoutPreset,
  type WeddingLayoutPresetId,
  type WeddingMotionPresetId,
  type WeddingSafeZone,
  type WeddingTransformBlockId,
} from "./presentation";
import {
  defaultWeddingArtworkSettings,
  normalizeWeddingBackground,
  normalizeWeddingPoint,
} from "./upload";
import { localeDirection, type InvitationLocale } from "../i18n/locale";
import { useAppLocale } from "../i18n/app-locale";
import { weddingBuilderT } from "../i18n/wedding-builder";
import { DualHijriCalendar } from "../components/DualHijriCalendar";
import { formatDualDateSummary } from "../utils/saudiCalendar";

export { SAUDI_DAWAH_PRESETS, SAUDI_ETIQUETTE_OPTIONS };

export type WeddingEditorTab = "information" | "design" | "motion" | "more";
export type WeddingDirectEditTarget =
  | "principals"
  | "date-time"
  | "venue"
  | "occasion"
  | "hosts"
  | "opening"
  | "rsvp"
  | "etiquette"
  | "extra-notes"
  | "artwork"
  | "style"
  | null;

type StyleSubTab = "templates" | "background" | "fonts-color" | "intro-audio";

type WeddingContextualSheetProps = {
  isOpen: boolean;
  activeTab: WeddingEditorTab;
  directTarget: WeddingDirectEditTarget;
  event: WeddingEventData;
  onUpdate: (patch: Partial<WeddingEventData>) => void;
  onClose: () => void;
  onReplay?: () => void;
  onPreviewIntro?: () => void;
  isSettled?: boolean;
  onToggleSettled?: (settled: boolean) => void;
  selectedBlock?: WeddingTransformBlockId;
  onSelectBlock?: (id: WeddingTransformBlockId) => void;
  onOpenAddCustomBox?: () => void;
  onToggleCustomBlock?: (id: string) => void;
  onMoveCustomBlock?: (id: string, direction: -1 | 1) => void;
  onDeleteCustomBlock?: (id: string) => void;
};

function isStreamingMusicLink(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return (
      host.includes("spotify.com") ||
      host.includes("youtube.com") ||
      host.includes("youtu.be") ||
      host.includes("apple.com") ||
      host.includes("soundcloud.com")
    );
  } catch {
    return false;
  }
}

function isStreamingVideoLink(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return (
      host.includes("youtube.com") ||
      host.includes("youtu.be") ||
      host.includes("vimeo.com") ||
      host.includes("tiktok.com")
    );
  } catch {
    return false;
  }
}

export function WeddingContextualSheet({
  isOpen,
  activeTab,
  directTarget,
  event,
  onUpdate,
  onClose,
  onReplay,
  onPreviewIntro,
  isSettled = false,
  onToggleSettled,
  selectedBlock = "principals",
  onSelectBlock,
  onOpenAddCustomBox,
  onToggleCustomBlock,
  onMoveCustomBlock,
  onDeleteCustomBlock,
}: WeddingContextualSheetProps) {
  const { t, dir, locale } = useAppLocale();
  const w = (key: Parameters<typeof weddingBuilderT>[1]) => weddingBuilderT(locale, key);
  const contentDir = localeDirection(event.invitationLocale);
  const [styleTab, setStyleTab] = useState<StyleSubTab>("templates");
  const [customPhraseInput, setCustomPhraseInput] = useState("");
  const [showOptionalTiming, setShowOptionalTiming] = useState(
    Boolean(event.hijriDate || event.receptionTime || event.dinnerTime)
  );
  const [showOptionalWording, setShowOptionalWording] = useState(
    Boolean(event.customWording || event.mapUrl)
  );

  const [audioTesting, setAudioTesting] = useState(false);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioPreviewRef.current) {
        audioPreviewRef.current.pause();
        audioPreviewRef.current = null;
      }
    };
  }, []);

  const toggleAudioPreview = () => {
    if (!event.musicUrl) return;
    if (audioTesting && audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      setAudioTesting(false);
      return;
    }
    try {
      if (!audioPreviewRef.current) {
        audioPreviewRef.current = new Audio(event.musicUrl);
        audioPreviewRef.current.onended = () => setAudioTesting(false);
        audioPreviewRef.current.onerror = () => setAudioTesting(false);
      } else {
        audioPreviewRef.current.src = event.musicUrl;
      }
      audioPreviewRef.current
        .play()
        .then(() => setAudioTesting(true))
        .catch(() => setAudioTesting(false));
    } catch {
      setAudioTesting(false);
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const uploaded = event.visual.source === "uploaded-background";
  const visual = event.visual;
  const template =
    WeddingTemplateRegistry[event.templateId as WeddingVisualTemplateId] ??
    WeddingTemplateRegistry["soft-floral-garden"];
  const customization = template.allowedCustomization;

  const updateVisual = (patch: Partial<typeof visual>) => {
    onUpdate({ visual: { ...visual, ...patch } as typeof visual });
  };

  const updatePresentation = (patch: Partial<WeddingEventData["presentation"]>) => {
    onUpdate({ presentation: { ...event.presentation, ...patch } });
  };

  const updateStyle = (patch: Partial<WeddingEventData["style"]>) => {
    onUpdate({ style: { ...event.style, ...patch } });
  };

  const selectTemplate = (templateId: WeddingVisualTemplateId) => {
    const nextTemplate = WeddingTemplateRegistry[templateId];
    onUpdate({
      templateId,
      visual: { source: "template" },
      style: { ...nextTemplate.defaults },
      presentation: {
        ...event.presentation,
        layoutPresetId: nextTemplate.presentation.defaultLayoutPresetId,
        motionPresetId: nextTemplate.presentation.defaultMotionPresetId,
      },
    });
  };

  const uploadBackground = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setUploadError("");
    try {
      const normalized = await normalizeWeddingBackground(file);
      onUpdate({
        visual: {
          source: "uploaded-background",
          uploadedBackground: normalized,
          ...defaultWeddingArtworkSettings,
        },
      });
    } catch {
      setUploadError(w("uploadError"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const nudgeArtwork = (x: number, y: number) => {
    if (visual.source !== "uploaded-background") return;
    const next = normalizeWeddingPoint({
      x: visual.backgroundPosition.x + x,
      y: visual.backgroundPosition.y + y,
    });
    updateVisual({ backgroundPosition: next, focalPoint: next });
  };

  // Resolve title
  let sheetTitle = w(activeTab);
  if (directTarget === "principals") sheetTitle = w("namesSection");
  else if (directTarget === "date-time") sheetTitle = w("timingSection");
  else if (directTarget === "venue") sheetTitle = w("venueSection");
  else if (directTarget === "occasion" || directTarget === "opening") sheetTitle = w("wordingSection");
  else if (directTarget === "hosts") sheetTitle = w("hostsSection");
  else if (directTarget === "rsvp") sheetTitle = w("rsvpSection");
  else if (directTarget === "etiquette") sheetTitle = locale === "ar" ? "عبارات التنبيه" : "Etiquette & Phrases";
  else if (directTarget === "extra-notes") sheetTitle = locale === "ar" ? "ملاحظات إضافية" : "Extra Notes";
  else if (directTarget === "artwork") sheetTitle = w("artwork");
  else if (directTarget === "style") sheetTitle = locale === "ar" ? "المظهر والخلفية" : "Style & Background";

  return (
    <div
      className="wedding-sheet-wrapper"
      role="region"
      aria-label={sheetTitle}
      data-testid="wedding-contextual-sheet"
    >
      <div className="wedding-sheet-header">
        <div className="apple-sheet-handle mt-2 mb-1 sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3 px-5 pt-1 pb-3 border-b border-[#D4AF37]/25">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0C2D24] text-[#D4AF37]">
              <Sparkles size={14} aria-hidden="true" />
            </span>
            <h2 className="text-base font-bold text-[#0C2D24]">{sheetTitle}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              data-testid="button-sheet-done"
              className="focus-ring rounded-full bg-[#0C2D24] px-4 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#174839]"
            >
              {w("done")}
            </button>
            <button
              type="button"
              onClick={onClose}
              data-testid="button-sheet-close"
              aria-label={w("close")}
              className="focus-ring flex h-8 w-8 items-center justify-center rounded-full text-[#68615a] hover:bg-black/5"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      </div>

      <div className="wedding-sheet-body overflow-y-auto px-5 py-4 space-y-6 max-h-[60vh] sm:max-h-[70vh]">
        {/* ======================= TAB: INFORMATION OR DIRECT EDIT ======================= */}
        {(activeTab === "information" || (directTarget && directTarget !== "artwork" && directTarget !== "style")) && (
          <div className="space-y-5">
            {/* Language Selector */}
            {(!directTarget || directTarget === "principals") && (
              <div className="rounded-2xl border border-[#D4AF37]/35 bg-[#FFFDF9] p-3">
                <label className="wedding-locale-field flex items-center justify-between gap-3 text-xs font-semibold text-[#0C2D24]">
                  <span>{t("invitationLanguage")}</span>
                  <select
                    data-testid="select-wedding-invitation-locale"
                    value={event.invitationLocale}
                    onChange={(e) => onUpdate({ invitationLocale: e.target.value as InvitationLocale })}
                    className="qr-field-inline min-h-9 rounded-xl px-3 text-xs font-bold text-[#0C2D24]"
                  >
                    <option value="ar">{t("arabic")}</option>
                    <option value="en">{t("english")}</option>
                  </select>
                </label>
              </div>
            )}

            {/* Couple Names */}
            {(!directTarget || directTarget === "principals") && (
              <fieldset className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 shadow-2xs">
                <legend className="px-2 text-xs font-bold text-[#0C2D24]">{w("namesSection")}</legend>
                <div className="wedding-fields mt-2" dir={contentDir}>
                  <label className="is-wide">
                    <span>{w("invitationFormat")}</span>
                    <select
                      value={event.invitationVariant}
                      onChange={(e) => onUpdate({ invitationVariant: e.target.value as WeddingVariant })}
                      dir={localeDirection(locale)}
                    >
                      <option value="both">{w("both")}</option>
                      <option value="women">{w("women")}</option>
                      <option value="men">{w("men")}</option>
                      <option value="family">{w("family")}</option>
                      <option value="custom">{w("custom")}</option>
                    </select>
                  </label>

                  {event.invitationVariant !== "women" && (
                    <label>
                      <span>{w("groom")}</span>
                      <input
                        data-testid="input-edit-groom-name"
                        value={event.groomName}
                        onChange={(e) => onUpdate({ groomName: e.target.value })}
                        placeholder={locale === "ar" ? "فيصل" : "Faisal"}
                      />
                    </label>
                  )}

                  {event.invitationVariant !== "men" && (
                    <label>
                      <span>{w("bride")}</span>
                      <input
                        data-testid="input-edit-bride-name"
                        value={event.brideName}
                        onChange={(e) => onUpdate({ brideName: e.target.value })}
                        placeholder={locale === "ar" ? "ريم" : "Reem"}
                      />
                    </label>
                  )}

                  {event.invitationVariant === "family" && (
                    <label className="is-wide">
                      <span>{w("familyNames")}</span>
                      <input
                        value={event.familyNames}
                        onChange={(e) => onUpdate({ familyNames: e.target.value })}
                        placeholder={locale === "ar" ? "عائلتا آل سالم وآل ناصر" : "Al Salem & Al Nasser Families"}
                      />
                    </label>
                  )}
                </div>
              </fieldset>
            )}

            {/* Date Section */}
            {(!directTarget || directTarget === "date-time") && (
              <fieldset className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 shadow-2xs">
                {!directTarget && <legend className="px-2 text-xs font-bold text-[#0C2D24]">{w("dateSection")}</legend>}

                {/* Dual Hijri & Gregorian Calendar */}
                <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/80 p-3 mb-3">
                  <span className="block text-xs font-bold text-[#0C2D24] mb-2">
                    📅 {locale === 'ar' ? 'التقويم المزدوج (هجري وميلادي)' : 'Dual Hijri & Gregorian Calendar'}
                  </span>
                  <DualHijriCalendar
                    value={event.gregorianDate}
                    onChange={(greg: string) => {
                      const derivedHijri = deriveHijriDateFromGregorian(greg, locale) || formatDualDateSummary(greg, locale);
                      const derivedDay = deriveDayOfWeekFromGregorian(greg, locale) || "";
                      onUpdate({
                        gregorianDate: greg,
                        hijriDate: derivedHijri,
                        eventDay: derivedDay,
                        showHijriDate: true,
                      });
                    }}
                    locale={locale === 'ar' ? 'ar' : 'en'}
                  />
                </div>

                <div className="wedding-fields mt-2" dir={contentDir}>
                  <label>
                    <span>{w("gregorian")}</span>
                    <input
                      data-testid="input-edit-gregorian-date"
                      value={event.gregorianDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        const derivedHijri = val.trim() ? deriveHijriDateFromGregorian(val.trim(), locale) : "";
                        const derivedDay = val.trim() ? deriveDayOfWeekFromGregorian(val.trim(), locale) : "";
                        onUpdate({
                          gregorianDate: val,
                          ...(derivedHijri ? { hijriDate: derivedHijri } : {}),
                          ...(derivedDay ? { eventDay: derivedDay } : {}),
                        });
                      }}
                    />
                  </label>
                  <label>
                    <span>{w("hijri")}</span>
                    <input
                      data-testid="input-edit-hijri-date"
                      value={event.hijriDate}
                      onChange={(e) => onUpdate({ hijriDate: e.target.value })}
                    />
                  </label>
                  <label className="is-wide">
                    <span>{w("day")}</span>
                    <input
                      value={event.eventDay}
                      onChange={(e) => onUpdate({ eventDay: e.target.value })}
                      placeholder={locale === "ar" ? "الجمعة" : "Friday"}
                    />
                  </label>
                  <div className="is-wide flex items-center gap-2 pt-1">
                    <input
                      id="sheet-show-hijri"
                      data-testid="checkbox-sheet-show-hijri"
                      type="checkbox"
                      checked={event.showHijriDate !== false}
                      onChange={(e) => onUpdate({ showHijriDate: e.target.checked })}
                      className="h-4 w-4 rounded border-[#D4AF37] text-[#0C2D24] focus:ring-[#D4AF37] cursor-pointer"
                    />
                    <label htmlFor="sheet-show-hijri" className="text-xs font-semibold text-[#0C2D24] cursor-pointer select-none">
                      {w("showHijriOnInvitation")}
                    </label>
                  </div>
                </div>
              </fieldset>
            )}

            {/* Timing Section */}
            {(!directTarget || directTarget === "date-time") && (
              <fieldset className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 shadow-2xs">
                {!directTarget && <legend className="px-2 text-xs font-bold text-[#0C2D24]">{w("timingSection")}</legend>}

                {/* 1-Tap Saudi Wedding Timing Chips */}
                <div className="mb-3">
                  <span className="block text-[11px] font-bold text-[#8B7040] mb-1.5">
                    ⏰ {locale === 'ar' ? 'أوقات الزفاف السعودية الشائعة (الاستقبال / الحفل)' : 'Popular Saudi Wedding Timing'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {['بعد صلاة العشاء', '8:30 PM', '9:00 PM', '9:30 PM', '10:30 PM', '11:00 PM'].map((timeStr) => (
                      <button
                        key={timeStr}
                        type="button"
                        onClick={() => onUpdate({ startTime: timeStr })}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border transition ${
                          event.startTime === timeStr
                            ? 'bg-[#0C2D24] text-[#D4AF37] border-[#D4AF37]'
                            : 'bg-white/80 text-[#0C2D24] border-[#D4AF37]/40 hover:bg-[#D4AF37]/15'
                        }`}
                      >
                        {timeStr}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="wedding-fields mt-2" dir={contentDir}>
                  <label>
                    <span>{w("start")}</span>
                    <input
                      value={event.startTime}
                      onChange={(e) => onUpdate({ startTime: e.target.value })}
                      placeholder="8:00 PM"
                    />
                  </label>
                  <label>
                    <span>{w("reception")}</span>
                    <input
                      value={event.receptionTime}
                      onChange={(e) => onUpdate({ receptionTime: e.target.value })}
                    />
                  </label>
                  <label>
                    <span>{w("dinner")}</span>
                    <input
                      value={event.dinnerTime}
                      onChange={(e) => onUpdate({ dinnerTime: e.target.value })}
                    />
                  </label>
                </div>
              </fieldset>
            )}

            {/* Venue & Location */}
            {(!directTarget || directTarget === "venue") && (
              <fieldset className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 shadow-2xs">
                {!directTarget && <legend className="px-2 text-xs font-bold text-[#0C2D24]">{w("venueSection")}</legend>}
                <div className="wedding-fields mt-2" dir={contentDir}>
                  <label>
                    <span>{w("venue")}</span>
                    <input
                      data-testid="input-edit-venue"
                      value={event.venue}
                      onChange={(e) => onUpdate({ venue: e.target.value })}
                      placeholder={locale === "ar" ? "قاعة النخيل" : "The Grand Ballroom"}
                    />
                  </label>
                  <label>
                    <span>{w("city")}</span>
                    <input
                      data-testid="input-edit-city"
                      value={event.city}
                      onChange={(e) => onUpdate({ city: e.target.value })}
                      placeholder={locale === "ar" ? "الرياض" : "Riyadh"}
                    />
                  </label>
                  <label className="is-wide">
                    <span>{w("map")}</span>
                    <input
                      value={event.mapUrl}
                      onChange={(e) => onUpdate({ mapUrl: e.target.value })}
                      placeholder="https://maps.google.com/..."
                      dir="ltr"
                    />
                  </label>
                </div>
              </fieldset>
            )}

            {/* Wording & Hosts */}
            {(!directTarget || directTarget === "occasion" || directTarget === "opening" || directTarget === "hosts") && (
              <fieldset className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 shadow-2xs">
                {!directTarget && <legend className="px-2 text-xs font-bold text-[#0C2D24]">{w("wordingSection")}</legend>}

                {/* 5 1-Tap Saudi Da'wah Presets */}
                <div className="mb-3">
                  <span className="block text-[11px] font-bold text-[#8B7040] mb-1.5">
                    📜 {locale === 'ar' ? 'ديباجات زفاف ملكية جاهزة (بنقرة واحدة)' : 'Royal Saudi Wedding Da\'wah Presets'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {SAUDI_DAWAH_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onUpdate({
                            openingWording: locale === 'ar' ? preset.openingAr : preset.openingEn,
                            invitationWording: locale === 'ar' ? preset.invitationAr : preset.invitationEn,
                          });
                        }}
                        className="rounded-full px-2.5 py-1 text-[11px] font-semibold border border-[#D4AF37]/50 bg-white/80 text-[#0C2D24] hover:bg-[#D4AF37]/20 transition"
                      >
                        ✨ {locale === 'ar' ? preset.nameAr : preset.nameEn}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 1-Tap Saudi Wedding Etiquette Badges */}
                {(!directTarget || directTarget === "occasion") && (
                  <div className="mb-3 pt-2 border-t border-[#D4AF37]/20 space-y-3" data-testid="wedding-etiquette-editor">
                    <div className="flex items-center justify-between gap-2">
                      <span className="block text-[11px] font-bold text-[#8B7040]">
                        {locale === "ar" ? "عبارات التنبيه وملاحظات الدعوة" : "Wedding Etiquette & Phrases"}
                      </span>
                      {(event.etiquetteBadges ?? []).length > 0 && (
                        <button
                          type="button"
                          onClick={() => onUpdate({ etiquetteBadges: [] })}
                          data-testid="button-etiquette-hide-all"
                          className="text-[11px] font-bold text-[#8c302b] hover:underline"
                        >
                          {locale === "ar" ? "إخفاء الكل" : "Hide All"}
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {WEDDING_ETIQUETTE_PRESETS.map((preset) => {
                        const active = (event.etiquetteBadges || []).includes(preset.ar);
                        return (
                          <button
                            key={preset.ar}
                            type="button"
                            data-testid={`etiquette-preset-${preset.ar}`}
                            onClick={() => {
                              const current = event.etiquetteBadges || [];
                              const next = active
                                ? current.filter((b) => b !== preset.ar)
                                : [...current, preset.ar];
                              onUpdate({ etiquetteBadges: next });
                            }}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border transition flex items-center gap-1 ${
                              active
                                ? "bg-[#0C2D24] text-[#D4AF37] border-[#D4AF37]"
                                : "bg-white/80 text-[#0C2D24] border-[#D4AF37]/40 hover:bg-[#D4AF37]/15"
                            }`}
                          >
                            {active && <Check size={11} />}
                            <span>{locale === "ar" ? preset.ar : `${preset.en} (${preset.ar})`}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Active Phrases Inline Edit + Delete */}
                    {(event.etiquetteBadges ?? []).length > 0 && (
                      <div className="space-y-2">
                        {(event.etiquetteBadges ?? []).map((phrase, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={phrase}
                              data-testid={`input-etiquette-phrase-${idx}`}
                              onChange={(e) => {
                                const next = [...(event.etiquetteBadges ?? [])];
                                next[idx] = e.target.value;
                                onUpdate({ etiquetteBadges: next });
                              }}
                              className="w-full min-w-0 max-w-full box-border rounded-xl border border-[#d1c7b7] bg-white px-3 py-2 text-xs text-[#17251f]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const next = (event.etiquetteBadges ?? []).filter((_, i) => i !== idx);
                                onUpdate({ etiquetteBadges: next });
                              }}
                              data-testid={`button-remove-etiquette-${idx}`}
                              aria-label={locale === "ar" ? "حذف العبارة" : "Remove phrase"}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-black/10 bg-white text-[#8c302b] hover:bg-[#8c302b]/10"
                            >
                              <X size={14} aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Add Custom Phrase */}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={customPhraseInput}
                        onChange={(e) => setCustomPhraseInput(e.target.value)}
                        placeholder={locale === "ar" ? "أضف عبارة مخصصة..." : "Add custom phrase..."}
                        data-testid="input-custom-etiquette"
                        className="w-full min-w-0 max-w-full box-border rounded-xl border border-[#d1c7b7] bg-white px-3 py-2 text-xs text-[#17251f]"
                      />
                      <button
                        type="button"
                        disabled={!customPhraseInput.trim()}
                        data-testid="button-add-custom-etiquette"
                        onClick={() => {
                          const trimmed = customPhraseInput.trim();
                          if (!trimmed) return;
                          onUpdate({ etiquetteBadges: [...(event.etiquetteBadges ?? []), trimmed] });
                          setCustomPhraseInput("");
                        }}
                        className="shrink-0 rounded-xl bg-[#0C2D24] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-40"
                      >
                        {locale === "ar" ? "إضافة" : "Add"}
                      </button>
                    </div>
                  </div>
                )}

                <div className="wedding-fields mt-2" dir={contentDir}>
                  <label className="is-wide">
                    <span>{w("opening")}</span>
                    <input
                      value={event.openingWording}
                      onChange={(e) => onUpdate({ openingWording: e.target.value })}
                    />
                  </label>
                  <label className="is-wide">
                    <span>{w("invitationWording")}</span>
                    <input
                      value={event.invitationWording}
                      onChange={(e) => onUpdate({ invitationWording: e.target.value })}
                    />
                  </label>
                  <label className="is-wide">
                    <span>{w("hosts")}</span>
                    <input
                      value={event.hostNames}
                      onChange={(e) => onUpdate({ hostNames: e.target.value })}
                    />
                  </label>

                  {event.invitationVariant === "custom" && (
                    <label className="is-wide">
                      <span>{w("customArabic")}</span>
                      <textarea
                        value={event.customWording}
                        onChange={(e) => onUpdate({ customWording: e.target.value })}
                        rows={3}
                      />
                    </label>
                  )}
                </div>
              </fieldset>
            )}

            {/* Focused Etiquette Sheet when opened directly */}
            {directTarget === "etiquette" && (
              <fieldset className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 shadow-2xs space-y-3" data-testid="wedding-etiquette-sheet-fieldset">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0C2D24]">
                    {locale === "ar" ? "عبارات التنبيه وملاحظات الدعوة" : "Wedding Etiquette & Phrases"}
                  </span>
                  {(event.etiquetteBadges ?? []).length > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdate({ etiquetteBadges: [] })}
                      className="text-xs font-bold text-[#8c302b] hover:underline"
                    >
                      {locale === "ar" ? "إخفاء الكل" : "Hide All"}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {WEDDING_ETIQUETTE_PRESETS.map((preset) => {
                    const active = (event.etiquetteBadges || []).includes(preset.ar);
                    return (
                      <button
                        key={preset.ar}
                        type="button"
                        onClick={() => {
                          const current = event.etiquetteBadges || [];
                          const next = active
                            ? current.filter((b) => b !== preset.ar)
                            : [...current, preset.ar];
                          onUpdate({ etiquetteBadges: next });
                        }}
                        className={`rounded-full px-2.5 py-1.5 text-[11px] font-semibold border transition flex items-center gap-1 ${
                          active
                            ? "bg-[#0C2D24] text-[#D4AF37] border-[#D4AF37]"
                            : "bg-white text-[#0C2D24] border-[#D4AF37]/40 hover:bg-[#D4AF37]/15"
                        }`}
                      >
                        {active && <Check size={11} />}
                        <span>{locale === "ar" ? preset.ar : `${preset.en} (${preset.ar})`}</span>
                      </button>
                    );
                  })}
                </div>

                {(event.etiquetteBadges ?? []).length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#D4AF37]/15">
                    {(event.etiquetteBadges ?? []).map((phrase, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={phrase}
                          onChange={(e) => {
                            const next = [...(event.etiquetteBadges ?? [])];
                            next[idx] = e.target.value;
                            onUpdate({ etiquetteBadges: next });
                          }}
                          className="w-full min-w-0 max-w-full box-border rounded-xl border border-[#d1c7b7] bg-white px-3 py-2 text-xs text-[#17251f]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = (event.etiquetteBadges ?? []).filter((_, i) => i !== idx);
                            onUpdate({ etiquetteBadges: next });
                          }}
                          aria-label={locale === "ar" ? "حذف العبارة" : "Remove phrase"}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-black/10 bg-white text-[#8c302b]"
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={customPhraseInput}
                    onChange={(e) => setCustomPhraseInput(e.target.value)}
                    placeholder={locale === "ar" ? "أضف عبارة مخصصة..." : "Add custom phrase..."}
                    className="w-full min-w-0 max-w-full box-border rounded-xl border border-[#d1c7b7] bg-white px-3 py-2 text-xs text-[#17251f]"
                  />
                  <button
                    type="button"
                    disabled={!customPhraseInput.trim()}
                    onClick={() => {
                      const trimmed = customPhraseInput.trim();
                      if (!trimmed) return;
                      onUpdate({ etiquetteBadges: [...(event.etiquetteBadges ?? []), trimmed] });
                      setCustomPhraseInput("");
                    }}
                    className="shrink-0 rounded-xl bg-[#0C2D24] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-40"
                  >
                    {locale === "ar" ? "إضافة" : "Add"}
                  </button>
                </div>
              </fieldset>
            )}

            {/* RSVP Rules */}
            {(!directTarget || directTarget === "rsvp") && (
              <fieldset className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 shadow-2xs min-w-0 max-w-full">
                <legend className="px-2 text-xs font-bold text-[#0C2D24]">{t("rsvpRules")}</legend>
                <div className="wedding-fields mt-2" dir={contentDir}>
                  <label className="is-wide">
                    <span>{w("deadline")}</span>
                    <input
                      value={event.rsvpDeadline}
                      onChange={(e) => onUpdate({ rsvpDeadline: e.target.value })}
                      placeholder={locale === "ar" ? "يرجى التأكيد قبل 10 مايو" : "Please confirm by May 10"}
                    />
                  </label>
                  <label className="is-wide">
                    <span>{locale === "ar" ? "الحد الأقصى للمرافقين" : "Companion / Plus-One Limit"}</span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={event.rsvpCompanionLimit ?? 2}
                      onChange={(e) => onUpdate({ rsvpCompanionLimit: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })}
                    />
                  </label>
                  <label className="is-wide flex items-center justify-between gap-3 rounded-xl border border-black/10 bg-white px-3 py-2 text-xs font-semibold text-[#0C2D24]">
                    <span>{locale === "ar" ? "السماح بملاحظات الضيوف" : "Allow guest notes"}</span>
                    <input
                      type="checkbox"
                      checked={event.rsvpNotesEnabled !== false}
                      onChange={(e) => onUpdate({ rsvpNotesEnabled: e.target.checked })}
                      className="h-4 w-4 shrink-0"
                    />
                  </label>
                  <label className="is-wide">
                    <span>{locale === "ar" ? "رسالة تأكيد الحضور" : "Confirmation message"}</span>
                    <input
                      value={event.rsvpConfirmationMessage ?? ""}
                      onChange={(e) => onUpdate({ rsvpConfirmationMessage: e.target.value })}
                      placeholder={locale === "ar" ? "شكراً لتأكيد حضوركم، نسعد بلقائكم" : "Thank you for confirming — we look forward to seeing you"}
                    />
                  </label>
                </div>
              </fieldset>
            )}
          </div>
        )}

        {/* ======================= TAB: DESIGN / 4-TAB STYLE & BACKGROUND ======================= */}
        {(activeTab === "design" || directTarget === "artwork" || directTarget === "style") && (
          <div className="space-y-5">
            {/* 4-Tab Apple Segmented Control */}
            <div
              role="tablist"
              aria-label={locale === "ar" ? "المظهر والخلفية" : "Style & Background"}
              className="grid grid-cols-4 gap-1 rounded-2xl bg-black/[0.05] p-1 border border-black/[0.04]"
              data-testid="style-sheet-tabs"
            >
              {(
                [
                  { id: "templates", labelAr: "القوالب", labelEn: "Templates" },
                  { id: "background", labelAr: "الخلفية", labelEn: "Background" },
                  { id: "fonts-color", labelAr: "الخط والألوان", labelEn: "Fonts & Color" },
                  { id: "intro-audio", labelAr: "المقدمة والصوت", labelEn: "Intro & Audio" },
                ] as const
              ).map((tab) => {
                const active = styleTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`style-tab-${tab.id}`}
                    onClick={() => setStyleTab(tab.id)}
                    className={`apple-press min-h-9 rounded-xl px-1.5 py-1.5 text-[11px] font-bold transition ${
                      active
                        ? "bg-white text-[#0C2D24] shadow-xs"
                        : "text-[#5A6560] hover:text-[#0C2D24]"
                    }`}
                  >
                    {locale === "ar" ? tab.labelAr : tab.labelEn}
                  </button>
                );
              })}
            </div>

            {/* 1. Templates Tab */}
            {styleTab === "templates" && (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#8B7040] mb-3">
                  {w("chooseTemplate")}
                </h3>
                <div className="wedding-template-list">
                  {Object.values(WeddingTemplateRegistry).map((tmpl) => (
                    <button
                      key={tmpl.id}
                      type="button"
                      className={!uploaded && event.templateId === tmpl.id ? "is-selected" : ""}
                      onClick={() => selectTemplate(tmpl.id as WeddingVisualTemplateId)}
                      aria-pressed={!uploaded && event.templateId === tmpl.id}
                    >
                      <span className={`wedding-template-swatch wedding-template-swatch--${tmpl.id}`}>
                        <i />
                        <i />
                        <i />
                      </span>
                      <span>
                        <b>{locale === "ar" ? tmpl.nameAr : tmpl.name}</b>
                        <small>{locale === "ar" ? tmpl.name : tmpl.nameAr} · {w("readyTemplate")}</small>
                      </span>
                      {!uploaded && event.templateId === tmpl.id && <Check size={16} />}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 2. Background Tab */}
            {styleTab === "background" && (
              <div className="space-y-4">
                <label
                  className={`wedding-upload-card cursor-pointer select-none relative ${uploaded ? "is-selected" : ""} ${uploading ? "opacity-60 pointer-events-none" : ""}`}
                  data-testid="upload-background-card"
                >
                  <input
                    ref={fileInputRef}
                    className="sr-only"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/*,.jpg,.jpeg,.png,.webp"
                    disabled={uploading}
                    aria-label={w("uploadBackground")}
                    onChange={(e) => void uploadBackground(e.target.files?.[0])}
                  />
                  <span className="wedding-template-swatch wedding-template-swatch--upload overflow-hidden">
                    {uploading ? (
                      <span className="inline-block animate-spin text-[#D4AF37]">⏳</span>
                    ) : uploaded && visual.source === "uploaded-background" ? (
                      <img
                        src={visual.uploadedBackground.dataUrl}
                        alt="Preview"
                        className="h-full w-full object-cover rounded"
                      />
                    ) : (
                      <ImagePlus aria-hidden="true" size={20} />
                    )}
                  </span>
                  <span>
                    <b>{w(uploading ? "preparingImage" : uploaded ? "replaceBackground" : "customBackground")}</b>
                    <small>
                      {uploaded && visual.source === "uploaded-background"
                        ? visual.uploadedBackground.fileName
                        : w("imageOnly")}
                    </small>
                  </span>
                  {uploaded && <Check aria-hidden="true" size={16} />}
                </label>

                {uploadError && <p className="wedding-upload-error mt-2" role="alert">{uploadError}</p>}

                {uploaded && (
                  <button
                    type="button"
                    className="wedding-remove-background mt-1 text-xs text-[#8c302b] flex items-center gap-1.5 font-semibold hover:underline"
                    onClick={() => onUpdate({ visual: { source: "template" } })}
                  >
                    <Trash2 size={14} aria-hidden="true" /> {w("removeBackground")}
                  </button>
                )}

                {/* 9:16 Video Background URL */}
                <div className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 space-y-2">
                  <label className="block text-xs font-bold text-[#0C2D24]">
                    {locale === "ar" ? "رابط فيديو الخلفية (MP4 / 9:16)" : "9:16 Background Video URL (MP4)"}
                    <input
                      type="url"
                      dir="ltr"
                      value={event.videoUrl ?? ""}
                      onChange={(e) => onUpdate({ videoUrl: e.target.value })}
                      placeholder="https://.../wedding-bg.mp4"
                      className="mt-1.5 w-full min-w-0 max-w-full box-border rounded-xl border border-[#d1c7b7] bg-white px-3 py-2 text-xs text-[#17251f]"
                    />
                  </label>
                </div>

                {/* Decorative Frame / Arch Toggle */}
                <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 cursor-pointer">
                  <div>
                    <span className="block text-xs font-bold text-[#0C2D24]">
                      {locale === "ar" ? "إظهار الإطار الزخرفي للبطاقة" : "Show Decorative Frame / Arch"}
                    </span>
                    <span className="block text-[11px] text-[#756F66]">
                      {locale === "ar" ? "أوقفه إذا رفعت تصميماً جاهزاً بإطاره الخاص" : "Turn off if uploading a pre-designed custom card"}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={!event.style.hideDecorativeFrame}
                    onChange={(e) => updateStyle({ hideDecorativeFrame: !e.target.checked })}
                    data-testid="toggle-decorative-frame"
                    className="h-4 w-4 shrink-0 accent-[#0C2D24]"
                  />
                </label>

                {/* Readability Dimmer / Scrim Slider */}
                <div className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#68615a]">
                      {locale === "ar" ? "تعتيم الخلفية لسهولة القراءة" : "Readability Dimmer (Background Scrim)"}
                    </span>
                    <span className="font-bold text-[#0C2D24]">
                      {Math.round((event.style.backgroundOverlayOpacity ?? 0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="0.75"
                    step="0.05"
                    value={event.style.backgroundOverlayOpacity ?? 0}
                    onChange={(e) => updateStyle({ backgroundOverlayOpacity: Number(e.target.value) })}
                    className="w-full accent-[#0C2D24]"
                    data-testid="slider-readability-dimmer"
                  />
                </div>
              </div>
            )}

            {/* 3. Fonts & Color Tab */}
            {styleTab === "fonts-color" && (
              <div className="space-y-4">
                <section className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 shadow-2xs space-y-4">
                  {!uploaded && customization.backgrounds.length > 0 && (
                    <div>
                      <span className="block text-xs font-semibold text-[#68615a] mb-2">{w("background")}</span>
                      <div className="wedding-color-options">
                        {customization.backgrounds.map((color) => (
                          <button
                            key={color}
                            type="button"
                            style={{ backgroundColor: color }}
                            className={event.style.backgroundColor === color ? "is-selected" : ""}
                            onClick={() => updateStyle({ backgroundColor: color })}
                            aria-label={`${w("background")} ${color}`}
                            aria-pressed={event.style.backgroundColor === color}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <span className="block text-xs font-semibold text-[#68615a] mb-2">{w("headingColor")}</span>
                    <div className="wedding-color-options flex-wrap">
                      {(customization.accents.length > 0 ? customization.accents : ["#D4AF37", "#8B7040", "#0C2D24", "#D8A48F", "#FAF6F0"]).map((color) => (
                        <button
                          key={color}
                          type="button"
                          style={{ backgroundColor: color }}
                          className={event.style.accentColor === color ? "is-selected" : ""}
                          onClick={() => updateStyle({ accentColor: color })}
                          aria-label={`${w("headingColor")} ${color}`}
                          aria-pressed={event.style.accentColor === color}
                        />
                      ))}
                    </div>
                  </div>

                  {!uploaded && customization.floralThemes.length > 0 && (
                    <div>
                      <label className="text-xs font-semibold text-[#68615a] block mb-1">
                        {w("flowers")}
                      </label>
                      <select
                        value={event.style.floralTheme}
                        onChange={(e) => updateStyle({ floralTheme: e.target.value as FloralTheme })}
                        className="qr-field-inline min-h-11 w-full rounded-xl px-3 text-xs"
                      >
                        {customization.floralThemes.map((key) => (
                          <option key={key} value={key}>
                            {floralThemes[key].name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="text-xs font-semibold text-[#68615a] block mb-1">
                        {w("namesFont")}
                      </label>
                      <select
                        value={event.style.displayFont}
                        onChange={(e) => updateStyle({ displayFont: e.target.value as ArabicFont })}
                        className="qr-field-inline min-h-11 w-full rounded-xl px-3 text-xs font-semibold"
                      >
                        {customization.fonts.map((key) => (
                          <option key={key} value={key}>
                            {weddingFonts[key].name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-[#68615a] block mb-1">
                        {w("infoFont")}
                      </label>
                      <select
                        value={event.style.bodyFont}
                        onChange={(e) => updateStyle({ bodyFont: e.target.value as ArabicFont })}
                        className="qr-field-inline min-h-11 w-full rounded-xl px-3 text-xs"
                      >
                        {customization.fonts.map((key) => (
                          <option key={key} value={key}>
                            {weddingFonts[key].name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* 4. Intro & Audio Tab */}
            {styleTab === "intro-audio" && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#D4AF37]/35 bg-white/70 p-4 shadow-2xs space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-bold text-[#0C2D24]">
                        {locale === "ar" ? "ظرف الفخامة بختم الشمع (3D)" : "3D Envelope Intro"}
                      </h4>
                      <p className="mt-0.5 text-[11px] text-[#756F66]">
                        {locale === "ar" ? "يفتحه الضيف بلمسة قبل عرض البطاقة" : "Interactive wax seal envelope opener"}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(event.enableEnvelopeOpener)}
                      onChange={(e) => onUpdate({ enableEnvelopeOpener: e.target.checked })}
                      data-testid="toggle-envelope-opener"
                      className="h-4 w-4 shrink-0 accent-[#0C2D24]"
                    />
                  </div>

                  {onPreviewIntro && (
                    <button
                      type="button"
                      onClick={onPreviewIntro}
                      data-testid="button-preview-intro"
                      className="apple-press flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#0C2D24] px-4 text-xs font-bold text-white"
                    >
                      <Play size={14} aria-hidden="true" />
                      <span>{locale === "ar" ? "معاينة المقدمة" : "Preview Intro"}</span>
                    </button>
                  )}

                  <div className="pt-2 border-t border-[#F0EBE1]">
                    <label className="block text-xs font-bold text-[#0C2D24]">
                      {locale === "ar" ? "موسيقى الخلفية / الزفة (MP3)" : "Background Music / Zaffa (MP3 URL)"}
                      <input
                        type="url"
                        dir="ltr"
                        value={event.musicUrl}
                        onChange={(e) => onUpdate({ musicUrl: e.target.value })}
                        placeholder="https://.../zaffa.mp3"
                        className="mt-1.5 w-full min-w-0 max-w-full box-border rounded-xl border border-[#d1c7b7] bg-white px-3 py-2 text-xs text-[#17251f]"
                      />
                    </label>
                  </div>

                  <label className="flex items-center justify-between gap-3 pt-2 border-t border-[#F0EBE1] cursor-pointer">
                    <div>
                      <span className="block text-xs font-bold text-[#0C2D24]">
                        {locale === "ar" ? "إخفاء شعار QuickRSVP" : "White-Label (Hide Branding)"}
                      </span>
                      <span className="block text-[11px] text-[#756F66]">
                        {locale === "ar" ? "إخفاء توقيع المنصة أسفل الدعوة" : "Hide QuickRSVP footer on guest links"}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(event.hideBranding)}
                      onChange={(e) => onUpdate({ hideBranding: e.target.checked })}
                      data-testid="toggle-white-label"
                      className="h-4 w-4 shrink-0 accent-[#0C2D24]"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ======================= EXTRA NOTES MANAGER SHEET ======================= */}
        {directTarget === "extra-notes" && (
          <div className="space-y-4" data-testid="wedding-extra-notes-manager">
            <div className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 space-y-2">
              <label className="block text-xs font-bold text-[#0C2D24]">
                {locale === "ar" ? "عنوان زر الملاحظات على البطاقة" : "Card Button Label"}
                <input
                  type="text"
                  value={event.extraNotesLabel ?? ""}
                  onChange={(e) => onUpdate({ extraNotesLabel: e.target.value })}
                  placeholder={locale === "ar" ? "ملاحظات إضافية" : "Extra Notes"}
                  className="mt-1.5 w-full min-w-0 max-w-full box-border rounded-xl border border-[#d1c7b7] bg-white px-3 py-2 text-xs text-[#17251f]"
                />
              </label>
              <p className="text-[11px] text-[#756F66]">
                {locale === "ar"
                  ? "يظهر هذا الزر داخل بطاقة الزفاف فقط عند وجود صندوق مفعّل واحد على الأقل."
                  : "Shown inside the wedding card only when at least 1 custom box is enabled."}
              </p>
            </div>

            {(event.customBlocks ?? []).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D4AF37]/50 bg-white/60 p-6 text-center text-xs text-[#5A6560]">
                {locale === "ar" ? "لا توجد ملاحظات إضافية بعد" : "No custom boxes yet"}
              </div>
            ) : (
              <div className="space-y-2.5">
                {(event.customBlocks ?? []).map((box, idx) => (
                  <div
                    key={box.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-black/10 bg-white p-3 shadow-2xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[#0C2D24]">{box.title}</p>
                      {box.body && <p className="truncate text-[11px] text-[#5A6560]">{box.body}</p>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onMoveCustomBlock?.(box.id, -1)}
                        disabled={idx === 0}
                        aria-label={t("moveUp")}
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-black/10 disabled:opacity-30"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveCustomBlock?.(box.id, 1)}
                        disabled={idx === (event.customBlocks?.length ?? 0) - 1}
                        aria-label={t("moveDown")}
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-black/10 disabled:opacity-30"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleCustomBlock?.(box.id)}
                        className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold ${
                          box.enabled ? "bg-[#EBF5F0] text-[#1B6344]" : "bg-black/5 text-[#5A6560]"
                        }`}
                      >
                        {box.enabled ? (locale === "ar" ? "ظاهر" : "On") : (locale === "ar" ? "مخفي" : "Off")}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCustomBlock?.(box.id)}
                        aria-label={t("delete")}
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-black/10 text-[#8c302b]"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {onOpenAddCustomBox && (
              <button
                type="button"
                onClick={onOpenAddCustomBox}
                data-testid="button-add-extra-note-box"
                className="apple-press flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#0C2D24] px-4 text-xs font-bold text-white shadow-sm"
              >
                <span>{locale === "ar" ? "+ إضافة صندوق مخصص" : "+ Add Custom Box"}</span>
              </button>
            )}
          </div>
        )}

        {/* ======================= TAB: MORE ======================= */}
        {activeTab === "more" && directTarget !== "extra-notes" && (
          <div className="space-y-6">
            {/* 3D Couple Monogram Wax Seal Envelope */}
            <div className="rounded-2xl border border-[#D4AF37]/35 bg-white/70 p-4 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#8B7040]">
                    {locale === "ar" ? "ظرف الفخامة بختم الشمع الملكي (3D)" : "Luxury 3D Wax Seal Envelope"}
                  </h4>
                  <p className="mt-1 text-xs text-[#756F66]">
                    {locale === "ar"
                      ? "ظرف فاخر بختم شمعي يفتحه الضيف بلمسة قبل عرض بطاقة الزفاف"
                      : "Interactive royal envelope with couple monogram wax seal opening experience"}
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={event.enableEnvelopeOpener !== false}
                    onChange={(e) => onUpdate({ enableEnvelopeOpener: e.target.checked })}
                    data-testid="toggle-envelope-opener"
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0C2D24]"></div>
                </label>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#F0EBE1]">
                <div>
                  <span className="text-xs font-bold text-[#0C2D24]">
                    {locale === "ar" ? "إخفاء شعار QuickRSVP (باقة رويال / المنظمين)" : "White-Label Mode (Royal / Planners)"}
                  </span>
                  <p className="text-[11px] text-[#68615a]">
                    {locale === "ar" ? "إخفاء توقيع المنصة أسفل الدعوة العامة" : "Hide QuickRSVP attribution footer on guest links"}
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(event.hideBranding)}
                    onChange={(e) => onUpdate({ hideBranding: e.target.checked })}
                    data-testid="toggle-white-label"
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0C2D24]"></div>
                </label>
              </div>

              {event.enableEnvelopeOpener !== false && (
                <div className="pt-2 border-t border-[#F0EBE1] space-y-2">
                  <label htmlFor="input-wax-seal-monogram" className="block text-xs font-semibold text-[#68615a]">
                    {locale === "ar" ? "نقش الختم الشمعي (حرفان أو رمز)" : "Wax Seal Monogram (2 letters or symbol)"}
                  </label>
                  <input
                    id="input-wax-seal-monogram"
                    type="text"
                    value={event.waxSealMonogram || ""}
                    onChange={(e) => onUpdate({ waxSealMonogram: e.target.value })}
                    placeholder={
                      event.groomName && event.brideName
                        ? `${event.groomName.trim().charAt(0)} & ${event.brideName.trim().charAt(0)}`
                        : "ف & ر"
                    }
                    data-testid="input-wax-seal-monogram"
                    maxLength={10}
                    className="qr-field-inline min-h-11 w-full rounded-xl px-3 text-xs font-bold text-center tracking-wider"
                  />
                  <p className="text-[11px] text-[#756F66]">
                    {locale === "ar"
                      ? "مثال: ف & ر (فيصل وريم) أو F&R ليتم نقشها ثلاثية الأبعاد على الختم الشمعي"
                      : "Example: F&R or couple initials embossed directly on the 3D wax seal"}
                  </p>
                </div>
              )}
            </div>

            {/* Layout Preset selection */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#8B7040] mb-3">
                {w("layout")}
              </h3>
              <div className="grid gap-2.5">
                {template.presentation.supportedLayoutPresetIds.map((id) => {
                  const preset = WeddingLayoutPresets[id];
                  const selected = event.presentation.layoutPresetId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`flex flex-col sm:flex-row items-stretch sm:items-start gap-3 p-3 rounded-2xl border text-start transition min-h-[44px] ${
                        selected
                          ? "border-[#0C2D24] bg-[#0C2D24]/5 shadow-sm"
                          : "border-[#D4AF37]/30 bg-white hover:border-[#0C2D24]"
                      }`}
                      onClick={() =>
                        updatePresentation(selectWeddingLayoutPreset(event.presentation, id))
                      }
                      aria-pressed={selected}
                    >
                      <span className={`wedding-layout-diagram wedding-layout-diagram--${id} w-16 h-12 shrink-0 self-center sm:self-start`}>
                        <i />
                        <i />
                        <i />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-xs font-bold text-[#0C2D24] break-words">
                            {locale === "ar" ? preset.nameAr : preset.name}
                          </strong>
                          {selected && <Check size={16} className="text-[#0C2D24] shrink-0" />}
                        </div>
                        <p className="mt-1 text-[10px] text-[#756F66] break-words">
                          {locale === "ar" ? preset.descriptionAr : preset.name}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Music & Video */}
            <div className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 shadow-2xs space-y-4">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#8B7040]">
                  {w("musicAndVideo")}
                </h4>
                <p className="mt-1 text-xs text-[#756F66]">
                  {w("musicAndVideoDesc")}
                </p>
              </div>

              {/* Background Music */}
              <div className="space-y-2 pt-1 border-t border-[#F0EBE1]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#68615a]">{w("musicUrlLabel")}</span>
                  <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${event.musicUrl ? "text-[#0C2D24]" : "text-[#756F66]"}`}>
                    <span className={`h-2 w-2 rounded-full ${event.musicUrl ? "bg-[#0C2D24]" : "bg-[#D1C7B7]"}`} />
                    {event.musicUrl ? w("audioConfigured") : w("noAudioConfigured")}
                  </span>
                </div>

                <input
                  value={event.musicUrl}
                  onChange={(e) => onUpdate({ musicUrl: e.target.value })}
                  placeholder="https://.../music.mp3"
                  dir="ltr"
                  className="qr-field-inline min-h-11 w-full rounded-xl px-3 text-xs"
                />

                {isStreamingMusicLink(event.musicUrl) && (
                  <div className="flex items-start gap-2 rounded-xl bg-[#b4534b]/10 p-2.5 text-xs text-[#8c302b]" role="alert">
                    <AlertCircle size={15} className="shrink-0 mt-0.5 text-[#8c302b]" />
                    <span>{w("streamingWarning")}</span>
                  </div>
                )}

                {event.musicUrl && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={toggleAudioPreview}
                      className="qr-button qr-button--secondary text-xs inline-flex items-center gap-1.5"
                    >
                      {audioTesting ? <Pause size={13} /> : <Play size={13} />}
                      <span>{audioTesting ? w("pauseAudio") : w("previewAudio")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (audioPreviewRef.current) audioPreviewRef.current.pause();
                        setAudioTesting(false);
                        onUpdate({ musicUrl: "" });
                      }}
                      className="qr-button qr-button--danger text-xs inline-flex items-center gap-1.5"
                    >
                      <Trash2 size={13} />
                      <span>{w("removeAudio")}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Background Video */}
              <div className="space-y-2 pt-2 border-t border-[#F0EBE1]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#68615a]">{w("videoUrlLabel")}</span>
                  <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${event.backgroundMediaUrl ? "text-[#0C2D24]" : "text-[#756F66]"}`}>
                    <span className={`h-2 w-2 rounded-full ${event.backgroundMediaUrl ? "bg-[#0C2D24]" : "bg-[#D1C7B7]"}`} />
                    {event.backgroundMediaUrl ? w("videoConfigured") : w("noVideoConfigured")}
                  </span>
                </div>

                <input
                  value={event.backgroundMediaUrl || event.videoUrl || ""}
                  onChange={(e) => onUpdate({ backgroundMediaUrl: e.target.value, videoUrl: e.target.value })}
                  placeholder="https://.../video.mp4"
                  dir="ltr"
                  className="qr-field-inline min-h-11 w-full rounded-xl px-3 text-xs"
                />

                {isStreamingVideoLink(event.backgroundMediaUrl || event.videoUrl || "") && (
                  <div className="flex items-start gap-2 rounded-xl bg-[#b4534b]/10 p-2.5 text-xs text-[#8c302b]" role="alert">
                    <AlertCircle size={15} className="shrink-0 mt-0.5 text-[#8c302b]" />
                    <span>{w("streamingWarning")}</span>
                  </div>
                )}

                {(event.backgroundMediaUrl || event.videoUrl) && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onUpdate({ backgroundMediaUrl: "", videoUrl: "" })}
                      className="qr-button qr-button--danger text-xs inline-flex items-center gap-1.5"
                    >
                      <Trash2 size={13} />
                      <span>{w("removeVideo")}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Overall Content Scale & Position - Move all content */}
            <div className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 shadow-2xs space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#8B7040]">
                {w("moveAllContent")}
              </h4>
              <p className="text-xs text-[#756F66]">{w("overallContentHelp")}</p>

              <label className="wedding-transform-slider text-xs">
                <span>{w("contentSize")}</span>
                <input
                  type="range"
                  min={0.8}
                  max={1.25}
                  step={0.01}
                  value={event.presentation.transforms.global.scale}
                  onChange={(e) =>
                    updatePresentation({
                      transforms: {
                        ...event.presentation.transforms,
                        global: {
                          ...event.presentation.transforms.global,
                          scale: Number(e.target.value),
                        },
                      },
                    })
                  }
                />
                <output>{Math.round(event.presentation.transforms.global.scale * 100)}%</output>
              </label>

              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updatePresentation({
                      transforms: {
                        ...event.presentation.transforms,
                        global: { ...defaultWeddingTransform },
                      },
                    })
                  }
                  className="qr-button qr-button--secondary text-xs"
                >
                  {w("resetContent")}
                </button>
                <button
                  type="button"
                  onClick={() => updatePresentation({ transforms: resetWeddingLayoutTransforms() })}
                  className="qr-button qr-button--secondary text-xs"
                >
                  {w("resetEntireLayout")}
                </button>
              </div>
            </div>

            {/* Move elements separately */}
            <div className="rounded-2xl border border-[#D4AF37]/30 bg-white/70 p-4 shadow-2xs space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#8B7040]">
                {w("moveElementsSeparately")}
              </h4>
              <p className="text-xs text-[#756F66]">{w("selectBlockHelp")}</p>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label={w("moveElementsSeparately")}>
                {(["opening", "hosts", "principals", "date-time", "venue", "rsvp"] as WeddingTransformBlockId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                      selectedBlock === id
                        ? "bg-[#0C2D24] text-white border-[#0C2D24]"
                        : "bg-white text-[#0C2D24] border-[#D4AF37]/40 hover:bg-[#FAF8F5]"
                    }`}
                    onClick={() => onSelectBlock?.(id)}
                    aria-pressed={selectedBlock === id}
                  >
                    {w(id === "principals" ? "namesBlock" : id === "date-time" ? "detailsBlock" : id === "rsvp" ? "rsvpBlock" : id)}
                  </button>
                ))}
              </div>

              <div className="text-xs font-semibold text-[#8B7040] pt-1">
                {w("selectedElement")}:{" "}
                <span className="text-[#0C2D24]">
                  {w(selectedBlock === "principals" ? "namesBlock" : selectedBlock === "date-time" ? "detailsBlock" : selectedBlock === "rsvp" ? "rsvpBlock" : selectedBlock)}
                </span>
              </div>

              <label className="wedding-transform-slider text-xs">
                <span>{w("blockSize")}</span>
                <input
                  type="range"
                  min={0.75}
                  max={1.35}
                  step={0.01}
                  value={(event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform).scale}
                  onChange={(e) => {
                    const current = event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform;
                    updatePresentation({
                      transforms: {
                        ...event.presentation.transforms,
                        blocks: {
                          ...event.presentation.transforms.blocks,
                          [selectedBlock]: { ...current, scale: Number(e.target.value) },
                        },
                      },
                    });
                  }}
                />
                <output>{Math.round((event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform).scale * 100)}%</output>
              </label>

              <label className="wedding-transform-slider text-xs">
                <span>{w("horizontalPosition")}</span>
                <input
                  type="range"
                  min={-0.25}
                  max={0.25}
                  step={0.01}
                  value={(event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform).x}
                  onChange={(e) => {
                    const current = event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform;
                    updatePresentation({
                      transforms: {
                        ...event.presentation.transforms,
                        blocks: {
                          ...event.presentation.transforms.blocks,
                          [selectedBlock]: { ...current, x: Number(e.target.value) },
                        },
                      },
                    });
                  }}
                />
                <output>{Math.round((event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform).x * 100)}</output>
              </label>

              <label className="wedding-transform-slider text-xs">
                <span>{w("verticalPosition")}</span>
                <input
                  type="range"
                  min={-0.25}
                  max={0.25}
                  step={0.01}
                  value={(event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform).y}
                  onChange={(e) => {
                    const current = event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform;
                    updatePresentation({
                      transforms: {
                        ...event.presentation.transforms,
                        blocks: {
                          ...event.presentation.transforms.blocks,
                          [selectedBlock]: { ...current, y: Number(e.target.value) },
                        },
                      },
                    });
                  }}
                />
                <output>{Math.round((event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform).y * 100)}</output>
              </label>

              <div className="wedding-nudge-controls pt-2" aria-label={w("nudgeBlock")}>
                <button
                  type="button"
                  aria-label={w("moveUp")}
                  onClick={() => {
                    const current = event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform;
                    updatePresentation({
                      transforms: {
                        ...event.presentation.transforms,
                        blocks: {
                          ...event.presentation.transforms.blocks,
                          [selectedBlock]: { ...current, y: Math.max(-0.25, current.y - 0.02) },
                        },
                      },
                    });
                  }}
                >
                  <ArrowUp aria-hidden="true" size={14} />
                </button>
                <button
                  type="button"
                  aria-label={w("moveLeft")}
                  onClick={() => {
                    const current = event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform;
                    updatePresentation({
                      transforms: {
                        ...event.presentation.transforms,
                        blocks: {
                          ...event.presentation.transforms.blocks,
                          [selectedBlock]: { ...current, x: Math.max(-0.25, current.x - 0.02) },
                        },
                      },
                    });
                  }}
                >
                  <ArrowLeft aria-hidden="true" size={14} />
                </button>
                <button
                  type="button"
                  className="is-center"
                  onClick={() => {
                    const blocks = { ...event.presentation.transforms.blocks };
                    delete blocks[selectedBlock];
                    updatePresentation({
                      transforms: {
                        ...event.presentation.transforms,
                        blocks,
                      },
                    });
                  }}
                >
                  {w("resetBlock")}
                </button>
                <button
                  type="button"
                  aria-label={w("moveRight")}
                  onClick={() => {
                    const current = event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform;
                    updatePresentation({
                      transforms: {
                        ...event.presentation.transforms,
                        blocks: {
                          ...event.presentation.transforms.blocks,
                          [selectedBlock]: { ...current, x: Math.min(0.25, current.x + 0.02) },
                        },
                      },
                    });
                  }}
                >
                  <ArrowRight aria-hidden="true" size={14} />
                </button>
                <button
                  type="button"
                  aria-label={w("moveDown")}
                  onClick={() => {
                    const current = event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform;
                    updatePresentation({
                      transforms: {
                        ...event.presentation.transforms,
                        blocks: {
                          ...event.presentation.transforms.blocks,
                          [selectedBlock]: { ...current, y: Math.min(0.25, current.y + 0.02) },
                        },
                      },
                    });
                  }}
                >
                  <ArrowDown aria-hidden="true" size={14} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
