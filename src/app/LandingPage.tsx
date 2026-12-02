import { Check, ExternalLink, MessageCircle, QrCode, ShieldCheck, Sparkles } from 'lucide-react';
import { Link } from 'wouter';
import { MobileHeader, PageShell } from '@/components/customer-ui';
import { AppLanguageControl, useAppLocale } from '@/i18n/app-locale';
import { useAuth } from '@/auth/AuthProvider';
import { buildSalesWhatsAppUrl, getOperatorDetails, SAR_PACKAGES } from './commercial-config';

export function LandingPage() {
  const { locale, dir } = useAppLocale();
  const auth = useAuth();
  const isAr = locale === 'ar';
  const operator = getOperatorDetails();

  return (
    <PageShell>
      <MobileHeader
        title={
          <Link href="/" dir="ltr" className="qr-card-title text-xl font-semibold tracking-[-0.03em]">
            Quick<span className="qr-gold-text">RSVP</span>
          </Link>
        }
        actions={
          <div className="flex items-center gap-2">
            <AppLanguageControl compact />
            <Link
              href={auth.session ? '/create' : '/auth'}
              className="inline-flex min-h-10 items-center rounded-full border border-[#D9D2C5] bg-white px-3.5 text-xs font-semibold text-[#17251F]"
            >
              {auth.session ? (isAr ? 'لوحة التحكم' : 'Dashboard') : (isAr ? 'دخول' : 'Sign In')}
            </Link>
          </div>
        }
      />

      <main className="qr-container max-w-5xl space-y-12 pb-16">
        {/* Hero */}
        <section className="pt-4 sm:pt-8 text-center max-w-3xl mx-auto space-y-5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C29B61]/40 bg-[#FAF7F2] px-3.5 py-1 text-xs font-bold text-[#8B7040]">
            <Sparkles size={13} aria-hidden="true" />
            <span>{isAr ? 'دعوات زفاف ومناسبات رقمية في السعودية' : 'Digital Invites & Gate Passes for Saudi Events'}</span>
          </span>

          <h1 className="qr-display text-3xl sm:text-5xl font-bold leading-tight text-[var(--qr-primary)]">
            {isAr
              ? 'دعوة زفافك وبطاقة الدخول الذكية — جاهزة في ٦٠ ثانية'
              : 'Your wedding invite & QR gate pass — ready in 60 seconds'}
          </h1>

          <p className="qr-secondary text-sm sm:text-base max-w-xl mx-auto">
            {isAr
              ? 'تعمل بسلاسة داخل واتساب مع مزامنة التاريخ الهجري أم القرى، تأكيد حضور بلمسة واحدة، وماسح بوابة يمنع تكرار الدخول.'
              : 'Built for WhatsApp in-app browsers with automatic Umm al-Qura Hijri sync, 1-tap RSVP, and duplicate-proof QR door check-in.'}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/create"
              data-testid="landing-cta-create"
              className="inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#0C2D24] px-7 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[#174839]"
            >
              <span>{isAr ? 'أنشئ دعوتك مجاناً' : 'Create Free Invite'}</span>
            </Link>
            <Link
              href="/i/demo"
              data-testid="landing-cta-demo"
              className="inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-[#C29B61]/60 bg-white px-7 py-3 text-sm font-bold text-[#0C2D24] transition hover:bg-[#FAF7F2]"
            >
              <ExternalLink size={16} aria-hidden="true" />
              <span>{isAr ? 'جرّب دعوة حية + بطاقة QR' : 'Try Live Invite + QR Pass'}</span>
            </Link>
          </div>
        </section>

        {/* 3-Pillar Proof Strip */}
        <section className="grid gap-4 md:grid-cols-3" aria-label={isAr ? 'المميزات الأساسية' : 'Core Pillars'}>
          <div className="qr-card p-5 space-y-2">
            <Sparkles size={20} className="text-[#8B7040]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--qr-primary)]">
              {isAr ? 'إعداد في ٦٠ ثانية + تقويم أم القرى' : '60-Second Setup + Hijri Sync'}
            </h2>
            <p className="text-xs leading-relaxed text-[#756F66]">
              {isAr
                ? 'أدخل الاسم والتاريخ فقط، وسنزامن التاريخ الهجري والميلادي وتوقيت الحفل تلقائياً.'
                : 'Enter couple/event name and date — Umm al-Qura Hijri dates and Saudi timings sync automatically.'}
            </p>
          </div>

          <div className="qr-card p-5 space-y-2">
            <QrCode size={20} className="text-[#8B7040]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--qr-primary)]">
              {isAr ? 'تأكيد واتساب + بطاقة QR فورية' : '1-Tap WhatsApp RSVP + QR Pass'}
            </h2>
            <p className="text-xs leading-relaxed text-[#756F66]">
              {isAr
                ? 'يؤكد الضيف حضوره بدون تسجيل دخول وتظهر بطاقة الدخول الرقمية فوراً للحفظ.'
                : 'Guests confirm with zero login and receive an instant scannable VIP Gate Pass.'}
            </p>
          </div>

          <div className="qr-card p-5 space-y-2">
            <ShieldCheck size={20} className="text-[#8B7040]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[var(--qr-primary)]">
              {isAr ? 'ماسح البوابة برمز سري وبحث بالاسم' : 'Phone Door Scanner + PIN Backup'}
            </h2>
            <p className="text-xs leading-relaxed text-[#756F66]">
              {isAr
                ? 'امسح البطاقات من جوال الاستقبال مع حماية برمز سري وبحث احتياطي بالاسم.'
                : 'Scan passes from any phone with staff PIN protection and instant manual name lookup.'}
            </p>
          </div>
        </section>

        {/* One-Time SAR Pricing */}
        <section id="pricing" className="space-y-6" dir={dir}>
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-[var(--qr-primary)]">
              {isAr ? 'باقات واضحة بدفعة واحدة' : 'Simple One-Time SAR Packages'}
            </h2>
            <p className="text-xs sm:text-sm text-[#756F66]">
              {isAr
                ? 'بدون اشتراكات شهرية · الضيوف المعتذرون لا يستهلكون رصيدك'
                : 'Zero subscriptions · Declined guests never waste your confirmed guest slots'}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SAR_PACKAGES.map((pkg) => {
              const tierLabel = isAr ? pkg.name.ar : pkg.name.en;
              const waHref = pkg.priceSar > 0 ? buildSalesWhatsAppUrl(tierLabel, locale) : null;
              return (
                <article
                  key={pkg.id}
                  data-testid={`pricing-tier-${pkg.id}`}
                  className={`qr-card flex flex-col justify-between p-5 ${
                    pkg.popular ? 'border-2 border-[#C29B61] shadow-md' : ''
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-[var(--qr-primary)]">{tierLabel}</h3>
                      {pkg.popular && (
                        <span className="rounded-full bg-[#0C2D24] px-2.5 py-0.5 text-[10px] font-bold text-[#E8D4A8]">
                          {isAr ? 'الأكثر طلباً' : 'Most Popular'}
                        </span>
                      )}
                    </div>
                    <p className="text-2xl font-bold text-[#0C2D24] tabular-nums">
                      {pkg.priceSar === 0
                        ? (isAr ? '٠ ر.س' : '0 SAR')
                        : (isAr ? `${pkg.priceSar} ر.س` : `${pkg.priceSar} SAR`)}
                    </p>
                    <p className="text-xs font-semibold text-[#8B7040]">
                      {isAr ? pkg.cap.ar : pkg.cap.en}
                    </p>
                    <ul className="space-y-1.5 pt-2 border-t border-[#F0EBE1] text-xs text-[#564F46]">
                      {(isAr ? pkg.features.ar : pkg.features.en).map((feat) => (
                        <li key={feat} className="flex items-start gap-1.5">
                          <Check size={14} className="mt-0.5 shrink-0 text-[#1B6344]" aria-hidden="true" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-5">
                    {pkg.priceSar === 0 ? (
                      <Link
                        href="/create"
                        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0C2D24] px-4 text-xs font-bold text-white transition hover:bg-[#174839]"
                      >
                        {isAr ? 'ابدأ مجاناً' : 'Start Free'}
                      </Link>
                    ) : waHref ? (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noreferrer"
                        data-testid={`button-activate-${pkg.id}`}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#1B6344] px-4 text-xs font-bold text-white transition hover:bg-[#144E35]"
                      >
                        <MessageCircle size={15} aria-hidden="true" />
                        <span>{isAr ? 'تفعيل عبر واتساب' : 'Activate via WhatsApp'}</span>
                      </a>
                    ) : (
                      <Link
                        href="/create"
                        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#D9D2C5] bg-[#FAF8F4] px-4 text-xs font-bold text-[#17251F]"
                      >
                        {isAr ? 'أنشئ معاينة أولاً' : 'Create Preview First'}
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Minimal Trust & Legal Footer */}
        <footer className="border-t border-[#E8E2D8] pt-6 text-center text-xs text-[#756F66] space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-4 font-semibold text-[#17251F]">
            <Link href="/privacy" className="hover:underline">
              {isAr ? 'سياسة الخصوصية (PDPL)' : 'Privacy Policy (PDPL)'}
            </Link>
            <Link href="/terms" className="hover:underline">
              {isAr ? 'الشروط والأحكام' : 'Terms of Service'}
            </Link>
            <Link href="/i/demo" className="hover:underline">
              {isAr ? 'دعوة تجريبية' : 'Live Demo'}
            </Link>
          </div>
          <p>
            {operator.name} · {isAr ? operator.cityAr : operator.cityEn}
            {operator.licenseId ? ` · ${isAr ? 'سجل/ترخيص:' : 'Reg:'} ${operator.licenseId}` : ''}
          </p>
        </footer>
      </main>
    </PageShell>
  );
}
