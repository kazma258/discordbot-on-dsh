/**
 * 伺服器（guild）自訂 emoji 目錄。
 *
 * 這裡刻意只使用結構型別，不 import discord.js 的執行期物件：
 * - 呼叫端（bot.ts）可以把 discord.js 的 GuildEmoji 直接傳進來；
 * - 測試不需要啟動任何 Discord 連線，函式全部是純函式。
 *
 * 注意：Discord 的 sticker（貼圖）不允許 bot 主動發送，所以本模組只處理 emoji，
 * 不提供任何 sticker 相關能力。
 */

/** 單一公會 emoji 的最小結構；`name` 可能是 null（Discord 允許無名 emoji）。 */
export interface GuildEmojiInput {
  readonly id: string;
  readonly name?: string | null;
  readonly animated?: boolean | null;
  readonly available?: boolean | null;
}

/** 一個公會的 emoji 來源。`guildId` 只用來標記 emoji 的歸屬，不參與名稱解析。 */
export interface GuildEmojiSource {
  readonly guildId: string;
  readonly emojis: readonly GuildEmojiInput[];
}

/** 目錄內保存的 emoji 資訊；`name` 已 trim，可直接當 `:name:` 的 handle。 */
export interface GuildEmojiInfo {
  readonly id: string;
  readonly name: string;
  readonly animated: boolean;
  readonly guildId: string;
}

/**
 * 名稱 → emoji 的目錄。額外帶 `duplicates` 計數，讓呼叫端能觀察跨公會同名衝突，
 * 而不需要自己重跑一次比對。
 */
export type GuildEmojiMap = Map<string, GuildEmojiInfo> & { readonly duplicates: number };

/** renderEmojiText 需要的最小 emoji 結構；ApplicationEmojiInfo 可直接相容。 */
export interface RenderableEmoji {
  readonly id: string;
  readonly name: string;
  readonly animated: boolean;
}

/** guild emoji 目錄在 prompt 中預設最多列出的行數，避免大型公會撐爆 system prompt。 */
export const DEFAULT_MAX_GUILD_PROMPT_EMOJIS = 200;

/** prompt 清單的回傳結構。 */
export interface GuildEmojiPromptListing {
  readonly lines: string[];
  readonly truncated: boolean;
}

/**
 * 把多個公會的 emoji 合併成單一名稱目錄。
 *
 * 規則：
 * - `name` 為空（或 trim 後為空）時跳過；
 * - `available === false` 時跳過（Discord 標記為不可用的 emoji 送了也不會顯示）；
 * - 跨公會同名時保留第一個，並累加 `duplicates`（同公會內重複也算，行為一致且可預期）。
 */
export function buildGuildEmojiMap(sources: readonly GuildEmojiSource[]): GuildEmojiMap {
  const map = new Map<string, GuildEmojiInfo>() as GuildEmojiMap;
  let duplicates = 0;

  for (const source of sources) {
    for (const emoji of source.emojis) {
      if (emoji.available === false) continue;
      const name = emoji.name?.trim();
      if (!name) continue;
      if (map.has(name)) {
        duplicates += 1;
        continue;
      }
      map.set(name, {
        id: emoji.id,
        name,
        animated: emoji.animated === true,
        guildId: source.guildId
      });
    }
  }

  // Map 實例本身可掛屬性；用 defineProperty 讓 `duplicates` 在型別與執行期都是唯讀。
  Object.defineProperty(map, 'duplicates', {
    value: duplicates,
    enumerable: true,
    configurable: false,
    writable: false
  });

  return map;
}

/**
 * 解析模型輸出的 `:name:` 標記：先查 application emoji，再查 guild emoji。
 *
 * - 命中輸出 `<:name:id>` 或 `<a:name:id>`；
 * - 未命中保留原文；
 * - 已經成形的 `<:name:id>` / `<a:name:id>` 由同一個 regex 分支吃掉並原樣保留，
 *   因此不會被二次替換成巢狀標記。
 */
export function renderEmojiText(
  text: string,
  applicationEmojis: ReadonlyMap<string, RenderableEmoji>,
  guildEmojis: ReadonlyMap<string, GuildEmojiInfo>
): string {
  if (applicationEmojis.size === 0 && guildEmojis.size === 0) return text;

  return text.replace(
    /<a?:([A-Za-z0-9_]+):(\d+)>|:([A-Za-z0-9_]+):/g,
    (
      match: string,
      _existingName: string | undefined,
      _existingId: string | undefined,
      name: string | undefined
    ): string => {
      // 第一個分支命中：文字裡已經有合法標記，原樣保留。
      if (name === undefined) return match;
      const emoji = applicationEmojis.get(name) ?? guildEmojis.get(name);
      if (!emoji) return match;
      return `<${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}>`;
    }
  );
}

/**
 * 產生給 system prompt 用的 guild emoji 清單（每行 `- :name:`），按名稱排序。
 * 超過 `max` 行時截斷並回報 `truncated`，由呼叫端決定要不要加提示語。
 */
export function guildEmojiPromptLines(
  emojis: ReadonlyMap<string, GuildEmojiInfo>,
  max: number = DEFAULT_MAX_GUILD_PROMPT_EMOJIS
): GuildEmojiPromptListing {
  const limit = Number.isFinite(max) ? Math.max(0, Math.floor(max)) : 0;
  const names = [...emojis.keys()].sort((a, b) => a.localeCompare(b));
  const selected = names.slice(0, limit);
  return {
    lines: selected.map((name) => `- :${name}:`),
    truncated: names.length > selected.length
  };
}
