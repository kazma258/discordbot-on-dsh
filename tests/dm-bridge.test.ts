import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ChannelType, Collection } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';

import { ChannelAccessStore } from '../src/access.js';
import { DiscordBridge } from '../src/bot.js';
import type { DiscordPluginConfig } from '../src/config.js';
import { createLogger } from '../src/logger.js';
import { ChannelModeStore } from '../src/mode.js';
import { formatDirectSessionTitle } from '../src/title.js';
import type { GuildAdminBackend, IncomingDiscordMessage } from '../src/types.js';

const USER = '123456789012345678';
const GUILD = '111111111111111111';
const logger = createLogger({ level: 'error', sink: () => undefined });

function makeChannel(type: ChannelType = ChannelType.DM) {
  return {
    id: '900000000000000001',
    type,
    send: vi.fn(async () => ({ id: 'out' })),
    sendTyping: vi.fn(async () => undefined)
  };
}

function makeDirectMessage() {
  const channel = makeChannel();
  const message = {
    id: '800000000000000001',
    channelId: channel.id,
    content: 'hi',
    system: false,
    author: { id: USER, username: 'kazma', globalName: 'kazma', bot: false },
    inGuild: () => false,
    channel: { ...channel, fetch: vi.fn(async () => channel) },
    attachments: new Collection(),
    stickers: new Collection(),
    mentions: { users: new Collection(), repliedUser: null },
    createdAt: new Date('2026-12-03T00:00:00Z'),
    react: vi.fn(async () => undefined)
  };
  return { message, channel };
}

async function withBridge(
  options: { allow?: boolean; inGuild?: boolean; guildId?: string },
  run: (ctx: {
    bridge: DiscordBridge;
    onMessage: ReturnType<typeof vi.fn>;
    channel: ReturnType<typeof makeChannel>;
    message: ReturnType<typeof makeDirectMessage>['message'];
    handle: (message: unknown) => Promise<void>;
  }) => Promise<void>
): Promise<void> {
  const directory = mkdtempSync(join(tmpdir(), 'dsh-dm-'));
  const access = new ChannelAccessStore(join(directory, 'access.json'), logger);
  const modes = new ChannelModeStore(join(directory, 'silent.json'), logger);
  const config: DiscordPluginConfig = {
    discordToken: 'test-token',
    presetId: 'discord-whale',
    replyTimeoutMs: 5_000,
    speechCooldownMs: 30_000,
    emojiIndexPath: join(directory, 'emoji-index.txt'),
    wakeStatePath: join(directory, 'wake-state.json'),
    wake: { quietMs: 15_000, maxDelayMs: 90_000 },
    backfillLimit: 0
  };
  const onMessage = vi.fn(async () => 'pong');
  const backend = { onMessage } as unknown as GuildAdminBackend;
  const bridge = new DiscordBridge(
    config,
    backend,
    access,
    modes,
    logger,
    undefined,
    () => new Set(options.allow === false ? [] : [USER])
  );
  const { message, channel } = makeDirectMessage();
  if (options.inGuild === true) {
    message.inGuild = () => true;
    (message as unknown as { guildId: string }).guildId = options.guildId ?? GUILD;
    access.setEnabled(channel.id, true);
  }
  const handle = (
    bridge as unknown as { handleDirectMessage(input: unknown): Promise<void> }
  ).handleDirectMessage.bind(bridge);
  try {
    await run({ bridge, onMessage, channel, message, handle });
  } finally {
    await bridge.stop();
    rmSync(directory, { recursive: true, force: true });
  }
}

describe('DiscordBridge direct messages', () => {
  it('answers an allowlisted DM immediately and marks it required', async () => {
    await withBridge({}, async ({ onMessage, channel, message, handle }) => {
      await handle(message);

      expect(onMessage).toHaveBeenCalledTimes(1);
      const incoming = onMessage.mock.calls[0]?.[0] as IncomingDiscordMessage;
      expect(incoming.guildId).toBe(USER);
      expect(incoming.direct).toBe(true);
      expect(incoming.replyRequired).toBe(true);
      expect(incoming.channelName).toBe('kazma');
      expect(channel.send).toHaveBeenCalledTimes(1);
    });
  });

  it('ignores a DM from outside the allowlist', async () => {
    await withBridge({ allow: false }, async ({ onMessage, channel, message, handle }) => {
      await handle(message);

      expect(onMessage).not.toHaveBeenCalled();
      expect(channel.send).not.toHaveBeenCalled();
    });
  });

  it('drops a DM when the channel cannot be fetched', async () => {
    await withBridge({}, async ({ onMessage, message, handle }) => {
      message.channel.fetch = vi.fn(async () => {
        throw new Error('unknown channel');
      });

      await handle(message);
      expect(onMessage).not.toHaveBeenCalled();
    });
  });

  it('drops a group DM', async () => {
    await withBridge({}, async ({ onMessage, message, handle }) => {
      message.channel.fetch = vi.fn(async () => makeChannel(ChannelType.GroupDM));

      await handle(message);
      expect(onMessage).not.toHaveBeenCalled();
    });
  });

  it('does not send a fallback when the prompt throws', async () => {
    await withBridge({}, async ({ onMessage, channel, message, handle }) => {
      onMessage.mockRejectedValueOnce(new Error('model down'));

      await handle(message);
      expect(channel.send).not.toHaveBeenCalled();
    });
  });

  it('keeps the guild id and omits direct for a guild completion', async () => {
    await withBridge({ inGuild: true }, async ({ bridge, onMessage, message }) => {
      const job = {
        id: 'job-3',
        message,
        originalText: 'a cat',
        authorName: 'kazma',
        guildName: 'Guild',
        channelName: 'general',
        createdAt: new Date('2026-12-03T00:00:00Z')
      };

      await (
        bridge as unknown as {
          deliverImageResult(job: unknown, result: unknown): Promise<void>;
        }
      ).deliverImageResult(job, { ok: true, text: 'a cat on a sofa' });

      const incoming = onMessage.mock.calls[0]?.[0] as IncomingDiscordMessage;
      expect(incoming.guildId).toBe(GUILD);
      expect(incoming.direct).toBeUndefined();
      expect(incoming.guildName).toBe('Guild');
    });
  });
});

describe('background results in DMs', () => {
  it('tags image completions with the user id and direct=true', async () => {
    await withBridge({}, async ({ bridge, onMessage, message }) => {
      const job = {
        id: 'job-1',
        message,
        originalText: 'a cat',
        authorName: 'kazma',
        guildName: 'DM',
        channelName: 'kazma',
        createdAt: new Date('2026-12-03T00:00:00Z')
      };

      await (
        bridge as unknown as {
          deliverImageResult(job: unknown, result: unknown): Promise<void>;
        }
      ).deliverImageResult(job, { ok: true, text: 'a cat on a sofa' });

      const incoming = onMessage.mock.calls[0]?.[0] as IncomingDiscordMessage;
      expect(incoming.guildId).toBe(USER);
      expect(incoming.direct).toBe(true);
      expect(incoming.guildName).toBe('DM');
    });
  });

  it('tags video completions with the user id and direct=true', async () => {
    await withBridge({}, async ({ bridge, onMessage, message }) => {
      const job = {
        id: 'job-2',
        message,
        originalContent: 'a clip',
        authorName: 'kazma',
        guildName: 'DM',
        channelName: 'kazma',
        createdAt: new Date('2026-12-03T00:00:00Z')
      };

      await (
        bridge as unknown as {
          deliverVideoResult(job: unknown, result: unknown): Promise<void>;
        }
      ).deliverVideoResult(job, { ok: true, evidenceText: 'clip text', frames: [] });

      const incoming = onMessage.mock.calls[0]?.[0] as IncomingDiscordMessage;
      expect(incoming.guildId).toBe(USER);
      expect(incoming.direct).toBe(true);
    });
  });
});

describe('direct session titles', () => {
  it('formats a DM title with the user name', () => {
    expect(formatDirectSessionTitle('kazma')).toBe('[DM]kazma');
    expect(formatDirectSessionTitle('')).toBe('[DM]Direct');
  });
});
