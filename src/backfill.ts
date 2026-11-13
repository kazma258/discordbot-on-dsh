/**
 * 上線補抓：把 bot 離線期間、各啟用頻道漏掉的訊息補進喚醒佇列。
 *
 * 只用結構型別，呼叫端可以直接把 discord.js 的 channel 傳進來；測試則用
 * 假 channel，不需要真的連上 Discord。
 */

import type { Logger } from './logger.js';
import type { WakeEvent } from './wake-state.js';

/** 最小需求：任何有 id 與時間的原始訊息（discord.js Message 直接相容）。 */
export interface BackfillRawMessage {
  readonly id: string;
  readonly createdAt: Date;
}

export interface BackfillChannelLike<TRaw extends BackfillRawMessage = BackfillRawMessage> {
  readonly id: string;
  readonly name: string;
  readonly messages: {
    fetch(options: { after?: string; limit: number }): Promise<Map<string, TRaw>>;
  };
}

export interface BackfillDeps<TRaw extends BackfillRawMessage = BackfillRawMessage> {
  readonly guildId: string;
  readonly channels: readonly BackfillChannelLike<TRaw>[];
  /** 該頻道最後一次交給模型的水位；沒有水位代表第一次啟用，不補歷史。 */
  readonly watermark: (channelId: string) => string | undefined;
  /** 把原始訊息轉成 WakeEvent；回傳 null 代表這則不進 session。 */
  readonly toEvent: (message: TRaw, channel: BackfillChannelLike<TRaw>) => Promise<WakeEvent | null>;
  readonly maxMessages: number;
  readonly logger: Logger;
  readonly maxAgeMs?: number;
  readonly now?: () => number;
}

export interface BackfillResult {
  readonly events: WakeEvent[];
  /** 超過保留期限而沒有送進 session 的訊息數。 */
  readonly skippedOld: number;
  readonly pages: number;
  readonly warnings: readonly string[];
}

const PAGE_SIZE = 100;
const DEFAULT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function compareIds(left: string, right: string): number {
  try {
    const a = BigInt(left);
    const b = BigInt(right);
    if (a === b) return 0;
    return a < b ? -1 : 1;
  } catch {
    return 0;
  }
}

/**
 * 依序補抓每個頻道。`after` 一律用 watermark（不是線上最新 id），才不會在
 * 補抓期間被較新的線上訊息推過頭而漏掉中間的洞。
 */
export async function backfillGuild<TRaw extends BackfillRawMessage>(
  deps: BackfillDeps<TRaw>
): Promise<BackfillResult> {
  const events: WakeEvent[] = [];
  const warnings: string[] = [];
  let skippedOld = 0;
  let pages = 0;

  if (deps.maxMessages <= 0) {
    return { events, skippedOld, pages, warnings };
  }

  const now = (deps.now ?? Date.now)();
  const maxAgeMs = deps.maxAgeMs ?? DEFAULT_MAX_AGE_MS;

  for (const channel of deps.channels) {
    const after = deps.watermark(channel.id);
    if (after === undefined) continue;

    let cursor = after;
    let fetched = 0;
    for (;;) {
      let page: Map<string, TRaw>;
      try {
        page = await channel.messages.fetch({
          after: cursor,
          limit: Math.min(PAGE_SIZE, deps.maxMessages - fetched)
        });
      } catch (error) {
        warnings.push(
          `#${channel.name}：補抓失敗（${error instanceof Error ? error.message : String(error)}）`
        );
        break;
      }
      const batch = [...page.values()].sort((left, right) => compareIds(left.id, right.id));
      if (batch.length === 0) break;
      pages += 1;
      fetched += batch.length;

      for (const raw of batch) {
        if (raw.createdAt.getTime() < now - maxAgeMs) {
          skippedOld += 1;
          continue;
        }
        const event = await deps.toEvent(raw, channel);
        if (event !== null) events.push(event);
      }

      cursor = batch[batch.length - 1]?.id ?? cursor;
      if (batch.length < PAGE_SIZE || fetched >= deps.maxMessages) {
        if (fetched >= deps.maxMessages) {
          deps.logger.warn('backfill stopped at the configured message cap', {
            guildId: deps.guildId,
            channelId: channel.id,
            cap: deps.maxMessages
          });
        }
        break;
      }
    }
  }

  return { events, skippedOld, pages, warnings };
}
