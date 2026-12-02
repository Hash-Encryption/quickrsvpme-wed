import { useState } from 'react';
import { Check, Edit3, EyeOff, Palette, RotateCcw } from 'lucide-react';

const DEFAULT_SWATCHES = ['#D4AF37', '#FAF6F0', '#0D2E24', '#1C1917', '#D8A48F'];

export type CanvasSelectionBarProps = {
  selectedLabel: string;
  onEdit: () => void;
  onDone: () => void;
  onScaleDown?: () => void;
  onScaleUp?: () => void;
  color?: string;
  palette?: string[];
  onColorChange?: (hex: string) => void;
  canReset?: boolean;
  resetLabel?: string;
  onReset?: () => void;
  canHide?: boolean;
  hideLabel?: string;
  onHide?: () => void;
  dir?: 'rtl' | 'ltr';
  labels: {
    edit: string;
    color: string;
    done: string;
    shrink: string;
    grow: string;
  };
};

export function CanvasSelectionBar({
  selectedLabel,
  onEdit,
  onDone,
  onScaleDown,
  onScaleUp,
  color,
  palette = DEFAULT_SWATCHES,
  onColorChange,
  canReset,
  resetLabel,
  onReset,
  canHide,
  hideLabel,
  onHide,
  dir = 'rtl',
  labels,
}: CanvasSelectionBarProps) {
  const [colorOpen, setColorOpen] = useState(false);

  return (
    <div
      dir={dir}
      data-testid="canvas-selection-bar"
      onClick={(e) => e.stopPropagation()}
      className="fixed bottom-[76px] sm:bottom-5 inset-x-3 mx-auto z-40 max-w-lg transition-all duration-180 ease-out"
    >
      {colorOpen && onColorChange && (
        <div
          className="mb-2 flex items-center justify-center gap-2 rounded-2xl apple-glass px-3 py-2 shadow-lg"
          data-testid="selection-bar-color-row"
        >
          {palette.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => onColorChange(hex)}
              aria-label={hex}
              className={`h-7 w-7 rounded-full border transition-transform active:scale-90 ${
                color === hex ? 'scale-110 ring-2 ring-[#0C2D24] ring-offset-1' : 'border-black/15'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      )}

      <div className="apple-glass flex flex-wrap items-center justify-between gap-1.5 rounded-[22px] px-2.5 py-2 shadow-xl border border-black/[0.08]">
        <div className="flex items-center gap-1.5 min-w-0 px-1">
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#D4AF37]" aria-hidden="true" />
          <span className="truncate text-xs font-bold text-[#0C2D24] max-w-[110px]" data-testid="selection-bar-title">
            {selectedLabel}
          </span>
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={onEdit}
            data-testid="selection-bar-edit"
            className="apple-press inline-flex min-h-9 items-center gap-1 rounded-xl bg-[#0C2D24] px-3 text-xs font-bold text-white"
          >
            <Edit3 size={13} aria-hidden="true" />
            <span>{labels.edit}</span>
          </button>

          {onScaleDown && onScaleUp && (
            <div className="inline-flex items-center rounded-xl bg-black/[0.05] p-0.5">
              <button
                type="button"
                onClick={onScaleDown}
                data-testid="selection-bar-scale-down"
                aria-label={labels.shrink}
                className="apple-press flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-[#0C2D24] hover:bg-white"
              >
                A−
              </button>
              <button
                type="button"
                onClick={onScaleUp}
                data-testid="selection-bar-scale-up"
                aria-label={labels.grow}
                className="apple-press flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-[#0C2D24] hover:bg-white"
              >
                A+
              </button>
            </div>
          )}

          {onColorChange && (
            <button
              type="button"
              onClick={() => setColorOpen((prev) => !prev)}
              data-testid="selection-bar-color"
              aria-label={labels.color}
              aria-expanded={colorOpen}
              className={`apple-press inline-flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                colorOpen ? 'border-[#0C2D24] bg-white' : 'border-black/10 bg-white/75'
              }`}
            >
              <Palette size={14} className="text-[#0C2D24]" aria-hidden="true" />
            </button>
          )}

          {canReset && onReset && (
            <button
              type="button"
              onClick={onReset}
              data-testid="selection-bar-reset"
              aria-label={resetLabel}
              title={resetLabel}
              className="apple-press inline-flex h-9 items-center gap-1 rounded-xl border border-black/10 bg-white/75 px-2.5 text-xs font-semibold text-[#0C2D24]"
            >
              <RotateCcw size={13} aria-hidden="true" />
              {resetLabel && <span className="hidden sm:inline">{resetLabel}</span>}
            </button>
          )}

          {canHide && onHide && (
            <button
              type="button"
              onClick={onHide}
              data-testid="selection-bar-hide"
              aria-label={hideLabel}
              title={hideLabel}
              className="apple-press inline-flex h-9 items-center gap-1 rounded-xl border border-black/10 bg-white/75 px-2.5 text-xs font-semibold text-[#8c302b]"
            >
              <EyeOff size={13} aria-hidden="true" />
              {hideLabel && <span className="hidden sm:inline">{hideLabel}</span>}
            </button>
          )}

          <button
            type="button"
            onClick={onDone}
            data-testid="selection-bar-done"
            className="apple-press inline-flex min-h-9 items-center gap-1 rounded-xl bg-white px-2.5 text-xs font-bold text-[#0C2D24] border border-black/10"
          >
            <Check size={13} aria-hidden="true" />
            <span>{labels.done}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
