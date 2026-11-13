import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { createLogger } from '../src/logger.js';
import { ChannelModeStore } from '../src/mode.js';

const logger = createLogger({ level: 'error', sink: () => undefined });
const CHANNEL = '222222222222222222';

describe('ChannelModeStore', () => {
  it('starts active, toggles one channel, and persists across reloads', () => {
    const dir = mkdtempSync(join(tmpdir(), 'discord-mode-'));
    try {
      const path = join(dir, 'silent.json');
      const first = new ChannelModeStore(path, logger);
      first.load();
      expect(first.isSilent(CHANNEL)).toBe(false);

      first.setSilent(CHANNEL, true);
      expect(first.isSilent(CHANNEL)).toBe(true);
      expect([...first.silentChannels()]).toEqual([CHANNEL]);
      expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({
        version: 1,
        silentChannels: [CHANNEL]
      });

      const second = new ChannelModeStore(path, logger);
      second.load();
      expect(second.isSilent(CHANNEL)).toBe(true);

      second.setSilent(CHANNEL, false);
      const third = new ChannelModeStore(path, logger);
      third.load();
      expect(third.isSilent(CHANNEL)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('ignores malformed state and invalid channel ids', () => {
    const dir = mkdtempSync(join(tmpdir(), 'discord-mode-'));
    try {
      const path = join(dir, 'silent.json');

      writeFileSync(path, '{ not json');
      const broken = new ChannelModeStore(path, logger);
      broken.load();
      expect(broken.isSilent(CHANNEL)).toBe(false);

      writeFileSync(
        path,
        JSON.stringify({ version: 1, silentChannels: ['not-a-channel', CHANNEL] })
      );
      const partial = new ChannelModeStore(path, logger);
      partial.load();
      expect([...partial.silentChannels()]).toEqual([CHANNEL]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
