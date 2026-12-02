import { useEffect } from 'react';
import { Check, Sparkles, X } from 'lucide-react';

type PublishSheetModalProps = {
  open: boolean;
  onClose: () => void;
  onConfirmPublish: () => void;
  isPublishing?: boolean;
  isArabic: boolean;
  dir: 'rtl' | 'ltr';
};

export function PublishSheetModal({
  open,
  onClose,
  onConfirmPublish,
  isPublishing = false,
  isArabic,
  dir,
}: PublishSheetModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isArabic ? 'نشر الدعوة' : 'Publish Invitation'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="publish-sheet-modal"
    >
      <div
        dir={dir}
        className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] border border-black/10 bg-[#FAF8F4] p-5 text-[#17251F] shadow-2xl apple-safe-bottom"
      >
        <div className="apple-sheet-handle mb-3 sm:hidden" />
        <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
          <div className="flex items-center gap-2">
            <Sparkles size={17} className="text-[#8B7040]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#0A2E23]">
              {isArabic ? 'نشر الدعوة للضيوف' : 'Publish Your Invitation'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isArabic ? 'إغلاق' : 'Close'}
            className="apple-press flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.05] text-[#4E5A54]"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {/* Free Preview Tier */}
          <div className="rounded-2xl border-2 border-[#0A2E23] bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#0A2E23]">
                {isArabic ? 'معاينة مجانية — حتى 10 ضيوف' : 'Free Preview — Up to 10 Guests'}
              </span>
              <span className="rounded-full bg-[#EBF5F0] px-2.5 py-0.5 text-[11px] font-bold text-[#1B6344]">
                0 SAR
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[#5A6560]">
              {isArabic
                ? 'رابط دعوة مباشر وتجربة كاملة لتأكيد الحضور وبطاقة الدخول.'
                : 'Live guest link, full RSVP tracking, and QR door pass included.'}
            </p>
          </div>

          {/* Paid SAR Tiers */}
          <div className="rounded-2xl border border-black/10 bg-white/75 p-4">
            <p className="text-xs font-bold text-[#8B7040]">
              {isArabic ? 'باقات الريال السعودي لقوائم الضيوف الأكبر' : 'SAR Tiers for Larger Guest Lists'}
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs apple-tabular">
              <div className="rounded-xl bg-[#FAF7F2] p-2">
                <p className="font-bold text-[#0A2E23]">50</p>
                <p className="text-[11px] text-[#6B726D]">149 SAR</p>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] p-2">
                <p className="font-bold text-[#0A2E23]">150</p>
                <p className="text-[11px] text-[#6B726D]">299 SAR</p>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] p-2">
                <p className="font-bold text-[#0A2E23]">500+</p>
                <p className="text-[11px] text-[#6B726D]">499 SAR</p>
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={isPublishing}
          onClick={onConfirmPublish}
          data-testid="confirm-publish-live-btn"
          className="apple-press apple-tap-target mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0A2E23] px-5 py-3.5 text-sm font-bold text-white shadow-md disabled:opacity-50"
        >
          <Check size={16} aria-hidden="true" />
          <span>{isPublishing ? (isArabic ? 'جاري النشر...' : 'Publishing...') : (isArabic ? 'تأكيد والنشر المباشر' : 'Confirm & Publish Live')}</span>
        </button>
      </div>
    </div>
  );
}
