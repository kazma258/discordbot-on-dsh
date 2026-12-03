import type { LogLevel } from './logger.js';
import type { ModelSelection } from './types.js';

export interface VideoJobConfig {
  /** npm spec run through npx, e.g. mcp-video-analyzer@0.11.0. */
  readonly packageSpec: string;
  readonly cacheDir: string;
  readonly binDir: string;
  readonly cookiesFile: string;
  /** Scratch directory for analyzer jobs and downloaded frames. */
  readonly jobsDir: string;
  readonly maxFrames: number;
  readonly timeoutMs: number;
  readonly maxDurationSec: number;
  readonly maxEvidenceChars: number;
  readonly ocrLanguage: string;
  readonly maxConcurrent: number;
  readonly maxQueue: number;
}

export interface VisionSettings {
  /** Multi-modal provider/model used only for background image analysis. */
  readonly provider: string;
  readonly model: string;
}

export interface WakeSettings {
  /** 安靜窗：最後一則事件後多久沒有新訊息才喚醒模型。 */
  readonly quietMs: number;
  /** 最大延遲：從第一則待處理事件起算，最多等这么久一定喚醒。 */
  readonly maxDelayMs: number;
}

export interface DiscordPluginConfig {
  readonly discordToken: string;
  readonly presetId: string;
  readonly replyTimeoutMs: number;
  readonly speechCooldownMs: number;
  /** Discord user id allowed to run management commands without Administrator. */
  readonly ownerUserId?: string;
  readonly modelSelection?: ModelSelection;
  readonly commandStatusPath?: string;
  /** Rendered application-emoji catalog for the preset's prompt variable. */
  readonly emojiIndexPath: string;
  /** Persisted pending events and per-channel watermarks. */
  readonly wakeStatePath: string;
  /** Quiet-window and maximum-delay settings for the wake scheduler. */
  readonly wake: WakeSettings;
  /** Max messages to backfill per channel after a restart; 0 disables. */
  readonly backfillLimit: number;
  /** Optional vision model for background image analysis; absent disables it. */
  readonly vision?: VisionSettings;
  readonly videoJobs?: VideoJobConfig;
}

/** Shape of the plugin row's non-secret config in cordis.patch.yml. */
export interface DiscordPluginSettings {
  readonly preset: string;
  readonly provider: string;
  readonly model: string;
  readonly reasoningEffort: string;
  readonly replyTimeoutMs: number;
  readonly speechCooldownMs: number;
  readonly logLevel: LogLevel;
  /** DSH profile `ownerUserId`: may run management commands without Administrator. */
  readonly ownerUserId: string;
  /** Settings-card value: npm package or `owner/repo`; '' disables video. */
  readonly videoPackage: string;
  /** Quiet window before a wake batch is handed to the model. */
  readonly wakeQuietMs: number;
  /** Hard cap on how long a batch may wait before waking. */
  readonly wakeMaxDelayMs: number;
  /** Max messages to backfill per channel after a restart; 0 disables. */
  readonly backfillLimit: number;
  /** Multi-modal provider used for background image analysis; '' disables. */
  readonly visionProvider: string;
  /** Multi-modal model used for background image analysis; '' disables. */
  readonly visionModel: string;
  /** Discord user ids allowed to DM the bot; empty disables DMs. */
  readonly dmUserIds: readonly string[];
}

const USER_ID = /^\d{17,20}$/;

/** Allowed DM authors: each id is validated whole, including ownerUserId. */
export function dmAllowlistOf(settings: DiscordPluginSettings): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const id of settings.dmUserIds) {
    if (USER_ID.test(id)) ids.add(id);
  }
  if (USER_ID.test(settings.ownerUserId)) ids.add(settings.ownerUserId);
  return ids;
}
