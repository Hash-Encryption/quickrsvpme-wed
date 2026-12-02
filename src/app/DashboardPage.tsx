import { CalendarDays, Heart, History, LogOut, PartyPopper, Plus, Shield, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'wouter';

import type { CommercialSummary } from './commercial';
import { resolveEventLifecycleBadge } from './lifecycleStatus';
import { buildProjectRoute, type ProjectSummary } from './projects';
import { Button, CustomerBottomNav, EmptyState, MobileHeader, PageShell, StatusPill } from '@/components/customer-ui';
import { AppLanguageControl, useAppLocale } from '@/i18n/app-locale';

const badgeLabelKeys = {
  draft: 'statusDraft',
  live: 'statusLive',
  unpublished_edits: 'statusUnpublishedEdits',
  ended: 'statusEnded',
} as const;

const badgeTones = {
  draft: 'neutral',
  live: 'success',
  unpublished_edits: 'warning',
  ended: 'neutral',
} as const;

function hasLocalDraftForEvent(eventId: string): boolean {
  if (typeof window === 'undefined' || !eventId) return false;
  try {
    return Boolean(window.localStorage.getItem(`qr:local-draft:v1:${eventId}`));
  } catch {
    return false;
  }
}

type DashboardAccount = { name: string; email: string; admin: boolean; eventCount: number; access?: Partial<Record<ProjectSummary['type'], string>> };
type DashboardProject = ProjectSummary & { lifecycleStatus: 'planning' | 'active' | 'ended' | 'archived' | 'cancelled' };
type DashboardDraft = Pick<ProjectSummary, 'id' | 'type' | 'name'> & { updatedAt: string };
type Props = {
  projects: DashboardProject[]; drafts: DashboardDraft[]; account: DashboardAccount;
  commercial: Partial<Record<ProjectSummary['type'], CommercialSummary>>; product?: ProjectSummary['type'];
  onSignOut: () => void; onCreate: (type: ProjectSummary['type'], title: string) => Promise<void>;
  onRename: (id: string, title: string) => Promise<void>; onArchive: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>; onDeleteDraft: (id: string) => Promise<void>;
  degradedEvents?: boolean; onRefresh?: () => Promise<void>;
};

export function DashboardPage({ projects, drafts, account, product, onSignOut, onRename, onArchive, onDelete, onDeleteDraft, degradedEvents, onRefresh }: Props) {
  const { t, locale } = useAppLocale();
  const [filter, setFilter] = useState<'all' | 'wedding' | 'party'>(product ?? 'all');
  const [names, setNames] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const weddingsCount = projects.filter((item) => item.type === 'wedding').length;
  const partiesCount = projects.filter((item) => item.type === 'party').length;
  const shownProjects = filter === 'all' ? projects : projects.filter((item) => item.type === filter);
  const shownDrafts = filter === 'all' ? drafts : drafts.filter((item) => item.type === filter);
  const current = shownProjects.filter((item) => item.lifecycleStatus === 'planning' || item.lifecycleStatus === 'active');
  const history = shownProjects.filter((item) => item.lifecycleStatus !== 'planning' && item.lifecycleStatus !== 'active');
  const run = async (key: string, operation: Promise<void>) => { setBusy(key); setError(''); try { await operation; } catch (caught) { const message = caught instanceof Error ? caught.message : ''; if (/linked|published|event/i.test(message)) { setError(t('cannotDeletePublishedDraft')); } else { setError(t('operationFailed')); } } finally { setBusy(''); } };
  const formatDate = (value?: string | null) => value ? new Date(value).toLocaleDateString(locale === 'ar' ? 'ar-SA' : 'en') : '—';

  const eventCards = (items: DashboardProject[], empty: string) =>
    items.length === 0 ? (
      <div className="mt-4">
        <EmptyState title={empty} />
      </div>
    ) : (
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {items.map((item) => {
          const Icon = item.type === 'wedding' ? Heart : PartyPopper;
          const badge = resolveEventLifecycleBadge({
            lifecycleStatus: item.lifecycleStatus,
            invitationPublishedAt: item.invitationPublishedAt,
            hasUnpublishedChanges: hasLocalDraftForEvent(item.id),
          });
          return (
            <article key={`${item.type}-${item.id}`} className="qr-card apple-card-outer flex flex-col justify-between" data-testid={`dashboard-event-${item.id}`}>
              <div>
                <div className="flex items-start justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--qr-primary)] text-[var(--qr-gold)]">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <StatusPill tone={badgeTones[badge]} className="apple-tabular">
                    {t(badgeLabelKeys[badge])}
                  </StatusPill>
                </div>
                <Link href={buildProjectRoute(item.type, item.id, 'overview')} className="focus-ring group block mt-4">
                  <p className="qr-caption qr-gold-text">{t(item.type)}</p>
                  <h3 className="mt-1 break-words qr-card-title group-hover:underline">{item.name}</h3>
                  <p className="mt-3 flex items-start gap-2 break-words text-xs text-[var(--qr-secondary)]">
                    <CalendarDays className="mt-0.5 shrink-0 qr-gold-text" size={14} aria-hidden="true" />
                    <bdi>{formatDate(item.date)} · {item.venue || '—'}</bdi>
                  </p>
                </Link>
              </div>

              <div className="mt-6 pt-4 border-t border-[var(--qr-divider)]">
                <div className="flex items-center gap-2 mb-3">
                  <Link
                    href={buildProjectRoute(item.type, item.id, 'overview')}
                    data-testid={`link-overview-${item.id}`}
                    className="qr-button qr-button--primary text-xs flex-1 justify-center"
                  >
                    {t('overview')}
                  </Link>
                  <Link
                    href={buildProjectRoute(item.type, item.id, 'invitation')}
                    data-testid={`link-edit-invitation-${item.id}`}
                    className="qr-button qr-button--secondary text-xs flex-1 justify-center"
                  >
                    {t('editInvitation')}
                  </Link>
                </div>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--qr-divider)]/50">
                  <input
                    value={names[item.id] ?? item.name}
                    onChange={(event) => setNames({ ...names, [item.id]: event.target.value })}
                    className="qr-field basis-full sm:flex-1 text-xs"
                    aria-label={t('operationName')}
                  />
                  <button onClick={() => void run(item.id, onRename(item.id, names[item.id] ?? item.name))} className="qr-button qr-button--secondary text-xs">
                    {t('rename')}
                  </button>
                  {(item.lifecycleStatus === 'planning' || item.lifecycleStatus === 'active') && (
                    <button onClick={() => void run(item.id, onArchive(item.id))} className="qr-button qr-button--secondary text-xs">
                      {t('archive')}
                    </button>
                  )}
                  <button onClick={() => { if (window.confirm(t('confirmDelete'))) void run(item.id, onDelete(item.id)); }} className="qr-button qr-button--danger text-xs">
                    {t('delete')}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );

  return (
    <PageShell className="qr-has-bottom-nav">
      <MobileHeader
        title={<Link href="/dashboard" dir="ltr" className="qr-card-title">Quick<span className="qr-gold-text">RSVP</span></Link>}
        actions={
          <>
            <AppLanguageControl compact />
            <Link href="/account" className="qr-button qr-button--secondary qr-icon-button" aria-label={t('account')}>
              <UserRound size={18} aria-hidden="true" />
            </Link>
            {account.admin && (
              <Link href="/admin" className="qr-button qr-button--secondary qr-icon-button" aria-label={t('admin')}>
                <Shield size={18} aria-hidden="true" />
              </Link>
            )}
            <Button variant="secondary" className="qr-icon-button" onClick={onSignOut} aria-label={t('signOut')}>
              <LogOut size={18} aria-hidden="true" />
            </Button>
          </>
        }
      />
      <main className="qr-container">
        {/* Compact Event-First Header */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--qr-primary)]">{t('myEvents')}</h1>
          <Link
            href={filter === 'wedding' ? '/planner/wedding/new' : filter === 'party' ? '/planner/party/new' : '/create'}
            data-testid="dashboard-new-event"
            className="qr-button qr-button--primary apple-press apple-tap-target inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
          >
            <Plus size={16} aria-hidden="true" />
            <span>{t('newEvent')}</span>
          </Link>
        </div>

        {/* Apple Horizontal Segmented Control */}
        <div
          role="tablist"
          aria-label={t('myEvents')}
          className="mt-4 grid grid-cols-3 gap-1 rounded-2xl bg-black/[0.05] p-1 border border-black/[0.04]"
          data-testid="dashboard-segmented-filter"
        >
          {(
            [
              { id: 'all', label: locale === 'ar' ? 'الكل' : 'All', count: projects.length },
              { id: 'wedding', label: t('weddings'), count: weddingsCount },
              { id: 'party', label: t('partyEvents'), count: partiesCount },
            ] as const
          ).map((seg) => {
            const active = filter === seg.id;
            return (
              <button
                key={seg.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`dashboard-filter-${seg.id}`}
                onClick={() => setFilter(seg.id)}
                className={`apple-press min-h-9 rounded-xl px-2 py-1.5 text-xs font-semibold transition-all duration-150 apple-tabular ${
                  active
                    ? 'bg-white text-[var(--qr-primary)] shadow-xs'
                    : 'text-[var(--qr-secondary)] hover:text-[var(--qr-primary)]'
                }`}
              >
                {seg.label} ({seg.count})
              </button>
            );
          })}
        </div>

        {error && <p className="qr-notice qr-notice--error mt-3" role="alert">{error}</p>}

        {degradedEvents && (
          <div className="mt-4 qr-notice qr-notice--warning flex items-center justify-between gap-3" role="status">
            <span>{t('eventsLoadFailed')}</span>
            {onRefresh && (
              <button onClick={() => void onRefresh()} className="font-semibold underline text-xs">
                {t('retry')}
              </button>
            )}
          </div>
        )}

        {/* Current Events Immediately Above the Fold */}
        <section className="mt-4" data-testid="section-dashboard-active-events">
          {eventCards(current, t('noActiveEvents'))}
        </section>

        {/* Historical Events (Only if any) */}
        {history.length > 0 && (
          <section className="mt-8">
            <h2 className="flex items-center gap-2 qr-section-title">
              <History size={18} aria-hidden="true" />
              {t('eventHistory')}
            </h2>
            {eventCards(history, t('noHistoricalEvents'))}
          </section>
        )}

        {/* Standalone Drafts (Only if any) */}
        {shownDrafts.length > 0 && (
          <section className="mt-8" data-testid="section-dashboard-drafts">
            <h2 className="qr-section-title">{t('draftInvitations')}</h2>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              {shownDrafts.map((draft) => {
                const Icon = draft.type === 'wedding' ? Heart : PartyPopper;
                return (
                  <article key={draft.id} className="qr-card flex flex-col justify-between" data-testid={`dashboard-draft-${draft.id}`}>
                    <div>
                      <div className="flex items-center justify-between">
                        <Icon className="qr-gold-text" size={20} aria-hidden="true" />
                        <StatusPill tone="neutral">{t('draft')}</StatusPill>
                      </div>
                      <p className="mt-3 qr-caption qr-gold-text">{t(draft.type)}</p>
                      <h3 className="mt-1 qr-card-title break-words">{draft.name}</h3>
                      <p className="mt-2 text-xs text-[var(--qr-secondary)]">{formatDate(draft.updatedAt)}</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-[var(--qr-divider)] flex items-center justify-between gap-2">
                      <Link
                        href={`/drafts/${draft.type}/${encodeURIComponent(draft.id)}`}
                        data-testid={`link-edit-draft-${draft.id}`}
                        className="qr-button qr-button--primary text-xs flex-1 justify-center"
                      >
                        {t('editDraft')}
                      </Link>
                      <button
                        onClick={() => {
                          if (window.confirm(t('confirmDelete'))) void run(draft.id, onDeleteDraft(draft.id));
                        }}
                        className="qr-button qr-button--danger text-xs"
                        disabled={busy === draft.id}
                      >
                        {t('delete')}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>
      <CustomerBottomNav active="home" />
    </PageShell>
  );
}
