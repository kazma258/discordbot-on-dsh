import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ChannelAccessStore } from '../src/access.js';
import { DiscordBridge } from '../src/bot.js';
import type { DiscordPluginConfig } from '../src/config.js';
import { createLogger } from '../src/logger.js';
import { ChannelModeStore } from '../src/mode.js';
import type {
  GuildAdminBackend,
  ChannelRuntimeSnapshot,
  IncomingDiscordMessage
} from '../src/types.js';

const GUILD = '111111111111111111';
const CHANNEL = '222222222222222222';
const ADMIN = '333333333333333333';
const MEMBER = '444444444444444444';
const OWNER = '555555555555555555';

const logger = createLogger({ level: 'error', sink: () => undefined });

class FakeBackend implements GuildAdminBackend {
  readonly resets: string[] = [];
  snapshot: ChannelRuntimeSnapshot = { pending: false };

  async onMessage(_message: IncomingDiscordMessage): Promise<string | null> {
    return null;
  }

  resetGuild(guildId: string): boolean {
    this.resets.push(guildId);
    return true;
  }

  guildSnapshot(_guildId: string): ChannelRuntimeSnapshot {
    return this.snapshot;
  }
}

interface FakeInteraction {
  readonly replies: Array<{ content: string; ephemeral?: boolean }>;
  readonly value: Record<string, unknown>;
}

function makeInteraction(options: {
  commandName: string;
  userId: string;
  admin: boolean;
  channelId?: string;
  mode?: string;
}): FakeInteraction {
  const channelId = options.channelId ?? CHANNEL;
  const replies: Array<{ content: string; ephemeral?: boolean }> = [];
  const value: Record<string, unknown> = {
    isChatInputCommand: () => true,
    commandName: options.commandName,
    inGuild: () => true,
    guildId: GUILD,
    guild: { name: 'Test Guild' },
    channelId,
    channel: { name: 'general' },
    user: { id: options.userId },
    memberPermissions: { has: () => options.admin },
    options: { getString: () => options.mode ?? null },
    reply: async (payload: { content: string; ephemeral?: boolean }) => {
      replies.push(payload);
      return payload;
    }
  };
  return { replies, value };
}

interface BridgeHarness {
  readonly backend: FakeBackend;
  readonly modes: ChannelModeStore;
  dispatch(interaction: FakeInteraction): Promise<void>;
}

function withBridge(
  config: Partial<DiscordPluginConfig>,
  run: (harness: BridgeHarness) => Promise<void>
): Promise<void> {
  return (async () => {
    const directory = mkdtempSync(join(tmpdir(), 'discord-bot-commands-'));
    const backend = new FakeBackend();
    const access = new ChannelAccessStore(join(directory, 'access.json'), logger);
    access.load();
    const modes = new ChannelModeStore(join(directory, 'silent.json'), logger);
    modes.load();
    const fullConfig: DiscordPluginConfig = {
      discordToken: 'test-token',
      presetId: 'discord-whale',
      replyTimeoutMs: 5_000,
      speechCooldownMs: 30_000,
      emojiIndexPath: join(directory, 'emoji-index.txt'),
      wakeStatePath: join(directory, 'wake-state.json'),
      wake: { quietMs: 15_000, maxDelayMs: 90_000 },
      backfillLimit: 0,
      ...config
    };
    const bridge = new DiscordBridge(fullConfig, backend, access, modes, logger);
    const handle = (
      bridge as unknown as {
        handleInteraction(interaction: unknown): Promise<void>;
      }
    ).handleInteraction.bind(bridge);
    const dispatch = (interaction: FakeInteraction): Promise<void> => handle(interaction.value);
    try {
      await run({ backend, modes, dispatch });
    } finally {
      await bridge.stop();
      rmSync(directory, { recursive: true, force: true });
    }
  })();
}

describe('DiscordBridge management commands', () => {
  it('refuses /reset for a member who is neither administrator nor owner', async () => {
    await withBridge({}, async ({ backend, dispatch }) => {
      const interaction = makeInteraction({
        commandName: 'reset',
        userId: MEMBER,
        admin: false
      });

      await dispatch(interaction);

      expect(backend.resets).toEqual([]);
      expect(interaction.replies).toEqual([
        { content: '只有管理員或設定的擁有者可以使用管理命令。', ephemeral: true }
      ]);
    });
  });

  it('resets the current channel for an administrator', async () => {
    await withBridge({}, async ({ backend, dispatch }) => {
      const interaction = makeInteraction({
        commandName: 'reset',
        userId: ADMIN,
        admin: true
      });

      await dispatch(interaction);

      expect(backend.resets).toEqual([GUILD]);
      expect(interaction.replies).toHaveLength(1);
      expect(interaction.replies[0]?.content).toContain('已重置');
      expect(interaction.replies[0]?.ephemeral).toBe(true);
    });
  });

  it('accepts the configured owner without the Administrator permission', async () => {
    await withBridge({ ownerUserId: OWNER }, async ({ backend, dispatch }) => {
      const interaction = makeInteraction({
        commandName: 'reset',
        userId: OWNER,
        admin: false
      });

      await dispatch(interaction);

      expect(backend.resets).toEqual([GUILD]);
      expect(interaction.replies[0]?.content).toContain('已重置');

      const stranger = makeInteraction({
        commandName: 'reset',
        userId: MEMBER,
        admin: false
      });
      await dispatch(stranger);
      expect(stranger.replies[0]?.content).toContain('只有管理員或設定的擁有者');
    });
  });

  it('reports status without mutating anything', async () => {
    await withBridge(
      {
        modelSelection: {
          provider: 'dsh-opencode-go',
          model: 'deepseek-v4.1-flash',
          reasoningEffort: 'low'
        }
      },
      async ({ backend, dispatch }) => {
        backend.snapshot = {
          pending: false,
          session: {
            sessionId: 'session-xyz',
            preset: 'discord-whale',
            cwd: '/tmp/workspace',
            updatedAt: Date.parse('2026-01-02T03:04:05.000Z'),
            connected: true
          }
        };
        const interaction = makeInteraction({
          commandName: 'status',
          userId: ADMIN,
          admin: true
        });

        await dispatch(interaction);

        const content = interaction.replies[0]?.content ?? '';
        expect(interaction.replies[0]?.ephemeral).toBe(true);
        expect(content).toContain('Session：[Test Guild]（已連線）');
        expect(content).toContain('Session ID：`session-xyz`');
        expect(content).toContain('Preset：discord-whale');
        expect(content).toContain('dsh-opencode-go/deepseek-v4.1-flash（reasoning effort：low）');
        expect(content).toContain('發言冷卻：30 秒');
        expect(backend.resets).toEqual([]);
      }
    );
  });

  it('toggles the silent mode from /silent and /active', async () => {
    await withBridge({}, async ({ modes, dispatch }) => {
      const silent = makeInteraction({
        commandName: 'silent',
        userId: ADMIN,
        admin: true
      });
      await dispatch(silent);
      expect(modes.isSilent(CHANNEL)).toBe(true);
      expect(silent.replies[0]?.content).toContain('靜默');
      expect(silent.replies[0]?.ephemeral).toBe(true);

      const active = makeInteraction({
        commandName: 'active',
        userId: ADMIN,
        admin: true
      });
      await dispatch(active);
      expect(modes.isSilent(CHANNEL)).toBe(false);
      expect(active.replies[0]?.content).toContain('恢復正常');
    });
  });

  it('keeps /deeplook working for administrators only', async () => {
    await withBridge({}, async ({ dispatch }) => {
      const member = makeInteraction({
        commandName: 'deeplook',
        userId: MEMBER,
        admin: false,
        mode: 'on'
      });
      await dispatch(member);
      expect(member.replies[0]?.content).toBe('只有管理員可以切換讀取權限。');

      const admin = makeInteraction({
        commandName: 'deeplook',
        userId: ADMIN,
        admin: true,
        mode: 'on'
      });
      await dispatch(admin);
      expect(admin.replies[0]?.content).toBe('已開啟此頻道的讀取。');
    });
  });
});
