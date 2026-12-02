import {
  BarcodeFormat,
  EncodeHintType,
  QRCodeDecoderErrorCorrectionLevel,
  QRCodeWriter,
} from '@zxing/library';

const writer = new QRCodeWriter();
const qrCache = new Map<string, { size: number; path: string }>();
const MAX_QR_CACHE = 128;

/**
 * Encodes a payload string into a scannable QR SVG path (ErrorCorrectionLevel.M, margin 4).
 */
export function encodeQrSvgData(value: string): { size: number; path: string } {
  const payload = value.trim() || 'demo';
  const cached = qrCache.get(payload);
  if (cached) return cached;

  const hints = new Map<EncodeHintType, unknown>([
    [EncodeHintType.ERROR_CORRECTION, QRCodeDecoderErrorCorrectionLevel.M],
    [EncodeHintType.MARGIN, 4],
  ]);
  const matrix = writer.encode(payload, BarcodeFormat.QR_CODE, 0, 0, hints);
  const width = matrix.getWidth();
  const height = matrix.getHeight();
  const parts: string[] = [];

  for (let y = 0; y < height; y++) {
    let runStart = -1;
    for (let x = 0; x <= width; x++) {
      const filled = x < width ? matrix.get(x, y) : false;
      if (filled && runStart === -1) {
        runStart = x;
      } else if (!filled && runStart !== -1) {
        parts.push(`M${runStart},${y}h${x - runStart}v1h-${x - runStart}z`);
        runStart = -1;
      }
    }
  }

  const result = { size: Math.max(width, height), path: parts.join('') };
  if (qrCache.size >= MAX_QR_CACHE) {
    const oldestKey = qrCache.keys().next().value;
    if (oldestKey !== undefined) qrCache.delete(oldestKey);
  }
  qrCache.set(payload, result);
  return result;
}
