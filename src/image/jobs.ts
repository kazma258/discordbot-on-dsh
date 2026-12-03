/** 圖片分析的背景佇列；沿用影片分析的節奏，不阻塞一般對話。 */

import type { Message } from 'discord.js';

import type { Logger } from '../logger.js';

export interface ImageJob {
  readonly id: string;
  readonly message: Message;
  readonly urls: readonly string[];
  readonly originalText: string;
  readonly authorName: string;
  readonly guildName: string;
  readonly channelName: string;
  readonly createdAt: Date;
}

export interface ImageAnalysisResult {
  readonly ok: boolean;
  readonly text: string;
  readonly error?: string;
}

export interface ImageJobManagerOptions {
  readonly analyzer: { analyzeUrls(urls: readonly string[], question?: string): Promise<string> };
  readonly logger: Logger;
  readonly onComplete: (job: ImageJob, result: ImageAnalysisResult) => Promise<void>;
  readonly maxConcurrent?: number;
  readonly maxQueue?: number;
}

function failed(error: unknown): ImageAnalysisResult {
  return {
    ok: false,
    text: '',
    error: error instanceof Error ? error.message : String(error)
  };
}

export class ImageJobManager {
  private readonly analyzer: ImageJobManagerOptions['analyzer'];
  private readonly logger: Logger;
  private readonly onComplete: ImageJobManagerOptions['onComplete'];
  private readonly maxConcurrent: number;
  private readonly maxQueue: number;
  private readonly queue: ImageJob[] = [];
  private readonly seen = new Set<string>();
  private readonly abort = new AbortController();
  private active = 0;
  private disposed = false;

  constructor(options: ImageJobManagerOptions) {
    this.analyzer = options.analyzer;
    this.logger = options.logger;
    this.onComplete = options.onComplete;
    this.maxConcurrent = Math.max(1, options.maxConcurrent ?? 1);
    this.maxQueue = Math.max(1, options.maxQueue ?? 4);
  }

  enqueue(job: ImageJob): 'queued' | 'duplicate' | 'full' {
    if (this.disposed) return 'full';
    if (this.seen.has(job.id)) return 'duplicate';
    if (this.active + this.queue.length >= this.maxQueue) return 'full';

    this.seen.add(job.id);
    this.queue.push(job);
    this.logger.info('image job queued', {
      messageId: job.id,
      images: job.urls.length,
      channelId: job.message.channelId
    });
    this.drain();
    return 'queued';
  }

  dispose(): void {
    this.disposed = true;
    this.abort.abort();
    this.queue.length = 0;
  }

  private drain(): void {
    while (!this.disposed && this.active < this.maxConcurrent && this.queue.length > 0) {
      const job = this.queue.shift();
      if (job === undefined) return;
      this.active += 1;
      void this.run(job).finally(() => {
        this.active -= 1;
        this.drain();
      });
    }
  }

  private async run(job: ImageJob): Promise<void> {
    try {
      if (this.abort.signal.aborted) return;
      const text = await this.analyzer.analyzeUrls(job.urls, job.originalText);
      if (this.disposed) return;
      await this.onComplete(job, { ok: true, text });
    } catch (error) {
      if (this.disposed) return;
      this.logger.warn('image job failed', { messageId: job.id, error });
      try {
        await this.onComplete(job, failed(error));
      } catch (completionError) {
        this.logger.error('image job completion failed', {
          messageId: job.id,
          error: completionError
        });
      }
    }
  }
}
