import { memo, useDeferredValue, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  FileText,
  ImagePlus,
  MapPin,
  Minus,
  Music2,
  Palette,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  WeddingTemplateRegistry,
  clampGuestCount,
  normalizeWeddingRsvpDraft,
  floralThemes,
  sanitizeExternalUrl,
  weddingFonts,
  resolveInvitationTitle,
  type ArabicFont,
  type FloralTheme,
  type WeddingEventData,
  type WeddingGuestData,
  type WeddingRsvp,
  type WeddingVariant,
  type WeddingVisualTemplateId,
} from "./model";
import {
  WeddingLayoutPresets,
  WeddingMotionPresets,
  canonicalWeddingSceneTimings,
  resolveWeddingPresentation,
  resetWeddingLayoutTransforms,
  defaultWeddingTransform,
  selectWeddingLayoutPreset,
  type WeddingLayoutPreset,
  type WeddingMotionPreset,
  type WeddingTransformBlockId,
  type BlockTransform,
} from "./presentation";
import { RealQRCode } from "../components/RealQRCode.tsx";
import { PartyEnvelopeOpener } from "../party/PartyEnvelopeOpener";
import { WeddingMotionLayer } from "./WeddingMotionLayer";
import { WeddingSceneEngine } from "./WeddingSceneEngine";
import { WeddingVisualLayer } from "./WeddingVisualLayer";
import {
  resolveWeddingChoreography,
  resolveWeddingChoreographyBoundaries,
  resolveWeddingScenes,
  resolveWeddingSemanticBlocks,
  weddingTimelineEnd,
  type WeddingChoreographyFrame,
  type WeddingSemanticBlock,
} from "./scene-engine";
import {
  defaultWeddingArtworkSettings,
  moveWeddingArtwork,
  normalizeWeddingBackground,
  normalizeWeddingPoint,
} from "./upload";
import {
  WeddingContextualSheet,
  type WeddingEditorTab,
  type WeddingDirectEditTarget,
} from "./WeddingContextualSheet";
import { invitationT } from "../i18n/invitation";
import { localeDirection, type InvitationLocale } from "../i18n/locale";
import { useAppLocale } from "../i18n/app-locale";
import { weddingBuilderT } from "../i18n/wedding-builder";
import "./wedding.css";

type WeddingRendererProps = {
  event: WeddingEventData;
  guest: WeddingGuestData;
  rsvpStatus?: "pending" | "accepted" | "declined";
  rsvpResponse?: Pick<WeddingRsvp, "guestCount" | "message">;
  preview?: boolean;
  readOnly?: boolean;
  onSubmit: (response: WeddingRsvp) => void | Promise<void>;
  selectedBlock?: WeddingTransformBlockId;
  onSelectBlock?: (id: WeddingTransformBlockId) => void;
  onMoveBlock?: (id: WeddingTransformBlockId, x: number, y: number) => void;
  onMoveGlobal?: (x: number, y: number) => void;
  onUpdateBlockTransform?: (id: WeddingTransformBlockId, patch: Partial<BlockTransform>) => void;
  onAutoBalance?: () => void;
  onOpenDirectEdit?: (id: WeddingTransformBlockId) => void;
  forceSettled?: boolean;
};

type WeddingStyleProperties = CSSProperties & {
  "--wedding-bg": string;
  "--wedding-accent": string;
  "--wedding-petal": string;
  "--wedding-petal-soft": string;
  "--wedding-leaf": string;
  "--wedding-display": string;
  "--wedding-body": string;
  "--wedding-control-bg": string;
  "--wedding-control-border": string;
  "--wedding-progress-muted": string;
};

function resolveCoupleMonogram(event: WeddingEventData, locale: InvitationLocale): string {
  if (event.waxSealMonogram?.trim()) {
    return event.waxSealMonogram.trim();
  }
  const g = event.groomName?.trim() ? event.groomName.trim()[0] : "";
  const b = event.brideName?.trim() ? event.brideName.trim()[0] : "";
  if (g && b) return `${g} & ${b}`;
  if (g) return g;
  if (b) return b;
  return locale === "ar" ? "ف & ر" : "F & R";
}

export const WeddingInvitationRenderer = memo(function WeddingInvitationRenderer({
  event,
  guest,
  rsvpStatus = "pending",
  rsvpResponse = { guestCount: 1, message: "" },
  preview = false,
  readOnly = false,
  onSubmit,
  selectedBlock,
  onSelectBlock,
  onMoveBlock,
  onMoveGlobal,
  onUpdateBlockTransform,
  onAutoBalance,
  onOpenDirectEdit,
  forceSettled,
}: WeddingRendererProps) {
  const template =
    WeddingTemplateRegistry[event.templateId as WeddingVisualTemplateId] ??
    WeddingTemplateRegistry["soft-floral-garden"];
  const presentation = resolveWeddingPresentation(
    event.presentation,
    template.presentation,
  );
  const layoutPreset = WeddingLayoutPresets[presentation.layoutPresetId];
  const motionPreset = WeddingMotionPresets[presentation.motionPresetId];
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [guestEnvelopeDismissed, setGuestEnvelopeDismissed] = useState(!event.enableEnvelopeOpener || preview);
  const coupleMonogram = resolveCoupleMonogram(event, event.invitationLocale);
  const theme = floralThemes[event.style.floralTheme] ?? floralThemes["neutral-ivory"];
  const scenes = resolveWeddingScenes(event, guest, rsvpStatus);
  const semanticBlocks = resolveWeddingSemanticBlocks(event, guest, rsvpStatus);
  const cueTimes = resolveWeddingChoreographyBoundaries(semanticBlocks);
  const uploaded = event.visual.source === "uploaded-background";
  const darkControls = template.id === "midnight-gold";

  const style: WeddingStyleProperties = {
    "--wedding-bg": event.style.backgroundColor,
    "--wedding-accent": uploaded ? "#263A31" : event.style.accentColor,
    "--wedding-petal": theme.petal,
    "--wedding-petal-soft": theme.petalSoft,
    "--wedding-leaf": theme.leaf,
    "--wedding-display": weddingFonts[event.style.displayFont].css,
    "--wedding-body": weddingFonts[event.style.bodyFont].css,
    "--wedding-control-bg": darkControls
      ? "rgb(10 12 16 / 0.68)"
      : "rgb(255 253 248 / 0.72)",
    "--wedding-control-border": darkControls
      ? "rgb(255 243 213 / 0.42)"
      : "rgb(113 128 141 / 0.25)",
    "--wedding-progress-muted": darkControls
      ? "rgb(255 255 255 / 0.34)"
      : "rgb(113 128 141 / 0.24)",
  };

  return (
    <>
      {event.enableEnvelopeOpener && !preview && !guestEnvelopeDismissed && (
        <PartyEnvelopeOpener
          title={resolveInvitationTitle("wedding", event, "Wedding")}
          hostName={event.hostNames || event.familyNames}
          waxSealText={coupleMonogram}
          backgroundColor={event.style.backgroundColor || "#0C2D24"}
          accentColor={event.style.accentColor || "#D4AF37"}
          locale={event.invitationLocale}
          isOpen={guestEnvelopeDismissed}
          onOpen={() => setGuestEnvelopeDismissed(true)}
        />
      )}
      <WeddingSceneEngine
        locale={event.invitationLocale}
        scenes={scenes}
        timings={canonicalWeddingSceneTimings}
        cueTimes={cueTimes}
        timelineEnd={weddingTimelineEnd}
        musicUrl={event.musicUrl}
        backgroundMediaUrl={event.backgroundMediaUrl || event.videoUrl}
        preview={preview}
        style={style}
        forceSettled={forceSettled}
        renderScene={(_scene, playback) => (
          <WeddingInvitationSceneRenderer
            blocks={semanticBlocks}
            playback={playback}
            layoutPreset={layoutPreset}
            motionPreset={motionPreset}
            templateId={template.id as WeddingVisualTemplateId}
            visual={event.visual}
            safeZone={presentation.safeZone}
            onOpenRsvp={() => setDrawerOpen(true)}
            readOnly={readOnly}
            locale={event.invitationLocale}
            transforms={presentation.transforms}
            selectedBlock={selectedBlock}
            onSelectBlock={onSelectBlock}
            onMoveBlock={onMoveBlock}
            onMoveGlobal={onMoveGlobal}
            onUpdateBlockTransform={onUpdateBlockTransform}
            onAutoBalance={onAutoBalance}
            onOpenDirectEdit={onOpenDirectEdit}
            eventStyle={event.style}
            videoUrl={event.videoUrl || event.backgroundMediaUrl}
            etiquetteBadges={event.etiquetteBadges}
            venueMapUrl={event.mapUrl}
          />
        )}
        overlay={
          <AnimatePresence>
            {drawerOpen && !readOnly && (
              <WeddingRSVPDrawer
                guest={guest}
                locale={event.invitationLocale}
                status={rsvpStatus}
                response={rsvpResponse}
                onClose={() => setDrawerOpen(false)}
                onSubmit={async (response) => {
                  await onSubmit(response);
                  if (response.status !== "accepted") {
                    setDrawerOpen(false);
                  }
                }}
              />
            )}
          </AnimatePresence>
        }
      />
      {!event.hideBranding && !preview && (
        <div
          data-testid="wedding-branding-footer"
          className="fixed bottom-2 inset-x-0 z-10 pointer-events-none flex justify-center"
        >
          <span className="rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-medium tracking-wider text-white/80">
            QuickRSVP.me
          </span>
        </div>
      )}
    </>
  );
});

function WeddingInvitationSceneRenderer({
  blocks,
  playback,
  layoutPreset,
  motionPreset,
  templateId,
  visual,
  safeZone,
  onOpenRsvp,
  readOnly,
  locale,
  transforms,
  selectedBlock,
  onSelectBlock,
  onMoveBlock,
  onMoveGlobal,
  onUpdateBlockTransform,
  onAutoBalance,
  onOpenDirectEdit,
  eventStyle,
  videoUrl,
  etiquetteBadges,
  venueMapUrl,
}: {
  blocks: ReadonlyArray<WeddingSemanticBlock>;
  playback: {
    elapsed: number;
    isPlaying: boolean;
    reduceMotion: boolean;
    settleScene: boolean;
    replayKey: number;
  };
  layoutPreset: WeddingLayoutPreset;
  motionPreset: WeddingMotionPreset;
  templateId: WeddingVisualTemplateId;
  visual: WeddingEventData["visual"];
  safeZone: WeddingEventData["presentation"]["safeZone"];
  onOpenRsvp: () => void;
  readOnly: boolean;
  locale: InvitationLocale;
  transforms: WeddingEventData["presentation"]["transforms"];
  selectedBlock?: WeddingTransformBlockId;
  onSelectBlock?: (id: WeddingTransformBlockId) => void;
  onMoveBlock?: (id: WeddingTransformBlockId, x: number, y: number) => void;
  onMoveGlobal?: (x: number, y: number) => void;
  onUpdateBlockTransform?: (id: WeddingTransformBlockId, patch: Partial<BlockTransform>) => void;
  onAutoBalance?: () => void;
  onOpenDirectEdit?: (id: WeddingTransformBlockId) => void;
  eventStyle?: WeddingEventData["style"];
  videoUrl?: string;
  etiquetteBadges?: string[];
  venueMapUrl?: string;
}) {
  const direction = localeDirection(locale);
  const artworkMode = visual.source === "uploaded-background" ? visual.fitMode : "template";
  const frame: WeddingChoreographyFrame = resolveWeddingChoreography(
    blocks,
    motionPreset,
    playback.elapsed,
    { direction, reduceMotion: playback.reduceMotion, settleScene: playback.settleScene, artworkMode },
  );
  return (
    <div
      className={`wedding-paper wedding-paper--${visual.source === "uploaded-background" ? "uploaded-background" : templateId} wedding-layout--${layoutPreset.id}`}
      key={playback.replayKey}
      data-layout-preset={layoutPreset.id}
    >
      <WeddingVisualLayer
        templateId={templateId}
        visual={visual}
        backgroundMotion={frame.backgroundMotion}
        elapsed={playback.elapsed}
        isPlaying={playback.isPlaying}
        resolved={playback.reduceMotion || playback.settleScene || frame.final}
        style={eventStyle}
        videoUrl={videoUrl}
      />
      <div className="wedding-content wedding-content--complete">
        <WeddingMotionLayer
          frame={frame}
          replayKey={playback.replayKey}
          isPlaying={playback.isPlaying}
          reduceMotion={playback.reduceMotion}
          settleScene={playback.settleScene}
          layout={layoutPreset}
          motionPreset={motionPreset}
          safeZone={safeZone}
          focalY={visual.source === "uploaded-background" ? visual.focalPoint.y : undefined}
          transforms={transforms}
          selectedBlock={selectedBlock}
          onSelectBlock={onSelectBlock}
          onMoveBlock={onMoveBlock}
          onMoveGlobal={onMoveGlobal}
          onUpdateBlockTransform={onUpdateBlockTransform}
          onAutoBalance={onAutoBalance}
          onOpenDirectEdit={onOpenDirectEdit}
          entranceStyle={eventStyle?.textEntranceStyle}
          entranceSpeed={eventStyle?.textEntranceSpeed}
          renderBlock={(block) => (
            <WeddingSemanticBlockContent
              block={block}
              onOpenRsvp={onOpenRsvp}
              readOnly={readOnly}
              locale={locale}
              etiquetteBadges={etiquetteBadges}
              venueMapUrl={venueMapUrl}
            />
          )}
        />
      </div>
    </div>
  );
}

function WeddingSemanticBlockContent({
  block,
  onOpenRsvp,
  readOnly,
  locale,
  etiquetteBadges,
  venueMapUrl,
}: {
  block: WeddingSemanticBlock;
  onOpenRsvp: () => void;
  readOnly: boolean;
  locale: InvitationLocale;
  etiquetteBadges?: string[];
  venueMapUrl?: string;
}) {
  if (block.id === "opening")
    return (
      <div className="wedding-scene wedding-opening">
        <span className="wedding-ornament">۞</span>
        <p>{block.text}</p>
      </div>
    );
  if (block.id === "occasion")
    return <div className="wedding-scene wedding-hosts"><p>{block.text}</p></div>;
  if (block.id === "hosts")
    return (
      <div className="wedding-scene wedding-hosts">
        <p className="wedding-host-name">{block.text}</p>
      </div>
    );
  if (block.id === "principals")
    return <div className="wedding-scene wedding-principals"><PrincipalNames lines={block.lines} locale={locale} /></div>;
  if (block.id === "date-time") {
    const hasDate =
      block.startTime ||
      block.eventDay ||
      block.gregorianDate ||
      block.hijriDate;
    return (
      <div className="wedding-scene wedding-details">
        {hasDate && <div className="wedding-date-rule" />}
        {hasDate && (
          <div className="wedding-date-grid">
            {block.startTime && <span>{block.startTime}</span>}
            {(block.eventDay || block.gregorianDate) && (
              <strong>
                {block.eventDay && <small>{block.eventDay}</small>}
                {block.gregorianDate}
              </strong>
            )}
            {block.hijriDate && <span dir={localeDirection(locale)}>{block.hijriDate}</span>}
          </div>
        )}
        {(block.receptionTime || block.dinnerTime) && (
          <div className="wedding-schedule">
            {block.receptionTime && (
              <span>
                {invitationT(locale, "reception")} <b>{block.receptionTime}</b>
              </span>
            )}
            {block.dinnerTime && (
              <span>
                {invitationT(locale, "dinner")} <b>{block.dinnerTime}</b>
              </span>
            )}
          </div>
        )}
      </div>
    );
  }
  if (block.id === "venue") {
    const safeBlockMapUrl = sanitizeExternalUrl(block.mapUrl);
    return (
      <div className="wedding-scene wedding-details">
        {block.venue && <p className="wedding-venue">{block.venue}</p>}
        {block.city && <p className="wedding-city">{block.city}</p>}
        {safeBlockMapUrl && <a className="wedding-map" href={safeBlockMapUrl} target="_blank" rel="noreferrer"><MapPin size={13} /> {invitationT(locale, "viewLocation")}</a>}
      </div>
    );
  }
  const safeVenueMapUrl = sanitizeExternalUrl(venueMapUrl);
  return (
    <div className="wedding-scene wedding-rsvp-reveal">
      {/* 1-Tap Saudi Wedding Etiquette Badges */}
      {etiquetteBadges && etiquetteBadges.length > 0 && (
        <div className="wedding-etiquette-pills" aria-label="ملاحظات الدعوة">
          {etiquetteBadges.map((badge, idx) => (
            <span key={idx} className="wedding-etiquette-pill">
              {badge}
            </span>
          ))}
        </div>
      )}

      <p className="wedding-rsvp-guest">{invitationT(locale, "privateInvitation")} {block.guestName}</p>

      {/* Functional In-Frame Action Bar: 📍 Location + ✓ Confirm Attendance */}
      <div className="wedding-action-dock">
        {safeVenueMapUrl && (
          <a
            href={safeVenueMapUrl}
            target="_blank"
            rel="noreferrer"
            className="wedding-action-btn wedding-action-btn--location"
            data-testid="button-wedding-location"
          >
            <MapPin size={14} />
            <span>{invitationT(locale, "viewLocation")}</span>
          </a>
        )}

        {!readOnly && (
          <button
            type="button"
            className="wedding-action-btn wedding-action-btn--rsvp wedding-rsvp-button"
            onClick={onOpenRsvp}
            data-testid="button-wedding-rsvp"
          >
            <Check size={14} />
            <span>{invitationT(locale, block.status === "pending" ? "confirmAttendance" : "editResponse")}</span>
          </button>
        )}
      </div>

      {block.deadline && (
        <small className="block mt-1.5 text-[10px] opacity-75 text-center">
          {block.deadline}
        </small>
      )}
    </div>
  );
}

function PrincipalNames({
  lines,
  fallback,
  locale,
}: {
  lines: string[];
  fallback?: string;
  locale: InvitationLocale;
}) {
  if (!lines.length)
    return fallback ? <p className="wedding-custom-copy">{fallback}</p> : null;
  const longest = Math.max(...lines.map((line) => line.length));
  const lengthClass =
    longest > 24 ? "is-very-long" : longest > 14 ? "is-long" : "";
  if (lines.length === 2) {
    return (
      <div className={`wedding-name-stack wedding-name-stack--2 ${lengthClass}`}>
        <span>{lines[0]}</span>
        <i>{invitationT(locale, "and")}</i>
        <span>{lines[1]}</span>
      </div>
    );
  }
  return (
    <div
      className={`wedding-name-stack wedding-name-stack--${lines.length} ${lengthClass}`}
    >
      {lines.map((line, index) => (
        <span key={`${line}-${index}`}>{line}</span>
      ))}
    </div>
  );
}

function WeddingRSVPDrawer({
  guest,
  locale,
  status,
  response,
  onClose,
  onSubmit,
}: {
  guest: WeddingGuestData;
  locale: InvitationLocale;
  status: "pending" | "accepted" | "declined";
  response: Pick<WeddingRsvp, "guestCount" | "message">;
  onClose: () => void;
  onSubmit: (response: WeddingRsvp) => void | Promise<void>;
}) {
  const draft = normalizeWeddingRsvpDraft(status, response, guest.allowedCompanions);
  const [attendance, setAttendance] = useState<"accepted" | "declined">(draft.status);
  const [guestCount, setGuestCount] = useState(draft.guestCount || 1);
  const [message, setMessage] = useState(draft.message);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [confirmedPass, setConfirmedPass] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const reduceMotion = Boolean(useReducedMotion());
  const maxGuests = 1 + Math.max(0, guest.allowedCompanions);

  useEffect(() => {
    const drawer = drawerRef.current;
    const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!drawer) return;
    const focusable = () => Array.from(drawer.querySelectorAll<HTMLElement>(
      'button:not([disabled]), textarea:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )).filter((element) => element.getClientRects().length);
    focusable()[0]?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const controls = focusable();
      if (!controls.length) return;
      const first = controls[0];
      const last = controls.at(-1)!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      returnFocus?.focus();
    };
  }, [onClose]);

  const submit = async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      await onSubmit({
        status: attendance,
        guestCount: attendance === "accepted" ? guestCount : 0,
        message,
      });
      if (attendance === "accepted") {
        setConfirmedPass(true);
      }
    } catch {
      setSubmitError(invitationT(locale, "saveError"));
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <motion.div
      className="wedding-drawer-backdrop"
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="wedding-drawer"
        dir={localeDirection(locale)}
        lang={locale}
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wedding-rsvp-title"
        initial={reduceMotion ? false : { y: "100%" }}
        animate={{ y: 0 }}
        exit={reduceMotion ? { y: 0 } : { y: "100%" }}
        transition={reduceMotion ? { duration: 0 } : { type: "spring", damping: 28, stiffness: 260 }}
        onClick={(event) => event.stopPropagation()}
      >
        <button
          className="wedding-drawer-close"
          onClick={onClose}
          aria-label={invitationT(locale, "close")}
        >
          <X />
        </button>
        <span className="wedding-drawer-handle" />
        <p className="wedding-drawer-eyebrow">{invitationT(locale, "privateInvitation")} {guest.name}</p>
        <h2 id="wedding-rsvp-title">{invitationT(locale, "rsvpTitle")}</h2>
        <div className="wedding-attendance-options">
          <button
            className={attendance === "accepted" ? "is-selected" : ""}
            onClick={() => setAttendance("accepted")}
            aria-pressed={attendance === "accepted"}
          >
            <Check /> {invitationT(locale, "attending")}
          </button>
          <button
            className={attendance === "declined" ? "is-selected" : ""}
            onClick={() => setAttendance("declined")}
            aria-pressed={attendance === "declined"}
          >
            <X /> {invitationT(locale, "declining")}
          </button>
        </div>
        {attendance === "accepted" && (
          <div className="wedding-companions">
            <div>
              <strong>{invitationT(locale, "guestCount")}</strong>
              <small>{invitationT(locale, "allowed")}: {maxGuests}</small>
            </div>
            <div className="wedding-counter">
              <button
                onClick={() =>
                  setGuestCount((value) =>
                    clampGuestCount(value - 1, guest.allowedCompanions),
                  )
                }
                disabled={guestCount <= 1}
                aria-label={invitationT(locale, "decreaseGuests")}
              >
                <Minus />
              </button>
              <b>{guestCount}</b>
              <button
                onClick={() =>
                  setGuestCount((value) =>
                    clampGuestCount(value + 1, guest.allowedCompanions),
                  )
                }
                disabled={guestCount >= maxGuests}
                aria-label={invitationT(locale, "increaseGuests")}
              >
                <Plus />
              </button>
            </div>
          </div>
        )}
        {attendance === "accepted" && (
          <div className="rounded-2xl bg-white/95 border border-[#D4AF37]/50 p-4 shadow-md text-center my-3" data-testid="wedding-vip-gate-pass">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-2 mb-3">
              <span className="text-[10px] font-bold tracking-wider text-[#8B7040] uppercase">
                {locale === 'ar' ? 'بطاقة دخول رقمية VIP' : 'Digital VIP Gate Pass'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0C2D24]/10 px-2 py-0.5 text-[10px] font-bold text-[#0C2D24]">
                <Check size={11} className="text-[#D4AF37]" />
                {locale === 'ar' ? 'مصرح بالدخول' : 'Access Granted'}
              </span>
            </div>
            <div className="flex justify-center mb-3">
              <RealQRCode
                value={guest.token && guest.token !== "demo" ? guest.token : (guest.passId || "demo")}
                label="VIP Entry Pass"
                previewLabel={!guest.token || guest.token === "demo" ? (locale === "ar" ? "معاينة تجريبية" : "Demo preview") : undefined}
              />
            </div>
            <div className="text-xs font-bold text-[#0C2D24] mb-1">
              {guest.name}
            </div>
            <div className="text-[11px] text-[#68615A]">
              {locale === 'ar'
                ? `حامل البطاقة + ${Math.max(0, guestCount - 1)} مرافق · الرمز: ${guest.passId || 'VIP-ENTRY'}`
                : `Pass Holder + ${Math.max(0, guestCount - 1)} guests · Ref: ${guest.passId || 'VIP-ENTRY'}`}
            </div>
          </div>
        )}
        <label className="wedding-message">
          <span>
            {invitationT(locale, "message")} <small>({invitationT(locale, "optional")})</small>
          </span>
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={3}
            maxLength={300}
            placeholder={invitationT(locale, "messagePlaceholder")}
          />
        </label>
        <p className="mt-2 text-center text-[11px] leading-relaxed text-[#68615A]" data-testid="wedding-pdpl-notice">
          {locale === "ar"
            ? "تُشارك بيانات اسمك وحضورك مع صاحب المناسبة فقط لتنسيق الدخول."
            : "Your name and attendance are shared only with the event host for entry coordination."}
        </p>
        <button
          className="wedding-submit"
          onClick={confirmedPass ? onClose : submit}
          disabled={submitting}
        >
          {confirmedPass
            ? (locale === "ar" ? "تم حفظ الرد · إغلاق" : "RSVP Saved · Done")
            : invitationT(locale, submitting ? "saving" : "save")}
        </button>
        {confirmedPass && (
          <button
            type="button"
            className="mt-2 w-full text-center text-xs font-semibold text-[#8B7040] underline"
            onClick={() => setConfirmedPass(false)}
          >
            {locale === "ar" ? "تعديل الرد" : "Edit RSVP"}
          </button>
        )}
        {submitError && <p role="alert">{submitError}</p>}
      </motion.div>
    </motion.div>
  );
}

type WeddingStudioProps = {
  event: WeddingEventData;
  guest: WeddingGuestData;
  rsvpStatus: "pending" | "accepted" | "declined";
  rsvpResponse: Pick<WeddingRsvp, "guestCount" | "message">;
  onChange: (event: WeddingEventData) => void;
  overviewHref?: string;
  onReturnToEvent?: () => void;
  initialPreview?: boolean;
  onTogglePreview?: (active: boolean) => void;
  externalPreviewActive?: boolean;
  onSave?: () => void;
};

const builderStepIds = ["information", "artwork", "layout", "motion", "preview"] as const;

export function WeddingStudio({
  event,
  guest,
  rsvpStatus,
  rsvpResponse,
  onChange,
  overviewHref,
  onReturnToEvent,
  initialPreview,
  onTogglePreview,
  externalPreviewActive,
  onSave,
}: WeddingStudioProps) {
  const { t, dir, locale } = useAppLocale();
  const [internalPreviewActive, setInternalPreviewActive] = useState(initialPreview ?? false);
  const isPreviewActive = externalPreviewActive !== undefined ? externalPreviewActive : internalPreviewActive;
  const setPreviewActive = (active: boolean) => {
    setInternalPreviewActive(active);
    onTogglePreview?.(active);
  };
  const w = (key: Parameters<typeof weddingBuilderT>[1]) => weddingBuilderT(locale, key);

  const [activeTab, setActiveTab] = useState<WeddingEditorTab>("information");
  const [directTarget, setDirectTarget] = useState<WeddingDirectEditTarget>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [selectedBlock, setSelectedBlock] = useState<WeddingTransformBlockId>("principals");
  const [replayKey, setReplayKey] = useState(0);
  const [isSettled, setIsSettled] = useState(false);
  const [transientVisual, setTransientVisual] = useState<WeddingEventData["visual"] | null>(null);
  const [replayEnvelope, setReplayEnvelope] = useState(false);
  const [envelopeDismissed, setEnvelopeDismissed] = useState(false);

  const coupleMonogram = resolveCoupleMonogram(event, locale);

  const dragRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    start: { x: number; y: number };
    position: { x: number; y: number };
  } | null>(null);

  const update = (patch: Partial<WeddingEventData>) =>
    onChange({ ...event, ...patch });
  const updatePresentation = (
    patch: Partial<WeddingEventData["presentation"]>,
  ) => update({ presentation: { ...event.presentation, ...patch } });
  const moveContent = (x: number, y: number) =>
    updatePresentation({
      transforms: {
        ...event.presentation.transforms,
        global: { ...event.presentation.transforms.global, x, y },
      },
    });
  const moveBlock = (id: WeddingTransformBlockId, x: number, y: number) =>
    updatePresentation({
      transforms: {
        ...event.presentation.transforms,
        blocks: {
          ...event.presentation.transforms.blocks,
          [id]: { ...(event.presentation.transforms.blocks[id] ?? defaultWeddingTransform), x, y },
        },
      },
    });
  const updateBlockTransform = (id: WeddingTransformBlockId, patch: Partial<BlockTransform>) => {
    const current = event.presentation.transforms.blocks[id] ?? defaultWeddingTransform;
    updatePresentation({
      transforms: {
        ...event.presentation.transforms,
        blocks: {
          ...event.presentation.transforms.blocks,
          [id]: { ...current, ...patch },
        },
      },
    });
  };
  const autoBalanceLayout = () => {
    updatePresentation({
      transforms: resetWeddingLayoutTransforms(),
    });
  };

  const positioning = event.visual.source === "uploaded-background" && event.visual.fitMode === "fill";
  const previewEvent = transientVisual ? { ...event, visual: transientVisual } : event;
  const deferredPreviewEvent = useDeferredValue(previewEvent);

  const startPosition = (pointerEvent: ReactPointerEvent<HTMLDivElement>) => {
    if (!positioning || pointerEvent.button !== 0 || event.visual.source !== "uploaded-background") return;
    pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId);
    dragRef.current = {
      pointerId: pointerEvent.pointerId,
      x: pointerEvent.clientX,
      y: pointerEvent.clientY,
      start: event.visual.backgroundPosition,
      position: event.visual.backgroundPosition,
    };
  };

  const movePosition = (pointerEvent: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== pointerEvent.pointerId || event.visual.source !== "uploaded-background") return;
    const bounds = pointerEvent.currentTarget.getBoundingClientRect();
    const position = moveWeddingArtwork(
      drag.start,
      pointerEvent.clientX - drag.x,
      pointerEvent.clientY - drag.y,
      bounds.width,
      bounds.height,
    );
    drag.position = position;
    setTransientVisual({ ...event.visual, backgroundPosition: position, focalPoint: position });
  };

  const finishPosition = (pointerId: number) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== pointerId || event.visual.source !== "uploaded-background") return;
    dragRef.current = null;
    setTransientVisual(null);
    update({ visual: { ...event.visual, backgroundPosition: drag.position, focalPoint: drag.position } });
  };

  const handleSelectBlock = (blockId: WeddingTransformBlockId) => {
    setSelectedBlock(blockId);
  };

  const handleOpenDirectEdit = (blockId: WeddingTransformBlockId) => {
    setSelectedBlock(blockId);
    const targetMap: Record<WeddingTransformBlockId, WeddingDirectEditTarget> = {
      principals: "principals",
      "date-time": "date-time",
      venue: "venue",
      occasion: "occasion",
      hosts: "hosts",
      opening: "opening",
      rsvp: "rsvp",
    };
    setDirectTarget(targetMap[blockId] ?? "principals");
    setActiveTab("information");
    setIsSheetOpen(true);
  };

  const handleSelectArtwork = () => {
    setActiveTab("design");
    setDirectTarget("artwork");
    setIsSheetOpen(true);
  };

  const handleTabClick = (tab: WeddingEditorTab) => {
    if (isSheetOpen && activeTab === tab && directTarget === null) {
      setIsSheetOpen(false);
      onSave?.();
    } else {
      setActiveTab(tab);
      setDirectTarget(null);
      setIsSheetOpen(true);
    }
  };

  const handleCloseSheet = () => {
    setIsSheetOpen(false);
    setDirectTarget(null);
    onSave?.();
  };

  const handleReplay = () => {
    setIsSettled(false);
    setReplayKey((k) => k + 1);
  };

  return (
    <div className="wedding-studio wedding-studio--modern">
      {/* Top Banner / Toolbar */}
      <div className="wedding-studio-header">
        <div className="wedding-studio-toolbar-left">
          {overviewHref && (
            <a
              href={overviewHref}
              onClick={(e) => {
                if (onReturnToEvent) {
                  e.preventDefault();
                  onReturnToEvent();
                }
              }}
              data-testid="link-back-to-overview-step"
              className="focus-ring wedding-back-btn"
            >
              <ArrowLeft className={dir === 'rtl' ? 'rotate-180' : ''} size={14} />
              <span>{t('weddingOverview')}</span>
            </a>
          )}
          <span className="wedding-pill-badge">9:16</span>
          <span className="wedding-hint-text">{w("tapToEdit")}</span>
        </div>
        <div className="wedding-studio-toolbar-right">
          <button
            type="button"
            onClick={() => {
              setEnvelopeDismissed(false);
              setReplayEnvelope(true);
            }}
            data-testid="button-preview-envelope"
            aria-label={locale === 'ar' ? 'تجربة الظرف' : 'Preview Envelope'}
            className="focus-ring wedding-toolbar-btn"
            title={locale === 'ar' ? 'تجربة فتح الظرف الملكي' : 'Preview 3D Envelope'}
          >
            <span>✉️ {locale === 'ar' ? 'تجربة الظرف' : 'Envelope'}</span>
          </button>
          <button
            type="button"
            onClick={handleReplay}
            data-testid="button-replay-invitation"
            aria-label={w("replay")}
            className="focus-ring wedding-toolbar-btn"
            title={w("replay")}
          >
            <RotateCcw size={14} />
            <span>{w("replay")}</span>
          </button>
          <button
            type="button"
            onClick={() => setPreviewActive(true)}
            data-testid="button-preview-invitation-canvas"
            aria-label={t("previewInvitation")}
            className="focus-ring wedding-toolbar-btn is-primary"
            title={t("previewInvitation")}
          >
            <Eye size={14} />
            <span>{t("preview")}</span>
          </button>
          {/* Backwards-compatibility hook for button-preview-invitation-step */}
          <button
            type="button"
            onClick={() => setPreviewActive(true)}
            data-testid="button-preview-invitation-step"
            className="sr-only"
            aria-hidden="true"
            tabIndex={-1}
          >
            {t('previewInvitation')}
          </button>
        </div>
      </div>

      {/* Main Studio View: Centered 9:16 Preview Canvas */}
      <div className="wedding-studio-main">
        <div className="wedding-live-preview wedding-live-preview--dominant">
          <div
            className="wedding-preview-canvas wedding-preview-canvas--interactive"
            onClick={(e) => {
              const target = e.target as HTMLElement;
              if (
                !target.closest(".wedding-custom-block") &&
                !target.closest(".wedding-global-drag-handle") &&
                !target.closest(".wedding-canvas-tools") &&
                !target.closest(".wedding-floating-toolbar") &&
                !target.closest(".wedding-position-surface")
              ) {
                handleSelectArtwork();
              }
            }}
          >
            <WeddingInvitationRenderer
              key={`${event.presentation.motionPresetId}-${replayKey}`}
              event={deferredPreviewEvent}
              guest={guest}
              rsvpStatus={rsvpStatus}
              rsvpResponse={rsvpResponse}
              preview
              onSubmit={() => undefined}
              selectedBlock={selectedBlock}
              onSelectBlock={handleSelectBlock}
              onMoveBlock={moveBlock}
              onMoveGlobal={moveContent}
              onUpdateBlockTransform={updateBlockTransform}
              onAutoBalance={autoBalanceLayout}
              onOpenDirectEdit={handleOpenDirectEdit}
              forceSettled={isSettled}
            />
            {positioning && (
              <div
                className="wedding-position-surface"
                onPointerDown={startPosition}
                onPointerMove={movePosition}
                onPointerUp={(pointerEvent) => finishPosition(pointerEvent.pointerId)}
                onPointerCancel={(pointerEvent) => finishPosition(pointerEvent.pointerId)}
                onLostPointerCapture={(pointerEvent) => finishPosition(pointerEvent.pointerId)}
                aria-label={w("dragArtwork")}
              >
                <span>{w("dragArtwork")}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating Bottom Navigation Bar: 4 Tabs */}
      <nav
        className="wedding-bottom-tabs"
        role="tablist"
        aria-label={t("weddingStudio")}
      >
        <button
          type="button"
          role="tab"
          aria-selected={isSheetOpen && activeTab === "information"}
          data-testid="tab-information"
          className={`wedding-tab-btn ${isSheetOpen && activeTab === "information" ? "is-active" : ""}`}
          onClick={() => handleTabClick("information")}
        >
          <FileText size={18} />
          <span>{w("information")}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={isSheetOpen && activeTab === "design"}
          data-testid="tab-design"
          className={`wedding-tab-btn ${isSheetOpen && activeTab === "design" ? "is-active" : ""}`}
          onClick={() => handleTabClick("design")}
        >
          <Palette size={18} />
          <span>{w("design")}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={isSheetOpen && activeTab === "motion"}
          data-testid="tab-motion"
          className={`wedding-tab-btn ${isSheetOpen && activeTab === "motion" ? "is-active" : ""}`}
          onClick={() => handleTabClick("motion")}
        >
          <Sparkles size={18} />
          <span>{w("motion")}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={isSheetOpen && activeTab === "more"}
          data-testid="tab-more"
          className={`wedding-tab-btn ${isSheetOpen && activeTab === "more" ? "is-active" : ""}`}
          onClick={() => handleTabClick("more")}
        >
          <Sliders size={18} />
          <span>{w("more")}</span>
        </button>
      </nav>

      {/* Optional 3D Luxury Couple Monogram Wax Seal Envelope Opener */}
      {(event.enableEnvelopeOpener || replayEnvelope) && !envelopeDismissed && (
        <PartyEnvelopeOpener
          title={resolveInvitationTitle("wedding", event, "Wedding")}
          hostName={event.hostNames || event.familyNames}
          waxSealText={coupleMonogram}
          backgroundColor={event.style.backgroundColor || "#0C2D24"}
          accentColor={event.style.accentColor || "#D4AF37"}
          locale={event.invitationLocale}
          isOpen={envelopeDismissed}
          onOpen={() => {
            setEnvelopeDismissed(true);
            setReplayEnvelope(false);
            handleReplay();
          }}
        />
      )}

      {/* Contextual Bottom Sheet with Backdrop */}
      {isSheetOpen && (
        <div
          className="wedding-sheet-backdrop"
          onClick={handleCloseSheet}
          aria-hidden="true"
        />
      )}
      <WeddingContextualSheet
        isOpen={isSheetOpen}
        activeTab={activeTab}
        directTarget={directTarget}
        event={event}
        onUpdate={(patch) => {
          update(patch);
        }}
        onClose={handleCloseSheet}
        onReplay={handleReplay}
        isSettled={isSettled}
        onToggleSettled={setIsSettled}
        selectedBlock={selectedBlock}
        onSelectBlock={setSelectedBlock}
      />

      {/* Existing Full Preview Modal Dialog — Preserved intact */}
      {isPreviewActive && (
        <div
          data-testid="wedding-preview-modal"
          role="dialog"
          aria-modal="true"
          aria-label={t('previewInvitation')}
          className="fixed inset-0 z-50 flex flex-col bg-[#0C2D24] text-white"
        >
          <header className="flex items-center justify-between border-b border-white/10 bg-[#0A2E23] px-5 py-3 sm:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPreviewActive(false)}
                data-testid="button-return-to-editor"
                className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <ArrowLeft className={dir === 'rtl' ? 'rotate-180' : ''} size={14} />
                {t('returnToEditor')}
              </button>
              <span className="hidden text-xs text-white/60 sm:inline">
                {event.groomName && event.brideName ? `${event.groomName} & ${event.brideName}` : t('weddingInvitation')}
              </span>
            </div>
            {overviewHref && (
              <a
                href={overviewHref}
                onClick={(e) => {
                  if (onReturnToEvent) {
                    e.preventDefault();
                    onReturnToEvent();
                  }
                }}
                data-testid="link-back-to-overview-preview"
                className="focus-ring text-xs text-[var(--qr-gold)] hover:underline"
              >
                {t('weddingOverview')}
              </a>
            )}
          </header>
          <main className="relative flex flex-1 items-center justify-center overflow-auto p-4 sm:p-6">
            <div className="w-full max-w-[420px] aspect-[9/16] max-h-[88dvh] rounded-3xl overflow-hidden shadow-2xl border border-white/10 bg-black">
              <WeddingInvitationRenderer
                key={`modal-${event.presentation.motionPresetId}`}
                event={deferredPreviewEvent}
                guest={guest}
                rsvpStatus={rsvpStatus}
                rsvpResponse={rsvpResponse}
                preview
                onSubmit={() => undefined}
              />
            </div>
          </main>
        </div>
      )}
    </div>
  );
}

function TemplateStep({
  event,
  update,
}: {
  event: WeddingEventData;
  update: (patch: Partial<WeddingEventData>) => void;
}) {
  const { locale } = useAppLocale();
  const w = (key: Parameters<typeof weddingBuilderT>[1]) => weddingBuilderT(locale, key);
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const uploaded = event.visual.source === "uploaded-background";
  const uploadedBackground =
    event.visual.source === "uploaded-background"
      ? event.visual.uploadedBackground
      : undefined;
  const selectTemplate = (templateId: WeddingVisualTemplateId) => {
    const template = WeddingTemplateRegistry[templateId];
    update({
      templateId,
      visual: { source: "template" },
      style: { ...template.defaults },
      presentation: resolveWeddingPresentation(
        event.presentation,
        template.presentation,
      ),
    });
  };
  const uploadBackground = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setUploadError("");
    try {
      update({
        visual: {
          source: "uploaded-background",
          uploadedBackground: await normalizeWeddingBackground(file),
          ...defaultWeddingArtworkSettings,
        },
      });
    } catch {
      setUploadError(w("uploadError"));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };
  return (
    <div>
      <StepHeading
        kicker={w("step2")}
        title={w("artwork")}
        description={w("templateHelp")}
      />
      <div className="wedding-template-list">
        {Object.values(WeddingTemplateRegistry).map((template) => (
          <button
            key={template.id}
            className={!uploaded && event.templateId === template.id ? "is-selected" : ""}
            onClick={() => selectTemplate(template.id as WeddingVisualTemplateId)}
            aria-pressed={!uploaded && event.templateId === template.id}
          >
            <span className={`wedding-template-swatch wedding-template-swatch--${template.id}`}>
              <i />
              <i />
              <i />
            </span>
            <span>
              <b>{template.nameAr}</b>
              <small>{locale === "ar" ? template.nameAr : template.name} · {w("readyTemplate")}</small>
            </span>
            {!uploaded && event.templateId === template.id && <Check />}
          </button>
        ))}
        <button
          className={uploaded ? "wedding-upload-card is-selected" : "wedding-upload-card"}
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          aria-pressed={uploaded}
        >
          <span className="wedding-template-swatch wedding-template-swatch--upload">
            <ImagePlus aria-hidden="true" />
          </span>
          <span>
            <b>{w(uploading ? "preparingImage" : uploaded ? "replaceBackground" : "customBackground")}</b>
            <small>
              {uploadedBackground
                ? uploadedBackground.fileName
                : w("imageOnly")}
            </small>
          </span>
          {uploaded && <Check aria-hidden="true" />}
        </button>
        <input
          ref={inputRef}
          className="wedding-file-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label={w("uploadBackground")}
          onChange={(changeEvent) => uploadBackground(changeEvent.target.files?.[0])}
        />
      </div>
      {uploadError && <p className="wedding-upload-error" role="alert">{uploadError}</p>}
      {uploaded && (
        <button
          className="wedding-remove-background"
          onClick={() => update({ visual: { source: "template" } })}
        >
          <Trash2 aria-hidden="true" /> {w("removeBackground")}
        </button>
      )}
      <p className="wedding-registry-note">
        {w("futureTemplates")}
      </p>
    </div>
  );
}

function ArtworkControls({
  event,
  update,
}: {
  event: WeddingEventData;
  update: (patch: Partial<WeddingEventData>) => void;
}) {
  const { locale } = useAppLocale();
  const w = (key: Parameters<typeof weddingBuilderT>[1]) => weddingBuilderT(locale, key);
  if (event.visual.source !== "uploaded-background") return null;
  const visual = event.visual;
  const change = (patch: Partial<typeof visual>) => update({ visual: { ...visual, ...patch } });
  const position = (x: number, y: number) => {
    const next = normalizeWeddingPoint({ x: visual.backgroundPosition.x + x, y: visual.backgroundPosition.y + y });
    change({ backgroundPosition: next, focalPoint: next });
  };
  return (
    <section className="wedding-artwork-controls" aria-labelledby="wedding-artwork-position-title">
      <div className="wedding-control-heading">
        <h3 id="wedding-artwork-position-title">{w("positionArtwork")}</h3>
        <p>{w("positionHelp")}</p>
      </div>
      <div className="wedding-fit-options" role="group" aria-label={w("artworkDisplay")}>
        {(["fit", "fill"] as const).map((fitMode) => <button
          key={fitMode}
          className={visual.fitMode === fitMode ? "is-selected" : ""}
          aria-pressed={visual.fitMode === fitMode}
          onClick={() => change({ fitMode, backgroundZoom: fitMode === "fit" ? 1 : visual.backgroundZoom })}
        >{w(fitMode)}</button>)}
      </div>
      <p className="wedding-fit-help">{w(visual.fitMode === "fit" ? "fitHelp" : "fillHelp")}</p>
      {visual.fitMode === "fill" && <>
        <label className="wedding-zoom-control">
          <span>{w("zoom")}</span>
          <input type="range" min="1" max="2" step="0.05" value={visual.backgroundZoom} onChange={(changeEvent) => change({ backgroundZoom: Number(changeEvent.target.value) })} />
          <output>{Math.round(visual.backgroundZoom * 100)}%</output>
        </label>
        <div className="wedding-nudge-controls" aria-label={w("positionFallback")}>
          <button onClick={() => position(0, -0.05)} aria-label={w("moveUp")}><ArrowUp /></button>
          <button onClick={() => position(-0.05, 0)} aria-label={w("moveLeft")}><ArrowLeft /></button>
          <button className="is-center" onClick={() => change({ backgroundPosition: { x: 0.5, y: 0.5 }, focalPoint: { x: 0.5, y: 0.5 } })}>{w("centerArtwork")}</button>
          <button onClick={() => position(0.05, 0)} aria-label={w("moveRight")}><ArrowRight /></button>
          <button onClick={() => position(0, 0.05)} aria-label={w("moveDown")}><ArrowDown /></button>
        </div>
      </>}
    </section>
  );
}

function SafeZoneControls({
  event,
  updatePresentation,
}: {
  event: WeddingEventData;
  updatePresentation: (patch: Partial<WeddingEventData["presentation"]>) => void;
}) {
  const { locale } = useAppLocale();
  const w = (key: Parameters<typeof weddingBuilderT>[1]) => weddingBuilderT(locale, key);
  return <section className="wedding-safe-zone-controls">
    <div className="wedding-control-heading"><h3>{w("safeZone")}</h3><p>{w("safeZoneHelp")}</p></div>
    <div role="group" aria-label={w("safeZone")}>
      {(["auto", "top", "center", "bottom"] as const).map((safeZone) => <button key={safeZone} className={event.presentation.safeZone === safeZone ? "is-selected" : ""} aria-pressed={event.presentation.safeZone === safeZone} onClick={() => updatePresentation({ safeZone })}>{w(safeZone)}</button>)}
    </div>
  </section>;
}

function DetailsStep({
  event,
  update,
}: {
  event: WeddingEventData;
  update: (patch: Partial<WeddingEventData>) => void;
}) {
  const { locale } = useAppLocale();
  const w = (key: Parameters<typeof weddingBuilderT>[1]) => weddingBuilderT(locale, key);
  const contentDir = localeDirection(event.invitationLocale);
  return (
    <div className="wedding-information-sections">
      <fieldset><legend>{w("namesSection")}</legend><div className="wedding-fields" dir={contentDir}>
        <Field
          label={w("invitationFormat")}
          value={event.invitationVariant}
          onChange={(value) =>
            update({ invitationVariant: value as WeddingVariant })
          }
          options={[
            ["both", w("both")], ["women", w("women")], ["men", w("men")], ["family", w("family")], ["custom", w("custom")],
          ]}
          dir={localeDirection(locale)}
        />
        <Field
          label={w("groom")}
          value={event.groomName}
          onChange={(value) => update({ groomName: value })}
        />
        <Field
          label={w("bride")}
          value={event.brideName}
          onChange={(value) => update({ brideName: value })}
        />
        {event.invitationVariant === "family" && (
          <Field
            label={w("familyNames")}
            value={event.familyNames}
            onChange={(value) => update({ familyNames: value })}
            wide
          />
        )}
      </div></fieldset>
      <fieldset><legend>{w("wordingSection")}</legend><div className="wedding-fields" dir={contentDir}>
        <Field label={w("opening")} value={event.openingWording} onChange={(value) => update({ openingWording: value })} />
        <Field label={w("invitationWording")} value={event.invitationWording} onChange={(value) => update({ invitationWording: value })} />
        {event.invitationVariant === "custom" && (
          <Field
            label={w("customArabic")}
            value={event.customWording}
            onChange={(value) => update({ customWording: value })}
            textarea
            wide
          />
        )}
      </div></fieldset>
      <fieldset><legend>{w("hostsSection")}</legend><div className="wedding-fields" dir={contentDir}>
        <Field label={w("hosts")} value={event.hostNames} onChange={(value) => update({ hostNames: value })} wide />
      </div></fieldset>
      <fieldset><legend>{w("dateTimeSection")}</legend><div className="wedding-fields" dir={contentDir}>
        <Field
          label={w("day")}
          value={event.eventDay}
          onChange={(value) => update({ eventDay: value })}
        />
        <Field
          label={w("gregorian")}
          value={event.gregorianDate}
          onChange={(value) => update({ gregorianDate: value })}
        />
        <Field
          label={w("hijri")}
          value={event.hijriDate}
          onChange={(value) => update({ hijriDate: value })}
        />
        <Field
          label={w("start")}
          value={event.startTime}
          onChange={(value) => update({ startTime: value })}
        />
        <Field
          label={w("reception")}
          value={event.receptionTime}
          onChange={(value) => update({ receptionTime: value })}
        />
        <Field
          label={w("dinner")}
          value={event.dinnerTime}
          onChange={(value) => update({ dinnerTime: value })}
        />
      </div></fieldset>
      <fieldset><legend>{w("venueSection")}</legend><div className="wedding-fields" dir={contentDir}>
        <Field
          label={w("venue")}
          value={event.venue}
          onChange={(value) => update({ venue: value })}
        />
        <Field
          label={w("city")}
          value={event.city}
          onChange={(value) => update({ city: value })}
        />
        <Field
          label={w("map")}
          value={event.mapUrl}
          onChange={(value) => update({ mapUrl: value })}
          wide
          dir="ltr"
        />
      </div></fieldset>
      <fieldset><legend>{w("rsvpSection")}</legend><div className="wedding-fields" dir={contentDir}>
        <Field
          label={w("deadline")}
          value={event.rsvpDeadline}
          onChange={(value) => update({ rsvpDeadline: value })}
          wide
        />
      </div></fieldset>
    </div>
  );
}

function StyleStep({
  event,
  update,
  updateStyle,
}: {
  event: WeddingEventData;
  update: (patch: Partial<WeddingEventData>) => void;
  updateStyle: (patch: Partial<WeddingEventData["style"]>) => void;
}) {
  const { locale } = useAppLocale();
  const w = (key: Parameters<typeof weddingBuilderT>[1]) => weddingBuilderT(locale, key);
  const template =
    WeddingTemplateRegistry[event.templateId as WeddingVisualTemplateId] ??
    WeddingTemplateRegistry["soft-floral-garden"];
  const customization = template.allowedCustomization;
  const uploaded = event.visual.source === "uploaded-background";
  return (
    <div>
      <StepHeading
        kicker={w("fineTune")}
        title={w("moreOptions")}
        description={w("styleHelp")}
      />
      {!uploaded && <div className="wedding-style-section">
        <b>{w("background")}</b>
        <div className="wedding-color-options">
          {customization.backgrounds.map((color) => (
            <button
              key={color}
              style={{ backgroundColor: color }}
              className={
                event.style.backgroundColor === color ? "is-selected" : ""
              }
              onClick={() => updateStyle({ backgroundColor: color })}
              aria-label={`${w("background")} ${color}`}
              aria-pressed={event.style.backgroundColor === color}
            />
          ))}
        </div>
      </div>}
      {!uploaded && <div className="wedding-style-section">
        <b>{w("headingColor")}</b>
        <div className="wedding-color-options">
          {customization.accents.map((color) => (
            <button
              key={color}
              style={{ backgroundColor: color }}
              className={event.style.accentColor === color ? "is-selected" : ""}
              onClick={() => updateStyle({ accentColor: color })}
              aria-label={`${w("headingColor")} ${color}`}
              aria-pressed={event.style.accentColor === color}
            />
          ))}
        </div>
      </div>}
      {uploaded && (
        <p className="wedding-upload-style-note">
          {w("imageOverlay")}
        </p>
      )}
      <div className="wedding-fields">
        {!uploaded && customization.floralThemes.length > 0 && <Field
          label={w("flowers")}
          value={event.style.floralTheme}
          onChange={(value) =>
            updateStyle({ floralTheme: value as FloralTheme })
          }
          options={customization.floralThemes.map((key) => [
            key,
            floralThemes[key].name,
          ])}
        />}
        <Field
          label={w("namesFont")}
          value={event.style.displayFont}
          onChange={(value) =>
            updateStyle({ displayFont: value as ArabicFont })
          }
          options={customization.fonts.map((key) => [
            key,
            weddingFonts[key].name,
          ])}
        />
        <Field
          label={w("infoFont")}
          value={event.style.bodyFont}
          onChange={(value) => updateStyle({ bodyFont: value as ArabicFont })}
          options={customization.fonts.map((key) => [
            key,
            weddingFonts[key].name,
          ])}
        />
        <Field
          label={w("music")}
          value={event.musicUrl}
          onChange={(value) => update({ musicUrl: value })}
          dir="ltr"
        />
        <Field
          label={w("video")}
          value={event.backgroundMediaUrl}
          onChange={(value) => update({ backgroundMediaUrl: value })}
          dir="ltr"
          wide
        />
      </div>
    </div>
  );
}

function PresentationStep({
  event,
  updatePresentation,
  kind,
  selectedBlock,
  onSelectBlock,
}: {
  event: WeddingEventData;
  updatePresentation: (
    patch: Partial<WeddingEventData["presentation"]>,
  ) => void;
  kind: "layout" | "motion";
  selectedBlock: WeddingTransformBlockId;
  onSelectBlock: (id: WeddingTransformBlockId) => void;
}) {
  const { locale } = useAppLocale();
  const w = (key: Parameters<typeof weddingBuilderT>[1]) => weddingBuilderT(locale, key);
  const template =
    WeddingTemplateRegistry[event.templateId as WeddingVisualTemplateId] ??
    WeddingTemplateRegistry["soft-floral-garden"];
  const transforms = event.presentation.transforms;
  const updateTransforms = (next: WeddingEventData["presentation"]["transforms"]) => updatePresentation({ transforms: next });
  const updateGlobal = (patch: Partial<typeof transforms.global>) => updateTransforms({ ...transforms, global: { ...transforms.global, ...patch } });
  const blockTransform = transforms.blocks[selectedBlock] ?? defaultWeddingTransform;
  const updateBlock = (patch: Partial<typeof blockTransform>) => updateTransforms({
    ...transforms,
    blocks: { ...transforms.blocks, [selectedBlock]: { ...blockTransform, ...patch } },
  });
  const resetBlock = () => {
    const blocks = { ...transforms.blocks };
    delete blocks[selectedBlock];
    updateTransforms({ ...transforms, blocks });
  };
  return (
    <div>
      <StepHeading
        kicker={w(kind === "layout" ? "layoutKicker" : "motionKicker")}
        title={w(kind)}
        description={w(kind === "layout" ? "layoutHelp" : "motionHelp")}
      />
      {kind === "layout" && <div className="wedding-presentation-section">
        <b>{w("layout")}</b>
        <div className="wedding-preset-grid">
          {template.presentation.supportedLayoutPresetIds.map((id) => {
            const preset = WeddingLayoutPresets[id];
            const selected = event.presentation.layoutPresetId === id;
            return (
              <button
                key={id}
                className={selected ? "is-selected" : ""}
                onClick={() => updatePresentation(selectWeddingLayoutPreset(event.presentation, id))}
                aria-pressed={selected}
              >
                <span className={`wedding-layout-diagram wedding-layout-diagram--${id}`} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span>
                  <strong>{locale === "ar" ? preset.nameAr : preset.name}</strong>
                  {locale === "ar" && <small>{preset.name}</small>}
                  {locale === "ar" && <em>{preset.descriptionAr}</em>}
                </span>
                {selected && <Check aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <div className="wedding-transform-panel">
          <div className="wedding-control-heading"><h3>{w("moveAllContent")}</h3><p>{w("overallContentHelp")}</p></div>
          <TransformSlider id="wedding-global-size" label={w("contentSize")} min={0.8} max={1.25} step={0.01} value={transforms.global.scale} output={`${Math.round(transforms.global.scale * 100)}%`} onChange={(scale) => updateGlobal({ scale })} />
          <TransformSlider id="wedding-global-x" label={w("horizontalPosition")} min={-0.18} max={0.18} step={0.01} value={transforms.global.x} output={`${Math.round(transforms.global.x * 100)}`} onChange={(x) => updateGlobal({ x })} />
          <TransformSlider id="wedding-global-y" label={w("verticalPosition")} min={-0.22} max={0.22} step={0.01} value={transforms.global.y} output={`${Math.round(transforms.global.y * 100)}`} onChange={(y) => updateGlobal({ y })} />
          <div className="wedding-transform-actions"><button onClick={() => updateGlobal({ ...defaultWeddingTransform })}>{w("resetContent")}</button><button onClick={() => updateTransforms(resetWeddingLayoutTransforms())}>{w("resetEntireLayout")}</button></div>
        </div>
        <section className="wedding-block-editor">
          <div className="wedding-control-heading">
            <h3>{w("moveElementsSeparately")}</h3>
            <p>{w("selectBlockHelp")}</p>
          </div>
          <div className="wedding-block-list" role="group" aria-label={w("moveElementsSeparately")}>
            {(["opening", "occasion", "hosts", "principals", "date-time", "venue", "rsvp"] as WeddingTransformBlockId[]).map((id) => (
              <button key={id} className={selectedBlock === id ? "is-selected" : ""} aria-pressed={selectedBlock === id} onClick={() => onSelectBlock(id)}>
                {w(id === "principals" ? "namesBlock" : id === "date-time" ? "detailsBlock" : id === "rsvp" ? "rsvpBlock" : id)}
              </button>
            ))}
          </div>
          <div className="text-xs font-semibold text-[#8B7040] my-2">
            {w("selectedElement")}: <span className="text-[#0C2D24]">{w(selectedBlock === "principals" ? "namesBlock" : selectedBlock === "date-time" ? "detailsBlock" : selectedBlock === "rsvp" ? "rsvpBlock" : selectedBlock)}</span>
          </div>
          <TransformSlider id="wedding-block-size" label={w("blockSize")} min={0.75} max={1.35} step={0.01} value={blockTransform.scale} output={`${Math.round(blockTransform.scale * 100)}%`} onChange={(scale) => updateBlock({ scale })} />
          <TransformSlider id="wedding-block-x" label={w("horizontalPosition")} min={-0.25} max={0.25} step={0.01} value={blockTransform.x} output={`${Math.round(blockTransform.x * 100)}`} onChange={(x) => updateBlock({ x })} />
          <TransformSlider id="wedding-block-y" label={w("verticalPosition")} min={-0.25} max={0.25} step={0.01} value={blockTransform.y} output={`${Math.round(blockTransform.y * 100)}`} onChange={(y) => updateBlock({ y })} />
          <div className="wedding-nudge-controls" aria-label={w("nudgeBlock")}><button aria-label={w("moveUp")} onClick={() => updateBlock({ y: Math.max(-0.25, blockTransform.y - 0.02) })}><ArrowUp aria-hidden="true" /></button><button aria-label={w("moveLeft")} onClick={() => updateBlock({ x: Math.max(-0.25, blockTransform.x - 0.02) })}><ArrowLeft aria-hidden="true" /></button><button className="is-center" onClick={resetBlock}>{w("resetBlock")}</button><button aria-label={w("moveRight")} onClick={() => updateBlock({ x: Math.min(0.25, blockTransform.x + 0.02) })}><ArrowRight aria-hidden="true" /></button><button aria-label={w("moveDown")} onClick={() => updateBlock({ y: Math.min(0.25, blockTransform.y + 0.02) })}><ArrowDown aria-hidden="true" /></button></div>
        </section>
      </div>}
      {kind === "motion" && <div className="wedding-presentation-section">
        <b>{w("motion")}</b>
        <div className="wedding-motion-options">
          {template.presentation.supportedMotionPresetIds.map((id) => {
            const preset = WeddingMotionPresets[id];
            const selected = event.presentation.motionPresetId === id;
            return (
              <button
                key={id}
                className={selected ? "is-selected" : ""}
                onClick={() => updatePresentation({ motionPresetId: id })}
                aria-pressed={selected}
              >
                <span className={`wedding-motion-mark wedding-motion-mark--${id}`} aria-hidden="true"><i /></span>
                <span>
                  <strong>{locale === "ar" ? preset.nameAr : preset.name}</strong>
                  {locale === "ar" && <small>{preset.name}</small>}
                  {locale === "ar" && <em>{preset.descriptionAr}</em>}
                </span>
                {selected && <Check aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>}
    </div>
  );
}

function TransformSlider({ id, label, min, max, step, value, output, onChange }: { id: string; label: string; min: number; max: number; step: number; value: number; output: string; onChange: (value: number) => void }) {
  return <label className="wedding-transform-slider" htmlFor={id}><span>{label}</span><input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} /><output htmlFor={id}>{output}</output></label>;
}

function StepHeading({
  kicker,
  title,
  description,
}: {
  kicker: string;
  title: string;
  description: string;
}) {
  return (
    <header className="wedding-step-heading">
      <span>{kicker}</span>
      <h2>{title}</h2>
      <p>{description}</p>
    </header>
  );
}

function Field({
  label,
  value,
  onChange,
  options,
  textarea = false,
  wide = false,
  dir,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options?: ReadonlyArray<ReadonlyArray<string>>;
  textarea?: boolean;
  wide?: boolean;
  dir?: "rtl" | "ltr";
}) {
  const { dir: appDir } = useAppLocale();
  return (
    <label className={wide ? "is-wide" : ""}>
      <span dir={appDir}>{label}</span>
      {options ? (
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          {options.map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      ) : textarea ? (
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={4}
          dir={dir}
        />
      ) : (
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          dir={dir}
        />
      )}
    </label>
  );
}
