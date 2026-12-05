import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { beforeEach, describe, it } from 'node:test';
import type { Response } from 'express';
import { PresenceTracker } from '../server/services/presenceService.js';

function createMockSseResponse() {
  const emitter = new EventEmitter();
  const chunks: string[] = [];
  const res = Object.assign(emitter, {
    status: () => res,
    setHeader: () => undefined,
    flushHeaders: () => undefined,
    write: (chunk: string) => {
      chunks.push(chunk);
      return true;
    },
  });
  return { res: res as unknown as Response, emitter, chunks };
}

describe('PresenceTracker', () => {
  let tracker: PresenceTracker;

  beforeEach(() => {
    tracker = new PresenceTracker();
  });

  it('tracks totalUsers, totalWatching, and per-channel counts across multiple tabs', () => {
    const c1 = createMockSseResponse();
    const c2 = createMockSseResponse();
    const c3 = createMockSseResponse();

    tracker.registerClient('tab-1', null, c1.res);
    tracker.registerClient('tab-2', 'ch-a', c2.res);
    tracker.registerClient('tab-3', 'ch-a', c3.res);

    let snap = tracker.getSnapshot();
    assert.equal(snap.totalUsers, 3);
    assert.equal(snap.totalWatching, 2);
    assert.equal(snap.byChannel['ch-a'], 2);

    // tab-1 starts watching ch-a
    snap = tracker.updateSessionWatch('tab-1', 'ch-a');
    assert.equal(snap.totalUsers, 3);
    assert.equal(snap.totalWatching, 3);
    assert.equal(snap.byChannel['ch-a'], 3);

    // Confirm real-time SSE frames pushed to connected clients
    assert.ok(c1.chunks.some((c) => c.includes('"totalUsers":3') && c.includes('"ch-a":3')));

    // tab-2 closes browser -> immediately decrements
    c2.emitter.emit('close');
    snap = tracker.getSnapshot();
    assert.equal(snap.totalUsers, 2);
    assert.equal(snap.totalWatching, 2);
    assert.equal(snap.byChannel['ch-a'], 2);

    // explicit leave beacon removes session immediately
    tracker.removeSession('tab-3');
    snap = tracker.getSnapshot();
    assert.equal(snap.totalUsers, 1);
    assert.equal(snap.totalWatching, 1);
    assert.equal(snap.byChannel['ch-a'], 1);
  });
});
