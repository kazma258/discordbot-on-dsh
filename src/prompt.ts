export const SILENT_TOKEN = '[SILENT]';

export function formatDshPrompt(
  normalizedMessage: string,
  replyRequired: boolean,
  cooldownActive = false,
  deliveryNote?: string
): string {
  const marker = replyRequired
    ? '[需回覆]'
    : cooldownActive
      ? '[冷卻]'
      : '[可回覆]';
  const note = deliveryNote === undefined ? '' : `\n${deliveryNote}`;
  return `${marker} ${normalizedMessage}${note}`;
}

/**
 * `[SILENT]` is the model's way of saying "I read it but choose not to reply".
 * Remove it; an empty result means no Discord message for optional replies.
 */
export function cleanDshReply(text: string): string | null {
  const cleaned = text.replaceAll(SILENT_TOKEN, '').trim();
  return cleaned === '' ? null : cleaned;
}

/** 快照中的一則事件；欄位刻意與 WakeEvent 的呈現需求一致。 */
export interface WakeSnapshotEvent {
  readonly channelName: string;
  readonly createdAt: string;
  readonly text: string;
  readonly replyRequired: boolean;
}

export const WAKE_SNAPSHOT_MAX_CHARS = 8_000;

/**
 * 把喚醒時累積的跨頻道事件組成 model-facing 文字。
 *
 * - 依時間全域排序（不是先按頻道分組），模型看到的是事件發生順序。
 * - 每行保留 `formatDiscordMessage()` 的原始格式，只加 `[#頻道]` 前綴。
 * - 超過上限時保留最新的事件，並在開頭標明省略數量。
 */
export function formatWakeSnapshot(
  events: readonly WakeSnapshotEvent[],
  maxChars = WAKE_SNAPSHOT_MAX_CHARS
): string {
  if (events.length === 0) return '';
  const sorted = [...events].sort((left, right) => {
    if (left.createdAt === right.createdAt) return 0;
    return left.createdAt < right.createdAt ? -1 : 1;
  });

  const channels = new Set(sorted.map((event) => event.channelName));
  const header = `[群事件] ${sorted[0]?.createdAt ?? ''} 起 ${sorted.length} 則（${channels.size} 個頻道）。`;
  const lines: string[] = [];
  let used = header.length;

  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const event = sorted[index];
    if (event === undefined) continue;
    const marker = event.replyRequired ? '[需回覆] ' : '';
    const line = `[#${event.channelName}] ${marker}${event.text}`;
    if (used + line.length + 1 > maxChars && lines.length > 0) break;
    lines.unshift(line);
    used += line.length + 1;
  }

  const omitted = sorted.length - lines.length;
  const omittedNote = omitted > 0 ? `（前面 ${omitted} 則已省略）` : '';
  return [header, omittedNote, ...lines].filter((line) => line !== '').join('\n');
}
