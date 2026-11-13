import { describe, expect, it } from 'vitest';

import { formatWakeSnapshot, type WakeSnapshotEvent } from '../src/prompt.js';

function event(overrides: Partial<WakeSnapshotEvent> = {}): WakeSnapshotEvent {
  return {
    channelName: 'general',
    createdAt: '2026-11-13T06:40:12.000Z',
    text: '[tester|333|2026-11-13T06:40:12.000Z|1000000000000000300|-] hello',
    replyRequired: false,
    ...overrides
  };
}

describe('formatWakeSnapshot', () => {
  it('returns an empty string for an empty batch', () => {
    expect(formatWakeSnapshot([])).toBe('');
  });

  it('sorts events across channels by time and prefixes the channel', () => {
    const text = formatWakeSnapshot([
      event({ channelName: 'off-topic', createdAt: '2026-11-13T06:40:30.000Z' }),
      event({ channelName: 'general', createdAt: '2026-11-13T06:40:12.000Z' })
    ]);

    const lines = text.split('\n');
    expect(lines[0]).toContain('[群事件]');
    expect(lines[0]).toContain('2 則（2 個頻道）');
    expect(lines[1]).toContain('[#general]');
    expect(lines[2]).toContain('[#off-topic]');
  });

  it('marks required replies on their own line', () => {
    const text = formatWakeSnapshot([event({ replyRequired: true })]);

    expect(text).toContain('[#general] [需回覆]');
  });

  it('keeps the newest lines and reports how many were dropped', () => {
    const events = Array.from({ length: 4 }, (_, index) =>
      event({
        createdAt: `2026-11-13T06:40:${String(10 + index).padStart(2, '0')}.000Z`,
        text: `[tester|333|2026-11-13T06:40:${String(10 + index).padStart(2, '0')}.000Z|1${String(index)}|-] message-${String(index)}`
      })
    );

    const text = formatWakeSnapshot(events, 220);
    expect(text).toContain('message-3');
    expect(text).not.toContain('message-0');
    expect(text).toContain('前面');
    expect(text).toContain('則已省略');
  });
});
