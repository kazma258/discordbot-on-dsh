import { describe, expect, it, vi } from 'vitest';

import { VisionAnalyzer } from '../src/image/vision-analyzer.js';
import { createLogger } from '../src/logger.js';
import type { SessionEventLike } from '../src/types.js';

const logger = createLogger({ level: 'error', sink: () => undefined });

function harness(
  options: {
    timeoutMs?: number;
    failFirstPrompt?: boolean;
    download?: (url: string) => Promise<{ bytes: Buffer; mediaType: 'image/png' }>;
  } = {}
) {
  let handler: ((event: SessionEventLike) => void) | undefined;
  let created = 0;
  let promptCalls = 0;

  const emit = (text: string): void => {
    handler?.({ type: 'turn/start', data: { turn: 1 } });
    handler?.({
      type: 'assistant/message',
      data: { turn: 1, message: { content: [{ type: 'text', text }] } }
    });
    handler?.({ type: 'turn/end', data: { turn: 1 } });
  };

  const controller = {
    create: vi.fn(async () => ({
      sessionId: `vision-${String(++created)}`,
      agentPreset: 'discord-whale'
    })),
    selectModel: vi.fn(async () => ({})),
    cancel: vi.fn(async () => ({})),
    prompt: vi.fn(async (_request: unknown, _signal?: AbortSignal) => {
      promptCalls += 1;
      if (options.failFirstPrompt === true && promptCalls === 1) {
        const error = new Error('session missing') as Error & { code: string };
        error.code = 'session/not-found';
        throw error;
      }
      emit('一隻貓坐在鍵盤上');
      return {};
    })
  };
  const subscribe = vi.fn((_sessionId: string, incoming: (event: SessionEventLike) => void) => {
    handler = incoming;
    return () => {
      handler = undefined;
    };
  });

  const analyzer = new VisionAnalyzer({
    controller,
    subscribeSessionEvents: subscribe,
    presetId: 'discord-whale',
    provider: 'dsh-opencode-go',
    model: 'gpt-6-luna',
    cwd: '/tmp/dsh-vision-test',
    logger,
    ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
    ...(options.download === undefined ? {} : { download: options.download })
  });

  return { analyzer, controller, subscribe };
}

const IMAGE = { bytes: Buffer.from([1, 2, 3]), mediaType: 'image/png' as const };

describe('VisionAnalyzer', () => {
  it('creates a session, selects the vision model, and returns the description', async () => {
    const { analyzer, controller } = harness();

    await expect(analyzer.analyzeImage(IMAGE)).resolves.toContain('一隻貓');
    expect(controller.create).toHaveBeenCalledTimes(1);
    expect(controller.prompt.mock.calls[0]?.[1]).toBeInstanceOf(AbortSignal);
    expect(controller.selectModel).toHaveBeenCalledWith({
      sessionId: 'vision-1',
      provider: 'dsh-opencode-go',
      model: 'gpt-6-luna'
    });
    await analyzer.dispose();
  });

  it('recreates the session once when it disappears', async () => {
    const { analyzer, controller } = harness({ failFirstPrompt: true });

    await expect(analyzer.analyzeImage(IMAGE)).resolves.toContain('一隻貓');
    expect(controller.create).toHaveBeenCalledTimes(2);
    await analyzer.dispose();
  });

  it('times out when the vision turn never ends', async () => {
    const analyzer = new VisionAnalyzer({
      controller: {
        create: async () => ({ sessionId: 'vision-1', agentPreset: 'discord-whale' }),
        prompt: async () => ({}),
        cancel: async () => ({})
      },
      subscribeSessionEvents: () => () => undefined,
      presetId: 'discord-whale',
      provider: 'p',
      model: 'm',
      cwd: '/tmp/dsh-vision-test',
      logger,
      timeoutMs: 10
    });

    await expect(analyzer.analyzeImage(IMAGE)).rejects.toThrow(/逾時/);
    await analyzer.dispose();
  });

  it('downloads every URL and labels multiple images', async () => {
    const download = vi.fn(async () => ({ bytes: Buffer.from([9]), mediaType: 'image/png' as const }));
    const { analyzer } = harness({ download });

    await expect(
      analyzer.analyzeUrls(['https://a.example/1.png', 'https://a.example/2.png'])
    ).resolves.toContain('圖片 1');
    expect(download).toHaveBeenCalledTimes(2);
    await analyzer.dispose();
  });

  it('passes the user question to the model and allows web research', async () => {
    const { analyzer, controller } = harness();

    await analyzer.analyzeImage(IMAGE, '照片中的人物是誰？');

    const request = controller.prompt.mock.calls[0]?.[0] as {
      readonly content: readonly { readonly type: string; readonly text?: string }[];
    };
    const text = request.content[1]?.text ?? '';
    expect(text).toContain('照片中的人物是誰？');
    expect(text).toContain('web_search');
    await analyzer.dispose();
  });

  it('refuses work after dispose', async () => {
    const { analyzer } = harness();
    await analyzer.dispose();
    await expect(analyzer.analyzeImage(IMAGE)).rejects.toThrow(/停止/);
  });
});
