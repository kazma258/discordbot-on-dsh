import { describe, expect, it, vi } from 'vitest';

import { WakeScheduler, decideWake } from '../src/wake-scheduler.js';

const WINDOW = { quietMs: 15_000, maxDelayMs: 90_000 };

function decision(overrides: Partial<Parameters<typeof decideWake>[0]> = {}) {
  return decideWake({
    replyRequired: false,
    firstAt: 0,
    lastAt: 10_000,
    now: 10_000,
    quietMs: WINDOW.quietMs,
    maxDelayMs: WINDOW.maxDelayMs,
    gateClosed: false,
    ...overrides
  });
}

describe('decideWake', () => {
  it('wakes immediately for mentions', () => {
    expect(decision({ replyRequired: true })).toEqual({ wake: true, reason: 'mention' });
  });

  it('stays asleep while messages keep arriving inside the quiet window', () => {
    expect(decision({ now: 20_000, lastAt: 10_000 })).toEqual({ wake: false });
  });

  it('wakes after the quiet window', () => {
    expect(decision({ now: 25_000, lastAt: 10_000 })).toEqual({ wake: true, reason: 'quiet' });
  });

  it('wakes when the maximum delay is exceeded', () => {
    expect(decision({ now: 95_000, firstAt: 0, lastAt: 90_000 })).toEqual({
      wake: true,
      reason: 'max-delay'
    });
  });

  it('never wakes while the backfill gate is closed', () => {
    expect(decision({ replyRequired: true, gateClosed: true })).toEqual({ wake: false });
  });
});

describe('WakeScheduler', () => {
  it('fires after the quiet window and resets when a new event arrives', () => {
    vi.useFakeTimers();
    try {
      const scheduler = new WakeScheduler({ window: WINDOW });
      const onWake = vi.fn();

      scheduler.note('guild', { replyRequired: false }, onWake);
      vi.advanceTimersByTime(5_000);
      scheduler.note('guild', { replyRequired: false }, onWake);

      vi.advanceTimersByTime(14_000);
      expect(onWake).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1_000);
      expect(onWake).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('fires immediately for a mention', () => {
    const scheduler = new WakeScheduler({ window: WINDOW });
    const onWake = vi.fn();

    scheduler.note('guild', { replyRequired: true }, onWake);

    expect(onWake).toHaveBeenCalledTimes(1);
    expect(scheduler.isScheduled('guild')).toBe(false);
  });

  it('honours the maximum delay even when messages keep coming', () => {
    vi.useFakeTimers();
    try {
      const scheduler = new WakeScheduler({ window: WINDOW });
      const onWake = vi.fn();

      scheduler.note('guild', { replyRequired: false }, onWake);
      for (let index = 0; index < 8; index += 1) {
        vi.advanceTimersByTime(10_000);
        scheduler.note('guild', { replyRequired: false }, onWake);
      }
      // t=80s：安靜窗還有 15s，但最大延遲只剩 10s，所以 10s 後必須醒。
      vi.advanceTimersByTime(10_000);

      expect(onWake).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not schedule while the gate is closed', () => {
    const scheduler = new WakeScheduler({ window: WINDOW });
    const onWake = vi.fn();

    scheduler.note('guild', { replyRequired: false, gateClosed: true }, onWake);

    expect(scheduler.isScheduled('guild')).toBe(false);
    expect(onWake).not.toHaveBeenCalled();
  });

  it('cancels a pending wake', () => {
    vi.useFakeTimers();
    try {
      const scheduler = new WakeScheduler({ window: WINDOW });
      const onWake = vi.fn();

      scheduler.note('guild', { replyRequired: false }, onWake);
      scheduler.cancel('guild');
      vi.advanceTimersByTime(60_000);

      expect(onWake).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
