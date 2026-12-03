/**
 * 圖片理解：開一個「視覺分析」session，用使用者指定的多模態模型描述圖片。
 * 主聊天 session 不受影響，仍然可以維持便宜的文字模型。
 */

import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';

import type { Logger } from '../logger.js';
import { downloadImage, type DownloadOptions, type DownloadedImage } from './download.js';
import { firstGifFrame } from './gif.js';
import type {
  ImagePromptMediaType,
  ImagePromptPart,
  SessionControllerLike,
  SessionEventLike,
  SessionEventSubscriber
} from '../types.js';

const DESCRIPTION_PROMPT =
  '描述這張圖片的內容（人物、物件、畫面文字、氛圍），用繁體中文 200 字以內。' +
  '只輸出描述，不要回覆使用者，不要使用任何工具。';

const MAX_QUESTION_CHARS = 500;

/** 有問題就回答問題（可聯網查證）；沒有問題就單純描述。 */
function buildPrompt(question?: string): string {
  const asked = question?.trim() ?? '';
  if (asked === '') return DESCRIPTION_PROMPT;
  return (
    `使用者貼了這張圖片並問：「${asked.slice(0, MAX_QUESTION_CHARS)}」。` +
    '請看圖回答這個問題；若需要辨識人物、地點或事件，可以用 web_search 或 web_fetch 查證，' +
    '並在答案中說明查到的結果。用繁體中文，200 字以內，只輸出答案。'
  );
}

const DEFAULT_TIMEOUT_MS = 180_000;

interface Waiter {
  readonly resolve: (text: string) => void;
  readonly reject: (error: unknown) => void;
  readonly timer: NodeJS.Timeout;
  turn: number | null;
  text: string;
}

export interface VisionAnalyzerOptions {
  readonly controller: SessionControllerLike;
  readonly subscribeSessionEvents: SessionEventSubscriber;
  readonly presetId: string;
  readonly provider: string;
  readonly model: string;
  readonly cwd: string;
  readonly logger: Logger;
  readonly timeoutMs?: number;
  /** 測試用；預設 downloadImage。 */
  readonly download?: (url: string, options?: DownloadOptions) => Promise<DownloadedImage>;
}

function textFromContent(
  content: readonly { readonly type?: string; readonly text?: string }[] | undefined
): string {
  if (!content) return '';
  return content
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text as string)
    .join('');
}

function isSessionNotFound(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'session/not-found'
  );
}

export class VisionAnalyzer {
  private readonly options: VisionAnalyzerOptions;
  private readonly timeoutMs: number;
  private readonly download: (url: string, options?: DownloadOptions) => Promise<DownloadedImage>;
  private sessionId?: string;
  private unsubscribe?: () => void;
  private waiter?: Waiter;
  private disposed = false;

  constructor(options: VisionAnalyzerOptions) {
    this.options = options;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.download = options.download ?? downloadImage;
  }

  /** 下載 → GIF 取第一幀 → 丟給 vision 模型；多張圖片合併成一段描述。 */
  async analyzeUrls(urls: readonly string[], question?: string): Promise<string> {
    if (urls.length === 0) throw new Error('沒有可分析的圖片');
    const descriptions: string[] = [];
    for (const url of urls) {
      const downloaded = await this.download(url);
      const image = await firstGifFrame(downloaded);
      const text = await this.analyzeImage(image, question);
      descriptions.push(text.trim());
    }
    return descriptions
      .map((text, index) => `${urls.length > 1 ? `圖片 ${String(index + 1)}：` : ''}${text}`)
      .join('\n');
  }

  async analyzeImage(image: DownloadedImage, question?: string): Promise<string> {
    if (this.disposed) throw new Error('視覺分析器已停止');
    const part: ImagePromptPart = {
      type: 'image',
      mediaType: image.mediaType as ImagePromptMediaType,
      data: image.bytes.toString('base64')
    };

    for (let attempt = 0; attempt < 2; attempt += 1) {
      await this.ensureSession();
      const sessionId = this.sessionId;
      if (sessionId === undefined) throw new Error('無法建立視覺分析 session');
      const promise = this.waitForTurn();
      try {
        await this.options.controller.prompt(
          {
            requestId: randomUUID(),
            sessionId,
            mode: 'queue',
            content: [part, { type: 'text', text: buildPrompt(question) }]
          },
          new AbortController().signal
        );
        return promise;
      } catch (error) {
        this.failWaiter(error);
        if (attempt === 0 && isSessionNotFound(error)) {
          this.resetSession();
          continue;
        }
        throw error;
      }
    }
    throw new Error('視覺分析失敗');
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    this.failWaiter(new Error('視覺分析器已停止'));
    this.resetSession();
  }

  private async ensureSession(): Promise<void> {
    if (this.sessionId !== undefined) return;
    mkdirSync(this.options.cwd, { recursive: true, mode: 0o700 });
    const created = await this.options.controller.create({
      cwd: this.options.cwd,
      agentPreset: this.options.presetId
    });
    if (created.agentPreset !== this.options.presetId) {
      throw new Error(
        `視覺分析 session 使用了非預期 preset（wanted "${this.options.presetId}", got "${created.agentPreset ?? 'default'}"）`
      );
    }
    if (this.options.controller.selectModel) {
      await this.options.controller.selectModel({
        sessionId: created.sessionId,
        provider: this.options.provider,
        model: this.options.model
      });
    }
    this.sessionId = created.sessionId;
    this.unsubscribe = this.options.subscribeSessionEvents(created.sessionId, (event) =>
      this.handleEvent(event)
    );
    this.options.logger.info('vision session ready', {
      sessionId: created.sessionId,
      model: this.options.model
    });
  }

  private resetSession(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.sessionId = undefined;
  }

  private waitForTurn(): Promise<string> {
    if (this.waiter !== undefined) {
      return Promise.reject(new Error('視覺分析正在進行中'));
    }
    const promise = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiter = undefined;
        const sessionId = this.sessionId;
        if (sessionId !== undefined) {
          void this.options.controller.cancel?.({ sessionId }).catch((error: unknown) => {
            this.options.logger.warn('failed to cancel timed-out vision turn', { error });
          });
        }
        reject(new Error(`視覺分析逾時（${String(this.timeoutMs)}ms）`));
      }, this.timeoutMs);
      timer.unref?.();
      this.waiter = { resolve, reject, timer, turn: null, text: '' };
    });
    // 失敗路徑可能沒有人 await（例如 dispose 或 prompt 直接丟錯）。
    void promise.catch(() => undefined);
    return promise;
  }

  private failWaiter(error: unknown): void {
    const waiter = this.waiter;
    if (waiter === undefined) return;
    this.waiter = undefined;
    clearTimeout(waiter.timer);
    waiter.reject(error);
  }

  private handleEvent(event: SessionEventLike): void {
    const waiter = this.waiter;
    if (waiter === undefined) return;

    if (event.type === 'turn/start') {
      if (typeof event.data?.turn !== 'number' || waiter.turn !== null) return;
      waiter.turn = event.data.turn;
      waiter.text = '';
      return;
    }
    if (event.type === 'assistant/message') {
      if (typeof event.data?.turn !== 'number' || waiter.turn !== event.data.turn) return;
      waiter.text += textFromContent(event.data.message?.content);
      return;
    }
    if (event.type === 'turn/end') {
      if (typeof event.data?.turn !== 'number' || waiter.turn !== event.data.turn) return;
      this.waiter = undefined;
      clearTimeout(waiter.timer);
      waiter.resolve(waiter.text);
    }
  }
}
