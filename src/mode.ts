import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import type { Logger } from './logger.js';

interface StoredMode {
  readonly version?: number;
  readonly silentChannels?: unknown;
}

const CHANNEL_ID = /^\d{17,20}$/;

/**
 * Per-channel reply mode controlled by `/silent` and `/active`.
 *
 * Unlike the read toggle (`/deeplook`), a silent channel still forwards
 * messages to DSH so the conversation keeps its context; the bridge only
 * refuses to post the reply. The state survives DSH restarts.
 */
export class ChannelModeStore {
  private readonly path: string;
  private readonly logger: Logger;
  private silent = new Set<string>();

  constructor(path: string, logger: Logger) {
    this.path = path;
    this.logger = logger;
  }

  load(): void {
    this.silent = new Set<string>();
    if (!existsSync(this.path)) return;
    let parsed: StoredMode;
    try {
      parsed = JSON.parse(readFileSync(this.path, 'utf8')) as StoredMode;
    } catch (error) {
      this.logger.warn('channel mode state is not valid JSON; starting active', {
        path: this.path,
        error
      });
      return;
    }
    if (
      parsed === null ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.silentChannels)
    ) {
      this.logger.warn('channel mode state has an unexpected shape; starting active', {
        path: this.path
      });
      return;
    }
    for (const channelId of parsed.silentChannels) {
      if (typeof channelId === 'string' && CHANNEL_ID.test(channelId)) {
        this.silent.add(channelId);
      }
    }
  }

  isSilent(channelId: string): boolean {
    return this.silent.has(channelId);
  }

  silentChannels(): ReadonlySet<string> {
    return this.silent;
  }

  setSilent(channelId: string, silent: boolean): void {
    if (silent) this.silent.add(channelId);
    else this.silent.delete(channelId);
    this.save();
  }

  private save(): void {
    mkdirSync(dirname(this.path), { recursive: true });
    const temporary = `${this.path}.${process.pid}.${randomUUID()}.tmp`;
    writeFileSync(
      temporary,
      `${JSON.stringify(
        { version: 1, silentChannels: [...this.silent].sort() },
        null,
        2
      )}\n`,
      { encoding: 'utf8', mode: 0o600 }
    );
    renameSync(temporary, this.path);
  }
}
