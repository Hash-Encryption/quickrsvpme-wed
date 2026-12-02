import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, Eye, EyeOff, Layers, Plus, X } from 'lucide-react';
import { CustomBlockIcon } from './CustomBlockIcon';

export type FloatingRailBlockItem = {
  id: string;
  title: string;
  enabled: boolean;
  icon?: string;
};

type FloatingBlocksRailProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  blocks: FloatingRailBlockItem[];
  onToggleVisibility: (id: string) => void;
  onMoveBlock: (id: string, direction: -1 | 1) => void;
  onEditBlock: (id: string) => void;
  onAddBlock: () => void;
  dir: 'rtl' | 'ltr';
  labels: {
    blocks: string;
    addBlock: string;
    close: string;
    moveUp: string;
    moveDown: string;
    show: string;
    hide: string;
    noBlocks?: string;
  };
};

export function FloatingBlocksRail({
  open,
  onOpenChange,
  blocks,
  onToggleVisibility,
  onMoveBlock,
  onEditBlock,
  onAddBlock,
  dir,
  labels,
}: FloatingBlocksRailProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const visibleCount = blocks.filter((b) => b.enabled).length;

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open, onOpenChange]);

  const originClass = dir === 'rtl' ? 'origin-top-left' : 'origin-top-right';

  return (
    <div
      ref={panelRef}
      className="fixed end-3 top-[28%] z-40 flex flex-col items-end"
      data-testid="floating-blocks-rail"
    >
      <AnimatePresence mode="wait" initial={false}>
        {!open ? (
          <motion.button
            key="blocks-pill"
            type="button"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ type: 'spring', bounce: 0, duration: 0.22 }}
            onClick={() => onOpenChange(true)}
            data-testid="floating-blocks-pill"
            className="apple-glass apple-press apple-tap-target inline-flex items-center gap-2 rounded-full px-3.5 py-2.5 text-xs font-bold text-[#0A2E23] shadow-lg"
          >
            <Layers size={15} className="text-[#8B7040]" aria-hidden="true" />
            <span className="apple-tabular">
              {labels.blocks} · {visibleCount}
            </span>
          </motion.button>
        ) : (
          <motion.div
            key="blocks-panel"
            role="dialog"
            aria-label={labels.blocks}
            initial={{ opacity: 0, scale: 0.9, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -8 }}
            transition={{ type: 'spring', bounce: 0, duration: 0.22 }}
            className={`apple-glass ${originClass} w-[min(86vw,310px)] rounded-[24px] p-3.5 text-[#17251F] shadow-2xl`}
          >
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-2.5">
              <div className="flex items-center gap-2">
                <Layers size={15} className="text-[#8B7040]" aria-hidden="true" />
                <span className="text-xs font-bold tracking-tight">
                  {labels.blocks} ({visibleCount}/{blocks.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label={labels.close}
                className="apple-press flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.04] text-[#4E5A54] hover:bg-black/[0.08]"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-2.5 max-h-[46dvh] space-y-1.5 overflow-y-auto pe-0.5">
              {blocks.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#6B726D]">
                  {labels.noBlocks ?? '—'}
                </p>
              ) : (
                blocks.map((block, index) => (
                  <div
                    key={block.id}
                    className={`flex items-center gap-1.5 rounded-2xl border px-2.5 py-2 transition ${
                      block.enabled
                        ? 'border-black/[0.06] bg-white/85'
                        : 'border-dashed border-black/10 bg-white/45 opacity-65'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onEditBlock(block.id);
                        onOpenChange(false);
                      }}
                      className="apple-press flex min-w-0 flex-1 items-center gap-2 text-start"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#0A2E23]/8 text-[#0A2E23]">
                        <CustomBlockIcon icon={block.icon || 'sparkles'} size={14} />
                      </span>
                      <span className="truncate text-xs font-semibold text-[#17251F]">
                        {block.title}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => onMoveBlock(block.id, -1)}
                        aria-label={labels.moveUp}
                        className="apple-press flex h-7 w-7 items-center justify-center rounded-lg text-[#4E5A54] hover:bg-black/[0.05] disabled:opacity-25"
                      >
                        <ArrowUp size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={index === blocks.length - 1}
                        onClick={() => onMoveBlock(block.id, 1)}
                        aria-label={labels.moveDown}
                        className="apple-press flex h-7 w-7 items-center justify-center rounded-lg text-[#4E5A54] hover:bg-black/[0.05] disabled:opacity-25"
                      >
                        <ArrowDown size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleVisibility(block.id)}
                        aria-label={block.enabled ? labels.hide : labels.show}
                        className={`apple-press flex h-7 w-7 items-center justify-center rounded-lg ${
                          block.enabled
                            ? 'text-[#0A2E23] hover:bg-[#0A2E23]/10'
                            : 'text-[#8B7040] hover:bg-black/[0.05]'
                        }`}
                      >
                        {block.enabled ? (
                          <Eye size={13} aria-hidden="true" />
                        ) : (
                          <EyeOff size={13} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onAddBlock();
              }}
              data-testid="floating-blocks-add"
              className="apple-press apple-tap-target mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0A2E23] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#103E30]"
            >
              <Plus size={15} aria-hidden="true" />
              <span>{labels.addBlock}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
