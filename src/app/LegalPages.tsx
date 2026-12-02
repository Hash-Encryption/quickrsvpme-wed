import { Link } from 'wouter';
import { MobileHeader, PageShell } from '@/components/customer-ui';
import { AppLanguageControl, useAppLocale } from '@/i18n/app-locale';
import { getOperatorDetails } from './commercial-config';

export function PrivacyPage() {
  const { locale, dir } = useAppLocale();
  const isAr = locale === 'ar';
  const operator = getOperatorDetails();

  return (
    <PageShell>
      <MobileHeader
        back={{ href: '/', label: isAr ? 'الرئيسية' : 'Home' }}
        title={isAr ? 'سياسة الخصوصية' : 'Privacy Policy'}
        actions={<AppLanguageControl compact />}
      />
      <main className="qr-container max-w-3xl pb-16" dir={dir}>
        <article className="qr-card p-6 sm:p-9 space-y-5 text-sm leading-7 text-[#2D2421]">
          <h1 className="text-2xl font-bold text-[var(--qr-primary)]">
            {isAr ? 'سياسة الخصوصية وحماية البيانات الشخصية (PDPL)' : 'Privacy Policy (Saudi PDPL Aligned)'}
          </h1>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#0C2D24]">
              {isAr ? '١. البيانات التي نجمعها' : '1. Data We Collect'}
            </h2>
            <p className="text-[#564F46]">
              {isAr
                ? 'عند تأكيد الضيف لحضوره، نجمع فقط الاسم، حالة الحضور، عدد المرافقين، وأي رسالة أو رقم هاتف يقدمه الضيف أو المضيف لتنسيق الدعوة.'
                : 'When a guest responds to an invitation, we collect only the name, attendance status, party size, and any optional message or phone number provided for event coordination.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#0C2D24]">
              {isAr ? '٢. الغرض من المعالجة ومشاركة البيانات' : '2. Purpose & Host-Only Sharing'}
            </h2>
            <p className="text-[#564F46]">
              {isAr
                ? 'تُشارك بيانات حضور الضيف حصرياً مع صاحب المناسبة (المضيف) وفريق الاستقبال المصرح له لإدارة الدخول والتحقق من بطاقة QR. لا نبيع أو نؤجر بيانات الضيوف لأي طرف ثالث.'
                : 'Guest RSVP data is shared exclusively with the event host and their authorized door staff for entry coordination and QR verification. We never sell or rent guest data to third parties.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#0C2D24]">
              {isAr ? '٣. الاحتفاظ بالبيانات والحذف' : '3. Retention & Deletion Requests'}
            </h2>
            <p className="text-[#564F46]">
              {isAr
                ? 'يستطيع المضيف أرشفة أو حذف المناسبة وبيانات ضيوفها في أي وقت من لوحة التحكم. لطلبات حذف البيانات أو الاستفسارات المتعلقة بالخصوصية، تواصل مع:'
                : 'Hosts may archive or delete an event and its guest records at any time from Event Settings. For data deletion or privacy inquiries, contact:'}
            </p>
            <p className="font-semibold text-[#0C2D24]">
              {operator.name} · {isAr ? operator.cityAr : operator.cityEn}
              {operator.licenseId ? ` · ${operator.licenseId}` : ''}
            </p>
          </section>

          <div className="pt-4 border-t border-[#F0EBE1] flex gap-4 text-xs font-semibold text-[#8B7040]">
            <Link href="/terms" className="hover:underline">
              {isAr ? 'الشروط والأحكام' : 'Terms of Service'}
            </Link>
            <Link href="/" className="hover:underline">
              {isAr ? 'العودة للرئيسية' : 'Back to Home'}
            </Link>
          </div>
        </article>
      </main>
    </PageShell>
  );
}

export function TermsPage() {
  const { locale, dir } = useAppLocale();
  const isAr = locale === 'ar';
  const operator = getOperatorDetails();

  return (
    <PageShell>
      <MobileHeader
        back={{ href: '/', label: isAr ? 'الرئيسية' : 'Home' }}
        title={isAr ? 'الشروط والأحكام' : 'Terms of Service'}
        actions={<AppLanguageControl compact />}
      />
      <main className="qr-container max-w-3xl pb-16" dir={dir}>
        <article className="qr-card p-6 sm:p-9 space-y-5 text-sm leading-7 text-[#2D2421]">
          <h1 className="text-2xl font-bold text-[var(--qr-primary)]">
            {isAr ? 'الشروط والأحكام' : 'Terms of Service'}
          </h1>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#0C2D24]">
              {isAr ? '١. نطاق الخدمة والباقات' : '1. Service Scope & One-Time Packages'}
            </h2>
            <p className="text-[#564F46]">
              {isAr
                ? 'توفر منصة QuickRSVP.me خدمة تصميم الدعوات الرقمية وتتبع تأكيدات الحضور وبطاقات الدخول QR بنظام الباقة الواحدة لكل مناسبة دون اشتراكات متكررة.'
                : 'QuickRSVP.me provides digital event invitations, RSVP tracking, and QR gate pass verification on a per-event one-time package basis with no recurring subscriptions.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#0C2D24]">
              {isAr ? '٢. التزامات المضيف والمحتوى' : '2. Host Responsibilities'}
            </h2>
            <p className="text-[#564F46]">
              {isAr
                ? 'يتحمل المضيف مسؤولية صحة تفاصيل المناسبة والوسائط المرفوعة وموافقة الضيوف على التواصل معهم عبر روابط الدعوة الخاصة.'
                : 'Hosts are responsible for the accuracy of event details, uploaded media rights, and guest consent when sharing invitation links.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[#0C2D24]">
              {isAr ? '٣. بيانات المشغل' : '3. Operator Information'}
            </h2>
            <p className="font-semibold text-[#0C2D24]">
              {operator.name} · {isAr ? operator.cityAr : operator.cityEn}
              {operator.licenseId ? ` · ${operator.licenseId}` : ''}
            </p>
          </section>

          <div className="pt-4 border-t border-[#F0EBE1] flex gap-4 text-xs font-semibold text-[#8B7040]">
            <Link href="/privacy" className="hover:underline">
              {isAr ? 'سياسة الخصوصية' : 'Privacy Policy'}
            </Link>
            <Link href="/" className="hover:underline">
              {isAr ? 'العودة للرئيسية' : 'Back to Home'}
            </Link>
          </div>
        </article>
      </main>
    </PageShell>
  );
}
