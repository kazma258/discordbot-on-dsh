import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import type { DiscordPluginSettings } from '../src/config.js';
import type { ContainerStatus } from '../src/container/service.js';
import { createHealthCollector, type HealthDeps } from '../src/health.js';
import { createLogger } from '../src/logger.js';

const logger = createLogger({ level: 'error', sink: () => undefined });

const DOCKER: ContainerStatus = {
  available: true,
  engine: { kind: 'docker', rootless: false },
  image: 'local/dsh-discord-sandbox:0.6.0'
};

function settings(over: Partial<DiscordPluginSettings> = {}): DiscordPluginSettings {
  return {
    preset: 'discord-whale',
    provider: '',
    model: '',
    reasoningEffort: '',
    replyTimeoutMs: 120_000,
    speechCooldownMs: 30_000,
    logLevel: 'info',
    ownerUserId: '',
    videoPackage: '',
    wakeQuietMs: 15_000,
    wakeMaxDelayMs: 90_000,
    backfillLimit: 300,
    visionProvider: '',
    visionModel: '',
    dmUserIds: [],
    ...over
  };
}

function makeBaseDir(withYtDlp = false): string {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-health-'));
  if (withYtDlp) {
    mkdirSync(join(dir, 'bin'), { recursive: true });
    writeFileSync(join(dir, 'bin', 'yt-dlp'), '#!/bin/sh\n');
  }
  return dir;
}

function deps(over: Partial<HealthDeps> = {}): HealthDeps {
  return {
    getSettings: () => settings(),
    baseDir: makeBaseDir(),
    logger,
    getContainerStatus: () => DOCKER,
    reprobeContainer: async () => true,
    getCatalog: async () => ({ groups: [] }),
    probeYtDlp: async () => ({ ok: true, detail: '2026.01.01' }),
    ...over
  };
}

async function videoCheck(over: Partial<HealthDeps>, probe = true) {
  const report = await createHealthCollector(deps(over)).collect({ probe });
  return report.checks.find((item) => item.id === 'video')!;
}

async function visionCheck(over: Partial<HealthDeps>) {
  const report = await createHealthCollector(deps(over)).collect({ probe: false });
  return report.checks.find((item) => item.id === 'vision')!;
}

describe('health: video', () => {
  it('warns when the pipeline is disabled and never probes yt-dlp', async () => {
    const probeYtDlp = vi.fn();
    const video = await videoCheck({ probeYtDlp });
    expect(video.state).toBe('warn');
    expect(video.detail).toContain('未啟用');
    expect(probeYtDlp).not.toHaveBeenCalled();
  });

  it('marks an invalid package as error', async () => {
    const video = await videoCheck({ getSettings: () => settings({ videoPackage: '!!!' }) });
    expect(video.state).toBe('error');
    expect(video.detail).toContain('無效');
  });

  it('warns when the probe cannot run yt-dlp', async () => {
    const video = await videoCheck({
      getSettings: () => settings({ videoPackage: 'mcp-video-analyzer' }),
      probeYtDlp: async () => ({ ok: false, detail: '無法執行' })
    });
    expect(video.state).toBe('warn');
    expect(video.detail).toContain('yt-dlp');
  });

  it('reports ok and notes missing cookies', async () => {
    const video = await videoCheck({
      getSettings: () => settings({ videoPackage: 'mcp-video-analyzer' }),
      baseDir: makeBaseDir(true)
    });
    expect(video.state).toBe('ok');
    expect(video.detail).toContain('429');
  });

  it('uses the cheap file check when probe is off', async () => {
    const probeYtDlp = vi.fn();
    const video = await videoCheck(
      { getSettings: () => settings({ videoPackage: 'mcp-video-analyzer' }), probeYtDlp },
      false
    );
    expect(video.state).toBe('warn');
    expect(probeYtDlp).not.toHaveBeenCalled();
  });
});

describe('health: vision', () => {
  it('keeps a disabled vision pipeline ok', async () => {
    const vision = await visionCheck({});
    expect(vision.state).toBe('ok');
  });

  it('warns when only one field is set', async () => {
    const vision = await visionCheck({
      getSettings: () => settings({ visionProvider: 'dsh-opencode-go' })
    });
    expect(vision.state).toBe('warn');
  });

  it('finds the configured model in the catalog', async () => {
    const vision = await visionCheck({
      getSettings: () => settings({ visionProvider: 'p', visionModel: 'm' }),
      getCatalog: async () => ({ groups: [{ id: 'p', models: [{ id: 'm' }] }] })
    });
    expect(vision.state).toBe('ok');
  });

  it('marks an unknown model as error', async () => {
    const vision = await visionCheck({
      getSettings: () => settings({ visionProvider: 'p', visionModel: 'm' }),
      getCatalog: async () => ({ groups: [{ id: 'p', models: [{ id: 'other' }] }] })
    });
    expect(vision.state).toBe('error');
  });

  it('treats a catalog failure as warn, not error', async () => {
    const vision = await visionCheck({
      getSettings: () => settings({ visionProvider: 'p', visionModel: 'm' }),
      getCatalog: async () => {
        throw new Error('catalog down');
      }
    });
    expect(vision.state).toBe('warn');
  });
});

describe('health: container', () => {
  it('warns when the service is not ready', async () => {
    const report = await createHealthCollector(
      deps({ getContainerStatus: () => undefined })
    ).collect({ probe: false });
    expect(report.checks.find((item) => item.id === 'container')!.state).toBe('warn');
  });

  it('marks an unavailable engine as error', async () => {
    const report = await createHealthCollector(
      deps({ getContainerStatus: () => ({ available: false, image: 'x', error: 'no usable Podman or Docker engine' }) })
    ).collect({ probe: false });
    expect(report.checks.find((item) => item.id === 'container')!.state).toBe('error');
  });

  it('reprobes even when the engine was available', async () => {
    let current: ContainerStatus = { available: true, image: 'x' };
    const reprobeContainer = vi.fn(async () => {
      current = { available: false, image: 'x', error: 'no usable Podman or Docker engine' };
      return false;
    });
    const report = await createHealthCollector(
      deps({ getContainerStatus: () => current, reprobeContainer })
    ).collect({ probe: true });
    expect(reprobeContainer).toHaveBeenCalledTimes(1);
    expect(report.checks.find((item) => item.id === 'container')!.state).toBe('error');
  });
});

describe('health: collector', () => {
  it('caches by probe flag and settings snapshot', async () => {
    let current = settings({ visionProvider: 'p', visionModel: 'm' });
    const getCatalog = vi.fn(async () => ({ groups: [{ id: 'p', models: [{ id: 'm' }] }] }));
    const collector = createHealthCollector(deps({ getSettings: () => current, getCatalog }));

    await collector.collect({ probe: false });
    await collector.collect({ probe: false });
    expect(getCatalog).toHaveBeenCalledTimes(1);

    current = settings({ visionProvider: 'p', visionModel: 'm2' });
    await collector.collect({ probe: false });
    expect(getCatalog).toHaveBeenCalledTimes(2);
  });

  it('shares one in-flight run for the same key', async () => {
    const getCatalog = vi.fn(
      () => new Promise<unknown>((resolve) => setTimeout(() => resolve({ groups: [] }), 20))
    );
    const collector = createHealthCollector(
      deps({ getSettings: () => settings({ visionProvider: 'p', visionModel: 'm' }), getCatalog })
    );
    const [first, second] = await Promise.all([
      collector.collect({ probe: true }),
      collector.collect({ probe: true })
    ]);
    expect(getCatalog).toHaveBeenCalledTimes(1);
    expect(first).toBe(second);
  });

  it('keeps other checks alive when one throws', async () => {
    const report = await createHealthCollector(
      deps({
        getSettings: () => settings({ visionProvider: 'p', visionModel: 'm' }),
        getCatalog: async () => {
          throw new Error('boom');
        }
      })
    ).collect({ probe: true });
    expect(report.checks.find((item) => item.id === 'container')!.state).toBe('ok');
    expect(report.checks.find((item) => item.id === 'vision')!.state).toBe('warn');
  });

  it('sets ok=false when any check is an error', async () => {
    const report = await createHealthCollector(
      deps({ getSettings: () => settings({ videoPackage: '!!!' }) })
    ).collect({ probe: false });
    expect(report.ok).toBe(false);
  });
});
