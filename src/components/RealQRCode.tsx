import { memo, useEffect, useState } from 'react';

type QrSvgData = { size: number; path: string };
type EncodeFn = (value: string) => QrSvgData;

let cachedEncodeFn: EncodeFn | null = null;
const renderedCache = new Map<string, QrSvgData>();

export const RealQRCode = memo(function RealQRCode({
  value,
  label,
  className = '',
  previewLabel,
}: {
  value: string;
  label: string;
  className?: string;
  previewLabel?: string;
}) {
  const payload = value.trim() || 'demo';
  const [svgData, setSvgData] = useState<QrSvgData | null>(() => {
    const cached = renderedCache.get(payload);
    if (cached) return cached;
    if (cachedEncodeFn) {
      const encoded = cachedEncodeFn(payload);
      renderedCache.set(payload, encoded);
      return encoded;
    }
    return null;
  });

  useEffect(() => {
    const cached = renderedCache.get(payload);
    if (cached) {
      setSvgData(cached);
      return;
    }
    if (cachedEncodeFn) {
      const encoded = cachedEncodeFn(payload);
      renderedCache.set(payload, encoded);
      setSvgData(encoded);
      return;
    }
    let active = true;
    void import('./qr-encode.ts').then(({ encodeQrSvgData }) => {
      cachedEncodeFn = encodeQrSvgData;
      const encoded = encodeQrSvgData(payload);
      renderedCache.set(payload, encoded);
      if (active) setSvgData(encoded);
    });
    return () => {
      active = false;
    };
  }, [payload]);

  return (
    <div
      className={`relative inline-flex flex-col items-center rounded-2xl bg-white p-3.5 shadow-md border border-[#D4AF37]/40 ${className}`}
      data-testid="qr-pass"
    >
      {svgData ? (
        <svg
          viewBox={`0 0 ${svgData.size} ${svgData.size}`}
          className="w-36 h-36 block"
          shapeRendering="crispEdges"
          role="img"
          aria-label={label}
        >
          <rect width={svgData.size} height={svgData.size} fill="#FFFFFF" />
          <path d={svgData.path} fill="#000000" />
        </svg>
      ) : (
        <div
          className="w-36 h-36 rounded-lg bg-[#FAF7F2] animate-pulse"
          role="img"
          aria-label={label}
        />
      )}
      {previewLabel && (
        <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#68615A]">
          {previewLabel}
        </span>
      )}
    </div>
  );
});
