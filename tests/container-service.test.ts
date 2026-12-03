import { describe, expect, it, vi } from 'vitest';

import {
  ContainerToolService,
  type ContainerServiceOptions
} from '../src/container/service.js';
import type { EngineInfo } from '../src/container/types.js';
import { createLogger } from '../src/logger.js';

const logger = createLogger({ level: 'error', sink: () => undefined });
const DOCKER: EngineInfo = { kind: 'docker', rootless: false };

function options(
  detect: () => Promise<EngineInfo | undefined>,
  extra: Partial<ContainerServiceOptions> = {}
): ContainerServiceOptions {
  return {
    baseDir: '/tmp/dsh-container-service-test',
    containerDir: '/tmp',
    image: 'local/test:0.0.0',
    uid: 1000,
    gid: 1000,
    idleMs: 1_000,
    limits: { memory: '64m', pids: 16, cpus: 1, tmpfsSize: '1m' },
    quotaBytes: 1024,
    logger,
    detect,
    refreshDelayMs: 0,
    ...extra
  };
}

describe('ContainerToolService.refresh', () => {
  it('becomes available when detection succeeds on a later attempt', async () => {
    const detect = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValue(DOCKER);
    const service = new ContainerToolService(options(detect));
    await service.ready;
    expect(service.available).toBe(false);

    await expect(service.refresh()).resolves.toBe(true);
    expect(service.available).toBe(true);
    expect(service.status().engine?.kind).toBe('docker');
  });

  it('shares one attempt across concurrent refreshes', async () => {
    const detect = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValue(DOCKER);
    const service = new ContainerToolService(options(detect));
    await service.ready;

    const [first, second] = await Promise.all([service.refresh(), service.refresh()]);
    expect(first).toBe(true);
    expect(second).toBe(true);
    // initial detection + one shared refresh attempt
    expect(detect).toHaveBeenCalledTimes(2);
  });

  it('does nothing when already available', async () => {
    const detect = vi.fn().mockResolvedValue(DOCKER);
    const service = new ContainerToolService(options(detect));
    await service.ready;
    expect(service.available).toBe(true);

    await expect(service.refresh()).resolves.toBe(true);
    expect(detect).toHaveBeenCalledTimes(1);
  });

  it('retries and reports failure with the last error', async () => {
    const detect = vi.fn().mockResolvedValue(undefined);
    const service = new ContainerToolService(options(detect, { refreshAttempts: 3 }));
    await service.ready;

    await expect(service.refresh()).resolves.toBe(false);
    // initial detection + three refresh attempts
    expect(detect).toHaveBeenCalledTimes(4);
    expect(service.status().error).toContain('no usable');
  });

  it('notifies availability listeners once and stays quiet after dispose', async () => {
    const detect = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValue(DOCKER);
    const service = new ContainerToolService(options(detect));
    await service.ready;
    const listener = vi.fn();
    service.onAvailable(listener);

    await service.refresh();
    expect(listener).toHaveBeenCalledTimes(1);

    await service.dispose();
    await expect(service.refresh()).resolves.toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('ContainerToolService.reprobe', () => {
  it('drops a working engine when the daemon disappears', async () => {
    const detect = vi.fn().mockResolvedValueOnce(DOCKER).mockResolvedValue(undefined);
    const service = new ContainerToolService(options(detect));
    await service.ready;
    expect(service.available).toBe(true);

    await expect(service.reprobe()).resolves.toBe(false);
    expect(service.available).toBe(false);
    expect(service.status().error).toContain('no usable');
  });

  it('stays available and refreshes the engine info when the kind is unchanged', async () => {
    const detect = vi.fn().mockResolvedValue(DOCKER);
    const service = new ContainerToolService(options(detect));
    await service.ready;

    await expect(service.reprobe()).resolves.toBe(true);
    expect(service.available).toBe(true);
    // initial detection + one reprobe
    expect(detect).toHaveBeenCalledTimes(2);
  });

  it('shares one in-flight reprobe', async () => {
    const detect = vi.fn().mockResolvedValue(DOCKER);
    const service = new ContainerToolService(options(detect));
    await service.ready;

    const [first, second] = await Promise.all([service.reprobe(), service.reprobe()]);
    expect(first).toBe(true);
    expect(second).toBe(true);
    expect(detect).toHaveBeenCalledTimes(2);
  });
});
