export interface MessageScope {
  /** null for direct messages, which this stage ignores. */
  readonly guildId: string | null;
  readonly channelId: string;
  readonly authorIsBot: boolean;
  readonly mentionedBot: boolean;
  readonly repliedToBot: boolean;
  /** Per-channel read toggle controlled by the administrator slash command. */
  readonly accessEnabled: boolean;
}

export type MessageAction = 'ignore' | 'process';

export interface MessageDecision {
  readonly action: MessageAction;
  readonly replyRequired: boolean;
}

/**
 * Discord role permissions decide which channels the bot can see; the bridge
 * adds an explicit per-channel read toggle on top. A disabled channel is
 * ignored entirely. Enabled channels forward every human message to DSH;
 * only an @mention or a reply to the bot forces a Discord reply.
 */
export function classifyMessage(scope: MessageScope): MessageDecision {
  if (scope.authorIsBot) return { action: 'ignore', replyRequired: false };
  if (scope.guildId === null) return { action: 'ignore', replyRequired: false };
  if (!scope.accessEnabled) return { action: 'ignore', replyRequired: false };

  return {
    action: 'process',
    replyRequired: scope.mentionedBot || scope.repliedToBot
  };
}

export interface DeliveryScope {
  /** `/silent` is on for this channel. */
  readonly silent: boolean;
  readonly replyRequired: boolean;
  readonly coolingDown: boolean;
}

/**
 * Decide whether the model's answer may reach Discord.
 *
 * A silent channel only records context, so nothing is posted even for a
 * mention. Outside silent mode the speech cooldown suppresses optional
 * replies only; required replies always bypass it.
 */
export function shouldDeliverReply(scope: DeliveryScope): boolean {
  if (scope.silent) return false;
  return scope.replyRequired || !scope.coolingDown;
}
