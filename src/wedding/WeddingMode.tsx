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
  ExternalLink,
  Eye,
  FileText,
  ImagePlus,
  MapPin,
  Minus,
  Music2,
  Palette,
  Plus,
  Redo2,
  RotateCcw,
  SkipForward,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import {
  WeddingTemplateRegistry,
  clampGuestCount,
  hasVisibleWeddingExtraNotes,
  normalizeWeddingRsvpDraft,
  normalizeWeddingSpeedMultiplier,
  floralThemes,
  sanitizeExternalUrl,
  weddingFonts,
  resolveInvitationTitle,
  type ArabicFont,
  type FloralTheme,
  type WeddingEventData,
  type WeddingGuestData,
  type WeddingMotionSpeedPreset,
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
import { useLocalDraftHistory } from "../app/useLocalDraftHistory";
import { resolveEventLifecycleBadge } from "../app/lifecycleStatus";
import { CanvasSelectionBar } from "../components/CanvasSelectionBar";
import { AddBlockModal } from "../components/AddBlockModal";
import { PublishSheetModal } from "../components/PublishSheetModal";
import { CustomBlockIcon } from "../components/CustomBlockIcon";
import {
  sanitizeCustomBlockInput,
  type BlockPresetDefinition,
  type CustomBoxBlock,
} from "../utils/customBlocks";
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
  selectedBlock?: WeddingTransformBlockId | null;
  onSelectBlock?: (id: WeddingTransformBlockId) => void;
  onMoveBlock?: (id: WeddingTransformBlockId, x: number, y: number) => void;
  onMoveGlobal?: (x: number, y: number) => void;
  onUpdateBlockTransform?: (id: WeddingTransformBlockId, patch: Partial<BlockTransform>) => void;
  onAutoBalance?: () => void;
  onOpenDirectEdit?: (id: WeddingTransformBlockId) => void;
  onEditEtiquette?: () => void;
  getBlockLabel?: (id: WeddingTransformBlockId) => string;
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
  onEditEtiquette,
  getBlockLabel,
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
  const [extraNotesOpen, setExtraNotesOpen] = useState(false);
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
        speedMultiplier={normalizeWeddingSpeedMultiplier(event.style.textEntranceSpeed)}
        renderScene={(_scene, playback) => (
          <WeddingInvitationSceneRenderer
            blocks={semanticBlocks}
            playback={playback}
            layoutPreset={layoutPreset}
            motionPreset={motionPreset}
            templateId={template.id as WeddingVisualTemplateId}
            visual={event.visual}
            safeZone={presentation.safeZone}
            onOpenRsvp={() => (onOpenDirectEdit ? onOpenDirectEdit("rsvp") : setDrawerOpen(true))}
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
            onEditEtiquette={onEditEtiquette}
            getBlockLabel={getBlockLabel}
            eventStyle={event.style}
            videoUrl={event.videoUrl || event.backgroundMediaUrl}
            etiquetteBadges={event.etiquetteBadges}
            venueMapUrl={event.mapUrl}
            customBlocks={event.customBlocks}
            extraNotesLabel={event.extraNotesLabel}
            onOpenExtraNotes={() => setExtraNotesOpen(true)}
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
            {extraNotesOpen && hasVisibleWeddingExtraNotes(event) && (
              <WeddingExtraNotesSheet
                locale={event.invitationLocale}
                title={event.extraNotesLabel?.trim() || (event.invitationLocale === "ar" ? "ملاحظات إضافية" : "Extra Notes")}
                boxes={(event.customBlocks ?? []).filter((b) => b.enabled)}
                accentColor={event.style.accentColor || "#D4AF37"}
                backgroundColor={event.style.backgroundColor || "#0C2D24"}
                onClose={() => setExtraNotesOpen(false)}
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
  onEditEtiquette,
  getBlockLabel,
  eventStyle,
  videoUrl,
  etiquetteBadges,
  venueMapUrl,
  customBlocks,
  extraNotesLabel,
  onOpenExtraNotes,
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
  selectedBlock?: WeddingTransformBlockId | null;
  onSelectBlock?: (id: WeddingTransformBlockId) => void;
  onMoveBlock?: (id: WeddingTransformBlockId, x: number, y: number) => void;
  onMoveGlobal?: (x: number, y: number) => void;
  onUpdateBlockTransform?: (id: WeddingTransformBlockId, patch: Partial<BlockTransform>) => void;
  onAutoBalance?: () => void;
  onOpenDirectEdit?: (id: WeddingTransformBlockId) => void;
  onEditEtiquette?: () => void;
  getBlockLabel?: (id: WeddingTransformBlockId) => string;
  eventStyle?: WeddingEventData["style"];
  videoUrl?: string;
  etiquetteBadges?: string[];
  venueMapUrl?: string;
  customBlocks?: WeddingEventData["customBlocks"];
  extraNotesLabel?: string;
  onOpenExtraNotes?: () => void;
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
          getBlockLabel={getBlockLabel}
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
              customBlocks={customBlocks}
              extraNotesLabel={extraNotesLabel}
              onEditEtiquette={onEditEtiquette}
              onOpenExtraNotes={onOpenExtraNotes}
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
  customBlocks,
  extraNotesLabel,
  onEditEtiquette,
  onOpenExtraNotes,
}: {
  block: WeddingSemanticBlock;
  onOpenRsvp: () => void;
  readOnly: boolean;
  locale: InvitationLocale;
  etiquetteBadges?: string[];
  venueMapUrl?: string;
  customBlocks?: WeddingEventData["customBlocks"];
  extraNotesLabel?: string;
  onEditEtiquette?: () => void;
  onOpenExtraNotes?: () => void;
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
    const showReception = Boolean(
      block.receptionTime &&
      block.receptionTime.trim() !== (block.startTime ?? "").trim(),
    );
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
        {(showReception || block.dinnerTime) && (
          <div className="wedding-schedule">
            {showReception && (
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
    return (
      <div className="wedding-scene wedding-details">
        {block.venue && <p className="wedding-venue">{block.venue}</p>}
        {block.city && <p className="wedding-city">{block.city}</p>}
      </div>
    );
  }
  const safeVenueMapUrl = sanitizeExternalUrl(venueMapUrl);
  const showExtraNotes = hasVisibleWeddingExtraNotes({ customBlocks });
  const resolvedExtraNotesLabel =
    extraNotesLabel?.trim() || (locale === "ar" ? "ملاحظات إضافية" : "Extra Notes");
  return (
    <div className="wedding-scene wedding-rsvp-reveal">
      {/* Separate Non-Overlapping Etiquette Tap Target */}
      {etiquetteBadges && etiquetteBadges.length > 0 && (
        <div
          className={`wedding-etiquette-pills ${onEditEtiquette ? "cursor-pointer" : ""}`}
          aria-label="ملاحظات الدعوة"
          data-testid="wedding-etiquette-pills"
          onClick={onEditEtiquette ? (e) => {
            e.stopPropagation();
            onEditEtiquette();
          } : undefined}
        >
          {etiquetteBadges.map((badge, idx) => (
            <span key={idx} className="wedding-etiquette-pill">
              {badge}
            </span>
          ))}
        </div>
      )}

      <p className="wedding-rsvp-guest">{invitationT(locale, "privateInvitation")} {block.guestName}</p>

      {/* Functional In-Frame Action Bar: 📍 Location + ✓ Confirm Attendance + Optional Extra Notes */}
      <div className="wedding-action-dock">
        {safeVenueMapUrl && (
          <a
            href={safeVenueMapUrl}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="wedding-action-btn wedding-action-btn--location"
            data-testid="button-wedding-location"
          >
            <MapPin size={14} className="shrink-0" />
            <span>{invitationT(locale, "viewLocation")}</span>
          </a>
        )}

        {!readOnly && (
          <button
            type="button"
            className="wedding-action-btn wedding-action-btn--rsvp wedding-rsvp-button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenRsvp();
            }}
            data-testid="button-wedding-rsvp"
          >
            <Check size={14} className="shrink-0" />
            <span>{invitationT(locale, block.status === "pending" ? "confirmAttendance" : "editResponse")}</span>
          </button>
        )}

        {showExtraNotes && onOpenExtraNotes && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenExtraNotes();
            }}
            data-testid="button-wedding-extra-notes"
            className="wedding-action-btn wedding-action-btn--notes"
          >
            <Sparkles size={13} className="shrink-0" />
            <span>{resolvedExtraNotesLabel}</span>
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

function WeddingExtraNotesSheet({
  locale,
  title,
  boxes,
  accentColor,
  backgroundColor,
  onClose,
}: {
  locale: InvitationLocale;
  title: string;
  boxes: NonNullable<WeddingEventData["customBlocks"]>;
  accentColor: string;
  backgroundColor: string;
  onClose: () => void;
}) {
  const direction = localeDirection(locale);
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="wedding-extra-notes-sheet"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ y: 36, opacity: 0.9 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 36, opacity: 0 }}
        transition={{ type: "spring", bounce: 0, duration: 0.32 }}
        dir={direction}
        className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] border p-5 text-white shadow-2xl apple-safe-bottom max-h-[82dvh] overflow-y-auto"
        style={{
          backgroundColor: backgroundColor || "#0C2D24",
          borderColor: `${accentColor || "#D4AF37"}55`,
        }}
      >
        <div className="apple-sheet-handle mb-3 sm:hidden" style={{ backgroundColor: `${accentColor}66` }} />
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
          <h3 className="text-base font-bold" style={{ color: accentColor || "#D4AF37" }}>
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={locale === "ar" ? "إغلاق" : "Close"}
            className="apple-press flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {boxes.map((box) => {
            const safeUrl = box.actionUrl ? sanitizeExternalUrl(box.actionUrl) : null;
            return (
              <div
                key={box.id}
                className={`rounded-2xl border p-4 bg-white/[0.07] ${box.align === "center" ? "text-center" : "text-start"}`}
                style={{ borderColor: `${accentColor || "#D4AF37"}45` }}
              >
                <div className={`flex items-center gap-2 ${box.align === "center" ? "justify-center" : "justify-start"}`}>
                  <CustomBlockIcon icon={box.icon} size={16} />
                  <p className="text-sm font-bold text-white">{box.title}</p>
                </div>
                {box.body && (
                  <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-white/85">
                    {box.body}
                  </p>
                )}
                {safeUrl && box.actionLabel && (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="apple-press mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold text-[#0C2D24]"
                    style={{ backgroundColor: accentColor || "#D4AF37" }}
                  >
                    <span>{box.actionLabel}</span>
                    <ExternalLink size={12} aria-hidden="true" />
                  </a>
                )}
              </div>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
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
  eventId?: string;
  lifecycleStatus?: "planning" | "active" | "ended" | "archived" | "cancelled";
  invitationPublishedAt?: string | null;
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
  onSave?: () => void | Promise<void>;
  onPublish?: () => Promise<void>;
};

export function WeddingStudio({
  eventId,
  lifecycleStatus = "planning",
  invitationPublishedAt = null,
  event: initialEvent,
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
  onPublish,
}: WeddingStudioProps) {
  const { t, dir, locale } = useAppLocale();
  const isArabic = locale === "ar";
  const [internalPreviewActive, setInternalPreviewActive] = useState(initialPreview ?? false);
  const isPreviewActive = externalPreviewActive !== undefined ? externalPreviewActive : internalPreviewActive;
  const setPreviewActive = (active: boolean) => {
    setInternalPreviewActive(active);
    onTogglePreview?.(active);
  };
  const w = (key: Parameters<typeof weddingBuilderT>[1]) => weddingBuilderT(locale, key);

  const {
    draft: event,
    canUndo,
    canRedo,
    hasUnpublishedChanges,
    applyEdit,
    undo: handleUndo,
    redo: handleRedo,
    discardChanges,
    markPublished,
  } = useLocalDraftHistory<WeddingEventData>({
    eventId: eventId || "wedding-studio-draft",
    initialPublished: initialEvent,
  });

  useEffect(() => {
    onChange(event);
  }, [event, onChange]);

  const [activeTab, setActiveTab] = useState<WeddingEditorTab>("information");
  const [directTarget, setDirectTarget] = useState<WeddingDirectEditTarget>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [addBlockOpen, setAddBlockOpen] = useState(false);
  const [publishSheetOpen, setPublishSheetOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [isUpdatingLive, setIsUpdatingLive] = useState(false);
  const [selectedBlock, setSelectedBlock] = useState<WeddingTransformBlockId | null>(null);
  const [replayKey, setReplayKey] = useState(0);
  const [isSettled, setIsSettled] = useState(false);
  const [transientVisual, setTransientVisual] = useState<WeddingEventData["visual"] | null>(null);
  const [replayEnvelope, setReplayEnvelope] = useState(false);
  const [envelopeDismissed, setEnvelopeDismissed] = useState(false);
  const [showTapHint, setShowTapHint] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem("qr:hint:tap-card:dismissed") !== "1";
    } catch {
      return true;
    }
  });
  const dismissTapHint = () => {
    setShowTapHint(false);
    try {
      window.localStorage.setItem("qr:hint:tap-card:dismissed", "1");
    } catch {
      // Ignore
    }
  };

  const getBlockLabel = (id: WeddingTransformBlockId): string => {
    if (isArabic) {
      switch (id) {
        case "principals": return "أسماء العروسين";
        case "date-time": return "التاريخ والوقت";
        case "venue": return "الموقع والقاعة";
        case "opening": return "الافتتاحية";
        case "hosts": return "أسماء الداعين";
        case "occasion": return "نص الدعوة";
        case "rsvp": return "تأكيد الحضور";
      }
    }
    switch (id) {
      case "principals": return "Couple Names";
      case "date-time": return "Date & Time";
      case "venue": return "Venue";
      case "opening": return "Opening";
      case "hosts": return "Hosts";
      case "occasion": return "Invitation Text";
      case "rsvp": return "RSVP";
    }
  };

  const coupleMonogram = resolveCoupleMonogram(event, locale);
  const optionalWeddingBlocks = new Set<WeddingTransformBlockId>(["opening", "occasion", "hosts", "date-time", "venue"]);
  const activeBlockTransform = selectedBlock ? (event.presentation.transforms.blocks[selectedBlock] ?? defaultWeddingTransform) : defaultWeddingTransform;
  const themeSwatches = [
    event.style.accentColor || "#D4AF37",
    "#FAF6F0",
    "#0D2E24",
    "#1C1917",
    "#D8A48F",
  ].filter((v, i, a) => a.indexOf(v) === i);

  const dragRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    start: { x: number; y: number };
    position: { x: number; y: number };
  } | null>(null);

  const update = (patch: Partial<WeddingEventData>) =>
    applyEdit((curr) => ({ ...curr, ...patch }));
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
    dismissTapHint();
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
    dismissTapHint();
    setActiveTab("design");
    setDirectTarget("artwork");
    setIsSheetOpen(true);
  };

  const handleCloseSheet = () => {
    setIsSheetOpen(false);
    setDirectTarget(null);
  };

  const handleReplay = () => {
    setIsSettled(false);
    setReplayKey((k) => k + 1);
  };

  const customBlocks = event.customBlocks ?? [];
  const handleAddPresetCustomBlock = (preset: BlockPresetDefinition) => {
    const newBox = sanitizeCustomBlockInput({
      title: isArabic ? preset.titleAr : preset.titleEn,
      body: isArabic ? preset.bodyAr : preset.bodyEn,
      icon: preset.icon,
      boxStyle: preset.boxStyle,
      align: "center",
    });
    update({ customBlocks: [...customBlocks, newBox] });
  };
  const handleAddCustomBox = (box: CustomBoxBlock) => {
    update({ customBlocks: [...customBlocks, box] });
  };
  const handleToggleCustomBlock = (id: string) => {
    update({
      customBlocks: customBlocks.map((b) => (b.id === id ? { ...b, enabled: !b.enabled } : b)),
    });
  };
  const handleMoveCustomBlock = (id: string, direction: -1 | 1) => {
    const idx = customBlocks.findIndex((b) => b.id === id);
    const target = idx + direction;
    if (idx < 0 || target < 0 || target >= customBlocks.length) return;
    const next = [...customBlocks];
    [next[idx], next[target]] = [next[target], next[idx]];
    update({ customBlocks: next });
  };

  const lifecycleBadge = resolveEventLifecycleBadge({
    lifecycleStatus,
    invitationPublishedAt,
    hasUnpublishedChanges,
  });

  const handleUpdateLive = async () => {
    setIsUpdatingLive(true);
    try {
      await onSave?.();
      markPublished(event);
    } finally {
      setIsUpdatingLive(false);
    }
  };

  const handleConfirmPublishLive = async () => {
    setIsUpdatingLive(true);
    try {
      await onSave?.();
      await onPublish?.();
      markPublished(event);
      setPublishSheetOpen(false);
    } finally {
      setIsUpdatingLive(false);
    }
  };

  const statusPillLabel =
    lifecycleBadge === "live"
      ? t("statusLive")
      : lifecycleBadge === "unpublished_edits"
        ? t("statusUnpublishedEdits")
        : lifecycleBadge === "ended"
          ? t("statusEnded")
          : t("statusDraft");

  const statusPillClass =
    lifecycleBadge === "live"
      ? "bg-[#EBF5F0] text-[#1B6344]"
      : lifecycleBadge === "unpublished_edits"
        ? "bg-[#FFF3DC] text-[#8B5A12]"
        : "bg-black/[0.06] text-[#4E5A54]";

  return (
    <div className="wedding-studio wedding-studio--modern apple-canvas-interactive" dir={dir}>
      {/* Single 56px Frosted Top Bar */}
      <div className="apple-glass sticky top-0 z-40 flex h-14 w-full items-center justify-between border-b border-black/[0.07] px-3 sm:px-5">
        <div className="flex items-center gap-2 min-w-0">
          <a
            href="/dashboard"
            onClick={(e) => {
              if (onReturnToEvent && !eventId) {
                e.preventDefault();
                onReturnToEvent();
              }
            }}
            data-testid="link-back-to-overview-step"
            aria-label={t("myEvents")}
            className="apple-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/[0.04] text-[#17251F] hover:bg-black/[0.08]"
          >
            <ArrowLeft className={dir === "rtl" ? "rotate-180" : ""} size={18} />
          </a>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              aria-label={t("undo")}
              data-testid="button-wedding-undo"
              className="apple-press flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-white/85 text-[#17251F] hover:bg-white disabled:opacity-30"
            >
              <Undo2 size={15} />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              aria-label={t("redo")}
              data-testid="button-wedding-redo"
              className="apple-press flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-white/85 text-[#17251F] hover:bg-white disabled:opacity-30"
            >
              <Redo2 size={15} />
            </button>
          </div>

          <span
            data-testid="wedding-studio-status-pill"
            className={`hidden sm:inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold ${statusPillClass}`}
          >
            {statusPillLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewActive(true)}
            data-testid="button-preview-invitation-canvas"
            aria-label={t("previewInvitation")}
            className="apple-press flex h-10 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white/85 px-3.5 text-xs font-semibold text-[#17251F] hover:bg-white"
          >
            <Eye size={15} />
            <span className="hidden sm:inline">{t("preview")}</span>
          </button>

          {lifecycleBadge === "draft" && (
            <button
              type="button"
              onClick={() => setPublishSheetOpen(true)}
              disabled={isUpdatingLive}
              data-testid="button-publish-wedding"
              className="apple-press flex h-10 items-center gap-1.5 rounded-full bg-[#0A2E23] px-4 text-xs font-bold text-white shadow-xs hover:brightness-110 disabled:opacity-40"
            >
              <Sparkles size={14} />
              <span>{t("publishLive")}</span>
            </button>
          )}

          {lifecycleBadge === "unpublished_edits" && (
            <button
              type="button"
              onClick={() => void handleUpdateLive()}
              disabled={isUpdatingLive}
              data-testid="button-update-wedding-live"
              className="apple-press flex h-10 items-center gap-1.5 rounded-full bg-[#0A2E23] px-4 text-xs font-bold text-white shadow-xs hover:brightness-110 disabled:opacity-40"
            >
              <Check size={14} />
              <span>{isUpdatingLive ? t("saving") : t("updateLive")}</span>
            </button>
          )}

          {lifecycleBadge === "live" && (
            <a
              href={eventId ? `/weddings/${encodeURIComponent(eventId)}/send` : overviewHref || "/dashboard"}
              data-testid="button-share-wedding-live"
              className="apple-press flex h-10 items-center gap-1.5 rounded-full bg-[#0A2E23] px-4 text-xs font-bold text-white shadow-xs hover:brightness-110"
            >
              <ExternalLink size={14} />
              <span>{t("shareAction")}</span>
            </a>
          )}
        </div>
      </div>

      {/* Calm Inline Bar when Live event has pending local edits */}
      {lifecycleBadge === "unpublished_edits" && (
        <div
          data-testid="wedding-unpublished-edits-bar"
          className="flex items-center justify-between gap-3 border-b border-[#D4AF37]/30 bg-[#FFF8E8] px-4 py-2 text-xs text-[#6B4A10]"
        >
          <span className="font-medium">{t("unpublishedBanner")}</span>
          <button
            type="button"
            onClick={() => setDiscardConfirmOpen(true)}
            data-testid="button-discard-wedding-edits"
            className="apple-press shrink-0 rounded-full border border-[#6B4A10]/25 bg-white/80 px-3 py-1 text-[11px] font-bold text-[#6B4A10] hover:bg-white"
          >
            {t("discard")}
          </button>
        </div>
      )}

      {/* First-Visit Self-Cleaning Hint */}
      {showTapHint && (
        <div className="flex justify-center pt-2 px-4">
          <button
            type="button"
            onClick={dismissTapHint}
            data-testid="wedding-tap-to-edit-hint"
            className="apple-glass apple-press inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-[#0A2E23]"
          >
            <Sparkles size={12} className="text-[#8B7040]" aria-hidden="true" />
            <span>{t("tapAnythingToEdit")}</span>
            <X size={12} className="opacity-60" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Studio View: Centered 9:16 Preview Canvas + Sleek Motion Pill */}
      <div className="wedding-studio-main flex flex-col items-center gap-2.5 pb-28 sm:pb-16">
        <div className="wedding-live-preview wedding-live-preview--dominant">
          <div
            className="wedding-preview-canvas wedding-preview-canvas--interactive"
            onClick={(e) => {
              const target = e.target as HTMLElement;
              if (
                !target.closest(".wedding-custom-block") &&
                !target.closest(".wedding-position-surface")
              ) {
                setSelectedBlock(null);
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
              onEditEtiquette={() => {
                setSelectedBlock(null);
                setActiveTab("information");
                setDirectTarget("etiquette");
                setIsSheetOpen(true);
              }}
              getBlockLabel={getBlockLabel}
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

        {/* Sleek Apple-Glass Motion Pill (Between 9:16 Card and Calm Canvas Dock, Hidden in Preview) */}
        {!isPreviewActive && (
          <div
            data-testid="wedding-motion-pill"
            className="apple-glass inline-flex max-w-[calc(100vw-24px)] flex-wrap items-center justify-center gap-1 rounded-full px-2 py-1 shadow-md border border-black/[0.08]"
          >
            <button
              type="button"
              onClick={handleReplay}
              data-testid="motion-pill-replay"
              aria-label={isArabic ? "إعادة الحركة" : "Replay"}
              className="apple-press inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-[11px] font-bold text-[#0C2D24] hover:bg-white/70"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>{isArabic ? "إعادة" : "Replay"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsSettled(true);
                setEnvelopeDismissed(true);
                setReplayEnvelope(false);
              }}
              data-testid="motion-pill-end"
              aria-label={isArabic ? "نهاية الحركة" : "End"}
              className={`apple-press inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-[11px] font-bold transition ${
                isSettled
                  ? "bg-[#0C2D24] text-white"
                  : "text-[#0C2D24] hover:bg-white/70"
              }`}
            >
              <SkipForward size={13} aria-hidden="true" />
              <span>{isArabic ? "النهاية" : "End"}</span>
            </button>

            <span className="h-4 w-px bg-black/10" aria-hidden="true" />

            <div
              role="group"
              aria-label={isArabic ? "سرعة الحركة" : "Animation Speed"}
              data-testid="motion-pill-speed"
              className="inline-flex items-center gap-0.5 rounded-full bg-black/[0.05] p-0.5"
            >
              {(
                [
                  { id: "slow", label: "0.75×", title: isArabic ? "بطيء" : "Slow" },
                  { id: "normal", label: "1×", title: isArabic ? "عادي" : "Normal" },
                  { id: "fast", label: "1.5×", title: isArabic ? "سريع" : "Fast" },
                ] as const
              ).map((preset) => {
                const active = (event.style.textEntranceSpeed ?? "normal") === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`motion-speed-${preset.id}`}
                    aria-label={`${preset.title} (${preset.label})`}
                    aria-pressed={active}
                    onClick={() => {
                      update({
                        style: {
                          ...event.style,
                          textEntranceSpeed: preset.id as WeddingMotionSpeedPreset,
                        },
                      });
                      handleReplay();
                    }}
                    className={`apple-press min-h-9 rounded-full px-2.5 text-[11px] font-bold apple-tabular transition ${
                      active
                        ? "bg-white text-[#0C2D24] shadow-xs"
                        : "text-[#5A6560] hover:text-[#0C2D24]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Calm Canvas Dock OR Morphing Contextual Selection Bar */}
      {!selectedBlock ? (
        <div
          className="fixed bottom-[76px] sm:bottom-5 inset-x-3 mx-auto z-30 flex max-w-lg items-center justify-center gap-2 transition-all duration-180"
          data-testid="wedding-calm-dock"
        >
          <div className="apple-glass flex items-center gap-1.5 rounded-[22px] p-1.5 shadow-xl border border-black/[0.08]">
            <button
              type="button"
              onClick={() => {
                setActiveTab("design");
                setDirectTarget("style");
                setIsSheetOpen(true);
              }}
              data-testid="button-wedding-style-pill"
              className="apple-press apple-tap-target inline-flex items-center gap-1.5 rounded-2xl bg-[#0C2D24] px-3.5 py-2 text-xs font-bold text-white shadow-xs"
            >
              <Palette size={14} className="text-[#D4AF37]" aria-hidden="true" />
              <span>{isArabic ? "المظهر والخلفية" : "Style & Background"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("information");
                setDirectTarget("etiquette");
                setIsSheetOpen(true);
              }}
              data-testid="button-wedding-etiquette-pill"
              className="apple-press apple-tap-target inline-flex items-center gap-1.5 rounded-2xl bg-white/85 px-3 py-2 text-xs font-bold text-[#0C2D24] border border-black/[0.06]"
            >
              <span>{isArabic ? "عبارات التنبيه" : "Etiquette"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("more");
                setDirectTarget("extra-notes");
                setIsSheetOpen(true);
              }}
              data-testid="button-wedding-extra-notes-pill"
              className="apple-press apple-tap-target inline-flex items-center gap-1.5 rounded-2xl bg-white/85 px-3 py-2 text-xs font-bold text-[#0C2D24] border border-black/[0.06]"
            >
              <span>
                {customBlocks.length > 0
                  ? `${isArabic ? "ملاحظات إضافية" : "Extra Notes"} · ${customBlocks.length}`
                  : isArabic
                    ? "+ ملاحظات إضافية"
                    : "+ Extra Notes"}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <CanvasSelectionBar
          selectedLabel={getBlockLabel(selectedBlock)}
          onEdit={() => handleOpenDirectEdit(selectedBlock)}
          onScaleDown={() => {
            const currentScale = activeBlockTransform.scale ?? 1;
            const nextScale = Math.max(0.75, Math.round((currentScale - 0.08) * 100) / 100);
            updateBlockTransform(selectedBlock, { scale: nextScale });
          }}
          onScaleUp={() => {
            const currentScale = activeBlockTransform.scale ?? 1;
            const nextScale = Math.min(1.35, Math.round((currentScale + 0.08) * 100) / 100);
            updateBlockTransform(selectedBlock, { scale: nextScale });
          }}
          color={activeBlockTransform.color}
          palette={themeSwatches}
          onColorChange={(hex) => updateBlockTransform(selectedBlock, { color: hex })}
          canReset={Math.abs(activeBlockTransform.x) > 0.001 || Math.abs(activeBlockTransform.y) > 0.001}
          resetLabel={isArabic ? "توسيط" : "Reset"}
          onReset={() => updateBlockTransform(selectedBlock, { x: 0, y: 0 })}
          canHide={optionalWeddingBlocks.has(selectedBlock)}
          hideLabel={isArabic ? "إخفاء" : "Hide"}
          onHide={() => {
            updateBlockTransform(selectedBlock, { hidden: true });
            setSelectedBlock(null);
          }}
          onDone={() => setSelectedBlock(null)}
          dir={dir}
          labels={{
            edit: isArabic ? "تعديل" : "Edit",
            color: isArabic ? "اللون" : "Color",
            done: isArabic ? "تم" : "Done",
            shrink: isArabic ? "تصغير" : "Decrease size",
            grow: isArabic ? "تكبير" : "Increase size",
          }}
        />
      )}

      {/* + Add Block Modal (Presets + Custom Box) */}
      <AddBlockModal
        open={addBlockOpen}
        onClose={() => setAddBlockOpen(false)}
        onAddPreset={handleAddPresetCustomBlock}
        onAddCustomBox={handleAddCustomBox}
        isArabic={isArabic}
        dir={dir}
        themePreview={{
          backgroundColor: event.style.backgroundColor || "#0C2D24",
          primaryColor: "#FFFFFF",
          accentColor: event.style.accentColor || "#D4AF37",
        }}
      />

      {/* 1-Step Publish Live Sheet */}
      <PublishSheetModal
        open={publishSheetOpen}
        onClose={() => setPublishSheetOpen(false)}
        onConfirmPublish={() => void handleConfirmPublishLive()}
        isPublishing={isUpdatingLive}
        isArabic={isArabic}
        dir={dir}
      />

      {/* Discard Confirmation Sheet */}
      {discardConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDiscardConfirmOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-t-[28px] sm:rounded-[28px] border border-black/10 bg-[#FAF8F4] p-5 text-[#17251F] shadow-2xl apple-safe-bottom">
            <div className="apple-sheet-handle mb-3 sm:hidden" />
            <h3 className="text-base font-bold text-[#0A2E23]">{t("discardConfirmTitle")}</h3>
            <p className="mt-1.5 text-xs text-[#5A6560]">{t("discardConfirmBody")}</p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setDiscardConfirmOpen(false)}
                className="apple-press flex-1 rounded-2xl border border-black/10 bg-white py-2.5 text-xs font-bold text-[#17251F]"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                onClick={() => {
                  discardChanges();
                  setDiscardConfirmOpen(false);
                }}
                data-testid="confirm-discard-wedding-edits"
                className="apple-press flex-1 rounded-2xl bg-[#8c302b] py-2.5 text-xs font-bold text-white"
              >
                {t("discard")}
              </button>
            </div>
          </div>
        </div>
      )}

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
        onPreviewIntro={() => {
          handleCloseSheet();
          if (event.enableEnvelopeOpener) {
            setEnvelopeDismissed(false);
            setReplayEnvelope(true);
          } else {
            handleReplay();
          }
        }}
        isSettled={isSettled}
        onToggleSettled={setIsSettled}
        selectedBlock={selectedBlock ?? "principals"}
        onSelectBlock={setSelectedBlock}
        onOpenAddCustomBox={() => setAddBlockOpen(true)}
        onToggleCustomBlock={handleToggleCustomBlock}
        onMoveCustomBlock={handleMoveCustomBlock}
        onDeleteCustomBlock={(id) =>
          update({ customBlocks: customBlocks.filter((b) => b.id !== id) })
        }
      />

      {/* True Full-Screen Guest Preview */}
      {isPreviewActive && (
        <div
          data-testid="wedding-preview-modal"
          role="dialog"
          aria-modal="true"
          aria-label={t('previewInvitation')}
          className="fixed inset-0 z-50 flex flex-col bg-[#0C2D24] text-white"
        >
          <div className="fixed inset-x-0 top-4 z-50 flex justify-center pointer-events-none">
            <button
              type="button"
              onClick={() => setPreviewActive(false)}
              data-testid="button-return-to-editor"
              className="apple-glass apple-press apple-tap-target pointer-events-auto inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-[#0A2E23] shadow-xl"
            >
              <X size={15} aria-hidden="true" />
              <span>{t('exitPreview')}</span>
            </button>
          </div>
          <main className="relative flex flex-1 items-center justify-center overflow-auto p-4 pt-16 sm:p-6">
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
