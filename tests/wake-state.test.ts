import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createLogger } from '../src/logger.js';
import { WakeStateStore, type WakeEvent } from '../src/wake-state.js';

const temporaryDirs: string[] = [];
const logger = createLogger({ level: 'error', sink: () => undefined });

function temporaryStatePath(): string {
  const directory = mkdtempSync(join(tmpdir(), 'dsh-wake-state-'));
  temporaryDirs.push(directory);
  return join(directory, 'wake-state.json');
}

function event(overrides: Partial<WakeEvent> = {}): WakeEvent {
  return {
    guildId: '111111111111111111',
    channelId: '222222222222222222',
    channelName: 'general',
    messageId: '1000000000000000300',
    authorId: '333333333333333333',
    authorName: 'tester',
    createdAt: '2026-11-13T06:40:12.000Z',
    text: '[tester|333|2026-11-13T06:40:12.000Z|300|-] hello',
    replyRequired: false,
    ...overrides
  };
}

afterEach(() => {
  for (const directory of temporaryDirs.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('WakeStateStore', () => {
  it('persists pending events and rejects duplicates', () => {
    const path = temporaryStatePath();
    const store = new WakeStateStore(path, logger);
    store.load();

    expect(store.add(event())).toBe(true);
    expect(store.add(event())).toBe(false);
    expect(store.pending('111111111111111111', '222222222222222222')).toHaveLength(1);

    const reloaded = new WakeStateStore(path, logger);
    reloaded.load();
    expect(reloaded.pending('111111111111111111', '222222222222222222')).toHaveLength(1);
  });

  it('rejects events older than the watermark', () => {
    const path = temporaryStatePath();
    const store = new WakeStateStore(path, logger);
    store.load();

    store.add(event({ messageId: '1000000000000000300' }));
    store.commit('111111111111111111', '222222222222222222', ['1000000000000000300']);

    expect(store.add(event({ messageId: '1000000000000000200' }))).toBe(false);
    expect(store.add(event({ messageId: '1000000000000000400' }))).toBe(true);
    expect(store.watermark('111111111111111111', '222222222222222222')).toBe('1000000000000000300');
  });

  it('removes committed events and advances the watermark to the maximum id', () => {
    const path = temporaryStatePath();
    const store = new WakeStateStore(path, logger);
    store.load();

    store.add(event({ messageId: '1000000000000000300' }));
    store.add(event({ messageId: '1000000000000000500' }));
    store.commit('111111111111111111', '222222222222222222', ['1000000000000000300', '1000000000000000500']);

    expect(store.pending('111111111111111111', '222222222222222222')).toEqual([]);
    expect(store.watermark('111111111111111111', '222222222222222222')).toBe('1000000000000000500');
    expect(readFileSync(path, 'utf8')).toContain('"watermark": "1000000000000000500"');
  });

  it('hides in-flight events and restores them on release', () => {
    const path = temporaryStatePath();
    const store = new WakeStateStore(path, logger);
    store.load();

    store.add(event({ messageId: '1000000000000000300' }));
    store.markInFlight('111111111111111111', '222222222222222222', ['1000000000000000300']);
    expect(store.pending('111111111111111111', '222222222222222222')).toEqual([]);
    expect(store.pendingCount('111111111111111111')).toBe(1);

    store.release('111111111111111111', '222222222222222222', ['1000000000000000300']);
    expect(store.pending('111111111111111111', '222222222222222222')).toHaveLength(1);
  });

  it('keeps the watermark when a guild is cleared', () => {
    const path = temporaryStatePath();
    const store = new WakeStateStore(path, logger);
    store.load();

    store.add(event({ messageId: '1000000000000000300' }));
    store.commit('111111111111111111', '222222222222222222', ['1000000000000000300']);
    store.add(event({ messageId: '1000000000000000400' }));
    store.clearGuild('111111111111111111');

    expect(store.pending('111111111111111111', '222222222222222222')).toEqual([]);
    expect(store.watermark('111111111111111111', '222222222222222222')).toBe('1000000000000000300');
  });

  it('starts empty when the file is corrupt', () => {
    const path = temporaryStatePath();
    writeFileSync(path, '{not json', 'utf8');
    const store = new WakeStateStore(path, logger);
    store.load();

    expect(store.pendingCount('111111111111111111')).toBe(0);
    expect(store.add(event())).toBe(true);
  });

  it('sorts pending events by snowflake order', () => {
    const path = temporaryStatePath();
    const store = new WakeStateStore(path, logger);
    store.load();

    store.add(event({ messageId: '1000000000000000500' }));
    store.add(event({ messageId: '1000000000000000300' }));
    expect(
      store.pending('111111111111111111', '222222222222222222').map((item) => item.messageId)
    ).toEqual(['1000000000000000300', '1000000000000000500']);
  });
});
