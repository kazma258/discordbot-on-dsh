/**
 * 喚醒節律：決定什麼時候把累積的事件交給模型。
 *
 * 規則刻意保持簡單、可測試：
 * - `@bot`／回覆 bot（replyRequired）→ 立即喚醒，不受安靜窗影響。
 * - 補抓 gate 關閉時不喚醒（事件留在 pending）。
 * - 一般訊息等到「安靜窗」沒有人再說話，或超過最大延遲才喚醒。
 */

export interface WakeWindow {
  readonly quietMs: number;
  readonly maxDelayMs: number;
}

export type WakeReason = 'mention' | 'quiet' | 'max-delay';

export interface WakeDecisionInput {
  readonly replyRequired: boolean;
  readonly firstAt: number;
  readonly lastAt: number;
  readonly now: number;
  readonly quietMs: number;
  readonly maxDelayMs: number;
  readonly gateClosed: boolean;
}

export type WakeDecision =
  | { readonly wake: true; readonly reason: WakeReason }
  | { readonly wake: false };

/** 純決策：只讀時間，不碰 timer。 */
export function decideWake(input: WakeDecisionInput): WakeDecision {
  if (input.gateClosed) return { wake: false };
  if (input.replyRequired) return { wake: true, reason: 'mention' };
  if (input.now - input.firstAt >= input.maxDelayMs) return { wake: true, reason: 'max-delay' };
  if (input.now - input.lastAt >= input.quietMs) return { wake: true, reason: 'quiet' };
  return { wake: false };
}

export interface WakeNoteInput {
  readonly replyRequired: boolean;
  readonly gateClosed?: boolean;
}

interface GuildTiming {
  firstAt: number;
  lastAt: number;
  timer?: NodeJS.Timeout;
}

export interface WakeSchedulerOptions {
  readonly window: WakeWindow;
  /** 測試用；預設 Date.now。 */
  readonly now?: () => number;
}

/**
 * 每個 guild 最多一個計時器。事件抵達就重設安靜窗；計時器到期才真的
 * 呼叫 `onWake`，由呼叫端再決定是否交給模型（例如 gate 或 buffer 為空）。
 */
export class WakeScheduler {
  private readonly window: WakeWindow;
  private readonly now: () => number;
  private readonly timings = new Map<string, GuildTiming>();

  constructor(options: WakeSchedulerOptions) {
    this.window = options.window;
    this.now = options.now ?? Date.now;
  }

  note(guildId: string, input: WakeNoteInput, onWake: () => void): void {
    const now = this.now();
    const timing = this.timings.get(guildId) ?? { firstAt: now, lastAt: now };
    timing.lastAt = now;
    this.timings.set(guildId, timing);
    this.clearTimer(timing);

    const decision = decideWake({
      replyRequired: input.replyRequired,
      firstAt: timing.firstAt,
      lastAt: timing.lastAt,
      now,
      quietMs: this.window.quietMs,
      maxDelayMs: this.window.maxDelayMs,
      gateClosed: input.gateClosed === true
    });

    if (decision.wake) {
      this.timings.delete(guildId);
      onWake();
      return;
    }
    if (input.gateClosed === true) {
      // Gate 關閉時不需要排程；補抓完成後由呼叫端直接 flush。
      this.timings.delete(guildId);
      return;
    }

    const quietDelay = Math.max(0, this.window.quietMs - (now - timing.lastAt));
    const maxDelay = Math.max(0, this.window.maxDelayMs - (now - timing.firstAt));
    const delay = Math.min(quietDelay, maxDelay);
    timing.timer = setTimeout(() => {
      this.timings.delete(guildId);
      onWake();
    }, delay);
    timing.timer.unref?.();
  }

  /** 補抓完成後直接處理累積事件（gate 開放時呼叫）。 */
  release(onWake: () => void): void {
    onWake();
  }

  isScheduled(guildId: string): boolean {
    return this.timings.has(guildId);
  }

  cancel(guildId: string): void {
    const timing = this.timings.get(guildId);
    if (timing === undefined) return;
    this.clearTimer(timing);
    this.timings.delete(guildId);
  }

  cancelAll(): void {
    for (const guildId of [...this.timings.keys()]) this.cancel(guildId);
  }

  private clearTimer(timing: GuildTiming): void {
    if (timing.timer === undefined) return;
    clearTimeout(timing.timer);
    timing.timer = undefined;
  }
}
