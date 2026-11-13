/**
 * 群事件水位與待處理佇列的持久化。
 *
 * 設計取捨（重要）：
 * - 水位代表「已交給模型處理」，不是「已收到」。收到事件只追加到 pending。
 * - `commit()` 才推進水位，因此程式在安靜窗內停掉也不會漏訊。
 * - 語義是 at-least-once：崩潰在 commit 落盤前會重送該批，可能重複回覆一次，
 *   但換取「絕不漏訊」。
 * - 一次修改就同步原子寫檔（tmp + rename，0600）；檔案不大，逐則寫入可接受。
 */

import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import type { Logger } from './logger.js';

/** 一則已正規化、等待喚醒的事件。 */
export interface WakeEvent {
  readonly guildId: string;
  readonly channelId: string;
  readonly channelName: string;
  readonly messageId: string;
  readonly authorId: string;
  readonly authorName: string;
  readonly createdAt: string;
  /** `formatDiscordMessage()` 產出的單行文字。 */
  readonly text: string;
  readonly replyRequired: boolean;
}

interface StoredPending {
  readonly messageId: string;
  readonly inFlight: boolean;
  readonly event: WakeEvent;
}

interface StoredChannel {
  watermark?: string;
  pending: StoredPending[];
}

interface StoredGuild {
  channels: Record<string, StoredChannel>;
}

interface StoredState {
  readonly version?: number;
  readonly guilds?: Record<string, StoredGuild>;
}

const ID_PATTERN = /^\d{17,20}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function compareIds(a: string, b: string): number {
  try {
    const left = BigInt(a);
    const right = BigInt(b);
    if (left === right) return 0;
    return left < right ? -1 : 1;
  } catch {
    return 0;
  }
}

function maxId(ids: readonly string[]): string | undefined {
  let result: string | undefined;
  for (const id of ids) {
    if (result === undefined || compareIds(id, result) > 0) result = id;
  }
  return result;
}

function parseEvent(value: unknown): WakeEvent | null {
  if (!isRecord(value)) return null;
  const guildId = text(value.guildId);
  const channelId = text(value.channelId);
  const channelName = text(value.channelName);
  const messageId = text(value.messageId);
  const authorId = text(value.authorId);
  const authorName = text(value.authorName);
  const createdAt = text(value.createdAt);
  const body = text(value.text);
  if (
    guildId === null || channelId === null || channelName === null ||
    messageId === null || authorId === null || authorName === null ||
    createdAt === null || body === null
  ) {
    return null;
  }
  return {
    guildId,
    channelId,
    channelName,
    messageId,
    authorId,
    authorName,
    createdAt,
    text: body,
    replyRequired: value.replyRequired === true
  };
}

function parseChannel(value: unknown): StoredChannel | null {
  if (!isRecord(value)) return null;
  const watermark = text(value.watermark) ?? undefined;
  if (watermark !== undefined && !ID_PATTERN.test(watermark)) return null;
  const rawPending = Array.isArray(value.pending) ? value.pending : [];
  const pending: StoredPending[] = [];
  for (const item of rawPending) {
    if (!isRecord(item)) continue;
    const event = parseEvent(item.event);
    if (event === null) continue;
    if (item.messageId !== event.messageId) continue;
    pending.push({ messageId: event.messageId, inFlight: item.inFlight === true, event });
  }
  return watermark === undefined ? { pending } : { watermark, pending };
}

/**
 * 事件佇列與水位檔。`guildId`/`channelId` 只是分組鍵，Discord snowflake 的
 * 新舊比較一律用 `BigInt`，避免時間戳精度問題。
 */
export class WakeStateStore {
  private readonly path: string;
  private readonly logger: Logger;
  private guilds = new Map<string, Map<string, StoredChannel>>();

  constructor(path: string, logger: Logger) {
    this.path = path;
    this.logger = logger;
  }

  /** 讀取狀態；壞檔或形狀不符時從空狀態開始，不讓 bot 起不來。 */
  load(): void {
    this.guilds = new Map();
    if (!existsSync(this.path)) return;

    let parsed: StoredState;
    try {
      parsed = JSON.parse(readFileSync(this.path, 'utf8')) as StoredState;
    } catch (error) {
      this.logger.warn('wake state is not valid JSON; starting empty', { path: this.path, error });
      return;
    }
    if (!isRecord(parsed) || !isRecord(parsed.guilds)) {
      this.logger.warn('wake state has an unexpected shape; starting empty', { path: this.path });
      return;
    }

    for (const [guildId, rawGuild] of Object.entries(parsed.guilds)) {
      if (!ID_PATTERN.test(guildId) || !isRecord(rawGuild) || !isRecord(rawGuild.channels)) {
        continue;
      }
      const channels = new Map<string, StoredChannel>();
      for (const [channelId, rawChannel] of Object.entries(rawGuild.channels)) {
        if (!ID_PATTERN.test(channelId)) continue;
        const channel = parseChannel(rawChannel);
        if (channel !== null) channels.set(channelId, channel);
      }
      this.guilds.set(guildId, channels);
    }
  }

  /**
   * 追加事件。比 watermark 舊或已在 pending 內時回傳 false。
   * 成功時立即寫檔，確保「收到就落地」。
   */
  add(event: WakeEvent): boolean {
    if (!ID_PATTERN.test(event.guildId) || !ID_PATTERN.test(event.channelId)) return false;
    if (!ID_PATTERN.test(event.messageId)) return false;

    const channels = this.guildChannels(event.guildId, true);
    const channel = channels.get(event.channelId) ?? { pending: [] };
    if (channel.watermark !== undefined && compareIds(event.messageId, channel.watermark) <= 0) {
      return false;
    }
    if (channel.pending.some((item) => item.messageId === event.messageId)) return false;

    channel.pending.push({ messageId: event.messageId, inFlight: false, event });
    channels.set(event.channelId, channel);
    this.flush();
    return true;
  }

  /** 未在處理中的事件，依 messageId 升序（即 Discord 時間順序）。 */
  pending(guildId: string, channelId: string): WakeEvent[] {
    const channel = this.guilds.get(guildId)?.get(channelId);
    if (channel === undefined) return [];
    return channel.pending
      .filter((item) => !item.inFlight)
      .sort((a, b) => compareIds(a.messageId, b.messageId))
      .map((item) => item.event);
  }

  /** 該群有水位或有 pending 的頻道 id。 */
  channels(guildId: string): string[] {
    const channels = this.guilds.get(guildId);
    if (channels === undefined) return [];
    return [...channels.keys()];
  }

  /** 該群所有頻道的未處理事件數（含 inFlight）。 */
  pendingCount(guildId: string): number {
    const channels = this.guilds.get(guildId);
    if (channels === undefined) return 0;
    let count = 0;
    for (const channel of channels.values()) count += channel.pending.length;
    return count;
  }

  watermark(guildId: string, channelId: string): string | undefined {
    return this.guilds.get(guildId)?.get(channelId)?.watermark;
  }

  markInFlight(guildId: string, channelId: string, ids: readonly string[]): void {
    this.setInFlight(guildId, channelId, ids, true);
  }

  release(guildId: string, channelId: string, ids: readonly string[]): void {
    this.setInFlight(guildId, channelId, ids, false);
  }

  /** 事件已交給模型：從 pending 移除並推進水位。 */
  commit(guildId: string, channelId: string, ids: readonly string[]): void {
    if (ids.length === 0) return;
    const channels = this.guilds.get(guildId);
    const channel = channels?.get(channelId);
    if (channels === undefined || channel === undefined) return;

    const done = new Set(ids);
    channel.pending = channel.pending.filter((item) => !done.has(item.messageId));
    const next = maxId(ids);
    if (next !== undefined && (channel.watermark === undefined || compareIds(next, channel.watermark) > 0)) {
      channel.watermark = next;
    }
    this.flush();
  }

  /** `/reset`：丟掉等待中的事件，但水位不動（不重播）。 */
  clearGuild(guildId: string): void {
    const channels = this.guilds.get(guildId);
    if (channels === undefined) return;
    for (const channel of channels.values()) channel.pending = [];
    this.flush();
  }

  flush(): void {
    try {
      mkdirSync(dirname(this.path), { recursive: true });
      const guilds: Record<string, StoredGuild> = {};
      for (const [guildId, channels] of this.guilds) {
        const stored: Record<string, StoredChannel> = {};
        for (const [channelId, channel] of channels) {
          if (channel.pending.length === 0 && channel.watermark === undefined) continue;
          stored[channelId] =
            channel.watermark === undefined
              ? { pending: [...channel.pending] }
              : { watermark: channel.watermark, pending: [...channel.pending] };
        }
        if (Object.keys(stored).length > 0) guilds[guildId] = { channels: stored };
      }
      const temporary = `${this.path}.${process.pid}.${randomUUID()}.tmp`;
      writeFileSync(temporary, `${JSON.stringify({ version: 1, guilds }, null, 2)}\n`, {
        encoding: 'utf8',
        mode: 0o600
      });
      renameSync(temporary, this.path);
    } catch (error) {
      this.logger.warn('failed to write wake state', { path: this.path, error });
    }
  }

  private guildChannels(guildId: string, create: boolean): Map<string, StoredChannel> {
    const existing = this.guilds.get(guildId);
    if (existing !== undefined) return existing;
    const created = new Map<string, StoredChannel>();
    if (create) this.guilds.set(guildId, created);
    return created;
  }

  private setInFlight(
    guildId: string,
    channelId: string,
    ids: readonly string[],
    inFlight: boolean
  ): void {
    if (ids.length === 0) return;
    const channel = this.guilds.get(guildId)?.get(channelId);
    if (channel === undefined) return;
    const targets = new Set(ids);
    channel.pending = channel.pending.map((item) =>
      targets.has(item.messageId) ? { ...item, inFlight } : item
    );
    this.flush();
  }
}
