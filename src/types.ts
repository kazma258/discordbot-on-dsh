export interface IncomingDiscordMessage {
  readonly guildId: string;
  readonly guildName: string;
  readonly channelId: string;
  readonly channelName: string;
  readonly messageId: string;
  readonly authorId: string;
  readonly authorName: string;
  readonly createdAt: Date;
  readonly text: string;
  readonly replyRequired: boolean;
  /** Optional messages are recorded during cooldown without producing a reply. */
  readonly cooldownActive?: boolean;
  /** True for a direct message; guildId then carries the author's user id. */
  readonly direct?: boolean;
  /** Delivery result of the previous bot reply, for the next model turn. */
  readonly deliveryNote?: string;
  /** Optional JPEG/PNG frames for a background video result. */
  readonly imageParts?: readonly ImagePromptPart[];
}

export type ImagePromptMediaType = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';

export interface ImagePromptPart {
  readonly type: 'image';
  readonly mediaType: ImagePromptMediaType;
  /** Canonical base64 bytes accepted by DSH's prompt admission. */
  readonly data: string;
  readonly name?: string;
}

export type PromptContentPart =
  | { readonly type: 'text'; readonly text: string }
  | ImagePromptPart;

export interface MessageHandler {
  /** Returns the final reply text, or null/empty when no reply should be sent. */
  onMessage(message: IncomingDiscordMessage): Promise<string | null>;
}

/** Read-only description of the DSH session bound to one Discord channel. */
export interface ChannelSessionInfo {
  readonly sessionId: string;
  readonly preset: string;
  readonly cwd: string;
  /** Epoch milliseconds of the last mapped session touch. */
  readonly updatedAt: number;
  /** True when a live session-event subscription exists for the channel. */
  readonly connected: boolean;
}

export interface ChannelErrorInfo {
  /** ISO timestamp of the failure. */
  readonly at: string;
  readonly message: string;
}

/** Snapshot for the administrator `/status` command; never mutates state. */
export interface ChannelRuntimeSnapshot {
  readonly session?: ChannelSessionInfo;
  readonly lastError?: ChannelErrorInfo;
  /** True while a DSH turn is waiting for this guild. */
  readonly pending: boolean;
}

/**
 * Administrator-only controls a backend exposes to the Discord bridge.
 * Management commands run on the bridge side and never go through the model.
 */
export interface GuildAdminBackend extends MessageHandler {
  /**
   * Drop the guild -> session mapping and retire the live connection.
   * DSH session data is kept; the next message creates a fresh session.
   * Returns true when the guild had anything to reset.
   */
  resetGuild(guildId: string): boolean;
  guildSnapshot(guildId: string): ChannelRuntimeSnapshot;
}

export interface ModelSelection {
  readonly provider: string;
  readonly model: string;
  readonly reasoningEffort?: string;
}

/** The subset of DSH's sessionController service the Discord plugin needs. */
export interface SessionControllerLike {
  create(request: { cwd: string; agentPreset: string }): Promise<{
    sessionId: string;
    agentPreset?: string;
  }>;

  prompt(
    request: {
      requestId: string;
      sessionId: string;
      mode: 'queue';
      content: readonly PromptContentPart[];
    },
    signal?: AbortSignal
  ): Promise<unknown>;

  selectModel?(request: {
    sessionId: string;
    provider: string;
    model: string;
    reasoningEffort?: string;
  }): Promise<unknown>;

  rename?(request: { sessionId: string; title: string }): Promise<unknown>;

  cancel?(request: { sessionId: string }): Promise<unknown>;

  modelCatalog?(): Promise<unknown>;
}

export interface SessionEventLike {
  readonly type: string;
  readonly data?: {
    readonly turn?: number;
    readonly reason?: string;
    readonly message?: {
      readonly content?: readonly { readonly type?: string; readonly text?: string }[];
    };
    readonly [key: string]: unknown;
  };
  readonly [key: string]: unknown;
}

export type SessionEventHandler = (event: SessionEventLike) => void;

/** Subscribe to live session/event traffic for one session; returns an unsubscribe. */
export type SessionEventSubscriber = (
  sessionId: string,
  handler: SessionEventHandler
) => () => void;
