import assert from 'node:assert/strict';
import test from 'node:test';

import {
  MAX_DRAFT_HISTORY_STEPS,
  applyDraftEdit,
  computeHasUnpublishedChanges,
  createDraftHistoryState,
  discardDraftEdits,
  markDraftPublished,
  redoDraftEdit,
  undoDraftEdit,
} from './useLocalDraftHistory.ts';
import { resolveEventLifecycleBadge } from './lifecycleStatus.ts';
import {
  customBoxToStudioBlock,
  normalizeLegacyBlock,
  sanitizeCustomBlockInput,
} from '../utils/customBlocks.ts';

test('useLocalDraftHistory: applyEdit, undo, redo, discardChanges, markPublished, hasUnpublishedChanges, and 30-step cap', () => {
  const initial = { title: 'Draft 0', count: 0 };
  let state = createDraftHistoryState(initial, initial);
  assert.equal(computeHasUnpublishedChanges(state), false);

  // Apply 35 edits to verify 30-step cap
  for (let i = 1; i <= 35; i += 1) {
    state = applyDraftEdit(state, { title: `Draft ${i}`, count: i });
  }
  assert.equal(state.present.count, 35);
  assert.equal(state.past.length, MAX_DRAFT_HISTORY_STEPS);
  assert.equal(MAX_DRAFT_HISTORY_STEPS, 30);
  assert.equal(computeHasUnpublishedChanges(state), true);

  // Undo & Redo
  state = undoDraftEdit(state);
  assert.equal(state.present.count, 34);
  assert.equal(state.future.length, 1);

  state = redoDraftEdit(state);
  assert.equal(state.present.count, 35);
  assert.equal(state.future.length, 0);

  // Mark published syncs snapshot
  state = markDraftPublished(state, state.present);
  assert.equal(computeHasUnpublishedChanges(state), false);

  // Edit after publish -> hasUnpublishedChanges = true, then discardChanges reverts to published
  state = applyDraftEdit(state, { title: 'Unpublished Edit', count: 99 });
  assert.equal(computeHasUnpublishedChanges(state), true);
  state = discardDraftEdits(state);
  assert.equal(state.present.count, 35);
  assert.equal(computeHasUnpublishedChanges(state), false);
});

test('customBlocks: sanitizeCustomBlockInput rejects javascript: URLs and normalizeLegacyBlock preserves legacy blocks', () => {
  const unsafe = sanitizeCustomBlockInput({
    title: 'VIP Info',
    body: 'Valet at Gate 2',
    icon: 'car',
    boxStyle: 'glass',
    align: 'center',
    actionLabel: 'Click',
    actionUrl: 'javascript:alert(1)',
  });
  assert.equal(unsafe.actionUrl, undefined);
  assert.equal(unsafe.actionLabel, undefined);

  const safe = sanitizeCustomBlockInput({
    title: 'Hotel Block',
    body: 'Special rate available',
    icon: 'sparkles',
    boxStyle: 'accent',
    align: 'start',
    actionLabel: 'Book Room',
    actionUrl: 'https://hotel.example.com/book',
  });
  assert.equal(safe.actionUrl, 'https://hotel.example.com/book');
  assert.equal(safe.actionLabel, 'Book Room');

  const studioBlock = customBoxToStudioBlock(safe, false);
  assert.equal(studioBlock.key, 'text');
  assert.equal(studioBlock.content.boxStyle, 'accent');
  assert.equal(studioBlock.content.actionUrl, 'https://hotel.example.com/book');

  const legacy = {
    id: 'legacy-1',
    key: 'catering',
    enabled: true,
    content: { heading: 'Dinner', mode: 'note', note: 'Arabic coffee' },
  };
  const normalized = normalizeLegacyBlock(legacy);
  assert.deepEqual(normalized, legacy);
});

test('resolveEventLifecycleBadge maps draft, live synced, live with unpublished edits, and ended', () => {
  assert.equal(
    resolveEventLifecycleBadge({ lifecycleStatus: 'planning', invitationPublishedAt: null, hasUnpublishedChanges: false }),
    'draft',
  );
  assert.equal(
    resolveEventLifecycleBadge({ lifecycleStatus: 'active', invitationPublishedAt: '2026-10-01T00:00:00Z', hasUnpublishedChanges: false }),
    'live',
  );
  assert.equal(
    resolveEventLifecycleBadge({ lifecycleStatus: 'active', invitationPublishedAt: '2026-10-01T00:00:00Z', hasUnpublishedChanges: true }),
    'unpublished_edits',
  );
  assert.equal(
    resolveEventLifecycleBadge({ lifecycleStatus: 'ended', invitationPublishedAt: '2026-10-01T00:00:00Z', hasUnpublishedChanges: true }),
    'ended',
  );
});
