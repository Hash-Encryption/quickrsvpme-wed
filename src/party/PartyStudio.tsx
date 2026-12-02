import {
  type ReactNode,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coffee,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Gift,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  MapPin,
  Minus,
  Music2,
  Palette,
  PartyPopper,
  Plus,
  Redo2,
  Save,
  Shirt,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { AppLanguageControl, useAppLocale } from '../i18n/app-locale.tsx';
import { localeDirection, type InvitationLocale } from '../i18n/locale.ts';
import {
  changePartyStyle,
  changePartyTemplate,
  formatPartyDate,
  getTemplateDefaultBlocks,
  OCCASION_BLUEPRINTS,
  partyStyles,
  partyTemplates,
  resolvePartyStyleId,
  type OccasionBlueprint,
  type PartyEventData,
  type PartyLayout,
  type PartyMotion,
  type PartyTemplateId,
  type PartyTypography,
} from './model.ts';
import {
  PartyInvitationRenderer,
  QRPassMark,
  type BlockContent,
  type BlockKey,
  type StudioBlock,
} from './PartyInvitationRenderer.tsx';
import { DualHijriCalendar } from '../components/DualHijriCalendar.tsx';
import { SAUDI_TIME_ANCHORS, formatDualDateSummary } from '../utils/saudiCalendar.ts';
import {
  deriveBrandTheme,
  extractColorsFromImageDataUrl,
  hexToRgb,
  getRelativeLuminance,
  mixColors,
  processLogoDataUrl,
  SAUDI_LUXURY_PALETTES,
  type ExtractedPalette,
} from '../utils/brandColorExtractor.ts';
import { useLocalDraftHistory } from '../app/useLocalDraftHistory.ts';
import { resolveEventLifecycleBadge } from '../app/lifecycleStatus.ts';
import { FloatingBlocksRail } from '../components/FloatingBlocksRail.tsx';
import { CanvasSelectionBar } from '../components/CanvasSelectionBar.tsx';
import { AddBlockModal } from '../components/AddBlockModal.tsx';
import { PublishSheetModal } from '../components/PublishSheetModal.tsx';
import {
  customBoxToStudioBlock,
  type BlockPresetDefinition,
  type CustomBoxBlock,
} from '../utils/customBlocks.ts';

export type PartyStudioProps = {
  embedded?: boolean;
  eventId?: string;
  lifecycleStatus?: 'planning' | 'active' | 'ended' | 'archived' | 'cancelled';
  invitationPublishedAt?: string | null;
  initialEvent: PartyEventData;
  initialBlocks: StudioBlock[];
  invitationLocale: InvitationLocale;
  onSave?: (
    event: PartyEventData,
    blocks: StudioBlock[],
    locale: InvitationLocale
  ) => Promise<void>;
  onPublish?: () => Promise<void>;
  publishAllowed?: boolean;
  publishLabel?: string;
  isPublishing?: boolean;
  saveStatus?: 'saved' | 'saving' | 'error' | 'conflict';
  storageAvailable?: boolean;
  backHref?: string;
  backLabel?: string;
  draftTitle?: string;
};

type DrawerTab = 'info' | 'design' | 'rsvp' | 'edit-block' | null;

type HistorySnapshot = {
  event: PartyEventData;
  blocks: StudioBlock[];
  invitationLocale: InvitationLocale;
};

function getBlockDefaultLabel(key: BlockKey, isArabic: boolean): string {
  switch (key) {
    case 'schedule':
      return isArabic ? 'برنامج الحفل والجدول الزمني' : 'Event Agenda & Timeline';
    case 'catering':
      return isArabic ? 'قائمة الضيافة وتفاصيل البوفيه' : 'Hospitality & Dining';
    case 'dress':
      return isArabic ? 'الزي المعتمد والمظهر' : 'Dress Code & Attire';
    case 'venue':
      return isArabic ? 'موقع القاعة ومخطط الوصول' : 'Venue & Location';
    case 'host':
      return isArabic ? 'كلمة المضيف والترحيب' : 'Host Greeting';
    case 'faq':
      return isArabic ? 'المواقف، البوابات ومعلومات الوصول' : 'Valet, Gates & Access';
    case 'text':
      return isArabic ? 'قسم مخصص ذكي' : 'Custom Smart Section';
    case 'cta':
      return isArabic ? 'رابط تفاعلي' : 'External Action Link';
    case 'registry':
      return isArabic ? 'مميزات المناسبة' : 'Highlights & Gifts';
    case 'song':
      return isArabic ? 'ركن تهاني الضيوف' : 'Guest Wishes';
    case 'divider':
      return isArabic ? 'فاصل زخرفي' : 'Ornamental Divider';
    case 'spacer':
      return isArabic ? 'مسافة تباعد' : 'Spacing';
    default:
      return key;
  }
}

const SAUDI_WORDING_PRESETS = [
  {
    label: 'رسمية للشركات',
    labelEn: 'Corporate Formal',
    text: 'يسر مجلس الإدارة دعوتكم لحضور حفل العشاء السنوي وتكريم نخبة الإنجازات والشركاء في أمسية استثنائية تجمع قادة الأعمال.',
  },
  {
    label: 'احتفالية راقية',
    labelEn: 'Warm Celebration',
    text: 'يسعدنا ويشرفنا حضوركم ومشاركتنا بهجة هذه المناسبة السعيدة، لنصنع معاً ذكريات تدوم في أمسية مفعمة بالألفة والسرور.',
  },
  {
    label: 'تخرج وإنجاز',
    labelEn: 'Graduation & Honor',
    text: 'بكل فخر واعتزاز، نتشرف بدعوتكم لمشاركتنا فرحة التخرج والاحتفاء بمسيرة ملؤها الاجتهاد والنجاح والتميز.',
  },
  {
    label: 'مجلس واستراحة',
    labelEn: 'Majlis Gathering',
    text: 'نتشرف بحضوركم الكريم في مجلسنا العامر ونسعد بطيب اللقاء وتبادل الأحاديث الودية في أجواء أخوية دافئة.',
  },
];

const ETIQUETTE_BADGE_OPTIONS = [
  'جنة الأطفال منازلهم',
  'ممنوع التصوير',
  'الدخول ببطاقة الدعوة',
  'خدمة صف السيارات (Valet)',
];

const LUXURY_BG_PRESETS = [
  {
    name: 'نجدي تراثي',
    nameEn: 'Najdi Sandstone',
    url: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1200&q=80',
  },
  {
    name: 'حرير وذهب',
    nameEn: 'Midnight Silk',
    url: 'https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=1200&q=80',
  },
  {
    name: 'زمرد دمقسي',
    nameEn: 'Emerald Damask',
    url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80',
  },
  {
    name: 'رخام لؤلؤي',
    nameEn: 'Pearl Marble',
    url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
  },
];

export function PartyStudio({
  embedded = false,
  eventId,
  lifecycleStatus = 'planning',
  invitationPublishedAt = null,
  initialEvent,
  initialBlocks,
  invitationLocale: initialLocale,
  onSave,
  onPublish,
  publishAllowed = true,
  publishLabel,
  isPublishing = false,
  saveStatus = 'saved',
  storageAvailable = true,
  backHref = '/dashboard',
  backLabel,
  draftTitle,
}: PartyStudioProps) {
  const { t, locale: appLocale, dir } = useAppLocale();
  const [, navigate] = useLocation();

  const isArabic = appLocale === 'ar';

  const initialSnapshot = useMemo<HistorySnapshot>(
    () => ({
      event: initialEvent,
      blocks: initialBlocks,
      invitationLocale: initialLocale,
    }),
    [initialEvent, initialBlocks, initialLocale]
  );

  const {
    draft,
    canUndo,
    canRedo,
    hasUnpublishedChanges,
    applyEdit,
    undo: handleUndo,
    redo: handleRedo,
    discardChanges,
    markPublished,
  } = useLocalDraftHistory<HistorySnapshot>({
    eventId: eventId || 'party-studio-draft',
    initialPublished: initialSnapshot,
  });

  const event = draft.event;
  const blocks = draft.blocks;
  const invitationLocale = draft.invitationLocale;

  const setInvitationLocale = useCallback(
    (nextLocale: InvitationLocale) => {
      applyEdit((curr) => ({ ...curr, invitationLocale: nextLocale }));
    },
    [applyEdit]
  );

  // View Mode: Invitation Card vs. VIP Gate Pass
  const [viewMode, setViewMode] = useState<'invitation' | 'pass'>('invitation');

  // Active Contextual Drawer & Overlays
  const [activeTab, setActiveTab] = useState<DrawerTab>(null);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [blocksRailOpen, setBlocksRailOpen] = useState(false);
  const [addBlockOpen, setAddBlockOpen] = useState(false);
  const [publishSheetOpen, setPublishSheetOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [isUpdatingLive, setIsUpdatingLive] = useState(false);
  const [isPreviewOnly, setIsPreviewOnly] = useState(false);
  const [showTapHint, setShowTapHint] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('qr:hint:tap-card:dismissed') !== '1';
    } catch {
      return true;
    }
  });
  const dismissTapHint = useCallback(() => {
    setShowTapHint(false);
    try {
      window.localStorage.setItem('qr:hint:tap-card:dismissed', '1');
    } catch {
      // Ignore
    }
  }, []);

  const [isExtractingColors, setIsExtractingColors] = useState(false);
  const [autoRemoveWhiteBg, setAutoRemoveWhiteBg] = useState(true);
  const [rawLogoUrl, setRawLogoUrl] = useState<string | null>(initialEvent.logoUrl || null);
  const [extractedPalette, setExtractedPalette] = useState<ExtractedPalette | null>(null);
  const [replayEnvelope, setReplayEnvelope] = useState(false);

  const currentTab: DrawerTab = activeTab;

  // Esc key closes contextual sheet
  useEffect(() => {
    if (!currentTab) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveTab(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentTab]);

  const canvasContainerRef = useRef<HTMLDivElement>(null);

  // Auto-Scroll live invitation canvas to active section or block
  useEffect(() => {
    if (!currentTab) return;
    if (currentTab === 'info' || currentTab === 'design') {
      canvasContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (currentTab === 'edit-block' && selectedBlockId) {
      const timer = setTimeout(() => {
        const el = document.getElementById(`party-block-${selectedBlockId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [currentTab, selectedBlockId]);

  // Keyboard shortcut listener for Undo/Redo
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else {
          e.preventDefault();
          handleUndo();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  // Mutator helpers (local-first; remote writes occur ONLY on Publish Live / Update Live)
  const updateEventFields = useCallback(
    (patch: Partial<PartyEventData>) => {
      applyEdit((curr) => ({ ...curr, event: { ...curr.event, ...patch } }));
    },
    [applyEdit]
  );

  const handleTemplateSwitch = (tplId: PartyTemplateId) => {
    applyEdit((curr) => ({
      ...curr,
      event: changePartyTemplate(curr.event, tplId),
      blocks: getTemplateDefaultBlocks(tplId, curr.blocks),
    }));
  };

  const handleStyleSwitch = (styleId: string) => {
    applyEdit((curr) => ({
      ...curr,
      event: changePartyStyle(curr.event, styleId),
    }));
  };

  // Block management
  const handleMoveBlock = (index: number, direction: -1 | 1) => {
    applyEdit((curr) => {
      const target = index + direction;
      if (target < 0 || target >= curr.blocks.length) return curr;
      const nextBlocks = [...curr.blocks];
      [nextBlocks[index], nextBlocks[target]] = [nextBlocks[target], nextBlocks[index]];
      return { ...curr, blocks: nextBlocks };
    });
  };

  const handleMoveBlockById = (id: string, direction: -1 | 1) => {
    const idx = blocks.findIndex((b) => b.id === id);
    if (idx >= 0) handleMoveBlock(idx, direction);
  };

  const handleToggleBlock = (id: string) => {
    applyEdit((curr) => ({
      ...curr,
      blocks: curr.blocks.map((b) => (b.id === id ? { ...b, enabled: !b.enabled } : b)),
    }));
  };

  const handleDuplicateBlock = (id: string) => {
    const idx = blocks.findIndex((b) => b.id === id);
    if (idx < 0) return;
    const clone: StudioBlock = {
      ...structuredClone(blocks[idx]),
      id: crypto.randomUUID(),
      label: `${blocks[idx].label} (${isArabic ? 'نسخة' : 'Copy'})`,
    };
    applyEdit((curr) => {
      const nextBlocks = [...curr.blocks];
      nextBlocks.splice(idx + 1, 0, clone);
      return { ...curr, blocks: nextBlocks };
    });
    setSelectedBlockId(clone.id);
    setActiveTab('edit-block');
  };

  const handleDeleteBlock = (id: string) => {
    if (!window.confirm(t('confirmDelete'))) return;
    applyEdit((curr) => ({
      ...curr,
      blocks: curr.blocks.filter((b) => b.id !== id),
    }));
    if (selectedBlockId === id) {
      setSelectedBlockId(null);
      if (activeTab === 'edit-block') setActiveTab(null);
    }
  };

  const handleAddBlock = (key: BlockKey) => {
    const newBlock: StudioBlock = {
      id: crypto.randomUUID(),
      key,
      enabled: true,
      label: getBlockDefaultLabel(key, isArabic),
      eyebrow: key.toUpperCase(),
      content: {
        heading: getBlockDefaultLabel(key, isArabic),
        note: '',
        entree: key === 'catering' ? ['Signature Dish 1', 'Signature Dish 2'] : undefined,
        swatches:
          key === 'catering' || key === 'dress'
            ? ['#0A2E23', '#D4AF37', '#C28B55']
            : undefined,
        questions: key === 'faq' ? [{ q: 'Question 1', a: 'Answer 1' }] : undefined,
        customLayout: key === 'text' ? 'editorial-card' : undefined,
      },
    };
    applyEdit((curr) => ({ ...curr, blocks: [...curr.blocks, newBlock] }));
    setSelectedBlockId(newBlock.id);
    setActiveTab('edit-block');
  };

  const handleAddPresetBlock = (preset: BlockPresetDefinition) => {
    const newBlock: StudioBlock = {
      id: crypto.randomUUID(),
      key: preset.partyKey,
      enabled: true,
      label: isArabic ? preset.titleAr : preset.titleEn,
      eyebrow: preset.partyKey.toUpperCase(),
      content: {
        heading: isArabic ? preset.titleAr : preset.titleEn,
        note: isArabic ? preset.bodyAr : preset.bodyEn,
        icon: preset.icon,
        boxStyle: preset.boxStyle,
      },
    };
    applyEdit((curr) => ({ ...curr, blocks: [...curr.blocks, newBlock] }));
  };

  const handleAddCustomBox = (box: CustomBoxBlock) => {
    const newBlock = customBoxToStudioBlock(box, isArabic);
    applyEdit((curr) => ({ ...curr, blocks: [...curr.blocks, newBlock] }));
  };

  const handleUpdateBlockContent = (id: string, patch: Partial<BlockContent>) => {
    applyEdit((curr) => ({
      ...curr,
      blocks: curr.blocks.map((b) =>
        b.id === id ? { ...b, content: { ...b.content, ...patch } } : b
      ),
    }));
  };

  // Explicit remote publish / update
  const lifecycleBadge = resolveEventLifecycleBadge({
    lifecycleStatus,
    invitationPublishedAt,
    hasUnpublishedChanges,
  });

  const handleUpdateLive = async () => {
    if (!onSave) return;
    setIsUpdatingLive(true);
    try {
      await onSave(event, blocks, invitationLocale);
      markPublished({ event, blocks, invitationLocale });
    } finally {
      setIsUpdatingLive(false);
    }
  };

  const handleConfirmPublishLive = async () => {
    setIsUpdatingLive(true);
    try {
      if (onSave) {
        await onSave(event, blocks, invitationLocale);
      }
      if (onPublish) {
        await onPublish();
      }
      markPublished({ event, blocks, invitationLocale });
      setPublishSheetOpen(false);
    } finally {
      setIsUpdatingLive(false);
    }
  };

  // Direct selection from Canvas
  const handleSelectBlockFromPreview = (id: string) => {
    dismissTapHint();
    setSelectedBlockId(id);
    setActiveTab('edit-block');
  };

  const handleSelectSectionFromPreview = (sec: string) => {
    dismissTapHint();
    setSelectedBlockId(null);
    if (sec === 'design') {
      setActiveTab('design');
    } else if (sec === 'rsvp') {
      setActiveTab('rsvp');
    } else {
      setActiveTab('info');
    }
    canvasContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Logo file upload handler with auto white-background removal and immediate brand color extraction & application
  const handleLogoUpload = async (file: File) => {
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) {
        setRawLogoUrl(dataUrl);
        setIsExtractingColors(true);
        try {
          const processed = autoRemoveWhiteBg
            ? await processLogoDataUrl(dataUrl, true)
            : dataUrl;
          const palette = await extractColorsFromImageDataUrl(processed || dataUrl);
          setExtractedPalette(palette);

          // Auto-apply Brand Dark theme immediately upon upload
          const defaultTheme =
            palette.themes?.dark ||
            deriveBrandTheme(palette.dominantHex || palette.background, palette.accentHex || palette.accent, 'dark');

          updateEventFields({
            logoUrl: processed,
            backgroundColor: defaultTheme.backgroundColor,
            primaryColor: defaultTheme.primaryColor,
            accentColor: defaultTheme.accentColor,
            brandPalette: palette.swatches,
          });
        } finally {
          setIsExtractingColors(false);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  // Background image file upload handler
  const handleBackgroundUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      if (dataUrl) {
        updateEventFields({ backgroundImageUrl: dataUrl });
      }
    };
    reader.readAsDataURL(file);
  };

  // Brand color extraction
  const extractBrandColors = async (logoUrl: string) => {
    setIsExtractingColors(true);
    try {
      const palette = await extractColorsFromImageDataUrl(logoUrl);
      setExtractedPalette(palette);
      updateEventFields({
        brandPalette: palette.swatches,
      });
    } finally {
      setIsExtractingColors(false);
    }
  };

  const handleApplyLogoTheme = (mode: 'dark' | 'light' | 'bold' | 'vibrant') => {
    if (!extractedPalette) return;
    const themeKey = mode === 'vibrant' ? 'bold' : mode;
    const theme =
      (mode === 'vibrant' ? (extractedPalette.themes?.vibrant || extractedPalette.themes?.bold) : extractedPalette.themes?.[themeKey]) ||
      deriveBrandTheme(
        extractedPalette.dominantHex || extractedPalette.background,
        extractedPalette.accentHex || extractedPalette.accent,
        mode
      );

    updateEventFields({
      backgroundColor: theme.backgroundColor,
      primaryColor: theme.primaryColor,
      accentColor: theme.accentColor,
      brandPalette: extractedPalette.swatches,
    });
  };

  const handleResetToTemplateColors = () => {
    updateEventFields({
      backgroundColor: null,
      primaryColor: null,
      accentColor: null,
    });
  };

  const handleApplyLogoColors = async () => {
    if (!event.logoUrl) return;
    setIsExtractingColors(true);
    try {
      const palette = await extractColorsFromImageDataUrl(event.logoUrl);
      setExtractedPalette(palette);
      const theme =
        palette.themes?.dark ||
        deriveBrandTheme(palette.dominantHex || palette.background, palette.accent, 'dark');

      updateEventFields({
        backgroundColor: theme.backgroundColor,
        primaryColor: theme.primaryColor,
        accentColor: theme.accentColor,
        brandPalette: palette.swatches,
      });
    } finally {
      setIsExtractingColors(false);
    }
  };

  const activeBlock = blocks.find((b) => b.id === selectedBlockId);

  const deferredEvent = useDeferredValue(event);
  const deferredBlocks = useDeferredValue(blocks);

  // Active theme colors for studio previews
  const styleKey = resolvePartyStyleId(event.templateId, event.styleId);
  const activeStyle = partyStyles[styleKey] ?? partyStyles['luxury-emerald'];
  const activeBg = event.backgroundColor || activeStyle.backgroundColor;
  const activePrimary = event.primaryColor || activeStyle.primaryColor;
  const activeAccent = event.accentColor || activeStyle.accentColor;

  const isDarkCanvas = useMemo(() => {
    try {
      const [r, g, b] = hexToRgb(activeBg);
      return getRelativeLuminance(r, g, b) < 0.45;
    } catch {
      return true;
    }
  }, [activeBg]);

  const activeSurface = useMemo(() => {
    if (!event.backgroundColor) return activeStyle.surfaceColor;
    return isDarkCanvas
      ? mixColors(activeBg, '#FFFFFF', 0.08)
      : mixColors(activeBg, '#000000', 0.05);
  }, [event.backgroundColor, activeBg, isDarkCanvas, activeStyle.surfaceColor]);

  const statusPillLabel =
    lifecycleBadge === 'live'
      ? t('statusLive')
      : lifecycleBadge === 'unpublished_edits'
        ? t('statusUnpublishedEdits')
        : lifecycleBadge === 'ended'
          ? t('statusEnded')
          : t('statusDraft');

  const statusPillClass =
    lifecycleBadge === 'live'
      ? 'bg-[#EBF5F0] text-[#1B6344]'
      : lifecycleBadge === 'unpublished_edits'
        ? 'bg-[#FFF3DC] text-[#8B5A12]'
        : 'bg-black/[0.06] text-[#4E5A54]';

  return (
    <div
      className="apple-dvh apple-canvas-interactive flex flex-col bg-[#FAF7F2] text-[#17251F] font-sans"
      dir={dir}
    >
      {/* TRUE FULL-SCREEN GUEST PREVIEW EXIT PILL */}
      {isPreviewOnly && (
        <div className="fixed inset-x-0 top-4 z-50 flex justify-center pointer-events-none">
          <button
            type="button"
            onClick={() => setIsPreviewOnly(false)}
            data-testid="button-exit-preview"
            className="apple-glass apple-press apple-tap-target pointer-events-auto inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-[#0A2E23] shadow-xl"
          >
            <X size={15} aria-hidden="true" />
            <span>{t('exitPreview')}</span>
          </button>
        </div>
      )}

      {/* 1. SINGLE 56px FROSTED TOP BAR */}
      {!isPreviewOnly && (
        <header className="apple-glass sticky top-0 z-40 flex h-14 w-full items-center justify-between border-b border-black/[0.07] px-3 sm:px-5">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href={backHref || '/dashboard'}
              className="apple-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/[0.04] text-[#17251F] hover:bg-black/[0.08]"
              aria-label={backLabel || t('myEvents')}
            >
              {dir === 'rtl' ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
            </Link>

            {/* Undo / Redo */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo}
                aria-label={t('undo')}
                data-testid="button-undo"
                className="apple-press flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-white/85 text-[#17251F] hover:bg-white disabled:opacity-30"
                title={t('undo')}
              >
                <Undo2 size={15} />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={!canRedo}
                aria-label={t('redo')}
                data-testid="button-redo"
                className="apple-press flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08] bg-white/85 text-[#17251F] hover:bg-white disabled:opacity-30"
                title={t('redo')}
              >
                <Redo2 size={15} />
              </button>
            </div>

            {/* Status Pill */}
            <span
              data-testid="studio-status-pill"
              className={`hidden sm:inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold ${statusPillClass}`}
            >
              {statusPillLabel}
            </span>
          </div>

          {/* Right Controls: Preview (👁) + Single Primary CTA */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab(null);
                setBlocksRailOpen(false);
                setIsPreviewOnly(true);
              }}
              data-testid="button-preview-mode"
              aria-label={t('preview')}
              className="apple-press flex h-10 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white/85 px-3.5 text-xs font-semibold text-[#17251F] hover:bg-white"
            >
              <Eye size={15} />
              <span className="hidden sm:inline">{t('preview')}</span>
            </button>

            {lifecycleBadge === 'draft' && (
              <button
                type="button"
                onClick={() => setPublishSheetOpen(true)}
                disabled={isPublishing || isUpdatingLive || !publishAllowed}
                data-testid="button-publish-party"
                className="apple-press flex h-10 items-center gap-1.5 rounded-full bg-[#0A2E23] px-4 text-xs font-bold text-white shadow-xs hover:brightness-110 disabled:opacity-40"
              >
                <Sparkles size={14} />
                <span>{t('publishLive')}</span>
              </button>
            )}

            {lifecycleBadge === 'unpublished_edits' && (
              <button
                type="button"
                onClick={() => void handleUpdateLive()}
                disabled={isUpdatingLive}
                data-testid="button-update-live"
                className="apple-press flex h-10 items-center gap-1.5 rounded-full bg-[#0A2E23] px-4 text-xs font-bold text-white shadow-xs hover:brightness-110 disabled:opacity-40"
              >
                <Check size={14} />
                <span>{isUpdatingLive ? t('saving') : t('updateLive')}</span>
              </button>
            )}

            {lifecycleBadge === 'live' && (
              <Link
                href={eventId ? `/parties/${encodeURIComponent(eventId)}/send` : '/dashboard'}
                data-testid="button-share-live"
                className="apple-press flex h-10 items-center gap-1.5 rounded-full bg-[#0A2E23] px-4 text-xs font-bold text-white shadow-xs hover:brightness-110"
              >
                <ExternalLink size={14} />
                <span>{t('shareAction')}</span>
              </Link>
            )}
          </div>
        </header>
      )}

      {/* Calm Inline Bar when Live event has pending local edits */}
      {!isPreviewOnly && lifecycleBadge === 'unpublished_edits' && (
        <div
          data-testid="unpublished-edits-bar"
          className="flex items-center justify-between gap-3 border-b border-[#D4AF37]/30 bg-[#FFF8E8] px-4 py-2 text-xs text-[#6B4A10]"
        >
          <span className="font-medium">{t('unpublishedBanner')}</span>
          <button
            type="button"
            onClick={() => setDiscardConfirmOpen(true)}
            data-testid="button-discard-edits"
            className="apple-press shrink-0 rounded-full border border-[#6B4A10]/25 bg-white/80 px-3 py-1 text-[11px] font-bold text-[#6B4A10] hover:bg-white"
          >
            {t('discard')}
          </button>
        </div>
      )}

      {/* First-Visit Self-Cleaning Hint */}
      {!isPreviewOnly && showTapHint && (
        <div className="flex justify-center pt-2.5 px-4">
          <button
            type="button"
            onClick={dismissTapHint}
            data-testid="tap-to-edit-hint"
            className="apple-glass apple-press inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-[#0A2E23]"
          >
            <Sparkles size={12} className="text-[#8B7040]" aria-hidden="true" />
            <span>{t('tapAnythingToEdit')}</span>
            <X size={12} className="opacity-60" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 2. 80% UNOBSTRUCTED CANVAS */}
      <main className={`relative flex-1 overflow-y-auto px-3 sm:px-6 ${isPreviewOnly ? 'py-16' : 'py-4 pb-24'} max-w-5xl mx-auto w-full`}>
        <div className="w-full flex flex-col items-center">
          <div className="w-full flex flex-col items-center">
            <div
              ref={canvasContainerRef}
              data-testid="party-studio-canvas"
              className={`party-device-frame relative w-full ${
                isPreviewOnly
                  ? 'max-w-[460px] rounded-[32px] shadow-2xl'
                  : 'max-w-[430px] rounded-[36px] border-[6px] border-[#2A3B32]/80 shadow-2xl'
              } bg-white overflow-hidden transition-all duration-300 overflow-y-auto pointer-events-auto max-h-[84dvh]`}
            >
              {viewMode === 'pass' ? (
                /* Standalone VIP Gate Pass View with Dynamic Surface / Colors */
                <div
                  className="min-h-[100dvh] text-white p-6 sm:p-8 flex flex-col items-center justify-center text-center transition-colors"
                  style={{ backgroundColor: activeBg }}
                >
                  <div
                    className="party-pass-card relative w-full overflow-hidden rounded-[28px] border p-6 sm:p-8 text-center shadow-2xl backdrop-blur-md"
                    style={{
                      backgroundColor: activeSurface,
                      borderColor: `${activeAccent}60`,
                      color: activePrimary,
                    }}
                  >
                    <div className="absolute top-0 inset-x-0 mx-auto h-3 w-16 rounded-b-xl bg-black/40 border-b border-x border-[var(--party-accent)]/30" />
                    <div
                      className="pt-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-widest"
                      style={{
                        backgroundColor: 'rgba(0,0,0,0.2)',
                        borderColor: `${activeAccent}50`,
                        color: activeAccent,
                      }}
                    >
                      <Sparkles size={11} />
                      <span>{isArabic ? 'بطاقة الدخول الرقمية · VIP' : 'DIGITAL GATE PASS'}</span>
                    </div>
                    <h3 className="mt-4 font-display text-2xl font-bold" style={{ color: activePrimary }}>
                      {event.title}
                    </h3>
                    {event.hostName && (
                      <p className="mt-1 text-xs opacity-75">{event.hostName}</p>
                    )}
                    <div className="mx-auto mt-6 w-fit">
                      <QRPassMark label="VIP Pass QR" />
                    </div>
                    <div
                      className="mt-5 rounded-2xl border p-4 text-xs text-start"
                      style={{
                        backgroundColor: 'rgba(0,0,0,0.2)',
                        borderColor: `${activeAccent}35`,
                      }}
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-mono font-bold tracking-widest" style={{ color: activeAccent }}>
                          VIP-2026-PASS
                        </span>
                        <span
                          className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: `${activeAccent}25`,
                            color: activeAccent,
                          }}
                        >
                          {isArabic ? 'دخول مؤكد' : 'CONFIRMED'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-semibold">{isArabic ? 'الضيف الكريم' : 'VIP Guest'}</p>
                      <p className="mt-0.5 text-[11px] opacity-70">
                        {formatPartyDate(event.date, invitationLocale)} &bull;{' '}
                        {event.venue || (isArabic ? 'الموقع' : 'Venue')}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                /* Seamless Luxury Poster View */
                <PartyInvitationRenderer
                  event={deferredEvent}
                  blocks={deferredBlocks}
                  invitationLocale={invitationLocale}
                  uiLocale={appLocale}
                  isEditMode={!isPreviewOnly}
                  preview={isPreviewOnly}
                  selectedBlockId={selectedBlockId}
                  onSelectBlock={handleSelectBlockFromPreview}
                  onSelectSection={handleSelectSectionFromPreview}
                  onMoveBlock={handleMoveBlock}
                  onToggleBlock={handleToggleBlock}
                  onDeleteBlock={handleDeleteBlock}
                  onDuplicateBlock={handleDuplicateBlock}
                  onChangeTitleScale={(scale) => updateEventFields({ titleScale: scale })}
                  forceEnvelopeOpen={replayEnvelope}
                  onEnvelopeOpened={() => setReplayEnvelope(false)}
                />
              )}
            </div>
          </div>

          {/* 6. FOCUSED CONTEXTUAL SHEET (Click-Outside / × / Esc Dismissible) */}
          <AnimatePresence>
            {!isPreviewOnly && currentTab && (
              <div
                className="fixed inset-0 z-40 flex items-end justify-center bg-black/30 backdrop-blur-[2px] sm:items-center sm:p-4"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setActiveTab(null);
                }}
              >
                <motion.aside
                  initial={{ y: 40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 40, opacity: 0 }}
                  transition={{ type: 'spring', bounce: 0, duration: 0.28 }}
                  className="w-full max-w-lg max-h-[78dvh] overflow-y-auto overflow-x-hidden rounded-t-[28px] sm:rounded-[28px] border border-black/10 bg-[#FAF7F2] p-5 sm:p-6 shadow-2xl apple-safe-bottom"
                  aria-labelledby="party-sheet-title"
                >
                  <div className="apple-sheet-handle mb-3 sm:hidden" />
                  {/* Drawer Header */}
                  <div className="border-b border-[#D4AF37]/25 pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-[#0A2E23]" />
                        <h2 id="party-sheet-title" className="text-base font-bold text-[#0A2E23]">
                          {currentTab === 'info' && t('infoTab')}
                          {currentTab === 'design' && (isArabic ? 'الهوية والتصميم والمظهر' : 'Style & Theme')}
                          {currentTab === 'rsvp' && t('rsvpRules')}
                          {currentTab === 'edit-block' && (activeBlock?.content.heading || t('editSection'))}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab(null)}
                        className="apple-press flex h-9 w-9 items-center justify-center rounded-full bg-black/5 text-[#2D2421] hover:bg-black/10 transition"
                        aria-label={isArabic ? 'إغلاق' : 'Close'}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>

              {/* FOCUSED SHEET: RSVP RULES */}
              {currentTab === 'rsvp' && (
                <div className="mt-5 space-y-4">
                  <label className="block text-xs font-bold text-[#0A2E23]">
                    <span>{t('rsvpDeadline')}</span>
                    <input
                      type="date"
                      value={event.rsvpDeadline || ''}
                      onChange={(e) => updateEventFields({ rsvpDeadline: e.target.value })}
                      className="qr-field mt-1.5"
                    />
                  </label>
                  <p className="rounded-2xl border border-[#D4AF37]/30 bg-white/80 p-3.5 text-xs leading-relaxed text-[#4E5A54]">
                    {isArabic
                      ? 'يمكنك تحديد عدد المرافقين المسموح لكل ضيف من تبويب الضيوف، وتخصيص الملاحظات من إعدادات المناسبة.'
                      : 'Per-guest companion limits are configured in Guests, and guest notes/messages can be toggled in Event Settings.'}
                  </p>
                </div>
              )}

              {/* SHEET A: DETAILS (EVENT INFO) */}
              {currentTab === 'info' && (
                <div className="mt-5 space-y-4">
                  {/* Title Scale Selector */}
                  <div>
                    <span className="block text-xs font-bold text-[#0A2E23] mb-1.5">
                      📏 {isArabic ? 'حجم عنوان الدعوة' : 'Title Scale'}
                    </span>
                    <div className="flex gap-2">
                      {(['sm', 'md', 'lg', 'xl'] as const).map((scale) => (
                        <button
                          key={scale}
                          type="button"
                          onClick={() => updateEventFields({ titleScale: scale })}
                          className={`flex-1 py-1.5 rounded-xl border text-xs font-bold uppercase transition ${
                            (event.titleScale || 'lg') === scale
                              ? 'border-[#0A2E23] bg-[#0A2E23] text-white shadow-xs'
                              : 'border-[#D4AF37]/40 bg-white/70 hover:bg-white text-[#0A2E23]'
                          }`}
                        >
                          {scale}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 1-Tap Wording Presets */}
                  <div>
                    <span className="block text-xs font-bold text-[#0A2E23] mb-1.5">
                      ✨ {isArabic ? 'صيغ دعوة جاهزة وراقية' : 'Wording Presets'}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {SAUDI_WORDING_PRESETS.map((preset, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => updateEventFields({ invitationWording: preset.text })}
                          className="px-3 py-1 rounded-full border border-[#D4AF37]/40 bg-white/70 hover:bg-white text-[11px] font-semibold text-[#0A2E23] transition shadow-2xs"
                        >
                          {isArabic ? preset.label : preset.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="block text-xs font-bold text-[#0A2E23]">
                    <span>{t('eventTitle')}</span>
                    <input
                      value={event.title}
                      onChange={(e) => updateEventFields({ title: e.target.value })}
                      data-testid="input-party-title"
                      className="qr-field mt-1.5 font-display text-sm font-bold"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block text-xs font-bold text-[#0A2E23]">
                      <span>{t('hostNameLabel')}</span>
                      <input
                        value={event.hostName || ''}
                        onChange={(e) => updateEventFields({ hostName: e.target.value })}
                        data-testid="input-party-host"
                        placeholder={t('hostNamePlaceholder')}
                        className="qr-field mt-1.5"
                      />
                    </label>

                    <label className="block text-xs font-bold text-[#0A2E23]">
                      <span>{t('subtitleLabel')}</span>
                      <input
                        value={event.subtitle || ''}
                        onChange={(e) => updateEventFields({ subtitle: e.target.value })}
                        data-testid="input-party-subtitle"
                        placeholder={t('subtitlePlaceholder')}
                        className="qr-field mt-1.5"
                      />
                    </label>
                  </div>

                  <label className="block text-xs font-bold text-[#0A2E23]">
                    <span>{t('invitationWording')}</span>
                    <textarea
                      rows={3}
                      value={event.invitationWording}
                      onChange={(e) => updateEventFields({ invitationWording: e.target.value })}
                      data-testid="input-party-wording"
                      className="qr-field mt-1.5 leading-relaxed"
                    />
                  </label>

                  {/* Dual Hijri & Gregorian Calendar */}
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/70 p-4">
                    <span className="block text-xs font-bold text-[#0A2E23] mb-3">
                      📅 {isArabic ? 'التقويم المزدوج (هجري وميلادي)' : 'Dual Hijri & Gregorian Date'}
                    </span>
                    <DualHijriCalendar
                      value={event.date}
                      onChange={(greg: string) => {
                        const hijriSummary = formatDualDateSummary(greg, isArabic ? 'ar' : 'en');
                        updateEventFields({
                          date: greg,
                          hijriDate: hijriSummary,
                          showHijriDate: true,
                        });
                      }}
                      locale={isArabic ? 'ar' : 'en'}
                    />

                    <div className="mt-4 flex items-center justify-between border-t border-[#D4AF37]/20 pt-3">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(event.showHijriDate)}
                          onChange={(e) => updateEventFields({ showHijriDate: e.target.checked })}
                          className="h-4 w-4 rounded text-[#0A2E23]"
                        />
                        <span className="text-xs font-bold text-[#0A2E23]">
                          {isArabic ? 'إظهار التاريخ الهجري في بطاقة الدعوة' : 'Show Hijri date on card'}
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Countdown & Month Calendar Toggle */}
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/70 p-4">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={event.showCountdownCalendar !== false}
                        onChange={(e) => updateEventFields({ showCountdownCalendar: e.target.checked })}
                        data-testid="input-toggle-countdown-calendar"
                        className="h-4 w-4 rounded text-[#0A2E23]"
                      />
                      <span className="text-xs font-bold text-[#0A2E23]">
                        ⏳ {isArabic ? 'إظهار العداد التنازلي المباشر وتقويم الشهر الدائري' : 'Show Live Countdown & Circled Month Calendar'}
                      </span>
                    </label>
                  </div>

                  {/* Saudi Time Anchors */}
                  <div>
                    <span className="block text-xs font-bold text-[#0A2E23] mb-1.5">
                      ⏰ {isArabic ? 'توقيت المناسبة (صلوات وفترات سعودية)' : 'Timing & Anchors'}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {SAUDI_TIME_ANCHORS.map((anchor) => (
                        <button
                          key={anchor.id}
                          type="button"
                          onClick={() =>
                            updateEventFields({
                              timeLabel: isArabic ? anchor.labelAr : anchor.labelEn,
                              startTime: anchor.time,
                            })
                          }
                          className="px-3 py-1 rounded-full border border-[#D4AF37]/40 bg-white/70 hover:bg-white text-[11px] font-semibold text-[#0A2E23] transition"
                        >
                          {isArabic ? anchor.labelAr : anchor.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Reception & Event Start Times */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block text-xs font-bold text-[#0A2E23]">
                      <span>☕ {isArabic ? 'وقت استقبال الضيوف والترحيب' : 'Guest Reception Time'}</span>
                      <input
                        value={event.receptionTime || ''}
                        onChange={(e) => updateEventFields({ receptionTime: e.target.value })}
                        data-testid="input-party-reception-time"
                        placeholder={isArabic ? 'مثال: 7:30 م' : 'e.g. 7:30 PM'}
                        className="qr-field mt-1.5"
                      />
                    </label>

                    <label className="block text-xs font-bold text-[#0A2E23]">
                      <span>✨ {isArabic ? 'توقيت بدء الفعالية والعشاء' : 'Event Start Time'}</span>
                      <input
                        value={event.startTime || ''}
                        onChange={(e) => updateEventFields({ startTime: e.target.value })}
                        data-testid="input-party-start-time"
                        placeholder={isArabic ? 'مثال: 8:30 م' : 'e.g. 8:30 PM'}
                        className="qr-field mt-1.5"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block text-xs font-bold text-[#0A2E23]">
                      <span>{t('venue')}</span>
                      <input
                        value={event.venue}
                        onChange={(e) => updateEventFields({ venue: e.target.value })}
                        data-testid="input-party-venue"
                        className="qr-field mt-1.5"
                      />
                    </label>

                    <label className="block text-xs font-bold text-[#0A2E23]">
                      <span>{t('city')}</span>
                      <input
                        value={event.city}
                        onChange={(e) => updateEventFields({ city: e.target.value })}
                        data-testid="input-party-city"
                        className="qr-field mt-1.5"
                      />
                    </label>
                  </div>

                  <label className="block text-xs font-bold text-[#0A2E23]">
                    <span>📍 {isArabic ? 'رابط خرائط Google للموقع' : 'Google Maps Link'}</span>
                    <input
                      type="url"
                      value={event.mapUrl || ''}
                      onChange={(e) => updateEventFields({ mapUrl: e.target.value })}
                      placeholder="https://maps.google.com/..."
                      className="qr-field mt-1.5"
                    />
                  </label>

                  {/* 1-Tap Etiquette Badges */}
                  <div>
                    <span className="block text-xs font-bold text-[#0A2E23] mb-1.5">
                      🏷️ {isArabic ? 'شارات الدخول واللباقة' : 'Etiquette Badges'}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {ETIQUETTE_BADGE_OPTIONS.map((badge) => {
                        const active = (event.etiquetteBadges || []).includes(badge);
                        return (
                          <button
                            key={badge}
                            type="button"
                            onClick={() => {
                              const curr = event.etiquetteBadges || [];
                              const next = active
                                ? curr.filter((b) => b !== badge)
                                : [...curr, badge];
                              updateEventFields({ etiquetteBadges: next });
                            }}
                            className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
                              active
                                ? 'border-[#0A2E23] bg-[#0A2E23] text-white shadow-xs'
                                : 'border-[#D4AF37]/40 bg-white/70 hover:bg-white text-[#0A2E23]'
                            }`}
                          >
                            {badge}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="block text-xs font-bold text-[#0A2E23]">
                    <span>{t('rsvpDeadline')}</span>
                    <input
                      type="date"
                      value={event.rsvpDeadline}
                      onChange={(e) => updateEventFields({ rsvpDeadline: e.target.value })}
                      className="qr-field mt-1.5"
                    />
                  </label>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab(null)}
                      className="qr-button qr-button--primary w-full justify-center text-sm font-bold min-h-11"
                    >
                      <Check size={16} />
                      <span>{t('saveChanges')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* SHEET B: REVAMPED DESIGN (4 SLEEK STUDIO CARDS) */}
              {currentTab === 'design' && (
                <div className="mt-5 space-y-6">
                  {/* CARD 1: 🏛️ LAYOUT ARCHITECTURE (4 GRAPHICAL WIREFRAME CARDS) */}
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/80 p-4 shadow-xs">
                    <span className="block text-xs font-bold text-[#0A2E23] mb-1">
                      🏛️ {isArabic ? 'تخطيط وهندسة الدعوة' : 'Layout Architecture'}
                    </span>
                    <p className="text-[11px] text-[#2D2421]/65 mb-3">
                      {isArabic
                        ? 'اختر الهيكل المعماري والنمط البصري الذي يناسب طابع المناسبة'
                        : 'Choose the visual architecture for your event poster'}
                    </p>

                    <div className="grid grid-cols-2 gap-3">
                      {Object.values(partyTemplates).map((tpl) => {
                        const isChosen = event.templateId === tpl.id;
                        const name = isArabic ? tpl.nameAr : tpl.name;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            data-testid={`button-party-template-${tpl.id}`}
                            data-option-id={`party-template-option-${tpl.id}`}
                            onClick={() => handleTemplateSwitch(tpl.id)}
                            className={`focus-ring rounded-2xl border p-3 text-start transition flex flex-col justify-between ${
                              isChosen
                                ? 'border-[#0A2E23] bg-[#0A2E23] text-white shadow-md'
                                : 'border-[#D4AF37]/40 bg-white hover:bg-[#FAF7F2] text-[#17251F]'
                            }`}
                          >
                            {/* Graphical Wireframe Mini-Preview */}
                            <div
                              className={`w-full h-20 rounded-xl mb-2.5 p-2 flex flex-col justify-between border ${
                                isChosen ? 'bg-black/30 border-white/20' : 'bg-black/[0.03] border-black/10'
                              }`}
                            >
                              {tpl.id === 'corporate' && (
                                <div className="space-y-1.5 h-full flex flex-col justify-between">
                                  <div className="flex items-center justify-between border-b border-current/20 pb-1">
                                    <span className="h-1.5 w-7 rounded-full bg-current opacity-70" />
                                    <span className="h-1.5 w-4 rounded-full bg-current opacity-85" />
                                  </div>
                                  <div className="h-2 w-3/4 rounded bg-current opacity-90 mx-auto" />
                                  <div className="grid grid-cols-2 gap-1 pt-0.5">
                                    <div className="h-3.5 rounded bg-current opacity-20" />
                                    <div className="h-3.5 rounded bg-current opacity-20" />
                                  </div>
                                </div>
                              )}
                              {tpl.id === 'custom' && (
                                <div className="h-full border border-dashed border-current/40 rounded-lg p-1 flex flex-col items-center justify-between">
                                  <span className="text-[9px] opacity-80 leading-none">❖</span>
                                  <div className="h-2 w-2/3 rounded bg-current opacity-90" />
                                  <span className="text-[8px] opacity-60 select-none leading-none">── ✦ ──</span>
                                  <div className="h-3 w-4/5 rounded bg-current opacity-20" />
                                </div>
                              )}
                              {tpl.id === 'birthday' && (
                                <div className="h-full flex flex-col items-center justify-center relative">
                                  <div className="w-full h-10 rounded-lg border border-current/30 bg-current/10 p-1 flex flex-col items-center justify-center shadow-xs">
                                    <div className="h-2 w-3/4 rounded bg-current opacity-90 mb-1" />
                                    <div className="h-1.5 w-1/2 rounded bg-current opacity-60" />
                                  </div>
                                  <div className="flex gap-1 mt-1">
                                    <span className="h-1.5 w-4 rounded-full bg-current opacity-40" />
                                    <span className="h-1.5 w-4 rounded-full bg-current opacity-40" />
                                  </div>
                                </div>
                              )}
                              {tpl.id === 'baby-shower' && (
                                <div className="h-full border border-current/30 rounded-t-[28px] rounded-b-md p-1 flex flex-col items-center justify-between bg-current/[0.04]">
                                  <span className="text-[9px] opacity-70 leading-none">🌿</span>
                                  <div className="h-2 w-3/4 rounded bg-current opacity-90" />
                                  <div className="h-1.5 w-1/2 rounded bg-current opacity-40" />
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-between">
                              <strong className="block text-xs font-bold">{name}</strong>
                              {isChosen && <Check size={14} className="text-[#D4AF37]" />}
                            </div>
                            <p className={`text-[10px] line-clamp-1 mt-0.5 ${isChosen ? 'opacity-75' : 'text-[#2D2421]/60'}`}>
                              {isArabic ? tpl.descriptionAr : tpl.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* CARD 2: 🎨 COLOR PALETTE & THEME MOOD */}
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/80 p-4 shadow-xs space-y-4">
                    <div>
                      <span className="block text-xs font-bold text-[#0A2E23] mb-1">
                        🎨 {isArabic ? 'باليتات فاخرة منتقاة للمناسبات السعودية' : 'Curated Luxury Palettes'}
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {SAUDI_LUXURY_PALETTES.map((pal) => (
                          <button
                            key={pal.id}
                            type="button"
                            onClick={() =>
                              updateEventFields({
                                backgroundColor: pal.backgroundColor,
                                primaryColor: pal.primaryColor,
                                accentColor: pal.accentColor,
                              })
                            }
                            className="p-2.5 rounded-xl border border-[#D4AF37]/40 bg-white hover:bg-black/5 text-start transition flex items-center justify-between"
                          >
                            <div className="min-w-0">
                              <p className="text-[11px] font-bold text-[#0A2E23] truncate">
                                {isArabic ? pal.nameAr.split('·')[0].trim() : pal.name}
                              </p>
                            </div>
                            <div className="flex -space-x-1 shrink-0">
                              <span
                                className="h-4 w-4 rounded-full border border-white"
                                style={{ backgroundColor: pal.backgroundColor }}
                              />
                              <span
                                className="h-4 w-4 rounded-full border border-white"
                                style={{ backgroundColor: pal.accentColor }}
                              />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Template Visual Styles */}
                    <div>
                      <span className="block text-xs font-bold text-[#0A2E23] mb-1">
                        {t('stylePreset')}
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {partyTemplates[event.templateId]?.supportedStyles.map((styleKey) => {
                          const s = partyStyles[styleKey];
                          if (!s) return null;
                          const currentStyleKey = resolvePartyStyleId(event.templateId, event.styleId);
                          const isCurrent = currentStyleKey === s.id;
                          const name = isArabic ? s.nameAr : s.name;

                          return (
                            <button
                              key={s.id}
                              type="button"
                              data-testid={`button-party-style-${s.id}`}
                              data-option-id={`party-style-option-${s.id}`}
                              onClick={() => handleStyleSwitch(s.id)}
                              className={`focus-ring rounded-xl border p-2 text-start transition flex flex-col justify-between ${
                                isCurrent
                                  ? 'border-[#0A2E23] bg-white ring-2 ring-[#0A2E23] shadow-xs'
                                  : 'border-[#D4AF37]/35 bg-white/60 hover:bg-white'
                              }`}
                            >
                              <div className="flex items-center gap-1 mb-1.5">
                                <span
                                  className="h-3.5 w-3.5 rounded-full border border-black/20"
                                  style={{ backgroundColor: s.backgroundColor }}
                                />
                                <span
                                  className="h-3.5 w-3.5 rounded-full border border-black/20"
                                  style={{ backgroundColor: s.accentColor }}
                                />
                              </div>
                              <span className="text-[11px] font-bold text-[#0A2E23] truncate">{name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* CARD 3: 🏢 BRAND & LOGO STUDIO */}
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/80 p-4 shadow-xs space-y-4">
                    <span className="block text-xs font-bold text-[#0A2E23]">
                      🏢 {isArabic ? 'الشعار والهوية المؤسسية' : 'Brand Logo & Theme Studio'}
                    </span>

                    <div className="flex items-center gap-3">
                      {event.logoUrl ? (
                        <div className="relative">
                          <img
                            src={event.logoUrl}
                            alt="Logo"
                            className="h-14 w-14 rounded-xl object-contain border p-1 bg-white shadow-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setRawLogoUrl(null);
                              updateEventFields({ logoUrl: null, brandPalette: undefined });
                            }}
                            className="absolute -top-1.5 -end-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#B4534B] text-white text-[10px]"
                          >
                            &times;
                          </button>
                        </div>
                      ) : (
                        <label className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#D4AF37] bg-white text-[#D4AF37] hover:bg-black/5 transition shadow-xs">
                          <Upload size={20} />
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleLogoUpload(f);
                            }}
                          />
                        </label>
                      )}

                      <div className="flex-1">
                        <label className="inline-block text-xs font-bold text-[#0A2E23] cursor-pointer">
                          <span className="underline">{isArabic ? 'رفع شعار المؤسسة' : 'Upload Logo'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleLogoUpload(f);
                            }}
                          />
                        </label>
                        <p className="text-[11px] text-[#2D2421]/60">PNG, SVG, JPG, WebP</p>

                        {/* Auto white background removal toggle */}
                        <label className="flex items-center gap-2 cursor-pointer mt-1.5 text-[11px] font-semibold text-[#0A2E23]">
                          <input
                            type="checkbox"
                            checked={autoRemoveWhiteBg}
                            onChange={async (e) => {
                              const checked = e.target.checked;
                              setAutoRemoveWhiteBg(checked);
                              if (rawLogoUrl) {
                                const processed = checked
                                  ? await processLogoDataUrl(rawLogoUrl, true)
                                  : rawLogoUrl;
                                updateEventFields({ logoUrl: processed });
                              }
                            }}
                            className="h-3.5 w-3.5 rounded text-[#0A2E23]"
                          />
                          <span>{isArabic ? 'إزالة الخلفية البيضاء للشعار تلقائياً' : 'Auto-remove white background'}</span>
                        </label>
                      </div>
                    </div>

                    {event.logoUrl && (
                      <div className="pt-3 border-t border-[#D4AF37]/20 space-y-3">
                        {/* Logo Container Style */}
                        <div>
                          <span className="block text-xs font-bold text-[#0A2E23] mb-1.5">
                            {isArabic ? 'نمط عرض الشعار' : 'Logo Container'}:
                          </span>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {(
                              [
                                ['auto-clean', isArabic ? 'تلقائي شفاف' : 'Auto-Clean'],
                                ['glass-crest', isArabic ? 'درع زجاجي فاخر' : 'Luxury Crest'],
                                ['white-pill', isArabic ? 'وسادة بيضاء' : 'White Pill'],
                                ['raw', isArabic ? 'الأصلي' : 'Raw'],
                              ] as const
                            ).map(([mode, label]) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => updateEventFields({ logoContainer: mode })}
                                className={`px-2 py-1.5 rounded-xl text-[10px] font-bold transition text-center ${
                                  (event.logoContainer || 'auto-clean') === mode
                                    ? 'bg-[#0A2E23] text-white shadow-xs'
                                    : 'bg-white border text-[#0A2E23]'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Logo Placement */}
                        <div>
                          <span className="block text-xs font-bold text-[#0A2E23] mb-1.5">
                            {isArabic ? 'موضع الشعار' : 'Logo Placement'}:
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                ['top-center', isArabic ? 'أعلى المنتصف' : 'Top Center'],
                                ['header-bar', isArabic ? 'شريط العنوان' : 'Header Bar'],
                                ['both-footer', isArabic ? 'أعلى + ختم أسفل' : 'Top & Footer'],
                              ] as const
                            ).map(([plc, label]) => (
                              <button
                                key={plc}
                                type="button"
                                onClick={() => updateEventFields({ logoPlacement: plc })}
                                className={`px-2 py-1.5 rounded-xl text-[10px] font-bold transition text-center ${
                                  (event.logoPlacement || 'top-center') === plc
                                    ? 'bg-[#0A2E23] text-white shadow-xs'
                                    : 'bg-white border text-[#0A2E23]'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Logo Size */}
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span>{isArabic ? 'الحجم' : 'Size'}:</span>
                          <div className="flex gap-1.5">
                            {(['sm', 'md', 'lg'] as const).map((sz) => (
                              <button
                                key={sz}
                                type="button"
                                onClick={() => updateEventFields({ logoSize: sz })}
                                className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase transition ${
                                  (event.logoSize || 'md') === sz
                                    ? 'bg-[#0A2E23] text-white'
                                    : 'bg-white border text-[#0A2E23]'
                                }`}
                              >
                                {sz}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Real Pixel-Extracted Colors & 3 Brand Theme Buttons + Reset */}
                        <div className="pt-3 border-t border-[#D4AF37]/30 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="block text-xs font-bold text-[#0A2E23]">
                              🎨 {isArabic ? 'ألوان الشعار المستخرجة' : 'Extracted Logo Colors'}:
                            </span>
                            <button
                              type="button"
                              onClick={handleResetToTemplateColors}
                              className="text-[11px] font-semibold text-[#0A2E23] hover:underline inline-flex items-center gap-1"
                            >
                              <span>↺</span>
                              <span>{isArabic ? 'استعادة ألوان القالب' : 'Reset to Template Colors'}</span>
                            </button>
                          </div>

                          {/* Swatches with hex codes */}
                          <div className="flex flex-wrap items-center gap-2">
                            {(extractedPalette?.swatches || event.brandPalette || ['#0B1522', '#D4AF37', '#FAF8F5']).slice(0, 5).map((hex, i) => (
                              <div
                                key={i}
                                className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/5 border border-black/10 text-[10px] font-mono font-bold"
                              >
                                <span
                                  className="h-3.5 w-3.5 rounded-full border border-white shadow-2xs"
                                  style={{ backgroundColor: hex }}
                                />
                                <span>{hex.toUpperCase()}</span>
                              </div>
                            ))}
                          </div>

                          {/* 3 1-tap Theme Buttons + Reset Button */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleApplyLogoTheme('dark')}
                              disabled={isExtractingColors}
                              className="px-2.5 py-2 rounded-xl bg-[#0B1522] text-white text-[10px] font-bold border border-[#D4AF37]/40 shadow-xs hover:brightness-110 active:scale-95 transition text-center"
                            >
                              🌙 {isArabic ? 'داكن بالشعار' : 'Brand Dark'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApplyLogoTheme('light')}
                              disabled={isExtractingColors}
                              className="px-2.5 py-2 rounded-xl bg-[#FAF8F5] text-[#17251F] text-[10px] font-bold border border-[#D4AF37]/40 shadow-xs hover:brightness-95 active:scale-95 transition text-center"
                            >
                              ☀️ {isArabic ? 'فاتح بالشعار' : 'Brand Light'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApplyLogoTheme('vibrant')}
                              disabled={isExtractingColors}
                              className="px-2.5 py-2 rounded-xl bg-[#D4AF37] text-black text-[10px] font-bold shadow-xs hover:brightness-105 active:scale-95 transition text-center"
                            >
                              ✨ {isArabic ? 'هوية كاملة' : 'Brand Vibrant'}
                            </button>
                            <button
                              type="button"
                              onClick={handleResetToTemplateColors}
                              className="px-2.5 py-2 rounded-xl bg-white text-[#0A2E23] text-[10px] font-bold border border-[#D4AF37]/40 shadow-xs hover:bg-black/5 active:scale-95 transition text-center"
                            >
                              ↺ {isArabic ? 'ألوان القالب' : 'Template Colors'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* CARD 4: 🖼️ BACKDROP & LIGHTING */}
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/80 p-4 shadow-xs space-y-4">
                    <span className="block text-xs font-bold text-[#0A2E23]">
                      🖼️ {isArabic ? 'الخلفية والإضاءة' : 'Backdrop & Lighting'}
                    </span>

                    <div className="flex items-center gap-3">
                      {event.backgroundImageUrl ? (
                        <div className="relative">
                          <img
                            src={event.backgroundImageUrl}
                            alt="Background"
                            className="h-14 w-14 rounded-xl object-cover border p-1 bg-white shadow-xs"
                          />
                          <button
                            type="button"
                            onClick={() => updateEventFields({ backgroundImageUrl: null })}
                            className="absolute -top-1.5 -end-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#B4534B] text-white text-[10px]"
                          >
                            &times;
                          </button>
                        </div>
                      ) : (
                        <label className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[#D4AF37] bg-white text-[#D4AF37] hover:bg-black/5 transition shadow-xs">
                          <ImageIcon size={20} />
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleBackgroundUpload(f);
                            }}
                          />
                        </label>
                      )}

                      <div className="flex-1">
                        <label className="inline-block text-xs font-bold text-[#0A2E23] cursor-pointer">
                          <span className="underline">{isArabic ? 'رفع صورة أو إطار مخصص' : 'Upload Photo or Frame'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleBackgroundUpload(f);
                            }}
                          />
                        </label>
                        <p className="text-[11px] text-[#2D2421]/60">JPG, WebP, PNG</p>
                      </div>
                    </div>

                    {/* Curated Luxury Background Presets */}
                    <div>
                      <span className="block text-xs font-bold text-[#0A2E23] mb-1.5">
                        {isArabic ? 'أو اختر خلفية راقية جاهزة:' : 'Or choose luxury preset:'}
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {LUXURY_BG_PRESETS.map((preset) => (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() => updateEventFields({ backgroundImageUrl: preset.url })}
                            className="p-1.5 rounded-xl border border-[#D4AF37]/40 bg-white hover:bg-black/5 transition text-center"
                          >
                            <img
                              src={preset.url}
                              alt={preset.name}
                              className="h-10 w-full object-cover rounded-lg mb-1"
                            />
                            <span className="block text-[10px] font-bold text-[#0A2E23] truncate">
                              {isArabic ? preset.name : preset.nameEn}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {event.backgroundImageUrl && (
                      <div className="pt-3 border-t border-[#D4AF37]/20 space-y-3">
                        {/* 3 Visual Fill Mode Pills */}
                        <div>
                          <span className="block text-xs font-bold text-[#0A2E23] mb-1.5">
                            {isArabic ? 'طريقة تثبيت الخلفية (بدون أي تكرار)' : 'Fill Mode (No Tiling)'}:
                          </span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                ['full-pinned', isArabic ? 'ملء كامل' : 'Full Cover'],
                                ['frame-9-16', isArabic ? 'إطار دعوة' : 'Border Frame'],
                                ['hero-banner', isArabic ? 'غلاف علوي' : 'Top Banner'],
                              ] as const
                            ).map(([mode, label]) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => updateEventFields({ backgroundMode: mode })}
                                className={`px-2 py-1.5 rounded-xl text-[10px] font-bold transition text-center ${
                                  (event.backgroundMode || 'full-pinned') === mode
                                    ? 'bg-[#0A2E23] text-white shadow-xs'
                                    : 'bg-white border text-[#0A2E23]'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Readability Dimmer Slider */}
                        <div>
                          <div className="flex justify-between text-xs font-semibold mb-1">
                            <span>{isArabic ? 'تعتيم الخلفية لضمان القراءة' : 'Readability Dimmer'}:</span>
                            <span className="font-mono">
                              {Math.round((event.backgroundOverlayOpacity ?? 0.55) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="0.85"
                            step="0.05"
                            value={event.backgroundOverlayOpacity ?? 0.55}
                            onChange={(e) =>
                              updateEventFields({ backgroundOverlayOpacity: parseFloat(e.target.value) })
                            }
                            className="w-full accent-[#0A2E23]"
                          />
                        </div>

                        {/* Glass Blur Slider */}
                        <div>
                          <div className="flex justify-between text-xs font-semibold mb-1">
                            <span>{isArabic ? 'تغبيش زجاجي للخلفية (Apple Invites)' : 'Glass Blur'}:</span>
                            <span className="font-mono">{event.backgroundBlur ?? 0}px</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="16"
                            step="1"
                            value={event.backgroundBlur ?? 0}
                            onChange={(e) =>
                              updateEventFields({ backgroundBlur: parseInt(e.target.value, 10) })
                            }
                            className="w-full accent-[#0A2E23]"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* CARD 5: 📐 HERO TEXT ALIGNMENT */}
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/80 p-4 shadow-xs space-y-2">
                    <span className="block text-xs font-bold text-[#0A2E23]">
                      📐 {isArabic ? 'محاذاة نصوص الغلاف' : 'Hero Text Alignment'}
                    </span>
                    <p className="text-[11px] text-[#2D2421]/65 mb-2">
                      {isArabic
                        ? 'اختر طريقة ترتيب ومحاذاة الشعار وعناوين الدعوة'
                        : 'Choose alignment for your cover title, logo, and wording'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updateEventFields({ layout: 'centered' })}
                        className={`p-3 rounded-xl border text-start transition ${
                          event.layout === 'centered'
                            ? 'border-[#0A2E23] bg-[#0A2E23] text-white shadow-xs'
                            : 'border-[#D4AF37]/40 bg-white text-[#17251F] hover:bg-black/5'
                        }`}
                      >
                        <strong className="block text-xs font-bold">
                          {isArabic ? 'توسيط كلاسيكي' : 'Centered Classic'}
                        </strong>
                        <p className={`text-[10px] mt-0.5 ${event.layout === 'centered' ? 'opacity-80' : 'text-[#2D2421]/60'}`}>
                          {isArabic ? 'توسيط الشعار وعنوان الدعوة والنصوص' : 'Centers the logo, title, and wording'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateEventFields({ layout: 'editorial' })}
                        className={`p-3 rounded-xl border text-start transition ${
                          event.layout === 'editorial'
                            ? 'border-[#0A2E23] bg-[#0A2E23] text-white shadow-xs'
                            : 'border-[#D4AF37]/40 bg-white text-[#17251F] hover:bg-black/5'
                        }`}
                      >
                        <strong className="block text-xs font-bold">
                          {isArabic ? 'محاذاة جانبية عصرية' : 'Side Editorial'}
                        </strong>
                        <p className={`text-[10px] mt-0.5 ${event.layout === 'editorial' ? 'opacity-80' : 'text-[#2D2421]/60'}`}>
                          {isArabic ? 'محاذاة جانبية للنصوص بأسلوب المجلات والمؤتمرات' : 'Aligns header text to the side like a magazine'}
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* CARD 6: ✍️ FONT STYLE */}
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/80 p-4 shadow-xs space-y-2">
                    <span className="block text-xs font-bold text-[#0A2E23]">
                      ✍️ {isArabic ? 'نوع خط الدعوة' : 'Font Style'}
                    </span>
                    <p className="text-[11px] text-[#2D2421]/65 mb-2">
                      {isArabic ? 'اختر الطابع المطبعي لعناوين ونصوص بطاقة الدعوة' : 'Select typeface character for the invitation'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updateEventFields({ typography: 'display' })}
                        className={`p-3 rounded-xl border text-start transition ${
                          event.typography === 'display'
                            ? 'border-[#0A2E23] bg-[#0A2E23] text-white shadow-xs'
                            : 'border-[#D4AF37]/40 bg-white text-[#17251F] hover:bg-black/5'
                        }`}
                      >
                        <strong className="block text-sm font-serif font-bold">
                          {isArabic ? 'خط كلاسيكي فخم' : 'Royal Calligraphic / Serif'}
                        </strong>
                        <p className={`text-[10px] mt-0.5 ${event.typography === 'display' ? 'opacity-80' : 'text-[#2D2421]/60'}`}>
                          {isArabic ? 'خط فخم ومائل للمناسبات الملكية والزواجات' : 'Classical luxury serif calligraphy'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateEventFields({ typography: 'modern' })}
                        className={`p-3 rounded-xl border text-start transition ${
                          event.typography === 'modern'
                            ? 'border-[#0A2E23] bg-[#0A2E23] text-white shadow-xs'
                            : 'border-[#D4AF37]/40 bg-white text-[#17251F] hover:bg-black/5'
                        }`}
                      >
                        <strong className="block text-sm font-sans font-bold">
                          {isArabic ? 'خط عصري واضح' : 'Modern Clean Sans'}
                        </strong>
                        <p className={`text-[10px] mt-0.5 ${event.typography === 'modern' ? 'opacity-80' : 'text-[#2D2421]/60'}`}>
                          {isArabic ? 'خط هندسي عصري بسيط وواضح للشركات والمؤتمرات' : 'Clean, geometric modern sans-serif'}
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* CARD 7: ✨ SCROLL & SPARKLE MOTION */}
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/80 p-4 shadow-xs space-y-2">
                    <span className="block text-xs font-bold text-[#0A2E23]">
                      ✨ {isArabic ? 'تأثيرات الحركة واللمعان' : 'Scroll & Sparkle Effects'}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updateEventFields({ motion: 'gentle' })}
                        className={`p-3 rounded-xl border text-start transition ${
                          event.motion === 'gentle'
                            ? 'border-[#0A2E23] bg-[#0A2E23] text-white shadow-xs'
                            : 'border-[#D4AF37]/40 bg-white text-[#17251F] hover:bg-black/5'
                        }`}
                      >
                        <strong className="block text-xs font-bold">
                          {isArabic ? 'متحرك مع السحب ✨' : 'Animated Scroll & Shimmer ✨'}
                        </strong>
                        <p className={`text-[10px] mt-0.5 ${event.motion === 'gentle' ? 'opacity-80' : 'text-[#2D2421]/60'}`}>
                          {isArabic ? 'حركة ناعمة وظهور تدريجي مع التمرير' : 'Smooth reveal transitions and light reflections'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateEventFields({ motion: 'none' })}
                        className={`p-3 rounded-xl border text-start transition ${
                          event.motion === 'none'
                            ? 'border-[#0A2E23] bg-[#0A2E23] text-white shadow-xs'
                            : 'border-[#D4AF37]/40 bg-white text-[#17251F] hover:bg-black/5'
                        }`}
                      >
                        <strong className="block text-xs font-bold">
                          {isArabic ? 'ثابت بدون حركة' : 'Static / Simple'}
                        </strong>
                        <p className={`text-[10px] mt-0.5 ${event.motion === 'none' ? 'opacity-80' : 'text-[#2D2421]/60'}`}>
                          {isArabic ? 'عرض فوري ثابت لجميع العناصر بدون مؤثرات' : 'All elements instantly visible with zero animations'}
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* CARD 8: ❖ ORNAMENTAL BORDERS & DIVIDERS */}
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/80 p-4 shadow-xs">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={event.decorations !== false}
                        onChange={(e) => updateEventFields({ decorations: e.target.checked })}
                        className="mt-0.5 h-4 w-4 rounded text-[#0A2E23]"
                      />
                      <div className="flex-1">
                        <span className="block text-xs font-bold text-[#0A2E23]">
                          ❖ {isArabic ? 'الزخارف والإطارات الذهبية' : 'Ornamental Borders & Dividers'}
                        </span>
                        <p className="text-[11px] text-[#2D2421]/65 mt-0.5">
                          {isArabic
                            ? 'إظهار الإطارات الذهبية المزخرفة وفواصل ✦ الأنيقة بين الأقسام'
                            : 'Shows decorative corner frames and ✦ section dividers on the card'}
                        </p>
                      </div>
                    </label>
                  </div>

                  {/* CARD 9: 🎟️ INTERACTIVE GUEST FEATURES */}
                  <div className="rounded-2xl border border-[#D4AF37]/40 bg-white/80 p-4 shadow-xs space-y-3">
                    <span className="block text-xs font-bold text-[#0A2E23]">
                      🎟️ {isArabic ? 'مميزات تفاعلية للضيف' : 'Interactive Guest Features'}
                    </span>
                    <p className="text-[11px] text-[#2D2421]/65">
                      {isArabic
                        ? 'ميزات حية تضيف بعداً تفاعلياً مبشراً للضيف عند استلام الرابط'
                        : 'Engaging real-time features visible to guests on the web invitation'}
                    </p>

                    <div className="space-y-3 pt-1">
                      {/* 1. Countdown & Month Calendar */}
                      <label className="flex items-start gap-3 cursor-pointer p-2.5 rounded-xl border border-black/10 bg-black/[0.02]">
                        <input
                          type="checkbox"
                          checked={event.showCountdownCalendar !== false}
                          onChange={(e) => updateEventFields({ showCountdownCalendar: e.target.checked })}
                          data-testid="input-toggle-countdown-calendar"
                          className="mt-0.5 h-4 w-4 rounded text-[#0A2E23]"
                        />
                        <div className="flex-1">
                          <span className="block text-xs font-bold text-[#0A2E23]">
                            ⏳ {isArabic ? 'العداد التنازلي وتقويم الشهر' : 'Live Countdown & Month Calendar'}
                          </span>
                          <p className="text-[10px] text-[#2D2421]/60 mt-0.5">
                            {isArabic
                              ? 'عداد تنازلي رقمي حي وتقويم شهري يبرز يوم المناسبة بدائرة متوهجة'
                              : 'Real-time countdown tiles and highlighted month calendar card'}
                          </p>
                        </div>
                      </label>

                      {/* 2. 3D Wax Seal Envelope Intro with inline Preview button */}
                      <div className="p-2.5 rounded-xl border border-black/10 bg-black/[0.02] space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="flex items-start gap-3 cursor-pointer flex-1">
                            <input
                              type="checkbox"
                              checked={Boolean(event.enableEnvelopeOpener)}
                              onChange={(e) => updateEventFields({ enableEnvelopeOpener: e.target.checked })}
                              data-testid="input-toggle-envelope-opener"
                              className="mt-0.5 h-4 w-4 rounded text-[#0A2E23]"
                            />
                            <div className="flex-1">
                              <span className="block text-xs font-bold text-[#0A2E23]">
                                ✉️ {isArabic ? 'ظرف ملكي بالختم عند فتح الرابط' : '3D Wax Seal Envelope Intro'}
                              </span>
                              <p className="text-[10px] text-[#2D2421]/60 mt-0.5">
                                {isArabic
                                  ? 'مقدمة سينمائية تظهر للضيف بختم شمعي ثلاثي الأبعاد ينكسر عند اللمس'
                                  : 'Cinematic opening experience where guests tap an embossed 3D wax seal to reveal the invitation'}
                              </p>
                            </div>
                          </label>
                          <label className="flex items-start gap-2.5 pt-2 border-t border-black/10 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(event.hideBranding)}
                              onChange={(e) => updateEventFields({ hideBranding: e.target.checked })}
                              data-testid="input-toggle-white-label"
                              className="mt-0.5 h-4 w-4 rounded text-[#0A2E23]"
                            />
                            <div className="flex-1">
                              <span className="block text-xs font-bold text-[#0A2E23]">
                                {isArabic ? 'الوضع الخاص بدون شعار (رويال / المنظمين)' : 'White-Label Mode (Royal / Planners)'}
                              </span>
                              <p className="text-[10px] text-[#2D2421]/60 mt-0.5">
                                {isArabic ? 'إخفاء توقيع QuickRSVP أسفل صفحة الضيف' : 'Hide QuickRSVP attribution footer on guest links'}
                              </p>
                            </div>
                          </label>

                          <button
                            type="button"
                            onClick={() => {
                              setReplayEnvelope(true);
                              if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                                setActiveTab(null);
                              }
                            }}
                            data-testid="button-preview-envelope"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#D4AF37]/50 bg-white hover:bg-black/5 text-[11px] font-bold text-[#0A2E23] transition shrink-0 ms-2 shadow-2xs active:scale-95"
                          >
                            <span>✉️</span>
                            <span>{isArabic ? 'معاينة الآن' : 'Preview Now'}</span>
                          </button>
                        </div>

                        {event.enableEnvelopeOpener && (
                          <div className="pt-2 border-t border-black/10 space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <label className="block text-[11px] font-bold text-[#0A2E23]">
                                <span>{isArabic ? 'حرف أو رمز الختم الشمعي' : 'Wax Seal Monogram'}</span>
                                <input
                                  value={event.waxSealText || ''}
                                  onChange={(e) => updateEventFields({ waxSealText: e.target.value.slice(0, 4) })}
                                  data-testid="input-wax-seal-text"
                                  placeholder={isArabic ? 'مثال: VIP أو رمز' : 'e.g. VIP'}
                                  maxLength={4}
                                  className="qr-field mt-1 text-xs font-bold uppercase tracking-widest text-center"
                                />
                              </label>

                              <div className="flex items-end">
                                <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-[#0A2E23] pb-2">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(event.useLogoOnWaxSeal)}
                                    onChange={(e) => updateEventFields({ useLogoOnWaxSeal: e.target.checked })}
                                    data-testid="input-toggle-seal-logo"
                                    disabled={!event.logoUrl}
                                    className="h-3.5 w-3.5 rounded text-[#0A2E23]"
                                  />
                                  <span>{isArabic ? 'طباعة الشعار على الختم' : 'Emboss Brand Logo on Wax Seal'}</span>
                                </label>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SHEET D: UPGRADED CUSTOM BLOCK EDITORS & 4-LAYOUT CUSTOM SECTION BUILDER */}
              {currentTab === 'edit-block' && activeBlock && (
                <div className="mt-5 space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-[#D4AF37]/25">
                    <span className="text-xs font-bold text-[#0A2E23]">
                      {activeBlock.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleBlock(activeBlock.id)}
                      className="rounded-full border border-black/10 bg-white px-3 py-1 text-[11px] font-bold text-[#0A2E23]"
                    >
                      {activeBlock.enabled ? (isArabic ? 'إخفاء' : 'Hide') : (isArabic ? 'إظهار' : 'Show')}
                    </button>
                  </div>
                  <label className="block text-xs font-bold text-[#0A2E23]">
                    <span>{t('heading')}</span>
                    <input
                      value={activeBlock.content.heading}
                      onChange={(e) =>
                        handleUpdateBlockContent(activeBlock.id, { heading: e.target.value })
                      }
                      data-testid="input-block-heading"
                      className="qr-field mt-1.5"
                    />
                  </label>

                  {/* 1. SCHEDULE / TIMELINE EDITOR */}
                  {activeBlock.key === 'schedule' && (
                    <div className="space-y-3 rounded-2xl border border-[#D4AF37]/40 bg-white/70 p-4">
                      <span className="block text-xs font-bold text-[#0A2E23]">
                        ⏱️ {isArabic ? 'صياغات وجداول جاهزة' : 'Timeline Presets'}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {[
                          {
                            label: 'مؤتمر وملتقى',
                            items: [
                              { time: '8:00 AM', title: 'التسجيل والاستقبال' },
                              { time: '9:00 AM', title: 'الجلسة الافتتاحية' },
                              { time: '11:30 AM', title: 'استراحة القهوة' },
                              { time: '1:00 PM', title: 'الغداء والختام' },
                            ],
                          },
                          {
                            label: 'عشاء وتكريم',
                            items: [
                              { time: '8:30 PM', title: 'الاستقبال والقهوة' },
                              { time: '9:30 PM', title: 'العشاء والتكريم' },
                              { time: '10:30 PM', title: 'الختام' },
                            ],
                          },
                          {
                            label: 'احتفال مسائي',
                            items: [
                              { time: '8:00 PM', title: 'وصول الضيوف' },
                              { time: '9:00 PM', title: 'مراسم الحفل' },
                              { time: '10:00 PM', title: 'مأدبة العشاء' },
                            ],
                          },
                        ].map((preset, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              handleUpdateBlockContent(activeBlock.id, {
                                scheduleItems: preset.items,
                              })
                            }
                            className="px-3 py-1 rounded-full border border-[#D4AF37]/40 bg-white text-[11px] font-semibold text-[#0A2E23] hover:bg-[#FAF7F2]"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      <div className="space-y-2 pt-2">
                        <span className="block text-xs font-bold text-[#0A2E23]">
                          {isArabic ? 'فقرات البرنامج' : 'Timeline Rows'}
                        </span>
                        {(
                          activeBlock.content.scheduleItems || [
                            { time: '8:30 PM', title: 'الاستقبال والقهوة السعودية' },
                            { time: '9:30 PM', title: 'مأدبة العشاء الفاخرة' },
                          ]
                        ).map((item, rowIdx) => (
                          <div key={rowIdx} className="flex gap-2 items-center">
                            <input
                              type="text"
                              value={item.time}
                              placeholder="8:30 PM"
                              onChange={(e) => {
                                const current = [
                                  ...(activeBlock.content.scheduleItems || [
                                    { time: '8:30 PM', title: 'الاستقبال' },
                                    { time: '9:30 PM', title: 'العشاء' },
                                  ]),
                                ];
                                current[rowIdx] = { ...current[rowIdx], time: e.target.value };
                                handleUpdateBlockContent(activeBlock.id, { scheduleItems: current });
                              }}
                              className="qr-field w-24 text-xs font-mono"
                            />
                            <input
                              type="text"
                              value={item.title}
                              placeholder="عنوان الفقرة"
                              onChange={(e) => {
                                const current = [
                                  ...(activeBlock.content.scheduleItems || [
                                    { time: '8:30 PM', title: 'الاستقبال' },
                                    { time: '9:30 PM', title: 'العشاء' },
                                  ]),
                                ];
                                current[rowIdx] = { ...current[rowIdx], title: e.target.value };
                                handleUpdateBlockContent(activeBlock.id, { scheduleItems: current });
                              }}
                              className="qr-field flex-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const current = (
                                  activeBlock.content.scheduleItems || []
                                ).filter((_, i) => i !== rowIdx);
                                handleUpdateBlockContent(activeBlock.id, { scheduleItems: current });
                              }}
                              className="text-[#8C302B] hover:opacity-75 p-1"
                            >
                              <X size={16} />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const current = [
                              ...(activeBlock.content.scheduleItems || []),
                              { time: '10:00 PM', title: isArabic ? 'فقرة جديدة' : 'New Agenda Item' },
                            ];
                            handleUpdateBlockContent(activeBlock.id, { scheduleItems: current });
                          }}
                          className="text-xs font-bold text-[#0A2E23] flex items-center gap-1 mt-2"
                        >
                          <Plus size={14} />
                          <span>{isArabic ? 'إضافة فقرة جديدة' : 'Add Agenda Row'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 2. CATERING / HOSPITALITY EDITOR */}
                  {activeBlock.key === 'catering' && (
                    <div className="space-y-3 rounded-2xl border border-[#D4AF37]/40 bg-white/70 p-4">
                      <span className="block text-xs font-bold text-[#0A2E23]">
                        🍽️ {isArabic ? 'نوع عرض الضيافة' : 'Hospitality Mode'}
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateBlockContent(activeBlock.id, { mode: 'note' })
                          }
                          className={`p-2.5 rounded-xl border text-xs font-bold transition text-center ${
                            activeBlock.content.mode !== 'menu'
                              ? 'bg-[#0A2E23] text-white border-[#0A2E23]'
                              : 'bg-white border-[#D4AF37]/40 text-[#0A2E23]'
                          }`}
                        >
                          ☕ {isArabic ? 'كلمة ضيافة وترحيب' : 'Hospitality Note'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateBlockContent(activeBlock.id, { mode: 'menu' })
                          }
                          className={`p-2.5 rounded-xl border text-xs font-bold transition text-center ${
                            activeBlock.content.mode === 'menu'
                              ? 'bg-[#0A2E23] text-white border-[#0A2E23]'
                              : 'bg-white border-[#D4AF37]/40 text-[#0A2E23]'
                          }`}
                        >
                          🍴 {isArabic ? 'قائمة أطباق يختار منها' : 'Selectable Menu'}
                        </button>
                      </div>

                      {activeBlock.content.mode !== 'menu' ? (
                        <div className="pt-2">
                          <label className="block text-xs font-bold text-[#0A2E23]">
                            <span>{isArabic ? 'نص الضيافة الكريمة' : 'Hospitality Note'}</span>
                            <textarea
                              rows={3}
                              value={
                                activeBlock.content.note ||
                                (isArabic
                                  ? 'نتشرف بضيافتكم الكريمة وتقديم القهوة السعودية الأصيلة ومأدبة العشاء الفاخرة.'
                                  : 'We are honored to welcome you with authentic hospitality.')
                              }
                              onChange={(e) =>
                                handleUpdateBlockContent(activeBlock.id, { note: e.target.value })
                              }
                              className="qr-field mt-1.5"
                            />
                          </label>
                        </div>
                      ) : (
                        <div className="space-y-2 pt-2">
                          <span className="block text-xs font-bold text-[#0A2E23]">
                            {isArabic ? 'أطباق وقائمة العشاء' : 'Menu Dishes'}
                          </span>
                          {(
                            activeBlock.content.entree || [
                              'القهوة والضيافة',
                              'مأدبة العشاء',
                              'الحلويات والمشروبات',
                            ]
                          ).map((dish, dIdx) => (
                            <div key={dIdx} className="flex gap-2 items-center">
                              <input
                                type="text"
                                value={dish}
                                onChange={(e) => {
                                  const current = [
                                    ...(activeBlock.content.entree || [
                                      'طبق 1',
                                      'طبق 2',
                                    ]),
                                  ];
                                  current[dIdx] = e.target.value;
                                  handleUpdateBlockContent(activeBlock.id, { entree: current });
                                }}
                                className="qr-field flex-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const current = (activeBlock.content.entree || []).filter(
                                    (_, i) => i !== dIdx
                                  );
                                  handleUpdateBlockContent(activeBlock.id, { entree: current });
                                }}
                                className="text-[#8C302B] hover:opacity-75 p-1"
                              >
                                <X size={16} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. DRESS CODE EDITOR */}
                  {activeBlock.key === 'dress' && (
                    <div className="space-y-3 rounded-2xl border border-[#D4AF37]/40 bg-white/70 p-4">
                      <span className="block text-xs font-bold text-[#0A2E23]">
                        👔 {isArabic ? 'صيغ الزي الموصى به' : 'Dress Code Presets'}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { label: 'الزي الرسمي السعودي', en: 'Saudi National Formal' },
                          { label: 'كاجوال أنيق', en: 'Smart Casual' },
                          { label: 'سهرة وبلاك تاي', en: 'Black Tie / Evening' },
                          { label: 'بدلة أعمال رسمية', en: 'Business Formal' },
                        ].map((dPreset, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              handleUpdateBlockContent(activeBlock.id, {
                                dressPreset: isArabic ? dPreset.label : dPreset.en,
                                note: isArabic
                                  ? `الزي المعتمد للمناسبة: ${dPreset.label}`
                                  : `Recommended attire: ${dPreset.en}`,
                                swatches: ['#0F1E2E', '#94A3B8', '#F4F7F9'],
                              })
                            }
                            className="px-3 py-1 rounded-full border border-[#D4AF37]/40 bg-white text-[11px] font-semibold text-[#0A2E23] hover:bg-[#FAF7F2]"
                          >
                            {isArabic ? dPreset.label : dPreset.en}
                          </button>
                        ))}
                      </div>

                      <label className="block text-xs font-bold text-[#0A2E23] pt-2">
                        <span>{isArabic ? 'تفاصيل الزي' : 'Attire Details'}</span>
                        <input
                          type="text"
                          value={activeBlock.content.note || ''}
                          onChange={(e) =>
                            handleUpdateBlockContent(activeBlock.id, { note: e.target.value })
                          }
                          className="qr-field mt-1.5"
                        />
                      </label>
                    </div>
                  )}

                  {/* 4. FAQ / ACCESS & GATES EDITOR */}
                  {activeBlock.key === 'faq' && (
                    <div className="space-y-3 rounded-2xl border border-[#D4AF37]/40 bg-white/70 p-4">
                      <span className="block text-xs font-bold text-[#0A2E23]">
                        🚗 {isArabic ? 'أسئلة الوصول والمواقف' : 'Access & Valet Q&A'}
                      </span>
                      <div className="space-y-3">
                        {(
                          activeBlock.content.questions || [
                            {
                              q: 'هل تتوفر خدمة صف السيارات (Valet)؟',
                              a: 'نعم، تتوفر خدمة صف السيارات عند البوابة الرئيسية.',
                            },
                          ]
                        ).map((item, qIdx) => (
                          <div key={qIdx} className="space-y-1.5 rounded-xl border border-black/10 p-2.5 bg-white">
                            <div className="flex justify-between items-center">
                              <span className="text-[10px] font-bold uppercase text-[#0A2E23]">
                                {isArabic ? `سؤال ${qIdx + 1}` : `Question ${qIdx + 1}`}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextQ = (activeBlock.content.questions || []).filter(
                                    (_, i) => i !== qIdx
                                  );
                                  handleUpdateBlockContent(activeBlock.id, { questions: nextQ });
                                }}
                                className="text-[#8C302B] hover:opacity-75"
                              >
                                <X size={14} />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={item.q}
                              placeholder="السؤال"
                              onChange={(e) => {
                                const nextQ = [...(activeBlock.content.questions || [])];
                                nextQ[qIdx] = { ...nextQ[qIdx], q: e.target.value };
                                handleUpdateBlockContent(activeBlock.id, { questions: nextQ });
                              }}
                              className="qr-field text-xs"
                            />
                            <textarea
                              rows={2}
                              value={item.a}
                              placeholder="الإجابة"
                              onChange={(e) => {
                                const nextQ = [...(activeBlock.content.questions || [])];
                                nextQ[qIdx] = { ...nextQ[qIdx], a: e.target.value };
                                handleUpdateBlockContent(activeBlock.id, { questions: nextQ });
                              }}
                              className="qr-field text-xs"
                            />
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const nextQ = [
                              ...(activeBlock.content.questions || []),
                              {
                                q: isArabic ? 'سؤال جديد' : 'New Question',
                                a: isArabic ? 'الإجابة والتوضيح هنا' : 'Answer details here',
                              },
                            ];
                            handleUpdateBlockContent(activeBlock.id, { questions: nextQ });
                          }}
                          className="text-xs font-bold text-[#0A2E23] flex items-center gap-1"
                        >
                          <Plus size={14} />
                          <span>{isArabic ? 'إضافة سؤال جديد' : 'Add Question'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 5. TRUE CUSTOM SMART SECTION BUILDER (FOR 'text' OR CUSTOM BLOCKS) */}
                  {activeBlock.key === 'text' && (
                    <div className="space-y-4 rounded-2xl border border-[#D4AF37]/40 bg-white/70 p-4">
                      {/* Visual Layout Style Selector */}
                      <div>
                        <span className="block text-xs font-bold text-[#0A2E23] mb-1.5">
                          🧩 {isArabic ? 'النمط البصري للقسم المخصص' : 'Custom Section Layout'}:
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {(
                            [
                              ['editorial-card', isArabic ? '📝 بطاقة نصية' : 'Editorial'],
                              ['bullet-grid', isArabic ? '✨ قائمة مميزات' : 'Feature Grid'],
                              ['image-spotlight', isArabic ? '🖼️ صورة بارزة' : 'Image Spotlight'],
                              ['stats-highlights', isArabic ? '🎤 بطاقة متحدث' : 'Speaker Card'],
                            ] as const
                          ).map(([layoutKey, label]) => (
                            <button
                              key={layoutKey}
                              type="button"
                              onClick={() =>
                                handleUpdateBlockContent(activeBlock.id, { customLayout: layoutKey })
                              }
                              className={`p-2 rounded-xl border text-[11px] font-bold transition text-center ${
                                (activeBlock.content.customLayout || 'editorial-card') === layoutKey
                                  ? 'bg-[#0A2E23] text-white border-[#0A2E23] shadow-xs'
                                  : 'bg-white border-[#D4AF37]/40 text-[#0A2E23]'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* 1-Tap Saudi Custom Templates */}
                      <div>
                        <span className="block text-xs font-bold text-[#0A2E23] mb-1.5">
                          ⚡ {isArabic ? 'نماذج سعودية جاهزة بنقرة واحدة' : '1-Tap Section Templates'}:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            {
                              label: '🎤 المتحدث الرئيسي',
                              layout: 'stats-highlights' as const,
                              patch: {
                                heading: 'د. خالد المنصور',
                                badge: 'المتحدث الرئيسي',
                                note: 'الرئيس التنفيذي ومستشار الابتكار · كلمة افتتاحية حول مستقبل الاستثمار والتحول الرقمي.',
                              },
                            },
                            {
                              label: '🏆 فئات الجوائز',
                              layout: 'bullet-grid' as const,
                              patch: {
                                heading: 'فئات التكريم والجوائز',
                                note: 'سيتم خلال الحفل تكريم الإنجازات الاستثنائية للعام 2026:',
                                bullets: [
                                  'جائزة التميز المؤسسي والابتكار',
                                  'جائزة أفضل شريك استراتيجي',
                                  'جائزة القيادة الملهمة',
                                ],
                              },
                            },
                            {
                              label: '🚗 تعليمات المواقف والبوابات',
                              layout: 'bullet-grid' as const,
                              patch: {
                                heading: 'تعليمات الوصول والبوابات',
                                note: 'لضمان انسيابية وصولكم يرجى اتباع الإرشادات التالية:',
                                bullets: [
                                  'دخول كبار الشخصيات عبر البوابة رقم 1',
                                  'تتوفر خدمة صف السيارات (Valet) مجاناً عند المدخل',
                                  'يرجى إبراز رمز QR الخاص بالدعوة عند مكتب الاستقبال',
                                ],
                              },
                            },
                            {
                              label: '🎓 سيرة الخريج المحتفى به',
                              layout: 'image-spotlight' as const,
                              patch: {
                                heading: 'الخريج: فيصل بن عبدالعزيز',
                                note: 'خريج كلية الطب والجراحة بمرتبة الشرف الأولى. نسعد بمشاركتكم فخرنا بهذا الإنجاز المبارك.',
                                buttonLabel: 'عرض إهداءات الحفل',
                              },
                            },
                            {
                              label: '🌙 قائمة السحور الرمضاني',
                              layout: 'bullet-grid' as const,
                              patch: {
                                heading: 'مائدة السحور الرمضاني المبارك',
                                note: 'نتشرف بضيافتكم الكريمة وتناول وجبة السحور معاً:',
                                bullets: [
                                  'الرطب والتمر السكري والقهوة السعودية',
                                  'أطباق شعبية وحجازية فاخرة',
                                  'مشروبات رمضانية وحلويات طازجة',
                                ],
                              },
                            },
                            {
                              label: '🎁 معلومات الإهداء والحساب',
                              layout: 'editorial-card' as const,
                              patch: {
                                heading: 'معلومات الإهداء ومشاركتنا الفرحة',
                                note: 'حضوركم هو أجمل وأثمن هدية تسعدنا وتكتمل بها فرحتنا. لمن يرغب بمشاركتنا الإهداء:\nIBAN: SA0380000000608010167519',
                              },
                            },
                          ].map((tPreset, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                handleUpdateBlockContent(activeBlock.id, {
                                  customLayout: tPreset.layout,
                                  ...tPreset.patch,
                                });
                              }}
                              className="px-2.5 py-1 rounded-full border border-[#D4AF37]/40 bg-white text-[11px] font-semibold text-[#0A2E23] hover:bg-[#FAF7F2] transition"
                            >
                              {tPreset.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Bullet Grid items manager */}
                      {activeBlock.content.customLayout === 'bullet-grid' && (
                        <div className="space-y-2 pt-2 border-t border-[#D4AF37]/20">
                          <span className="block text-xs font-bold text-[#0A2E23]">
                            {isArabic ? 'قائمة النقاط والمميزات' : 'Bullet Items'}:
                          </span>
                          {(
                            activeBlock.content.bullets || [
                              'الميزة أو النقطة الأولى',
                              'الميزة أو النقطة الثانية',
                            ]
                          ).map((bullet, bIdx) => (
                            <div key={bIdx} className="flex gap-2 items-center">
                              <span className="text-xs text-[#0A2E23]">✦</span>
                              <input
                                type="text"
                                value={bullet}
                                onChange={(e) => {
                                  const current = [...(activeBlock.content.bullets || [])];
                                  current[bIdx] = e.target.value;
                                  handleUpdateBlockContent(activeBlock.id, { bullets: current });
                                }}
                                className="qr-field flex-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const current = (activeBlock.content.bullets || []).filter(
                                    (_, i) => i !== bIdx
                                  );
                                  handleUpdateBlockContent(activeBlock.id, { bullets: current });
                                }}
                                className="text-[#8C302B] hover:opacity-75 p-1"
                              >
                                <X size={16} />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              const current = [
                                ...(activeBlock.content.bullets || []),
                                isArabic ? 'نقطة جديدة' : 'New bullet item',
                              ];
                              handleUpdateBlockContent(activeBlock.id, { bullets: current });
                            }}
                            className="text-xs font-bold text-[#0A2E23] flex items-center gap-1 mt-1"
                          >
                            <Plus size={14} />
                            <span>{isArabic ? 'إضافة نقطة جديدة' : 'Add Bullet Item'}</span>
                          </button>
                        </div>
                      )}

                      {/* Image spotlight / Speaker image upload */}
                      {(activeBlock.content.customLayout === 'image-spotlight' ||
                        activeBlock.content.customLayout === 'stats-highlights') && (
                        <div className="space-y-2 pt-2 border-t border-[#D4AF37]/20">
                          <span className="block text-xs font-bold text-[#0A2E23]">
                            {activeBlock.content.customLayout === 'stats-highlights'
                              ? isArabic
                                ? 'صورة المتحدث أو الرمز'
                                : 'Speaker Photo / Avatar'
                              : isArabic
                              ? 'صورة القسم البارزة'
                              : 'Spotlight Image'}
                          </span>
                          <div className="flex items-center gap-3">
                            {activeBlock.content.imageUrl && (
                              <img
                                src={activeBlock.content.imageUrl}
                                alt="Section Image"
                                className="h-12 w-12 rounded-xl object-cover border"
                              />
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  const reader = new FileReader();
                                  reader.onload = (re) => {
                                    handleUpdateBlockContent(activeBlock.id, {
                                      imageUrl: re.target?.result as string,
                                    });
                                  };
                                  reader.readAsDataURL(f);
                                }
                              }}
                              className="text-xs text-[#0A2E23]"
                            />
                          </div>

                          {activeBlock.content.customLayout === 'stats-highlights' && (
                            <label className="block text-xs font-bold text-[#0A2E23] pt-1">
                              <span>{isArabic ? 'شارة الصفة (مثال: المتحدث الرئيسي)' : 'Role Badge'}</span>
                              <input
                                type="text"
                                value={activeBlock.content.badge || ''}
                                onChange={(e) =>
                                  handleUpdateBlockContent(activeBlock.id, { badge: e.target.value })
                                }
                                placeholder="المتحدث الرئيسي"
                                className="qr-field mt-1 text-xs"
                              />
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Note / Description for blocks that need it */}
                  {!['catering', 'faq', 'schedule', 'dress', 'divider', 'spacer'].includes(
                    activeBlock.key
                  ) && (
                    <label className="block text-xs font-bold text-[#0A2E23]">
                      <span>{t('description')}</span>
                      <textarea
                        rows={3}
                        value={activeBlock.content.note || ''}
                        onChange={(e) =>
                          handleUpdateBlockContent(activeBlock.id, { note: e.target.value })
                        }
                        className="qr-field mt-1.5"
                      />
                    </label>
                  )}

                  {/* CTA or Registry Link URL */}
                  {(activeBlock.key === 'cta' ||
                    activeBlock.key === 'registry' ||
                    activeBlock.content.customLayout === 'image-spotlight' ||
                    activeBlock.content.customLayout === 'editorial-card') && (
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-[#0A2E23]">
                        <span>{isArabic ? 'رابط الزر (URL)' : 'Button Link URL'}</span>
                        <input
                          type="url"
                          value={activeBlock.content.url || ''}
                          onChange={(e) =>
                            handleUpdateBlockContent(activeBlock.id, { url: e.target.value })
                          }
                          placeholder="https://..."
                          className="qr-field mt-1.5"
                        />
                      </label>
                      {activeBlock.content.url && (
                        <label className="block text-xs font-bold text-[#0A2E23]">
                          <span>{isArabic ? 'نص الزر' : 'Button Label'}</span>
                          <input
                            type="text"
                            value={activeBlock.content.buttonLabel || ''}
                            onChange={(e) =>
                              handleUpdateBlockContent(activeBlock.id, { buttonLabel: e.target.value })
                            }
                            placeholder={isArabic ? 'فتح الرابط' : 'Open Link'}
                            className="qr-field mt-1.5"
                          />
                        </label>
                      )}
                    </div>
                  )}

                  <div className="flex gap-2 pt-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab(null)}
                      className="apple-press qr-button qr-button--primary flex-1 justify-center min-h-11"
                    >
                      <Check size={16} />
                      <span>{isArabic ? 'تم' : 'Done'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBlock(activeBlock.id)}
                      className="apple-press qr-button qr-button--danger px-4 min-h-11"
                      title={t('delete')}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              )}
                </motion.aside>
              </div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* 3. BOTTOM-START STYLE PILL + COMPACT REPLAY ICON OR MORPHING SELECTION BAR */}
      {!isPreviewOnly && selectedBlockId && activeBlock && !currentTab ? (
        <CanvasSelectionBar
          selectedLabel={activeBlock.content.heading || activeBlock.label}
          onEdit={() => setActiveTab('edit-block')}
          canHide
          hideLabel={isArabic ? 'إخفاء' : 'Hide'}
          onHide={() => {
            handleToggleBlock(activeBlock.id);
            setSelectedBlockId(null);
          }}
          onDone={() => setSelectedBlockId(null)}
          dir={dir}
          labels={{
            edit: isArabic ? 'تعديل' : 'Edit',
            color: isArabic ? 'اللون' : 'Color',
            done: isArabic ? 'تم' : 'Done',
            shrink: isArabic ? 'تصغير' : 'Decrease size',
            grow: isArabic ? 'تكبير' : 'Increase size',
          }}
        />
      ) : !isPreviewOnly ? (
        <div className="fixed bottom-4 start-4 z-30 flex items-center gap-2 apple-safe-bottom">
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'design' ? null : 'design')}
            data-testid="button-party-style-pill"
            className="apple-glass apple-press apple-tap-target inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-bold text-[#0A2E23] shadow-lg"
          >
            <Palette size={15} className="text-[#8B7040]" aria-hidden="true" />
            <span>{t('style')}</span>
          </button>
          <button
            type="button"
            onClick={() => setReplayEnvelope(true)}
            data-testid="button-replay-envelope"
            aria-label={isArabic ? 'إعادة عرض الظرف' : 'Replay'}
            className="apple-glass apple-press flex h-11 w-11 items-center justify-center rounded-full text-sm text-[#0A2E23] shadow-lg"
            title={isArabic ? 'إعادة عرض الظرف' : 'Replay'}
          >
            ✉️
          </button>
        </div>
      ) : null}

      {/* 4. SIGNATURE FLOATING ROLLING-OUT BLOCKS RAIL */}
      {!isPreviewOnly && (
        <FloatingBlocksRail
          open={blocksRailOpen}
          onOpenChange={setBlocksRailOpen}
          blocks={blocks.map((b) => ({
            id: b.id,
            title: b.content.heading || b.label,
            enabled: b.enabled,
            icon: b.content.icon,
          }))}
          onToggleVisibility={handleToggleBlock}
          onMoveBlock={handleMoveBlockById}
          onEditBlock={handleSelectBlockFromPreview}
          onAddBlock={() => setAddBlockOpen(true)}
          dir={dir}
          labels={{
            blocks: t('blocksLabel'),
            addBlock: t('addBlockLabel'),
            close: t('closeMenu'),
            moveUp: t('moveUp'),
            moveDown: t('moveDown'),
            show: isArabic ? 'إظهار' : 'Show',
            hide: isArabic ? 'إخفاء' : 'Hide',
          }}
        />
      )}

      {/* 5. + ADD BLOCK POP-UP (PRESETS + CUSTOM BOX) */}
      <AddBlockModal
        open={addBlockOpen}
        onClose={() => setAddBlockOpen(false)}
        onAddPreset={handleAddPresetBlock}
        onAddCustomBox={handleAddCustomBox}
        isArabic={isArabic}
        dir={dir}
        themePreview={{
          backgroundColor: activeBg,
          primaryColor: activePrimary,
          accentColor: activeAccent,
        }}
      />

      {/* 6. 1-STEP PUBLISH LIVE SHEET */}
      <PublishSheetModal
        open={publishSheetOpen}
        onClose={() => setPublishSheetOpen(false)}
        onConfirmPublish={() => void handleConfirmPublishLive()}
        isPublishing={isPublishing || isUpdatingLive}
        isArabic={isArabic}
        dir={dir}
      />

      {/* 7. DISCARD CONFIRMATION SHEET */}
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
            <h3 className="text-base font-bold text-[#0A2E23]">{t('discardConfirmTitle')}</h3>
            <p className="mt-1.5 text-xs text-[#5A6560]">{t('discardConfirmBody')}</p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setDiscardConfirmOpen(false)}
                className="apple-press flex-1 rounded-2xl border border-black/10 bg-white py-2.5 text-xs font-bold text-[#17251F]"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  discardChanges();
                  setDiscardConfirmOpen(false);
                }}
                data-testid="confirm-discard-edits"
                className="apple-press flex-1 rounded-2xl bg-[#8c302b] py-2.5 text-xs font-bold text-white"
              >
                {t('discard')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
