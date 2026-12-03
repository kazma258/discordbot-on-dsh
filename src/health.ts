import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { DiscordPluginSettings } from './config.js';
import type { ContainerStatus } from './container/service.js';
import type { Logger } from './logger.js';
import { resolveVideoPackage } from './video/analyzer.js';

const CACHE_TTL_MS = 5_000;
const YTDLP_TIMEOUT_MS = 15_000;

export interface HealthCheck {
  readonly id: 'video' | 'vision' | 'container';
  readonly label: string;
  readonly state: 'ok' | 'warn' | 'error';
  readonly detail: string;
}

export interface HealthReport {
  readonly ok: boolean;
  readonly checks: HealthCheck[];
}

interface ModelGroup {
  readonly id?: string;
  readonly models?: ReadonlyArray<{ readonly id?: string }>;
}

interface ModelCatalogLike {
  readonly groups?: ReadonlyArray<ModelGroup>;
}

export interface YtDlpProbe {
  readonly ok: boolean;
  readonly detail: string;
}

export interface HealthDeps {
  readonly getSettings: () => DiscordPluginSettings;
  readonly baseDir: string;
  readonly logger: Logger;
  /** Undefined until the container service has been created. */
  readonly getContainerStatus: () => ContainerStatus | undefined;
  /** Re-detect the engine; a stopped daemon must turn the light red. */
  readonly reprobeContainer: () => Promise<boolean>;
  readonly getCatalog: () => Promise<unknown>;
  /** Test seam; production runs `<baseDir>/bin/yt-dlp --version`. */
  readonly probeYtDlp?: (baseDir: string) => Promise<YtDlpProbe>;
  readonly now?: () => number;
}

export interface HealthOptions {
  readonly probe: boolean;
}

export interface HealthCollector {
  collect(options: HealthOptions): Promise<HealthReport>;
}

function cookiesConfigured(baseDir: string): boolean {
  try {
    return readFileSync(join(baseDir, 'youtube-cookies.txt'), 'utf8').trim() !== '';
  } catch {
    return false;
  }
}

async function defaultProbeYtDlp(baseDir: string): Promise<YtDlpProbe> {
  const binDir = join(baseDir, 'bin');
  const local = join(binDir, 'yt-dlp');
  const command = existsSync(local) ? local : 'yt-dlp';
  const env = {
    ...process.env,
    PATH: `${binDir}:${dirname(process.execPath)}:${process.env.PATH ?? ''}`
  };
  return new Promise((resolve) => {
    execFile(command, ['--version'], { env, timeout: YTDLP_TIMEOUT_MS }, (error, stdout) => {
      if (error) {
        resolve({ ok: false, detail: '無法執行' });
        return;
      }
      const version = String(stdout).trim();
      resolve({ ok: true, detail: version === '' ? '可執行' : version });
    });
  });
}

function checkVideo(
  deps: HealthDeps,
  settings: DiscordPluginSettings,
  probe: boolean
): Promise<HealthCheck> {
  const label = '影片分析';
  const spec = resolveVideoPackage(settings.videoPackage);
  if (settings.videoPackage === '') {
    return Promise.resolve({ id: 'video', label, state: 'warn', detail: '未啟用（套件為空）' });
  }
  if (spec === null) {
    return Promise.resolve({ id: 'video', label, state: 'error', detail: '套件名稱無效' });
  }
  const cookies = cookiesConfigured(deps.baseDir);
  const verdict = async (): Promise<HealthCheck> => {
    let ytdlp: YtDlpProbe;
    if (probe) {
      ytdlp = await (deps.probeYtDlp ?? defaultProbeYtDlp)(deps.baseDir);
    } else {
      ytdlp = existsSync(join(deps.baseDir, 'bin', 'yt-dlp'))
        ? { ok: true, detail: '已安裝' }
        : { ok: false, detail: '未安裝' };
    }
    if (!ytdlp.ok) {
      return {
        id: 'video',
        label,
        state: 'warn',
        detail: `套件有效；yt-dlp ${ytdlp.detail}，只影響 YouTube／Bilibili`
      };
    }
    return {
      id: 'video',
      label,
      state: 'ok',
      detail: cookies ? '套件與 yt-dlp 就緒' : '套件與 yt-dlp 就緒；未設定 cookies，可能遇 429'
    };
  };
  return verdict().catch((error: unknown) => ({
    id: 'video' as const,
    label,
    state: 'error' as const,
    detail: error instanceof Error ? error.message : String(error)
  }));
}

function findVisionModel(catalog: unknown, provider: string, model: string): boolean {
  const raw = (catalog as ModelCatalogLike | undefined)?.groups;
  if (!Array.isArray(raw)) return false;
  const groups: ReadonlyArray<ModelGroup> = raw;
  const group = groups.find((item) => item.id === provider);
  if (group === undefined || !Array.isArray(group.models)) return false;
  return group.models.some((item) => item.id === model);
}

async function checkVision(
  deps: HealthDeps,
  settings: DiscordPluginSettings,
  probe: boolean
): Promise<HealthCheck> {
  const label = '圖片分析';
  const provider = settings.visionProvider;
  const model = settings.visionModel;
  if (provider === '' && model === '') {
    return { id: 'vision', label, state: 'ok', detail: '未啟用' };
  }
  if (provider === '' || model === '') {
    return { id: 'vision', label, state: 'warn', detail: 'provider 與 model 需同時設定' };
  }
  let catalog: unknown;
  try {
    catalog = await deps.getCatalog();
  } catch (error) {
    deps.logger.warn('health check could not read the model catalog', { error, probe });
    return { id: 'vision', label, state: 'warn', detail: '暫時查不到模型目錄' };
  }
  if (findVisionModel(catalog, provider, model)) {
    return {
      id: 'vision',
      label,
      state: 'ok',
      detail: '模型可用；變更需重啟 DSH 才套用到運行中的 bot'
    };
  }
  return { id: 'vision', label, state: 'error', detail: `模型目錄找不到 ${provider} / ${model}` };
}

async function checkContainer(deps: HealthDeps, probe: boolean): Promise<HealthCheck> {
  const label = '容器';
  try {
    if (probe) await deps.reprobeContainer();
    const status = deps.getContainerStatus();
    if (status === undefined) {
      return { id: 'container', label, state: 'warn', detail: '容器服務尚未就緒' };
    }
    if (!status.available) {
      return {
        id: 'container',
        label,
        state: 'error',
        detail: status.error ?? '沒有可用的 Podman 或 Docker'
      };
    }
    const engine = status.engine;
    return {
      id: 'container',
      label,
      state: 'ok',
      detail: engine === undefined
        ? '可用'
        : `${engine.kind}${engine.rootless ? '（rootless）' : '（rootful）'}`
    };
  } catch (error) {
    return {
      id: 'container',
      label,
      state: 'error',
      detail: error instanceof Error ? error.message : String(error)
    };
  }
}

async function buildReport(
  deps: HealthDeps,
  settings: DiscordPluginSettings,
  options: HealthOptions
): Promise<HealthReport> {
  const [video, vision, container] = await Promise.all([
    checkVideo(deps, settings, options.probe),
    checkVision(deps, settings, options.probe),
    checkContainer(deps, options.probe)
  ]);
  const checks = [video, vision, container];
  return { ok: checks.every((check) => check.state !== 'error'), checks };
}

export function createHealthCollector(deps: HealthDeps): HealthCollector {
  const cache = new Map<string, { at: number; value: Promise<HealthReport> }>();
  const now = deps.now ?? Date.now;

  return {
    collect(options: HealthOptions): Promise<HealthReport> {
      const settings = deps.getSettings();
      const key = [
        options.probe ? '1' : '0',
        settings.videoPackage,
        settings.visionProvider,
        settings.visionModel
      ].join('|');
      const hit = cache.get(key);
      if (hit !== undefined && now() - hit.at < CACHE_TTL_MS) return hit.value;
      const value = buildReport(deps, settings, options);
      cache.set(key, { at: now(), value });
      value.catch(() => {
        cache.delete(key);
      });
      return value;
    }
  };
}
