import {
  ArrowLeft,
  Home,
  LayoutTemplate,
  MessageCircle,
  QrCode,
  Send,
  Settings,
  Shield,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'wouter';

import { buildProjectRoute, projectSections, type ProjectSection, type ProjectSummary } from './projects';
import { BottomNavigation, EmptyState, MobileHeader, PageShell } from '@/components/customer-ui';
import { AppLanguageControl, useAppLocale } from '@/i18n/app-locale';

const icons: Record<ProjectSection, LucideIcon> = {
  overview: Home,
  invitation: LayoutTemplate,
  guests: Users,
  send: Send,
  scanner: QrCode,
  settings: Settings,
};

// 4 spacious mobile tabs: Overview · Design · Guests · Share & Door
const mobilePrimarySections: readonly ProjectSection[] = ['overview', 'invitation', 'guests', 'send'];

export function ProjectShell({ project, section, children }: { project: ProjectSummary; section: ProjectSection; children: React.ReactNode }) {
  const sections = projectSections[project.type];
  const { t, dir } = useAppLocale();

  const labels: Record<ProjectSection, string> = project.type === 'party'
    ? { overview: t('overview'), invitation: t('designNav'), guests: t('guests'), send: t('shareAndDoor'), scanner: t('scanner'), settings: t('settings') }
    : { overview: t('overview'), invitation: t('designNav'), guests: t('guests'), send: t('shareAndDoor'), scanner: t('scanner'), settings: t('settings') };

  // Deterministic hierarchy: top leading arrow ALWAYS navigates up to /dashboard (My Events)
  const backTarget = {
    href: '/dashboard',
    label: t('myEvents'),
  };

  return (
    <PageShell className="qr-workspace apple-dvh">
      {/* Desktop Sidebar */}
      <aside className="qr-sidebar">
        <div className="flex items-center justify-between gap-2">
          <Link href="/dashboard" dir="ltr" className="focus-ring text-xl font-semibold tracking-[-.04em]">
            Quick<span className="text-[var(--qr-gold)]">RSVP</span>
          </Link>
        </div>
        <Link
          href="/dashboard"
          className="apple-press mt-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/15 bg-white/[.06] px-3.5 text-xs font-semibold text-white/90 hover:bg-white/10"
        >
          <ArrowLeft className={dir === 'rtl' ? 'rotate-180' : ''} size={14} aria-hidden="true" />
          <span>{t('myEvents')}</span>
        </Link>
        <div className="mt-5 rounded-2xl border border-white/10 bg-white/[.06] p-4">
          <p className="qr-caption text-[var(--qr-gold)]">{t(project.type)} · {t('project')}</p>
          <p className="mt-2 break-words text-sm font-semibold leading-5">{project.name}</p>
          <p className="mt-2 break-words text-xs leading-5 text-white/80 apple-tabular">
            <bdi>{project.date}</bdi><br />{project.venue}
          </p>
        </div>
        <nav className="mt-6 space-y-1" aria-label={t('projectNavigation')}>
          {sections.map((item) => {
            const Icon = icons[item];
            return (
              <Link
                key={item}
                href={buildProjectRoute(project.type, project.id, item)}
                aria-current={section === item ? 'page' : undefined}
              >
                <Icon size={17} aria-hidden="true" />
                {labels[item]}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto space-y-2">
          <AppLanguageControl />
          <Link
            href="/admin"
            className="focus-ring flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-white/80 hover:bg-white/[.06] hover:text-white"
          >
            <Shield size={17} />
            {t('superAdmin')}
          </Link>
        </div>
      </aside>

      {/* Main Workspace Content */}
      <div className="qr-workspace-content">
        <div className="qr-project-header">
          <MobileHeader
            back={backTarget}
            title={project.name}
            description={<>{t(project.type)} · {labels[section]}</>}
            actions={
              <div className="flex items-center gap-2">
                <div className="md:hidden">
                  <AppLanguageControl compact />
                </div>
                <Link
                  href={buildProjectRoute(project.type, project.id, 'settings')}
                  aria-label={t('settings')}
                  aria-current={section === 'settings' ? 'page' : undefined}
                  data-testid="workspace-settings-gear"
                  className={`apple-press flex h-11 w-11 items-center justify-center rounded-full border transition ${
                    section === 'settings'
                      ? 'border-[var(--qr-primary)] bg-[var(--qr-primary)] text-white'
                      : 'border-black/10 bg-white/80 text-[var(--qr-primary)] hover:bg-white'
                  }`}
                >
                  <Settings size={18} aria-hidden="true" />
                </Link>
              </div>
            }
          />
        </div>
        <main className="qr-container">{children}</main>
      </div>

      {/* Mobile Bottom Navigation (4 Spacious Tabs Max) */}
      <BottomNavigation label={t('projectNavigation')}>
        {mobilePrimarySections.map((item) => {
          const Icon = icons[item];
          const isCurrent = section === item || (item === 'send' && section === 'scanner');
          return (
            <Link
              key={item}
              href={buildProjectRoute(project.type, project.id, item)}
              aria-current={isCurrent ? 'page' : undefined}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{labels[item]}</span>
            </Link>
          );
        })}
      </BottomNavigation>
    </PageShell>
  );
}

export function EmptyProjectSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <EmptyState heading="h1" title={title} description={children} icon={<MessageCircle size={24} aria-hidden="true" />} />;
}
