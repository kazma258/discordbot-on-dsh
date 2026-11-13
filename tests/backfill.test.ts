import { describe, expect, it, vi } from 'vitest';

import { backfillGuild } from '../src/backfill.js';
import { createLogger } from '../src/logger.js';

const logger = createLogger({ level: 'error', sink: () => undefined });
const GUILD = '111111111111111111';

interface Raw {
  readonly id: string;
  readonly createdAt: Date;
}

function raw(id: string, createdAt: Date): Raw {
  return { id, createdAt };
}

function channel(id: string, name: string, pages: readonly Raw[][], fail = false) {
  let index = 0;
  return {
    id,
    name,
    messages: {
      fetch: async () => {
        if (fail) throw new Error('missing access');
        const page = pages[index] ?? [];
        index += 1;
        return new Map(page.map((message) => [message.id, message]));
      }
    }
  };
}

function eventFactory() {
  return vi.fn(async (message: Raw) => ({
    guildId: GUILD,
    channelId: '222222222222222222',
    channelName: 'general',
    messageId: message.id,
    authorId: '333333333333333333',
    authorName: 'tester',
    createdAt: message.createdAt.toISOString(),
    text: `[tester|333|id|-] ${message.id}`,
    replyRequired: false
  }));
}

const NOW = new Date('2026-11-13T12:00:00.000Z');
const now = () => NOW.getTime();

describe('backfillGuild', () => {
  it('does nothing without a watermark (first activation)', async () => {
    const result = await backfillGuild({
      guildId: GUILD,
      channels: [channel('222222222222222222', 'general', [[raw('300', NOW)]])],
      watermark: () => undefined,
      toEvent: eventFactory(),
      maxMessages: 300,
      logger,
      now
    });

    expect(result.events).toEqual([]);
    expect(result.pages).toBe(0);
  });

  it('fetches pages after the watermark and converts newer messages', async () => {
    const older = new Date(NOW.getTime() - 60 * 60 * 1000);
    const result = await backfillGuild({
      guildId: GUILD,
      channels: [channel('222222222222222222', 'general', [[raw('300', older)]])],
      watermark: () => '299',
      toEvent: eventFactory(),
      maxMessages: 300,
      logger,
      now
    });

    expect(result.events).toHaveLength(1);
    expect(result.pages).toBe(1);
  });

  it('skips messages older than the retention window', async () => {
    const tooOld = new Date(NOW.getTime() - 8 * 24 * 60 * 60 * 1000);
    const result = await backfillGuild({
      guildId: GUILD,
      channels: [channel('222222222222222222', 'general', [[raw('300', tooOld)]])],
      watermark: () => '299',
      toEvent: eventFactory(),
      maxMessages: 300,
      logger,
      now
    });

    expect(result.events).toEqual([]);
    expect(result.skippedOld).toBe(1);
  });

  it('reports a per-channel fetch failure without losing the other channels', async () => {
    const fresh = new Date(NOW.getTime() - 1_000);
    const result = await backfillGuild({
      guildId: GUILD,
      channels: [
        channel('222222222222222222', 'broken', [], true),
        channel('333333333333333333', 'general', [[raw('400', fresh)]])
      ],
      watermark: () => '299',
      toEvent: eventFactory(),
      maxMessages: 300,
      logger,
      now
    });

    expect(result.events).toHaveLength(1);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('#broken');
  });

  it('stops at the configured message cap', async () => {
    const fresh = new Date(NOW.getTime() - 1_000);
    const result = await backfillGuild({
      guildId: GUILD,
      channels: [
        channel('222222222222222222', 'general', [
          [raw('300', fresh), raw('301', fresh)],
          [raw('302', fresh)]
        ])
      ],
      watermark: () => '299',
      toEvent: eventFactory(),
      maxMessages: 2,
      logger,
      now
    });

    expect(result.events).toHaveLength(2);
  });

  it('is disabled when maxMessages is zero', async () => {
    const result = await backfillGuild({
      guildId: GUILD,
      channels: [channel('222222222222222222', 'general', [[raw('300', NOW)]])],
      watermark: () => '299',
      toEvent: eventFactory(),
      maxMessages: 0,
      logger,
      now
    });

    expect(result.events).toEqual([]);
    expect(result.pages).toBe(0);
  });
});
