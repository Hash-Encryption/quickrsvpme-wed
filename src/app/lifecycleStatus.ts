import type { EventLifecycle } from '@/backend/types';

export type EventLifecycleBadge = 'draft' | 'live' | 'unpublished_edits' | 'ended';

export function resolveEventLifecycleBadge(params: {
  lifecycleStatus?: EventLifecycle | string | null;
  invitationPublishedAt?: string | null;
  hasUnpublishedChanges?: boolean;
}): EventLifecycleBadge {
  const { lifecycleStatus, invitationPublishedAt, hasUnpublishedChanges = false } = params;

  if (lifecycleStatus === 'ended' || lifecycleStatus === 'archived' || lifecycleStatus === 'cancelled') {
    return 'ended';
  }

  const isLive = lifecycleStatus === 'active' || Boolean(invitationPublishedAt);
  if (isLive) {
    return hasUnpublishedChanges ? 'unpublished_edits' : 'live';
  }

  return 'draft';
}
