import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import {
  ChannelType,
  Client,
  Events,
  GatewayIntentBits,
  Partials,
  type ChatInputCommandInteraction,
  type Guild,
  type GuildTextBasedChannel,
  type Interaction,
  type DMChannel,
  type Message,
  type TextBasedChannel,
  type User
} from 'discord.js';

import type { ChannelAccessStore } from './access.js';
import {
  allCommandBuilders,
  buildResetReply,
  buildSilentReply,
  buildStatusMessage,
  canManageChannel,
  isAccessCommandName,
  isAdminCommandName,
  isAdministrator,
  resolveAccessMode,
  type AdminCommandName,
  type StatusSnapshot
} from './commands.js';
import type { DiscordPluginConfig } from './config.js';
import { backfillGuild, type BackfillChannelLike } from './backfill.js';
import { ImageJobManager, type ImageAnalysisResult, type ImageJob } from './image/jobs.js';
import { extractImageUrls } from './image/links.js';
import type { Logger } from './logger.js';
import type { ChannelModeStore } from './mode.js';
import {
  formatDiscordMessage,
  speakerName,
  type MessageMedia,
  type ReplyTarget
} from './normalize.js';
import { classifyMessage, shouldDeliverReply } from './policy.js';
import { sendReply, type SendableChannel } from './sender.js';
import { APPLICATION_EMOJI_NOTES } from './emoji-catalog.js';
import {
  applicationEmojiPrompt,
  buildApplicationEmojiMap,
  type ApplicationEmojiInfo
} from './emoji.js';
import {
  buildGuildEmojiMap,
  guildEmojiPromptLines,
  renderEmojiText,
  type GuildEmojiInfo,
  type GuildEmojiSource
} from './guild-emojis.js';
import { formatWakeSnapshot } from './prompt.js';
import { formatGuildSessionTitle } from './title.js';
import { WakeStateStore, type WakeEvent } from './wake-state.js';
import { WakeScheduler } from './wake-scheduler.js';
import type { GuildAdminBackend, IncomingDiscordMessage } from './types.js';
import { VideoAnalyzer, type VideoAnalysis } from './video/analyzer.js';
import { VideoJobManager, type VideoJob } from './video/jobs.js';
import { extractVideoLink } from './video/links.js';

type SendableTextChannel = DMChannel | GuildTextBasedChannel;

function displayName(user: Pick<User, 'globalName' | 'username'>): string {
  return user.globalName ?? user.username;
}

export const TAGGED_SILENT_FALLBACK = '？';

/** A wake batch is retried a few times before it is dropped to unblock the guild. */
const MAX_WAKE_RETRIES = 3;
const WAKE_RETRY_DELAY_MS = 5_000;

/** Prompt note for `/silent` channels: read the message, never answer it. */
export const SILENT_MODE_NOTE =
  '[靜默模式] 此頻道目前靜默：只記錄上下文，不要回覆；最終只輸出 [SILENT]。';

export type DeliveryStatus = 'sent' | 'unsent' | 'failed';

/**
 * Tell the model whether its previous visible reply reached Discord. The
 * assistant message already exists in the session log, so without this
 * receipt a cooldown-suppressed reply looks as if the user saw it.
 */
export function formatDeliveryStatus(
  status: DeliveryStatus | undefined
): string | undefined {
  if (status === 'sent') {
    return '[發送狀態] 上一則回覆已送到 Discord；使用者能看到它。';
  }
  if (status === 'unsent') {
    return '[發送狀態] 上一則回覆沒有送到 Discord（發言冷卻）；使用者沒有看到它。不要假設使用者看過它。';
  }
  if (status === 'failed') {
    return '[發送狀態] 上一則回覆傳送失敗；使用者沒有看到它。';
  }
  return undefined;
}

/**
 * The speech cooldown only suppresses optional replies. Required replies
 * (mentions and replies to the bot) always bypass the cooldown.
 */
export function isOptionalReplyCoolingDown(
  lastSpokenAt: number | undefined,
  now: number,
  cooldownMs: number
): boolean {
  return (
    cooldownMs > 0 &&
    lastSpokenAt !== undefined &&
    now - lastSpokenAt < cooldownMs
  );
}

/**
 * An optional reply is sent whenever the model produced text; an empty/[SILENT]
 * reply stays silent. A required (tag/reply) turn always produces something,
 * falling back to a minimal acknowledgement if the model stayed silent.
 */
export function outboundReply(
  reply: string | null,
  replyRequired: boolean
): string | null {
  const text = typeof reply === 'string' ? reply.trim() : '';
  if (text !== '') return text;
  return replyRequired ? TAGGED_SILENT_FALLBACK : null;
}

export class DiscordBridge {
  private readonly client: Client;
  private readonly lastSpokenAt = new Map<string, number>();
  private readonly deliveryStatus = new Map<string, DeliveryStatus>();
  private applicationEmojis = new Map<string, ApplicationEmojiInfo>();
  private applicationEmojiPromptText?: string;
  private guildEmojis = new Map<string, GuildEmojiInfo>();
  private readonly wakeState: WakeStateStore;
  private readonly wakeScheduler: WakeScheduler;
  private readonly wakeFailures = new Map<string, number>();
  private backfillGateOpen = true;
  private readonly videoJobs?: VideoJobManager;
  private readonly commandStatus: Record<
    string,
    { at: string; commands: Record<string, { status: string; error?: string }> }
  > = {};

  constructor(
    private readonly config: DiscordPluginConfig,
    private readonly handler: GuildAdminBackend,
    private readonly access: ChannelAccessStore,
    private readonly modes: ChannelModeStore,
    private readonly logger: Logger,
    private readonly imageJobs?: ImageJobManager,
    private readonly dmAllowlist: () => ReadonlySet<string> = () => new Set()
  ) {
    const video = config.videoJobs;
    if (video !== undefined) {
      this.videoJobs = new VideoJobManager({
        analyzer: new VideoAnalyzer({
          packageSpec: video.packageSpec,
          cacheDir: video.cacheDir,
          binDir: video.binDir,
          cookiesFile: video.cookiesFile,
          jobsDir: video.jobsDir,
          logger,
          maxFrames: video.maxFrames,
          timeoutMs: video.timeoutMs,
          maxDurationSec: video.maxDurationSec,
          maxEvidenceChars: video.maxEvidenceChars,
          ocrLanguage: video.ocrLanguage
        }),
        logger,
        maxConcurrent: video.maxConcurrent,
        maxQueue: video.maxQueue,
        onComplete: (job, result) => this.deliverVideoResult(job, result)
      });
    }

    this.wakeState = new WakeStateStore(config.wakeStatePath, logger);
    this.wakeState.load();
    this.wakeScheduler = new WakeScheduler({ window: config.wake });

    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.DirectMessages,
        GatewayIntentBits.MessageContent
      ],
      partials: [Partials.Channel]
    });

    this.client.on(Events.MessageCreate, (message) => {
      void this.handleMessage(message).catch((error) => {
        this.logger.error('message handling failed', {
          messageId: message.id,
          channelId: message.channelId,
          error
        });
      });
    });

    this.client.on(Events.GuildCreate, (guild) => {
      void this.registerCommands(guild);
    });

    this.client.on(Events.InteractionCreate, (interaction) => {
      void this.handleInteraction(interaction).catch((error) => {
        this.logger.error('interaction handling failed', { error });
      });
    });

    this.client.on(Events.Error, (error) => {
      this.logger.error('Discord client error', { error });
    });

    this.client.once(Events.ClientReady, (client) => {
      this.logger.info('Discord connected', { user: client.user.tag });
      void this.loadApplicationEmojis();
      void this.registerCommandsForAllGuilds();
      void this.initializeWake();
    });
  }

  async start(): Promise<void> {
    await this.client.login(this.config.discordToken);
  }

  private async loadApplicationEmojis(): Promise<void> {
    try {
      const application = this.client.application;
      if (!application) return;
      const fetched = await application.emojis.fetch();
      this.applicationEmojis = buildApplicationEmojiMap(fetched.values(), APPLICATION_EMOJI_NOTES);
      this.applicationEmojiPromptText = applicationEmojiPrompt(this.applicationEmojis);
      await this.loadGuildEmojis();
      this.writeEmojiIndex();
      this.logger.info('loaded application emojis', {
        count: this.applicationEmojis.size,
        described: [...this.applicationEmojis.values()].filter((emoji) => emoji.localNote).length,
        guildEmojis: this.guildEmojis.size
      });
    } catch (error) {
      this.logger.warn('failed to load application emojis', { error });
    }
  }

  /**
   * Collect the emojis of every guild the bot is in. A failed fetch for one
   * guild must not hide the others, so each guild is fetched independently.
   */
  private async loadGuildEmojis(): Promise<void> {
    const sources: GuildEmojiSource[] = [];
    for (const guild of this.client.guilds.cache.values()) {
      try {
        const emojis = await guild.emojis.fetch();
        sources.push({
          guildId: guild.id,
          emojis: [...emojis.values()].map((emoji) => ({
            id: emoji.id,
            name: emoji.name,
            animated: emoji.animated,
            available: emoji.available
          }))
        });
      } catch (error) {
        this.logger.debug('could not fetch guild emojis', { guildId: guild.id, error });
      }
    }
    this.guildEmojis = buildGuildEmojiMap(sources);
  }

  /**
   * Publish the rendered catalogs for the preset's prompt-variable row. That
   * row injects one copy per model request, so the catalogs must not ride on
   * user messages, where they would accumulate in session history.
   */
  private writeEmojiIndex(): void {
    try {
      const lines: string[] = [];
      if (this.applicationEmojiPromptText !== undefined) {
        lines.push(this.applicationEmojiPromptText);
      }
      const guild = guildEmojiPromptLines(this.guildEmojis);
      if (guild.lines.length > 0) {
        lines.push('[可用伺服器表情]', ...guild.lines);
        if (guild.truncated) lines.push('（伺服器 emoji 只列出部分。）');
      }
      mkdirSync(dirname(this.config.emojiIndexPath), { recursive: true });
      writeFileSync(this.config.emojiIndexPath, lines.length === 0 ? '' : `${lines.join('\n')}\n`, {
        encoding: 'utf8',
        mode: 0o600
      });
    } catch (error) {
      this.logger.warn('failed to write emoji index', { error });
    }
  }

  /**
   * Restore pending events on startup and backfill what arrived while offline.
   * The scheduler stays closed until backfill finishes, so no wake can advance
   * a channel's watermark past an older offline message.
   */
  private async initializeWake(): Promise<void> {
    if (this.config.backfillLimit <= 0) return;
    this.backfillGateOpen = false;
    try {
      for (const guild of this.client.guilds.cache.values()) {
        const channels: BackfillChannelLike<Message>[] = [];
        for (const channelId of this.access.enabledChannels()) {
          const channel = guild.channels.cache.get(channelId);
          if (channel !== undefined && channel.isTextBased()) {
            channels.push(channel as unknown as BackfillChannelLike<Message>);
          }
        }
        if (channels.length === 0) continue;
        const result = await backfillGuild<Message>({
          guildId: guild.id,
          channels,
          watermark: (channelId) => this.wakeState.watermark(guild.id, channelId),
          toEvent: (message, channel) => this.toBackfillEvent(guild.id, message, channel.name),
          maxMessages: this.config.backfillLimit,
          logger: this.logger
        });
        for (const event of result.events) this.wakeState.add(event);
        if (result.skippedOld > 0) {
          this.logger.warn('backfill skipped messages older than the retention window', {
            guildId: guild.id,
            skipped: result.skippedOld
          });
        }
        for (const warning of result.warnings) {
          this.logger.warn('backfill warning', { guildId: guild.id, warning });
        }
      }
    } catch (error) {
      this.logger.warn('backfill failed; continuing with live events only', { error });
    } finally {
      this.backfillGateOpen = true;
    }

    for (const guild of this.client.guilds.cache.values()) {
      if (this.wakeState.pendingCount(guild.id) > 0) {
        this.wakeScheduler.note(guild.id, { replyRequired: false }, () => {
          void this.flushGuild(guild.id);
        });
      }
    }
    this.logger.info('wake backfill complete');
  }

  /** Rebuild a WakeEvent from an offline message (no reference fetch on purpose). */
  private async toBackfillEvent(
    guildId: string,
    message: Message,
    channelName: string
  ): Promise<WakeEvent | null> {
    if (message.author.bot || message.system || message.guildId !== guildId) return null;
    if (!this.access.isEnabled(message.channelId)) return null;

    const botId = this.client.user?.id;
    const mentionedBot = botId
      ? message.mentions.users.has(botId) || new RegExp(`<@!?${botId}>`).test(message.content)
      : false;
    const repliedToBot = botId !== undefined && message.mentions.repliedUser?.id === botId;
    const decision = classifyMessage({
      guildId,
      channelId: message.channelId,
      authorIsBot: false,
      mentionedBot,
      repliedToBot,
      accessEnabled: true
    });
    if (decision.action === 'ignore') return null;

    const repliedUser = message.mentions.repliedUser;
    const replyTo =
      repliedUser === null || repliedUser === undefined
        ? null
        : { authorName: displayName(repliedUser), authorId: repliedUser.id };
    const mentions = new Map<string, string>();
    for (const user of message.mentions.users.values()) {
      mentions.set(user.id, this.promptName(user));
    }
    const authorName = message.member?.displayName ?? displayName(message.author);
    const text = formatDiscordMessage({
      authorName,
      authorId: message.author.id,
      createdAt: message.createdAt,
      messageId: message.id,
      content: message.content,
      replyTo,
      media: this.mediaOf(message),
      mentions
    });
    return {
      guildId,
      channelId: message.channelId,
      channelName,
      messageId: message.id,
      authorId: message.author.id,
      authorName,
      createdAt: message.createdAt.toISOString(),
      text,
      replyRequired: decision.replyRequired
    };
  }

  async stop(): Promise<void> {
    this.wakeScheduler.cancelAll();
    this.videoJobs?.dispose();
    await this.client.destroy();
  }

  private async registerCommandsForAllGuilds(): Promise<void> {
    for (const guild of this.client.guilds.cache.values()) {
      await this.registerCommands(guild);
    }
  }

  private async registerCommands(guild: Guild): Promise<void> {
    try {
      const existing = await guild.commands.fetch();
      for (const builder of allCommandBuilders()) {
        const name = builder.name;
        if (existing.some((command) => command.name === name)) {
          this.recordCommandStatus(guild.id, name, 'existing');
          continue;
        }
        try {
          await guild.commands.create(builder);
          this.recordCommandStatus(guild.id, name, 'created');
          this.logger.info('registered Discord command', {
            guildId: guild.id,
            name
          });
        } catch (error) {
          this.recordCommandStatus(guild.id, name, 'error', error);
          this.logger.warn('failed to register Discord command', {
            guildId: guild.id,
            name,
            error
          });
        }
      }
    } catch (error) {
      this.recordCommandStatus(guild.id, '*', 'fetch-error', error);
      this.logger.warn('failed to inspect guild commands', {
        guildId: guild.id,
        error
      });
    }
  }

  private recordCommandStatus(
    guildId: string,
    name: string,
    status: string,
    error?: unknown
  ): void {
    const path = this.config.commandStatusPath;
    if (!path) return;
    const entry = this.commandStatus[guildId] ?? { at: '', commands: {} };
    entry.at = new Date().toISOString();
    entry.commands[name] = {
      status,
      ...(error === undefined
        ? {}
        : { error: error instanceof Error ? error.message : String(error) })
    };
    this.commandStatus[guildId] = entry;
    try {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(
        path,
        JSON.stringify({ at: new Date().toISOString(), guilds: this.commandStatus }, null, 2) +
          '\n',
        { encoding: 'utf8', mode: 0o600 }
      );
    } catch {
      // Diagnostics must never affect Discord handling.
    }
  }

  private async handleInteraction(interaction: Interaction): Promise<void> {
    if (!interaction.isChatInputCommand()) return;
    const name = interaction.commandName;
    if (isAccessCommandName(name)) {
      await this.handleAccessCommand(interaction);
      return;
    }
    if (isAdminCommandName(name)) {
      await this.handleAdminCommand(interaction, name);
    }
  }

  private async handleAccessCommand(
    interaction: ChatInputCommandInteraction
  ): Promise<void> {
    if (!interaction.inGuild() || !interaction.channelId) {
      await interaction.reply({ content: '這個指令只能在伺服器頻道使用。', ephemeral: true });
      return;
    }
    if (!isAdministrator(interaction.memberPermissions)) {
      await interaction.reply({ content: '只有管理員可以切換讀取權限。', ephemeral: true });
      return;
    }
    const mode = resolveAccessMode(interaction.options.getString('mode'));
    if (mode === null) {
      await interaction.reply({ content: 'mode 只能是 on 或 off。', ephemeral: true });
      return;
    }
    this.access.setEnabled(interaction.channelId, mode === 'on');
    await interaction.reply({
      content: mode === 'on' ? '已開啟此頻道的讀取。' : '已關閉此頻道的讀取。',
      ephemeral: true
    });
    this.logger.info('channel access changed', {
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      mode,
      userId: interaction.user.id
    });
  }

  /**
   * Management commands are executed by the bridge, not by the model: a member
   * cannot talk the bot into resetting a session or muting a channel.
   */
  private async handleAdminCommand(
    interaction: ChatInputCommandInteraction,
    name: AdminCommandName
  ): Promise<void> {
    if (!interaction.inGuild() || !interaction.channelId) {
      await interaction.reply({ content: '這個指令只能在伺服器頻道使用。', ephemeral: true });
      return;
    }
    const allowed = canManageChannel({
      userId: interaction.user.id,
      isAdministrator: isAdministrator(interaction.memberPermissions),
      ...(this.config.ownerUserId === undefined
        ? {}
        : { ownerUserId: this.config.ownerUserId })
    });
    if (!allowed) {
      await interaction.reply({
        content: '只有管理員或設定的擁有者可以使用管理命令。',
        ephemeral: true
      });
      return;
    }

    const channelId = interaction.channelId;
    const guildId = interaction.guildId ?? '';

    if (name === 'reset') {
      const hadSession = this.handler.resetGuild(guildId);
      // Pending events are dropped, but their watermarks stay so a reset does
      // not replay everything the model already saw.
      this.wakeState.clearGuild(guildId);
      this.wakeScheduler.cancel(guildId);
      this.wakeFailures.delete(guildId);
      // The next session must not inherit this channel's cooldown receipts.
      this.lastSpokenAt.delete(channelId);
      this.deliveryStatus.delete(channelId);
      await interaction.reply({ content: buildResetReply(hadSession), ephemeral: true });
      this.logger.info('guild session reset requested', {
        guildId,
        channelId,
        userId: interaction.user.id,
        hadSession
      });
      return;
    }

    if (name === 'status') {
      const snapshot = this.handler.guildSnapshot(guildId);
      const modelSelection = this.config.modelSelection;
      const status: StatusSnapshot = {
        accessEnabled: this.access.isEnabled(channelId),
        silent: this.modes.isSilent(channelId),
        preset: this.config.presetId,
        speechCooldownMs: this.config.speechCooldownMs,
        pending: snapshot.pending,
        ...(snapshot.session === undefined
          ? {}
          : {
              sessionId: snapshot.session.sessionId,
              sessionTitle: formatGuildSessionTitle(
                interaction.guild?.name,
                guildId
              ),
              sessionUpdatedAt: snapshot.session.updatedAt,
              connected: snapshot.session.connected
            }),
        ...(snapshot.lastError === undefined ? {} : { lastError: snapshot.lastError }),
        ...(modelSelection === undefined
          ? {}
          : {
              provider: modelSelection.provider,
              model: modelSelection.model,
              ...(modelSelection.reasoningEffort === undefined
                ? {}
                : { reasoningEffort: modelSelection.reasoningEffort })
            })
      };
      await interaction.reply({ content: buildStatusMessage(status), ephemeral: true });
      return;
    }

    const silent = name === 'silent';
    this.modes.setSilent(channelId, silent);
    await interaction.reply({ content: buildSilentReply(silent), ephemeral: true });
    this.logger.info('channel silent mode changed', {
      guildId: interaction.guildId,
      channelId,
      silent,
      userId: interaction.user.id
    });
  }

  private channelName(
    channel: ChatInputCommandInteraction['channel'],
    fallback: string
  ): string {
    if (channel === null) return fallback;
    return 'name' in channel && typeof channel.name === 'string' ? channel.name : fallback;
  }

  /** The bot's own mention reads as 「你」 so the name never triggers the persona. */
  private promptName(user: Pick<User, 'id' | 'globalName' | 'username'>): string {
    return speakerName(user, this.client.user?.id);
  }

  private async isReplyToBot(message: Message): Promise<boolean> {
    if (!message.reference) return false;
    const botId = this.client.user?.id;
    if (!botId) return false;

    if (message.mentions.repliedUser) {
      return message.mentions.repliedUser.id === botId;
    }

    try {
      const referenced = await message.fetchReference();
      return referenced.author.id === botId;
    } catch (error) {
      this.logger.debug('could not fetch referenced message', {
        messageId: message.id,
        error
      });
      return false;
    }
  }

  private async resolveReplyTarget(message: Message): Promise<ReplyTarget | null> {
    if (!message.reference) return null;

    const repliedUser = message.mentions.repliedUser;
    if (repliedUser) {
      return { authorName: this.promptName(repliedUser), authorId: repliedUser.id };
    }

    try {
      const referenced = await message.fetchReference();
      return {
        authorName: this.promptName(referenced.author),
        authorId: referenced.author.id
      };
    } catch {
      return {
        authorName: '未知使用者',
        authorId: message.reference.messageId ?? 'unknown'
      };
    }
  }

  private mediaOf(message: Message): MessageMedia {
    const images = message.attachments.filter(
      (attachment) => attachment.contentType?.startsWith('image/') ?? false
    ).size;
    const videos = message.attachments
      .filter((attachment) => attachment.contentType?.startsWith('video/') ?? false)
      .map((attachment) => attachment.url);
    const files = Math.max(0, message.attachments.size - images - videos.length);

    return {
      stickers: message.stickers.size,
      images,
      videos,
      files
    };
  }

  private async handleMessage(message: Message): Promise<void> {
    if (message.author.bot || message.system) return;
    if (!message.inGuild()) {
      await this.handleDirectMessage(message);
      return;
    }

    const guildId = message.guildId;
    if (!guildId) return;

    if (!this.access.isEnabled(message.channelId)) return;

    // `/silent` keeps forwarding messages so DSH keeps the context, but the
    // bridge drops the reply. Reading is still on; only delivery is muted.
    const silent = this.modes.isSilent(message.channelId);

    const botId = this.client.user?.id;
    const mentionedBot = botId
      ? message.mentions.users.has(botId) ||
        new RegExp(`<@!?${botId}>`).test(message.content)
      : false;
    const repliedToBot = await this.isReplyToBot(message);
    const guildName = message.guild?.name ?? guildId;
    const channelName =
      'name' in message.channel && typeof message.channel.name === 'string'
        ? message.channel.name
        : message.channelId;

    const decision = classifyMessage({
      guildId,
      channelId: message.channelId,
      authorIsBot: message.author.bot,
      mentionedBot,
      repliedToBot,
      accessEnabled: true
    });

    if (decision.action === 'ignore') return;

    const replyTo = await this.resolveReplyTarget(message);
    const mentions = new Map<string, string>();
    for (const user of message.mentions.users.values()) {
      mentions.set(user.id, this.promptName(user));
    }

    const authorName = message.member?.displayName ?? displayName(message.author);
    const text = formatDiscordMessage({
      authorName,
      authorId: message.author.id,
      createdAt: message.createdAt,
      messageId: message.id,
      content: message.content,
      replyTo,
      media: this.mediaOf(message),
      mentions
    });

    const videoAttachment = message.attachments.find(
      (attachment) => attachment.contentType?.startsWith('video/') ?? false
    );
    const videoLink =
      extractVideoLink(message.content) ??
      (videoAttachment ? { site: 'direct' as const, url: videoAttachment.url } : null);
    if (videoLink !== null && this.videoJobs !== undefined) {
      const outcome = this.videoJobs.enqueue({
        id: message.id,
        message,
        link: videoLink,
        normalizedText: text,
        originalContent: message.content,
        authorName,
        guildName,
        channelName,
        createdAt: message.createdAt
      });
      if (outcome === 'queued') {
        this.logger.info('video message moved to background analysis', {
          channelId: message.channelId,
          messageId: message.id,
          site: videoLink.site
        });
        void message.react('👀').catch((error: unknown) => {
          this.logger.debug('could not add video reaction', { messageId: message.id, error });
        });
      } else if (outcome === 'full') {
        await this.replyVideoQueueFull(message.channel as GuildTextBasedChannel, message.id);
      } else {
        this.logger.debug('duplicate video message ignored', { messageId: message.id });
      }
      return;
    }

    if (this.imageJobs !== undefined) {
      const imageUrls = this.collectImageUrls(message);
      if (imageUrls.length > 0) {
        const outcome = this.imageJobs.enqueue({
          id: message.id,
          message,
          urls: imageUrls,
          originalText: message.content,
          authorName,
          guildName,
          channelName,
          createdAt: message.createdAt
        });
        if (outcome === 'queued') {
          this.logger.info('image message moved to background analysis', {
            channelId: message.channelId,
            messageId: message.id,
            images: imageUrls.length
          });
          void message.react('👀').catch((error: unknown) => {
            this.logger.debug('could not add image reaction', { messageId: message.id, error });
          });
        } else if (outcome === 'full') {
          await this.replyImageQueueFull(message.channel as GuildTextBasedChannel, message.id);
        }
        return;
      }
    }

    let wakeText = text;
    if (this.imageJobs === undefined && this.collectImageUrls(message).length > 0) {
      wakeText +=
        '\n[圖片未分析] 這則訊息含圖片，但圖片分析未啟用（Vision Provider／Model 未設定）；你看不到圖片內容，不要假裝看過。';
    }

    const event: WakeEvent = {
      guildId,
      channelId: message.channelId,
      channelName,
      messageId: message.id,
      authorId: message.author.id,
      authorName,
      createdAt: message.createdAt.toISOString(),
      text: wakeText,
      // A silent channel must not force an answer, even on an @mention.
      replyRequired: silent ? false : decision.replyRequired
    };
    if (!this.wakeState.add(event)) {
      this.logger.debug('duplicate Discord event ignored', {
        channelId: message.channelId,
        messageId: message.id
      });
      return;
    }
    this.wakeScheduler.note(
      guildId,
      { replyRequired: event.replyRequired, gateClosed: !this.backfillGateOpen },
      () => {
        void this.flushGuild(guildId);
      }
    );
  }

  /** A DM from an allowlisted user: answer immediately, never through the wake batch. */
  private async handleDirectMessage(message: Message): Promise<void> {
    const fetched = await message.channel.fetch().catch((error: unknown) => {
      this.logger.warn('direct message channel could not be fetched', {
        channelId: message.channelId,
        error
      });
      return null;
    });
    if (fetched === null || fetched.type !== ChannelType.DM) return;
    const channel = fetched as SendableTextChannel;

    const authorId = message.author.id;
    if (!this.dmAllowlist().has(authorId)) {
      this.logger.info('direct message ignored', { authorId, channelId: message.channelId });
      return;
    }

    const authorName = displayName(message.author);
    const text = formatDiscordMessage({
      authorName,
      authorId,
      createdAt: message.createdAt,
      messageId: message.id,
      content: message.content,
      replyTo: null,
      media: this.mediaOf(message),
      mentions: new Map<string, string>()
    });

    const videoAttachment = message.attachments.find(
      (attachment) => attachment.contentType?.startsWith('video/') ?? false
    );
    const videoLink =
      extractVideoLink(message.content) ??
      (videoAttachment ? { site: 'direct' as const, url: videoAttachment.url } : null);
    if (videoLink !== null && this.videoJobs !== undefined) {
      const outcome = this.videoJobs.enqueue({
        id: message.id,
        message,
        link: videoLink,
        normalizedText: text,
        originalContent: message.content,
        authorName,
        guildName: 'DM',
        channelName: authorName,
        createdAt: message.createdAt
      });
      if (outcome === 'queued') {
        void message.react('👀').catch(() => undefined);
      } else if (outcome === 'full') {
        await this.replyVideoQueueFull(channel, message.id);
      }
      return;
    }

    if (this.imageJobs !== undefined) {
      const imageUrls = this.collectImageUrls(message);
      if (imageUrls.length > 0) {
        const outcome = this.imageJobs.enqueue({
          id: message.id,
          message,
          urls: imageUrls,
          originalText: message.content,
          authorName,
          guildName: 'DM',
          channelName: authorName,
          createdAt: message.createdAt
        });
        if (outcome === 'queued') {
          void message.react('👀').catch(() => undefined);
        } else if (outcome === 'full') {
          await this.replyImageQueueFull(channel, message.id);
        }
        return;
      }
    }

    let directText = text;
    if (this.imageJobs === undefined && this.collectImageUrls(message).length > 0) {
      directText +=
        '\n[圖片未分析] 這則訊息含圖片，但圖片分析未啟用（Vision Provider／Model 未設定）；你看不到圖片內容，不要假裝看過。';
    }

    const incoming: IncomingDiscordMessage = {
      guildId: authorId,
      guildName: 'DM',
      channelId: message.channelId,
      channelName: authorName,
      messageId: message.id,
      authorId,
      authorName,
      createdAt: message.createdAt,
      text: directText,
      replyRequired: true,
      cooldownActive: false,
      direct: true
    };

    let reply: string | null = null;
    try {
      reply = await this.handler.onMessage(incoming);
    } catch (error) {
      this.logger.warn('direct message prompt failed', { authorId, error });
      return;
    }

    const outbound = outboundReply(reply, true);
    if (outbound === null) return;
    const rendered = renderEmojiText(outbound, this.applicationEmojis, this.guildEmojis);
    try {
      await sendReply(this.asSendable(channel), rendered, { logger: this.logger });
      this.lastSpokenAt.set(message.channelId, Date.now());
      this.deliveryStatus.set(message.channelId, 'sent');
    } catch (error) {
      this.deliveryStatus.set(message.channelId, 'failed');
      this.logger.warn('direct reply failed', { channelId: message.channelId, error });
    }
  }

  /**
   * Hand one accumulated batch to the model. Events stay persisted until the
   * turn succeeds, so a crash inside the quiet window cannot lose messages.
   */
  private async flushGuild(guildId: string): Promise<void> {
    if (!this.backfillGateOpen) return;
    const events = this.collectPending(guildId);
    if (events.length === 0) return;

    const idsByChannel = new Map<string, string[]>();
    for (const event of events) {
      const ids = idsByChannel.get(event.channelId) ?? [];
      ids.push(event.messageId);
      idsByChannel.set(event.channelId, ids);
    }
    for (const [channelId, ids] of idsByChannel) {
      this.wakeState.markInFlight(guildId, channelId, ids);
    }

    const replyRequired = events.some((event) => event.replyRequired);
    const target = this.pickTarget(events, replyRequired);
    const guildName = this.client.guilds.cache.get(guildId)?.name ?? guildId;
    const incoming: IncomingDiscordMessage = {
      guildId,
      guildName,
      channelId: target.channelId,
      channelName: target.channelName,
      messageId: `wake:${guildId}:${events[events.length - 1]?.messageId ?? ''}`,
      authorId: 'bridge',
      authorName: 'bridge',
      createdAt: new Date(),
      text: formatWakeSnapshot(events),
      replyRequired,
      cooldownActive: this.modes.isSilent(target.channelId)
    };

    let reply: string | null = null;
    try {
      reply = await this.handler.onMessage(incoming);
    } catch (error) {
      this.handleWakeFailure(guildId, idsByChannel, error);
      return;
    }
    for (const [channelId, ids] of idsByChannel) {
      this.wakeState.commit(guildId, channelId, ids);
    }
    this.wakeFailures.delete(guildId);
    await this.deliverWakeReply(target.channelId, reply, replyRequired);
  }

  /** Read every pending event of a guild in time order. */
  private collectPending(guildId: string): WakeEvent[] {
    const events: WakeEvent[] = [];
    for (const channelId of this.wakeState.channels(guildId)) {
      events.push(...this.wakeState.pending(guildId, channelId));
    }
    return events.sort((left, right) => {
      if (left.createdAt === right.createdAt) return 0;
      return left.createdAt < right.createdAt ? -1 : 1;
    });
  }

  /**
   * One wake produces one reply to one channel: a required reply goes to the
   * last @-mention, otherwise the last non-silent channel wins.
   */
  private pickTarget(
    events: readonly WakeEvent[],
    replyRequired: boolean
  ): { channelId: string; channelName: string } {
    const last = events[events.length - 1];
    if (replyRequired) {
      const required = [...events].reverse().find((event) => event.replyRequired);
      if (required !== undefined) {
        return { channelId: required.channelId, channelName: required.channelName };
      }
    }
    const open = [...events].reverse().find((event) => !this.modes.isSilent(event.channelId));
    if (open !== undefined) {
      return { channelId: open.channelId, channelName: open.channelName };
    }
    return {
      channelId: last?.channelId ?? '',
      channelName: last?.channelName ?? ''
    };
  }

  private handleWakeFailure(
    guildId: string,
    idsByChannel: ReadonlyMap<string, readonly string[]>,
    error: unknown
  ): void {
    for (const [channelId, ids] of idsByChannel) {
      this.wakeState.release(guildId, channelId, ids);
    }
    const failures = (this.wakeFailures.get(guildId) ?? 0) + 1;
    this.wakeFailures.set(guildId, failures);
    this.logger.error('wake turn failed; events stay queued', {
      guildId,
      attempt: failures,
      error
    });
    if (failures > MAX_WAKE_RETRIES) {
      // One broken turn must not wedge the guild forever.
      for (const [channelId, ids] of idsByChannel) {
        this.wakeState.commit(guildId, channelId, ids);
      }
      this.wakeFailures.delete(guildId);
      return;
    }
    const timer = setTimeout(() => {
      void this.flushGuild(guildId);
    }, WAKE_RETRY_DELAY_MS);
    timer.unref();
  }

  private async deliverWakeReply(
    channelId: string,
    reply: string | null,
    replyRequired: boolean
  ): Promise<void> {
    const silent = this.modes.isSilent(channelId);
    const coolingDown =
      !replyRequired &&
      isOptionalReplyCoolingDown(
        this.lastSpokenAt.get(channelId),
        Date.now(),
        this.config.speechCooldownMs
      );
    const deliver = shouldDeliverReply({ silent, replyRequired, coolingDown });
    const outbound = deliver ? outboundReply(reply, replyRequired) : null;
    if (outbound === null) {
      if (!deliver && typeof reply === 'string' && reply.trim() !== '') {
        this.deliveryStatus.set(channelId, 'unsent');
      }
      this.logger.info(
        silent
          ? 'silent channel kept the reply out of Discord'
          : 'suppressed optional reply by speech cooldown',
        { channelId, cooldownMs: this.config.speechCooldownMs }
      );
      return;
    }

    const rendered = renderEmojiText(outbound, this.applicationEmojis, this.guildEmojis);
    if (replyRequired && (typeof reply !== 'string' || reply.trim() === '')) {
      this.logger.warn('wake batch required a reply; sending fallback', { channelId });
    }
    const channel = await this.client.channels.fetch(channelId).catch((error: unknown) => {
      this.logger.warn('wake reply target channel is not available', { channelId, error });
      return null;
    });
    if (channel === null || !channel.isTextBased()) return;
    try {
      await sendReply(this.asSendable(channel as GuildTextBasedChannel), rendered, {
        logger: this.logger
      });
    } catch (error) {
      this.deliveryStatus.set(channelId, 'failed');
      throw error;
    }
    this.lastSpokenAt.set(channelId, Date.now());
    this.deliveryStatus.set(channelId, 'sent');
  }

  /** Attachment images plus direct image links, capped at two. */
  private collectImageUrls(message: Message): string[] {
    const urls: string[] = [];
    for (const attachment of message.attachments.values()) {
      if (urls.length >= 2) break;
      if (!(attachment.contentType?.startsWith('image/') ?? false)) continue;
      if (!urls.includes(attachment.url)) urls.push(attachment.url);
    }
    for (const url of extractImageUrls(message.content, 2)) {
      if (urls.length >= 2) break;
      if (!urls.includes(url)) urls.push(url);
    }
    return urls.slice(0, 2);
  }

  private async replyImageQueueFull(
    channel: SendableTextChannel,
    replyToMessageId?: string
  ): Promise<void> {
    if (this.modes.isSilent(channel.id)) return;
    try {
      await sendReply(this.asSendable(channel), '圖片分析排隊已滿，請稍後再貼一次。', {
        logger: this.logger,
        ...(replyToMessageId === undefined ? {} : { replyToMessageId })
      });
    } catch (error) {
      this.logger.warn('failed to reply to a full image queue', { channelId: channel.id, error });
    }
  }

  /** Background vision result -> guild session -> reply on the original message. */
  async deliverImageResult(job: ImageJob, result: ImageAnalysisResult): Promise<void> {
    const direct = !job.message.inGuild();
    if (
      direct
        ? !this.dmAllowlist().has(job.message.author.id)
        : !this.access.isEnabled(job.message.channelId)
    ) {
      return;
    }
    const channel = job.message.channel as SendableTextChannel;

    const original = job.originalText.replace(/https?:\/\/\S+/gi, '[圖片連結]').trim();
    const body = result.ok ? result.text : `[圖片分析失敗] ${result.error ?? '未知錯誤'}`;
    const prompt = [
      '[圖片分析完成] 使用者剛剛貼的圖片已在背景分析完成。',
      `原始訊息：${original === '' ? '(只有圖片)' : original}`,
      body,
      result.ok
        ? '請用你的角色回覆這位使用者；不要提到背景工作、工具或分析流程。'
        : '請用一句話把失敗原因告訴使用者；不要假裝看過圖片，也不要編造內容。'
    ].join('\n');

    const incoming: IncomingDiscordMessage = {
      guildId: direct ? job.message.author.id : (job.message.guildId ?? ''),
      guildName: direct ? 'DM' : job.guildName,
      ...(direct ? { direct: true } : {}),
      channelId: job.message.channelId,
      channelName: job.channelName,
      messageId: `${job.id}:image`,
      authorId: job.message.author.id,
      authorName: job.authorName,
      createdAt: job.createdAt,
      text: prompt,
      replyRequired: true,
      cooldownActive: false
    };

    let reply: string | null = null;
    try {
      reply = await this.handler.onMessage(incoming);
    } catch (error) {
      this.logger.warn('image completion prompt failed', { messageId: job.id, error });
    }

    const text =
      typeof reply === 'string' && reply.trim() !== ''
        ? reply.trim()
        : result.ok
          ? '圖片分析完成，但這次沒有整理出內容。'
          : `圖片分析失敗：${result.error ?? '未知錯誤'}`;
    const rendered = renderEmojiText(text, this.applicationEmojis, this.guildEmojis);

    if (this.modes.isSilent(job.message.channelId)) {
      if (typeof reply === 'string' && reply.trim() !== '') {
        this.deliveryStatus.set(job.message.channelId, 'unsent');
      }
      this.logger.info('silent channel kept the image result out of Discord', {
        messageId: job.id
      });
      return;
    }

    try {
      await sendReply(this.asSendable(channel), rendered, {
        logger: this.logger,
        replyToMessageId: job.message.id
      });
      this.lastSpokenAt.set(job.message.channelId, Date.now());
      this.deliveryStatus.set(job.message.channelId, 'sent');
      this.logger.info('image result delivered', {
        messageId: job.id,
        channelId: job.message.channelId,
        chars: rendered.length
      });
    } catch (error) {
      this.deliveryStatus.set(job.message.channelId, 'failed');
      this.logger.error('failed to deliver image result', {
        messageId: job.id,
        channelId: job.message.channelId,
        error
      });
    }
  }

  private async replyVideoQueueFull(
    channel: SendableTextChannel,
    replyToMessageId?: string
  ): Promise<void> {
    if (this.modes.isSilent(channel.id)) return;
    try {
      await sendReply(this.asSendable(channel), '影片分析排隊已滿，請稍後再貼一次。', {
        logger: this.logger,
        ...(replyToMessageId === undefined ? {} : { replyToMessageId })
      });
    } catch (error) {
      this.logger.warn('failed to report full video queue', { channelId: channel.id, error });
    }
  }

  private async deliverVideoResult(job: VideoJob, result: VideoAnalysis): Promise<void> {
    const direct = !job.message.inGuild();
    if (
      direct
        ? !this.dmAllowlist().has(job.message.author.id)
        : !this.access.isEnabled(job.message.channelId)
    ) {
      this.logger.debug('video result skipped; access denied', {
        channelId: job.message.channelId,
        messageId: job.id
      });
      return;
    }

    const channel = job.message.channel as SendableTextChannel;

    const original = job.originalContent.replace(/https?:\/\/\S+/gi, '[影片連結]').trim();
    const body = result.ok
      ? result.evidenceText
      : `[影片分析失敗] ${result.error ?? '未知錯誤'}`;
    const prompt = [
      '[影片分析完成] 使用者剛剛貼的影片已在背景分析完成。',
      `原始訊息：${original === '' ? '(只有影片連結)' : original}`,
      body,
      '請用你的角色回覆這位使用者；用 [mm:ss] 標出時間；不要提到背景工作、工具、下載或分析流程。'
    ].join('\n');

    const imageParts = result.frames.map((frame) => ({
      type: 'image' as const,
      mediaType: frame.mediaType,
      data: frame.data,
      name: frame.name
    }));
    const incoming: IncomingDiscordMessage = {
      guildId: direct ? job.message.author.id : (job.message.guildId ?? ''),
      guildName: direct ? 'DM' : job.guildName,
      ...(direct ? { direct: true } : {}),
      channelId: job.message.channelId,
      channelName: job.channelName,
      messageId: `${job.id}:video`,
      authorId: job.message.author.id,
      authorName: job.authorName,
      createdAt: job.createdAt,
      text: prompt,
      replyRequired: true,
      cooldownActive: false,
      ...(imageParts.length > 0 ? { imageParts } : {})
    };

    let reply: string | null = null;
    try {
      reply = await this.handler.onMessage(incoming);
    } catch (error) {
      this.logger.warn('video completion prompt failed', { messageId: job.id, error });
      if (imageParts.length > 0) {
        try {
          reply = await this.handler.onMessage({ ...incoming, imageParts: undefined });
        } catch (retryError) {
          this.logger.error('video completion text-only retry failed', {
            messageId: job.id,
            error: retryError
          });
        }
      }
    }

    const text =
      typeof reply === 'string' && reply.trim() !== ''
        ? reply.trim()
        : '影片分析完成，但這次沒有整理出內容。';
    const rendered = renderEmojiText(text, this.applicationEmojis, this.guildEmojis);

    // The analysis still runs in silent channels (context is recorded), but
    // nothing is posted until `/active`.
    if (this.modes.isSilent(job.message.channelId)) {
      if (typeof reply === 'string' && reply.trim() !== '') {
        this.deliveryStatus.set(job.message.channelId, 'unsent');
      }
      this.logger.info('silent channel kept the video result out of Discord', {
        messageId: job.id,
        channelId: job.message.channelId
      });
      return;
    }

    try {
      await sendReply(this.asSendable(channel), rendered, {
        logger: this.logger,
        replyToMessageId: job.message.id
      });
      this.lastSpokenAt.set(job.message.channelId, Date.now());
      this.deliveryStatus.set(job.message.channelId, 'sent');
      this.logger.info('video result delivered', {
        messageId: job.id,
        channelId: job.message.channelId,
        frames: imageParts.length,
        chars: rendered.length
      });
    } catch (error) {
      this.deliveryStatus.set(job.message.channelId, 'failed');
      this.logger.error('failed to deliver video result', {
        messageId: job.id,
        channelId: job.message.channelId,
        error
      });
    }
  }

  private asSendable(channel: SendableTextChannel): SendableChannel {
    return {
      send: (options) => channel.send(options),
      sendTyping: () => channel.sendTyping()
    };
  }
}
