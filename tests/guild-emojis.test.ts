import { describe, expect, it } from 'vitest';

import {
  buildGuildEmojiMap,
  DEFAULT_MAX_GUILD_PROMPT_EMOJIS,
  guildEmojiPromptLines,
  renderEmojiText,
  type GuildEmojiInfo,
  type GuildEmojiSource,
  type RenderableEmoji
} from '../src/guild-emojis.js';

/** 建立 application emoji 目錄的小工具，避免測試重複 boilerplate。 */
function appMap(entries: RenderableEmoji[]): Map<string, RenderableEmoji> {
  return new Map(entries.map((emoji) => [emoji.name, emoji]));
}

describe('buildGuildEmojiMap', () => {
  it('建立名稱目錄並保留 id、animated、guildId', () => {
    const sources: GuildEmojiSource[] = [
      {
        guildId: 'guild-a',
        emojis: [
          { id: '100', name: 'cat', animated: false },
          { id: '101', name: 'dance', animated: true }
        ]
      }
    ];

    const map = buildGuildEmojiMap(sources);

    expect(map.size).toBe(2);
    expect(map.duplicates).toBe(0);
    expect(map.get('cat')).toEqual({
      id: '100',
      name: 'cat',
      animated: false,
      guildId: 'guild-a'
    });
    expect(map.get('dance')).toEqual({
      id: '101',
      name: 'dance',
      animated: true,
      guildId: 'guild-a'
    });
  });

  it('trim 名稱並跳過空白或缺少名稱的 emoji', () => {
    const map = buildGuildEmojiMap([
      {
        guildId: 'guild-a',
        emojis: [
          { id: '1', name: '  spaced  ' },
          { id: '2', name: '' },
          { id: '3', name: '   ' },
          { id: '4', name: null }
        ]
      }
    ]);

    expect(map.size).toBe(1);
    expect(map.has('spaced')).toBe(true);
  });

  it('跳過 available=false，available 未提供視為可用', () => {
    const map = buildGuildEmojiMap([
      {
        guildId: 'guild-a',
        emojis: [
          { id: '1', name: 'usable' },
          { id: '2', name: 'usable-null', available: null },
          { id: '3', name: 'usable-true', available: true },
          { id: '4', name: 'broken', available: false }
        ]
      }
    ]);

    expect(map.has('usable')).toBe(true);
    expect(map.has('usable-null')).toBe(true);
    expect(map.has('usable-true')).toBe(true);
    expect(map.has('broken')).toBe(false);
  });

  it('跨公會同名保留第一個並累加 duplicates', () => {
    const map = buildGuildEmojiMap([
      {
        guildId: 'guild-a',
        emojis: [{ id: '111', name: 'cat', animated: false }]
      },
      {
        guildId: 'guild-b',
        emojis: [
          { id: '222', name: 'cat', animated: true },
          { id: '333', name: 'dog' },
          { id: '444', name: 'cat' }
        ]
      }
    ]);

    expect(map.get('cat')).toEqual({
      id: '111',
      name: 'cat',
      animated: false,
      guildId: 'guild-a'
    });
    expect(map.get('dog')?.guildId).toBe('guild-b');
    expect(map.duplicates).toBe(2);
    expect(map.size).toBe(2);
  });

  it('空來源回傳空目錄', () => {
    const map = buildGuildEmojiMap([]);
    expect(map.size).toBe(0);
    expect(map.duplicates).toBe(0);
  });
});

describe('renderEmojiText', () => {
  const applications = appMap([
    { id: '900', name: 'wave', animated: false },
    { id: '901', name: 'party', animated: true }
  ]);
  const guilds = buildGuildEmojiMap([
    {
      guildId: 'guild-a',
      emojis: [
        { id: '100', name: 'cat', animated: false },
        { id: '101', name: 'dance', animated: true },
        // 與 application emoji 同名，用來驗證優先序
        { id: '102', name: 'wave', animated: true }
      ]
    }
  ]);

  it('application emoji 優先於同名 guild emoji', () => {
    expect(renderEmojiText('hi :wave: :party:', applications, guilds)).toBe(
      'hi <:wave:900> <a:party:901>'
    );
  });

  it('application 未命中時查 guild，並保留動畫旗標', () => {
    expect(renderEmojiText(':cat: :dance:', applications, guilds)).toBe(
      '<:cat:100> <a:dance:101>'
    );
  });

  it('未命中的 token 保留原文', () => {
    expect(renderEmojiText(':unknown: :: :wave', applications, guilds)).toBe(
      ':unknown: :: :wave'
    );
  });

  it('不重複替換已產生的 <:name:id> 標記', () => {
    expect(renderEmojiText('已渲染 <:cat:100> 和 <a:dance:101>', applications, guilds)).toBe(
      '已渲染 <:cat:100> 和 <a:dance:101>'
    );
  });

  it('未命中的既有標記與一般文字混合時原樣保留', () => {
    expect(renderEmojiText('<:alien:123> :cat:', applications, guilds)).toBe(
      '<:alien:123> <:cat:100>'
    );
  });

  it('兩份目錄都空時原樣回傳', () => {
    const emptyGuilds = buildGuildEmojiMap([]);
    expect(renderEmojiText(':cat: :wave:', new Map(), emptyGuilds)).toBe(':cat: :wave:');
  });
});

describe('guildEmojiPromptLines', () => {
  function info(name: string, id: string): GuildEmojiInfo {
    return { id, name, animated: false, guildId: 'guild-a' };
  }

  it('按名稱排序，每行 - :name: 格式', () => {
    const map = new Map<string, GuildEmojiInfo>([
      ['zebra', info('zebra', '1')],
      ['apple', info('apple', '2')],
      ['mango', info('mango', '3')]
    ]);

    const listing = guildEmojiPromptLines(map);

    expect(listing.lines).toEqual(['- :apple:', '- :mango:', '- :zebra:']);
    expect(listing.truncated).toBe(false);
  });

  it('超過上限時截斷並回報 truncated', () => {
    const map = new Map<string, GuildEmojiInfo>([
      ['c', info('c', '3')],
      ['a', info('a', '1')],
      ['b', info('b', '2')]
    ]);

    const listing = guildEmojiPromptLines(map, 2);

    expect(listing.lines).toEqual(['- :a:', '- :b:']);
    expect(listing.truncated).toBe(true);
  });

  it('空目錄回傳空清單且未截斷', () => {
    const listing = guildEmojiPromptLines(new Map());
    expect(listing.lines).toEqual([]);
    expect(listing.truncated).toBe(false);
  });

  it('預設上限是 200 行', () => {
    const entries = Array.from({ length: DEFAULT_MAX_GUILD_PROMPT_EMOJIS + 1 }, (_, index) => {
      const name = `emoji_${String(index).padStart(3, '0')}`;
      return [name, info(name, String(index))] as const;
    });

    const listing = guildEmojiPromptLines(new Map(entries));

    expect(listing.lines).toHaveLength(DEFAULT_MAX_GUILD_PROMPT_EMOJIS);
    expect(listing.lines[0]).toBe('- :emoji_000:');
    expect(listing.truncated).toBe(true);
  });

  it('max 為 0 時全部截斷', () => {
    const map = new Map<string, GuildEmojiInfo>([['a', info('a', '1')]]);
    const listing = guildEmojiPromptLines(map, 0);
    expect(listing.lines).toEqual([]);
    expect(listing.truncated).toBe(true);
  });
});
