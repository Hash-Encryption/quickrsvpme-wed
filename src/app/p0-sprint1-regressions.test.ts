import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BarcodeFormat,
  BinaryBitmap,
  EncodeHintType,
  HybridBinarizer,
  QRCodeDecoderErrorCorrectionLevel,
  QRCodeReader,
  QRCodeWriter,
  RGBLuminanceSource,
} from '@zxing/library';

import { encodeQrSvgData } from '../components/qr-encode.ts';
import { mergeWeddingEvent, sanitizeExternalUrl } from '../wedding/model.ts';
import { mergePartyEvent } from '../party/model.ts';
import { isValidWeddingBackgroundMetadata, stripBase64BackgroundFromConfig } from '../wedding/upload.ts';
import { buildEdgeOgMeta, escapeHtml, isPreviewCrawler } from '../utils/edge-og.ts';
import { buildSalesWhatsAppUrl } from './commercial-config.ts';
import { resolveStableGuestToken } from './operations.ts';
import { buildQuickCreateDefaults } from './quick-create-defaults.ts';

test('P0: RealQRCode encodes guest token into a QR matrix that decodes back via @zxing/library', () => {
  const token = 'inv_9f8e7d6c5b4a3210_vip_gate';
  const svg = encodeQrSvgData(token);
  assert.ok(svg.size >= 21);
  assert.ok(svg.path.length > 0);

  const hints = new Map<EncodeHintType, unknown>([
    [EncodeHintType.ERROR_CORRECTION, QRCodeDecoderErrorCorrectionLevel.M],
    [EncodeHintType.MARGIN, 4],
  ]);
  const matrix = new QRCodeWriter().encode(token, BarcodeFormat.QR_CODE, 0, 0, hints);
  const scale = 4;
  const w = matrix.getWidth() * scale;
  const h = matrix.getHeight() * scale;
  const luminances = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const bit = matrix.get(Math.floor(x / scale), Math.floor(y / scale));
      luminances[y * w + x] = bit ? 0 : 255;
    }
  }
  const source = new RGBLuminanceSource(luminances, w, h);
  const bitmap = new BinaryBitmap(new HybridBinarizer(source));
  const decoded = new QRCodeReader().decode(bitmap);
  assert.equal(decoded.getText(), token);
});

test('P0: mergeWeddingEvent and isValidWeddingBackgroundMetadata preserve https:// Supabase URLs and reject unsafe URLs', () => {
  const publicUrl = 'https://example.supabase.co/storage/v1/object/public/invitation-assets-public/art.webp';
  assert.equal(
    isValidWeddingBackgroundMetadata({
      fileName: 'published-artwork',
      mimeType: 'image/webp',
      dataUrl: publicUrl,
    }),
    true,
  );
  assert.equal(
    isValidWeddingBackgroundMetadata({
      fileName: 'bad-artwork',
      mimeType: 'image/webp',
      dataUrl: 'javascript:alert(1)',
    }),
    false,
  );

  const merged = mergeWeddingEvent({
    visual: {
      source: 'uploaded-background',
      uploadedBackground: {
        fileName: 'published-artwork',
        mimeType: 'image/webp',
        dataUrl: publicUrl,
      },
      fitMode: 'fill',
      backgroundPosition: { x: 0.5, y: 0.5 },
      backgroundZoom: 1,
      focalPoint: { x: 0.5, y: 0.5 },
    },
  });
  assert.equal(merged.visual.source, 'uploaded-background');
  if (merged.visual.source === 'uploaded-background') {
    assert.equal(merged.visual.uploadedBackground.dataUrl, publicUrl);
  }
});

test('P0: resolveStableGuestToken reuses existing share_token without calling rotatePersonalInvitation', async () => {
  let rotateCalls = 0;
  const rotateFn = async () => {
    rotateCalls += 1;
    return 'rotated-token';
  };

  const persisted = await resolveStableGuestToken(
    {
      id: 'guest-1',
      personal_invitations: [{ share_token: 'stable-share-token-123', revoked_at: null }],
    },
    {},
    rotateFn,
  );
  assert.equal(persisted.token, 'stable-share-token-123');
  assert.equal(persisted.rotated, false);
  assert.equal(rotateCalls, 0);

  const legacy = await resolveStableGuestToken(
    {
      id: 'guest-2',
      personal_invitations: [{ share_token: null, revoked_at: null }],
    },
    {},
    rotateFn,
  );
  assert.equal(legacy.token, 'rotated-token');
  assert.equal(legacy.rotated, true);
  assert.equal(rotateCalls, 1);
});

test('P1: sanitizeExternalUrl allows http/https map URLs and rejects javascript: or empty strings', () => {
  assert.equal(
    sanitizeExternalUrl('https://maps.google.com/?q=24.7136,46.6753'),
    'https://maps.google.com/?q=24.7136,46.6753',
  );
  assert.equal(sanitizeExternalUrl('http://maps.example.com/venue'), 'http://maps.example.com/venue');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeExternalUrl('   '), null);
  assert.equal(sanitizeExternalUrl(undefined), null);
});

test('Sprint 2: stripBase64BackgroundFromConfig removes raw base64 dataUrl when https:// URL is provided', () => {
  const publicUrl = 'https://example.supabase.co/storage/v1/object/public/invitation-assets-public/art.webp';
  const rawConfig = {
    title: 'Test Wedding',
    visual: {
      source: 'uploaded-background',
      uploadedBackground: {
        fileName: 'bg.webp',
        mimeType: 'image/webp',
        dataUrl: 'data:image/webp;base64,AAAA',
      },
    },
  };
  const cleaned = stripBase64BackgroundFromConfig(rawConfig, publicUrl);
  assert.equal((cleaned.visual as { uploadedBackground: { dataUrl: string } }).uploadedBackground.dataUrl, publicUrl);

  const strippedWithoutUrl = stripBase64BackgroundFromConfig(rawConfig);
  assert.equal('dataUrl' in (strippedWithoutUrl.visual as { uploadedBackground: Record<string, unknown> }).uploadedBackground, false);
});

test('Sprint 2: buildQuickCreateDefaults produces valid Hijri + Gregorian dates in AR and EN', () => {
  const arWedding = buildQuickCreateDefaults({
    mode: 'wedding',
    name: 'زفاف فيصل ونورة',
    date: '2026-10-28',
    locale: 'ar',
    venue: 'قاعة الرياض',
    mapUrl: 'https://maps.google.com/?q=24.7,46.6',
  });
  assert.equal(arWedding.configuration.gregorianDate, '2026-10-28');
  assert.ok(String(arWedding.configuration.hijriDate).includes('1448') || String(arWedding.configuration.hijriDate).includes('١٤٤٨'));
  assert.equal(arWedding.configuration.startTime, 'بعد صلاة العشاء');

  const enParty = buildQuickCreateDefaults({
    mode: 'party',
    name: 'Graduation Gala',
    date: '2026-10-28',
    locale: 'en',
    mapUrl: 'javascript:alert(1)',
  });
  assert.equal(enParty.configuration.date, '2026-10-28');
  assert.equal(enParty.configuration.startTime, 'After Isha Prayer');
  assert.notEqual(enParty.configuration.mapUrl, 'javascript:alert(1)');
});

test('Sprint 2: dynamic import of qr-encode.ts resolves cleanly', async () => {
  const mod = await import('../components/qr-encode.ts');
  const out = mod.encodeQrSvgData('dynamic-qr-token');
  assert.ok(out.size >= 21);
  assert.ok(out.path.startsWith('M'));
});

test('Sprint 3: buildEdgeOgMeta escapes HTML, excludes private guest data, and falls back to default image', () => {
  assert.equal(isPreviewCrawler('WhatsApp/2.23.20 A'), true);
  assert.equal(isPreviewCrawler('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'), false);
  assert.equal(escapeHtml('<script>"test"</script>'), '&lt;script&gt;&quot;test&quot;&lt;/script&gt;');

  const payload = {
    status: 'active',
    event: {
      product_id: 'wedding',
      title: 'حفل زفاف "فيصل" & نورة',
      invitation_locale: 'ar',
      venue_name: 'قاعة النخيل',
    },
    configuration: {
      hijriDate: '١٧ جمادى الأولى ١٤٤٨ هـ',
      published_artwork: null,
    },
    guest: {
      name: 'SECRET_GUEST_NAME',
      phone: '+966500000000',
    },
  };

  const meta = buildEdgeOgMeta(
    payload,
    'https://example.supabase.co',
    'https://quickrsvp.me',
    'https://quickrsvp.me/i/abc123?x="1"&y=2',
  );
  assert.ok(meta);
  assert.ok(meta.image?.startsWith('https://'));
  assert.ok(meta.image?.endsWith('.png'));
  assert.equal(meta.image, 'https://quickrsvp.me/og-default.png');
  assert.equal(meta.url, 'https://quickrsvp.me/i/abc123?x="1"&y=2');
  assert.equal(escapeHtml(meta.url), 'https://quickrsvp.me/i/abc123?x=&quot;1&quot;&amp;y=2');
  assert.equal(meta.title.includes('SECRET_GUEST_NAME'), false);
  assert.equal(meta.description.includes('SECRET_GUEST_NAME'), false);
  assert.equal(meta.description.includes('500000000'), false);
  assert.equal(escapeHtml(meta.title), 'حفل زفاف &quot;فيصل&quot; &amp; نورة');
});

test('Sprint 3: buildSalesWhatsAppUrl builds valid encoded AR/EN wa.me URLs', () => {
  assert.equal(buildSalesWhatsAppUrl('Wedding', 'en', ''), null);
  const enUrl = buildSalesWhatsAppUrl('Wedding', 'en', '+966 55 123 4567');
  assert.ok(enUrl?.startsWith('https://wa.me/966551234567?text='));
  assert.ok(decodeURIComponent(enUrl!).includes('Wedding'));

  const arUrl = buildSalesWhatsAppUrl('باقة الزفاف', 'ar', '966551234567');
  assert.ok(arUrl?.startsWith('https://wa.me/966551234567?text='));
  assert.ok(decodeURIComponent(arUrl!).includes('باقة الزفاف'));
});

test('Sprint 3: hideBranding defaults to false and preserves true in both Wedding and Party models', () => {
  assert.equal(mergeWeddingEvent({}).hideBranding, false);
  assert.equal(mergeWeddingEvent({ hideBranding: true }).hideBranding, true);
  assert.equal(mergePartyEvent({}).hideBranding, false);
  assert.equal(mergePartyEvent({ hideBranding: true }).hideBranding, true);
});
