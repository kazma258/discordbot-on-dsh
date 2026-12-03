import { describe, expect, it, vi } from 'vitest';

import { ImageJobManager, type ImageJob } from '../src/image/jobs.js';
import { createLogger } from '../src/logger.js';

const logger = createLogger({ level: 'error', sink: () => undefined });

function job(id: string): ImageJob {
  return {
    id,
    message: { channelId: '111111111111111111', id } as never,
    urls: ['https://example.com/a.png'],
    originalText: '看這個',
    authorName: 'tester',
    guildName: 'guild',
    channelName: 'general',
    createdAt: new Date()
  };
}

describe('ImageJobManager', () => {
  it('runs a job and reports the description', async () => {
    const onComplete = vi.fn(async () => undefined);
    const manager = new ImageJobManager({
      analyzer: { analyzeUrls: async () => '一隻貓' },
      logger,
      onComplete
    });

    expect(manager.enqueue(job('1'))).toBe('queued');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ id: '1' }), {
      ok: true,
      text: '一隻貓'
    });
    manager.dispose();
  });

  it('reports failures without dropping the queue', async () => {
    const onComplete = vi.fn(async () => undefined);
    const manager = new ImageJobManager({
      analyzer: {
        analyzeUrls: async () => {
          throw new Error('下載失敗');
        }
      },
      logger,
      onComplete
    });

    manager.enqueue(job('2'));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ id: '2' }), {
      ok: false,
      text: '',
      error: '下載失敗'
    });
    manager.dispose();
  });

  it('rejects duplicates and full queues', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const manager = new ImageJobManager({
      analyzer: {
        analyzeUrls: async () => {
          await gate;
          return 'ok';
        }
      },
      logger,
      onComplete: async () => undefined,
      maxQueue: 1
    });

    expect(manager.enqueue(job('3'))).toBe('queued');
    expect(manager.enqueue(job('3'))).toBe('duplicate');
    expect(manager.enqueue(job('4'))).toBe('full');
    release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    manager.dispose();
  });
});
