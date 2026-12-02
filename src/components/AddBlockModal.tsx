import { useEffect, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, ExternalLink, Plus, X } from 'lucide-react';
import { CustomBlockIcon } from './CustomBlockIcon';
import {
  CUSTOM_BLOCK_ICONS,
  CUSTOM_BLOCK_PRESETS,
  CUSTOM_BOX_STYLES,
  sanitizeCustomBlockInput,
  type BlockPresetDefinition,
  type CustomBlockIconId,
  type CustomBoxAlign,
  type CustomBoxBlock,
  type CustomBoxStyle,
} from '../utils/customBlocks';
import { sanitizeExternalUrl } from '../wedding/model';

type AddBlockModalProps = {
  open: boolean;
  onClose: () => void;
  onAddPreset: (preset: BlockPresetDefinition) => void;
  onAddCustomBox: (box: CustomBoxBlock) => void;
  isArabic: boolean;
  dir: 'rtl' | 'ltr';
  themePreview?: {
    backgroundColor: string;
    primaryColor: string;
    accentColor: string;
  };
};

export function AddBlockModal({
  open,
  onClose,
  onAddPreset,
  onAddCustomBox,
  isArabic,
  dir,
  themePreview = {
    backgroundColor: '#FAF7F2',
    primaryColor: '#0A2E23',
    accentColor: '#C29B61',
  },
}: AddBlockModalProps) {
  const [tab, setTab] = useState<'presets' | 'custom'>('presets');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [icon, setIcon] = useState<CustomBlockIconId>('sparkles');
  const [boxStyle, setBoxStyle] = useState<CustomBoxStyle>('glass');
  const [align, setAlign] = useState<CustomBoxAlign>('center');
  const [actionLabel, setActionLabel] = useState('');
  const [actionUrl, setActionUrl] = useState('');

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const trimmedUrl = actionUrl.trim();
  const urlInvalid = Boolean(trimmedUrl) && !sanitizeExternalUrl(trimmedUrl);
  const canSubmitCustom = Boolean(title.trim() || body.trim()) && !urlInvalid;

  const handleSubmitCustom = () => {
    if (!canSubmitCustom) return;
    const box = sanitizeCustomBlockInput({
      title: title.trim() || (isArabic ? 'تفاصيل إضافية' : 'Additional Details'),
      body: body.trim(),
      icon,
      boxStyle,
      align,
      actionLabel: actionLabel.trim(),
      actionUrl: trimmedUrl,
    });
    onAddCustomBox(box);
    setTitle('');
    setBody('');
    setActionLabel('');
    setActionUrl('');
    onClose();
  };

  const previewStyleClass =
    boxStyle === 'glass'
      ? 'backdrop-blur-md bg-white/75 border border-white/60 shadow-sm'
      : boxStyle === 'bordered'
        ? 'bg-transparent border-2'
        : boxStyle === 'accent'
          ? 'border'
          : 'rounded-full px-6 py-3 border shadow-xs';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isArabic ? 'إضافة قسم' : 'Add Block'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="add-block-modal"
    >
      <div
        dir={dir}
        className="apple-card-outer flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden border border-black/10 bg-[#FAF8F4] text-[#17251F] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/[0.06] bg-white/80 px-5 py-4">
          <h2 className="text-base font-bold tracking-tight text-[#0A2E23]">
            {isArabic ? 'إضافة قسم للدعوة' : 'Add Block to Invite'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={isArabic ? 'إغلاق' : 'Close'}
            className="apple-press flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.05] text-[#4E5A54] hover:bg-black/10"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-black/[0.05] p-1">
            <button
              type="button"
              onClick={() => setTab('presets')}
              className={`apple-press rounded-xl py-2 text-xs font-bold transition ${
                tab === 'presets'
                  ? 'bg-white text-[#0A2E23] shadow-xs'
                  : 'text-[#5A6560] hover:text-[#17251F]'
              }`}
            >
              {isArabic ? 'قوالب جاهزة (نقرة واحدة)' : 'Presets (1-Tap)'}
            </button>
            <button
              type="button"
              onClick={() => setTab('custom')}
              data-testid="tab-custom-box"
              className={`apple-press rounded-xl py-2 text-xs font-bold transition ${
                tab === 'custom'
                  ? 'bg-white text-[#0A2E23] shadow-xs'
                  : 'text-[#5A6560] hover:text-[#17251F]'
              }`}
            >
              {isArabic ? 'صندوق مخصص' : 'Custom Box'}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'presets' ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {CUSTOM_BLOCK_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onAddPreset(preset);
                    onClose();
                  }}
                  className="apple-press flex items-start gap-3 rounded-2xl border border-black/[0.08] bg-white p-3.5 text-start transition hover:border-[#0A2E23]/40 hover:shadow-xs"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0A2E23]/8 text-[#0A2E23]">
                    <CustomBlockIcon icon={preset.icon} size={17} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0A2E23]">
                      {isArabic ? preset.titleAr : preset.titleEn}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#5E6964]">
                      {isArabic ? preset.bodyAr : preset.bodyEn}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Live Mini-Preview */}
              <div
                className="rounded-2xl p-4"
                style={{ backgroundColor: themePreview.backgroundColor }}
              >
                <div
                  className={`rounded-2xl p-4 transition-all ${previewStyleClass} ${
                    align === 'center' ? 'text-center' : 'text-start'
                  }`}
                  style={{
                    borderColor:
                      boxStyle === 'bordered' || boxStyle === 'accent' || boxStyle === 'pill'
                        ? themePreview.accentColor
                        : undefined,
                    backgroundColor:
                      boxStyle === 'accent' ? `${themePreview.accentColor}1F` : undefined,
                    color: themePreview.primaryColor,
                  }}
                >
                  <div
                    className={`flex items-center gap-2 ${
                      align === 'center' ? 'justify-center' : 'justify-start'
                    }`}
                  >
                    <CustomBlockIcon icon={icon} size={16} />
                    <p className="text-sm font-bold">
                      {title.trim() || (isArabic ? 'عنوان الصندوق المخصص' : 'Custom Box Title')}
                    </p>
                  </div>
                  <p className="mt-1.5 whitespace-pre-line text-xs opacity-85">
                    {body.trim() ||
                      (isArabic
                        ? 'أضف أي ملاحظة أو تعليمات للضيوف هنا...'
                        : 'Add any custom note or instructions for your guests...')}
                  </p>
                  {actionLabel.trim() && sanitizeExternalUrl(trimmedUrl) && (
                    <span
                      className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: themePreview.accentColor,
                        color: '#FFFFFF',
                      }}
                    >
                      <span>{actionLabel.trim()}</span>
                      <ExternalLink size={11} aria-hidden="true" />
                    </span>
                  )}
                </div>
              </div>

              {/* Form Fields */}
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#3B4741]">
                    {isArabic ? 'العنوان' : 'Title'}
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={isArabic ? 'مثال: تنويه مهم للضيوف' : 'e.g. Important Note'}
                    className="w-full rounded-xl border border-black/12 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0A2E23]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#3B4741]">
                    {isArabic ? 'المحتوى' : 'Body text'}
                  </label>
                  <textarea
                    rows={3}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder={
                      isArabic
                        ? 'اكتب التفاصيل التي تود مشاركتها مع ضيوفك...'
                        : 'Write the details you want guests to see...'
                    }
                    className="w-full rounded-xl border border-black/12 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#0A2E23]"
                  />
                </div>

                {/* Icon Picker */}
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-[#3B4741]">
                    {isArabic ? 'الأيقونة' : 'Icon'}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CUSTOM_BLOCK_ICONS.map((iconId) => (
                      <button
                        key={iconId}
                        type="button"
                        onClick={() => setIcon(iconId)}
                        className={`apple-press flex h-9 min-w-9 items-center justify-center rounded-xl border px-2 text-xs font-semibold transition ${
                          icon === iconId
                            ? 'border-[#0A2E23] bg-[#0A2E23] text-white'
                            : 'border-black/10 bg-white text-[#3B4741] hover:border-black/25'
                        }`}
                      >
                        {iconId === 'none' ? (
                          <span>{isArabic ? 'بدون' : 'None'}</span>
                        ) : (
                          <CustomBlockIcon icon={iconId} size={15} />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Box Style & Alignment */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#3B4741]">
                      {isArabic ? 'نمط الصندوق' : 'Box Style'}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {CUSTOM_BOX_STYLES.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setBoxStyle(st.id)}
                          className={`apple-press rounded-xl border py-2 text-xs font-semibold ${
                            boxStyle === st.id
                              ? 'border-[#0A2E23] bg-[#0A2E23] text-white'
                              : 'border-black/10 bg-white text-[#3B4741]'
                          }`}
                        >
                          {isArabic ? st.labelAr : st.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#3B4741]">
                      {isArabic ? 'المحاذاة' : 'Alignment'}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAlign('start')}
                        className={`apple-press flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                          align === 'start'
                            ? 'border-[#0A2E23] bg-[#0A2E23] text-white'
                            : 'border-black/10 bg-white text-[#3B4741]'
                        }`}
                      >
                        {dir === 'rtl' ? <AlignRight size={14} /> : <AlignLeft size={14} />}
                        <span>{isArabic ? 'بداية' : 'Start'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAlign('center')}
                        className={`apple-press flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold ${
                          align === 'center'
                            ? 'border-[#0A2E23] bg-[#0A2E23] text-white'
                            : 'border-black/10 bg-white text-[#3B4741]'
                        }`}
                      >
                        <AlignCenter size={14} />
                        <span>{isArabic ? 'توسيط' : 'Center'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Optional Action Button */}
                <div className="grid gap-2.5 rounded-2xl border border-black/[0.06] bg-white p-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#4E5A54]">
                      {isArabic ? 'نص الزر (اختياري)' : 'Action Label (optional)'}
                    </label>
                    <input
                      type="text"
                      value={actionLabel}
                      onChange={(e) => setActionLabel(e.target.value)}
                      placeholder={isArabic ? 'مثال: عرض الموقع' : 'e.g. Open Link'}
                      className="w-full rounded-xl border border-black/10 px-3 py-2 text-xs outline-none focus:border-[#0A2E23]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[#4E5A54]">
                      {isArabic ? 'الرابط (https://)' : 'Action URL (https://)'}
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={actionUrl}
                      onChange={(e) => setActionUrl(e.target.value)}
                      placeholder="https://..."
                      className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${
                        urlInvalid ? 'border-red-500 bg-red-50' : 'border-black/10 focus:border-[#0A2E23]'
                      }`}
                    />
                    {urlInvalid && (
                      <p className="mt-1 text-[10px] font-semibold text-red-600">
                        {isArabic ? 'أدخل رابط https:// صحيح' : 'Enter a valid https:// URL'}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer for Custom Box */}
        {tab === 'custom' && (
          <div className="border-t border-black/[0.06] bg-white/90 px-5 py-3.5">
            <button
              type="button"
              disabled={!canSubmitCustom}
              onClick={handleSubmitCustom}
              data-testid="add-custom-box-submit"
              className="apple-press apple-tap-target flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0A2E23] px-4 py-3 text-xs font-bold text-white disabled:opacity-40"
            >
              <Plus size={15} aria-hidden="true" />
              <span>{isArabic ? 'إضافة للدعوة' : 'Add to Invite'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
