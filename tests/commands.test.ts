import { describe, expect, it } from 'vitest';

import {
  ACCESS_COMMAND_NAMES,
  ADMIN_COMMAND_NAMES,
  allCommandBuilders,
  buildAccessCommand,
  buildAdminCommand,
  buildResetReply,
  buildSilentReply,
  buildStatusMessage,
  canManageChannel,
  resolveAccessMode,
  type StatusSnapshot
} from '../src/commands.js';

describe('access slash commands', () => {
  it('uses on when the mode option is omitted', () => {
    expect(resolveAccessMode(undefined)).toBe('on');
    expect(resolveAccessMode(null)).toBe('on');
    expect(resolveAccessMode('on')).toBe('on');
    expect(resolveAccessMode('off')).toBe('off');
    expect(resolveAccessMode('invalid')).toBeNull();
  });

  it('builds /deeplook with an optional mode option', () => {
    const json = buildAccessCommand('deeplook').toJSON();
    expect(json.name).toBe('deeplook');
    expect(json.options).toHaveLength(1);
    expect(json.options?.[0]).toMatchObject({
      name: 'mode',
      required: false,
      type: 3
    });
    expect(ACCESS_COMMAND_NAMES).toEqual(['deeplook', '大肥魚']);
  });
});

describe('administrator slash commands', () => {
  it('builds one administrator-only command per management action', () => {
    expect(ADMIN_COMMAND_NAMES).toEqual(['reset', 'status', 'silent', 'active']);
    for (const name of ADMIN_COMMAND_NAMES) {
      const json = buildAdminCommand(name).toJSON();
      expect(json.name).toBe(name);
      expect(json.description.length).toBeGreaterThan(0);
      // PermissionFlagsBits.Administrator
      expect(json.default_member_permissions).toBe('8');
    }
  });

  it('registers access and management commands together', () => {
    expect(allCommandBuilders().map((builder) => builder.name)).toEqual([
      'deeplook',
      '大肥魚',
      'reset',
      'status',
      'silent',
      'active'
    ]);
  });

  it('lets administrators and the configured owner manage a channel', () => {
    expect(
      canManageChannel({ userId: '1', isAdministrator: true })
    ).toBe(true);
    expect(
      canManageChannel({ userId: '9', isAdministrator: false, ownerUserId: '9' })
    ).toBe(true);
    expect(
      canManageChannel({ userId: '9', isAdministrator: false, ownerUserId: ' 9 ' })
    ).toBe(true);
    expect(
      canManageChannel({ userId: '10', isAdministrator: false, ownerUserId: '9' })
    ).toBe(false);
    expect(canManageChannel({ userId: '10', isAdministrator: false })).toBe(false);
    expect(
      canManageChannel({ userId: '10', isAdministrator: false, ownerUserId: '' })
    ).toBe(false);
  });

  it('explains the outcome of /reset for both states', () => {
    expect(buildResetReply(true)).toContain('已重置');
    expect(buildResetReply(true)).toContain('資料仍保留');
    expect(buildResetReply(false)).toContain('沒有 session');
  });

  it('explains the outcome of /silent and /active', () => {
    expect(buildSilentReply(true)).toContain('靜默');
    expect(buildSilentReply(false)).toContain('恢復正常');
  });
});

describe('buildStatusMessage', () => {
  const base: StatusSnapshot = {
    accessEnabled: true,
    silent: false,
    preset: 'discord-whale',
    speechCooldownMs: 30_000
  };

  it('omits session and error lines when nothing is recorded yet', () => {
    const message = buildStatusMessage(base);
    expect(message).toContain('讀取開關：開啟');
    expect(message).toContain('回覆模式：正常');
    expect(message).toContain('Session：尚未建立');
    expect(message).toContain('Preset：discord-whale');
    expect(message).toContain('模型：未指定');
    expect(message).toContain('發言冷卻：30 秒');
    expect(message).not.toContain('Session ID');
    expect(message).not.toContain('最近一次錯誤');
  });

  it('summarizes the session, model selection, and last error', () => {
    const message = buildStatusMessage({
      ...base,
      accessEnabled: false,
      silent: true,
      sessionId: 'session-abc',
      sessionTitle: '[Guild]general',
      sessionUpdatedAt: Date.parse('2026-01-02T03:04:05.000Z'),
      connected: true,
      pending: true,
      provider: 'dsh-opencode-go',
      model: 'deepseek-v4.1-flash',
      reasoningEffort: 'low',
      speechCooldownMs: 0,
      lastError: { at: '2026-01-02T03:05:00.000Z', message: 'DSH reply timed out' }
    });

    expect(message).toContain('讀取開關：關閉');
    expect(message).toContain('回覆模式：靜默');
    expect(message).toContain('Session：[Guild]general（回合進行中）');
    expect(message).toContain('Session ID：`session-abc`');
    expect(message).toContain('最後更新：2026-01-02T03:04:05.000Z');
    expect(message).toContain('模型：dsh-opencode-go/deepseek-v4.1-flash（reasoning effort：low）');
    expect(message).toContain('發言冷卻：關閉');
    expect(message).toContain('最近一次錯誤：DSH reply timed out（2026-01-02T03:05:00.000Z）');
  });

  it('says a recorded session is not connected when no live subscription exists', () => {
    const message = buildStatusMessage({
      ...base,
      sessionId: 'session-idle',
      sessionTitle: '[Guild]general',
      connected: false
    });
    expect(message).toContain('（已記錄、尚未連線）');
  });

  it('truncates a very long error message', () => {
    const message = buildStatusMessage({
      ...base,
      lastError: { at: '2026-01-02T03:05:00.000Z', message: 'x'.repeat(400) }
    });
    const errorLine = message.split('\n').find((line) => line.startsWith('最近一次錯誤')) ?? '';
    expect(errorLine).toContain('…（');
    expect(errorLine.length).toBeLessThan(340);
  });
});
