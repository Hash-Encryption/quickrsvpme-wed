import { useState, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { WeddingChoreographyFrame, WeddingSemanticBlock } from "./scene-engine";
import { scaleWeddingDurationMs } from "./model";
import type {
  WeddingLayoutPreset,
  WeddingMotionPreset,
  WeddingSafeZone,
  WeddingLayoutTransforms,
  WeddingTransformBlockId,
  BlockTransform,
} from "./presentation";
import {
  clampWeddingBlockOffset,
  defaultWeddingTransform,
  resolveWeddingSafeZone,
  weddingTransformCss,
} from "./presentation";

type MotionStyle = CSSProperties & {
  "--wedding-inline-enter": string;
};

type WeddingMotionLayerProps = {
  frame: WeddingChoreographyFrame;
  replayKey: number;
  isPlaying: boolean;
  reduceMotion: boolean;
  settleScene: boolean;
  layout: WeddingLayoutPreset;
  motionPreset: WeddingMotionPreset;
  safeZone: WeddingSafeZone;
  focalY?: number;
  renderBlock: (block: WeddingSemanticBlock) => ReactNode;
  transforms: WeddingLayoutTransforms;
  selectedBlock?: WeddingTransformBlockId | null;
  onSelectBlock?: (id: WeddingTransformBlockId) => void;
  onMoveBlock?: (id: WeddingTransformBlockId, x: number, y: number) => void;
  onMoveGlobal?: (x: number, y: number) => void;
  onUpdateBlockTransform?: (id: WeddingTransformBlockId, patch: Partial<BlockTransform>) => void;
  onAutoBalance?: () => void;
  onOpenDirectEdit?: (id: WeddingTransformBlockId) => void;
  getBlockLabel?: (id: WeddingTransformBlockId) => string;
  entranceStyle?: 'royal-rise' | 'calligraphic-glow' | 'soft-fade' | 'instant';
  entranceSpeed?: 'slow' | 'normal' | 'fast';
};

export function WeddingMotionLayer({
  frame,
  replayKey,
  isPlaying,
  reduceMotion,
  settleScene,
  layout,
  motionPreset,
  safeZone,
  focalY,
  renderBlock,
  transforms,
  selectedBlock,
  onSelectBlock,
  onMoveBlock,
  onMoveGlobal,
  onOpenDirectEdit,
  getBlockLabel,
  entranceStyle = 'royal-rise',
  entranceSpeed = 'normal',
}: WeddingMotionLayerProps) {
  const rule = layout.scenes.rsvp;
  const vertical = resolveWeddingSafeZone(safeZone, rule.vertical, focalY);
  const resolved = reduceMotion || settleScene || frame.final;
  const [activeDrag, setActiveDrag] = useState<{ id: WeddingTransformBlockId; x: number; y: number; snapped: boolean } | null>(null);
  const dragRef = useRef<{
    id: WeddingTransformBlockId;
    pointerId: number;
    clientX: number;
    clientY: number;
    startX: number;
    startY: number;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);
  const justDraggedRef = useRef(false);

  const startDrag = (event: ReactPointerEvent<HTMLElement>, id: WeddingTransformBlockId, transform: { x: number; y: number }) => {
    if (event.button !== 0 || !onMoveBlock) return;
    const paper = event.currentTarget.closest<HTMLElement>(".wedding-paper");
    if (!paper) return;
    const bounds = paper.getBoundingClientRect();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      id,
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      startX: transform.x,
      startY: transform.y,
      width: bounds.width,
      height: bounds.height,
      moved: false,
    };
  };

  const moveDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const result = clampWeddingBlockOffset({
      startX: drag.startX,
      startY: drag.startY,
      deltaX: event.clientX - drag.clientX,
      deltaY: event.clientY - drag.clientY,
      width: drag.width,
      height: drag.height,
    });
    if (!result.active) return;
    drag.moved = true;
    setActiveDrag({ id: drag.id, x: result.x, y: result.y, snapped: result.snapped });
  };

  const finishDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const finalDrag = activeDrag && activeDrag.id === drag.id ? activeDrag : null;
    dragRef.current = null;
    setActiveDrag(null);
    if (drag.moved && finalDrag) {
      justDraggedRef.current = true;
      onMoveBlock?.(drag.id, finalDrag.x, finalDrag.y);
      window.setTimeout(() => {
        justDraggedRef.current = false;
      }, 0);
    }
  };

  const getBlockDelay = (blockId: string) => {
    let base = 200;
    if (blockId === 'occasion' || blockId === 'hosts') base = 700;
    else if (blockId === 'principals') base = 1300;
    else if (blockId === 'date-time') base = 2000;
    else if (blockId === 'venue') base = 2600;
    else if (blockId === 'rsvp') base = 3100;
    return scaleWeddingDurationMs(base, entranceSpeed);
  };
  const scaledEnterDurationMs = scaleWeddingDurationMs(motionPreset.enterDurationMs, entranceSpeed);

  return (
    <div
      className={`wedding-motion-layer wedding-layout-vertical--${vertical} wedding-layout-horizontal--${rule.horizontal} wedding-layout-width--${rule.width} is-complete-motion`}
      data-motion-preset={motionPreset.id}
      data-motion-behavior={frame.behavior}
    >
      {/* Magnetic Center Snap Guide Line (only visible during active drag when snapped) */}
      {activeDrag?.snapped && (
        <div className="wedding-center-snap-guide" data-testid="wedding-center-snap-guide" aria-hidden="true" />
      )}

      <div
        className={`wedding-choreography wedding-choreography--${frame.behavior} wedding-choreography--${frame.density} is-complete-invitation ${resolved ? "is-resolved" : ""} ${onMoveGlobal ? "is-layout-editable" : ""}`}
        style={{ transform: weddingTransformCss(transforms.global), touchAction: "auto" }}
        data-global-transform={`${transforms.global.scale}:${transforms.global.x}:${transforms.global.y}`}
      >
        {frame.items.map((item) => {
          const baseTransform = transforms.blocks[item.block.id] ?? defaultWeddingTransform;
          if (baseTransform.hidden) return null;
          const blockTransform =
            activeDrag && activeDrag.id === item.block.id
              ? { ...baseTransform, x: activeDrag.x, y: activeDrag.y }
              : baseTransform;

          const isEntering = item.phase === "entering" && !resolved;
          const entranceDelayMs = getBlockDelay(item.block.id);
          const style: MotionStyle | undefined = isEntering ? {
            "--wedding-inline-enter": frame.direction === "rtl" ? "18px" : "-18px",
            animationDelay: `${entranceDelayMs}ms`,
            animationDuration: `${scaledEnterDurationMs}ms`,
            animationPlayState: isPlaying ? "running" : "paused",
          } : undefined;

          const blockStyle: CSSProperties = {
            transform: weddingTransformCss(blockTransform),
            touchAction: onMoveBlock ? "none" : undefined,
            ...(blockTransform.color ? { color: blockTransform.color, '--wedding-accent': blockTransform.color } as CSSProperties : {}),
          };

          const entranceClass = isEntering && entranceStyle ? `wedding-entrance--${entranceStyle}` : '';
          const isSelected = Boolean(onSelectBlock && selectedBlock === item.block.id);

          return (
            <div
              key={`${item.block.id}:${item.entersAt}:${replayKey}`}
              className={`wedding-choreography-block wedding-choreography-block--${item.block.id} is-${item.phase} is-${item.role} ${item.retained ? "is-retained" : ""} ${entranceClass}`}
              style={style}
              data-semantic-block={item.block.id}
            >
              <div
                className={`wedding-custom-block ${isSelected ? "is-selected apple-selected-element" : ""}`}
                style={blockStyle}
                data-block-transform={`${blockTransform.scale}:${blockTransform.x}:${blockTransform.y}`}
                onPointerDown={onMoveBlock ? (event) => startDrag(event, item.block.id, baseTransform) : undefined}
                onPointerMove={onMoveBlock ? moveDrag : undefined}
                onPointerUp={onMoveBlock ? finishDrag : undefined}
                onPointerCancel={onMoveBlock ? finishDrag : undefined}
                onClick={onSelectBlock ? (event) => {
                  event.stopPropagation();
                  if (justDraggedRef.current) return;
                  if (selectedBlock === item.block.id) {
                    onOpenDirectEdit?.(item.block.id);
                  } else {
                    onSelectBlock(item.block.id);
                  }
                } : undefined}
              >
                {isSelected && (
                  <span className="apple-selection-tag" data-testid={`selection-tag-${item.block.id}`}>
                    {getBlockLabel ? getBlockLabel(item.block.id) : item.block.id}
                  </span>
                )}
                {renderBlock(item.block)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
