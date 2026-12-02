import { type CSSProperties, type ReactNode } from "react";
import type { WeddingChoreographyFrame, WeddingSemanticBlock } from "./scene-engine";
import type {
  WeddingLayoutPreset,
  WeddingMotionPreset,
  WeddingSafeZone,
  WeddingLayoutTransforms,
  WeddingTransformBlockId,
  BlockTransform,
} from "./presentation";
import { defaultWeddingTransform, resolveWeddingSafeZone, weddingTransformCss } from "./presentation";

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
  onMoveGlobal,
  onOpenDirectEdit,
  getBlockLabel,
  entranceStyle = 'royal-rise',
  entranceSpeed = 'normal',
}: WeddingMotionLayerProps) {
  const rule = layout.scenes.rsvp;
  const vertical = resolveWeddingSafeZone(safeZone, rule.vertical, focalY);
  const resolved = reduceMotion || settleScene || frame.final;

  const speedMultiplier = entranceSpeed === 'fast' ? 0.7 : entranceSpeed === 'slow' ? 1.4 : 1.0;
  const getBlockDelay = (blockId: string) => {
    let base = 200;
    if (blockId === 'occasion' || blockId === 'hosts') base = 700;
    else if (blockId === 'principals') base = 1300;
    else if (blockId === 'date-time') base = 2000;
    else if (blockId === 'venue') base = 2600;
    else if (blockId === 'rsvp') base = 3100;
    return Math.round(base * speedMultiplier);
  };

  return (
    <div
      className={`wedding-motion-layer wedding-layout-vertical--${vertical} wedding-layout-horizontal--${rule.horizontal} wedding-layout-width--${rule.width} is-complete-motion`}
      data-motion-preset={motionPreset.id}
      data-motion-behavior={frame.behavior}
    >
      <div
        className={`wedding-choreography wedding-choreography--${frame.behavior} wedding-choreography--${frame.density} is-complete-invitation ${resolved ? "is-resolved" : ""} ${onMoveGlobal ? "is-layout-editable" : ""}`}
        style={{ transform: weddingTransformCss(transforms.global) }}
        data-global-transform={`${transforms.global.scale}:${transforms.global.x}:${transforms.global.y}`}
      >
        {frame.items.map((item) => {
          const blockTransform = transforms.blocks[item.block.id] ?? defaultWeddingTransform;
          if (blockTransform.hidden) return null;

          const isEntering = item.phase === "entering" && !resolved;
          const entranceDelayMs = getBlockDelay(item.block.id);
          const style: MotionStyle | undefined = isEntering ? {
            "--wedding-inline-enter": frame.direction === "rtl" ? "18px" : "-18px",
            animationDelay: `${entranceDelayMs}ms`,
            animationDuration: `${motionPreset.enterDurationMs}ms`,
            animationPlayState: isPlaying ? "running" : "paused",
          } : undefined;

          const blockStyle: CSSProperties = {
            transform: weddingTransformCss(blockTransform),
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
                onClick={onSelectBlock ? (event) => {
                  event.stopPropagation();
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
