import {
  PermissionFlagsBits,
  SlashCommandBuilder,
  type PermissionsBitField
} from 'discord.js';

export const ACCESS_COMMAND_NAMES = ['deeplook', '大肥魚'] as const;

/** Administrator commands executed by the bridge itself, never by the model. */
export const ADMIN_COMMAND_NAMES = ['reset', 'status', 'silent', 'active'] as const;

export type AdminCommandName = (typeof ADMIN_COMMAND_NAMES)[number];

export type AccessMode = 'on' | 'off';

/**
 * `/deeplook` with no option means on; `/deeplook mode:off` means off.
 * Discord slash commands use options rather than trailing text.
 */
export function resolveAccessMode(value: string | null | undefined): AccessMode | null {
  if (value === undefined || value === null || value === '' || value === 'on') return 'on';
  if (value === 'off') return 'off';
  return null;
}

export function isAdministrator(
  permissions: Pick<PermissionsBitField, 'has'> | null | undefined
): boolean {
  return permissions?.has(PermissionFlagsBits.Administrator) ?? false;
}

export interface CommandActor {
  readonly userId: string;
  readonly isAdministrator: boolean;
  /** Optional owner id from the plugin settings; '' means unconfigured. */
  readonly ownerUserId?: string;
}

/**
 * Management commands are allowed for server administrators and for the
 * configured owner. Everyone else gets an ephemeral refusal.
 */
export function canManageChannel(actor: CommandActor): boolean {
  if (actor.isAdministrator) return true;
  const owner = (actor.ownerUserId ?? '').trim();
  if (owner === '') return false;
  return owner === actor.userId;
}

export function buildAccessCommand(name: (typeof ACCESS_COMMAND_NAMES)[number]) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription('開啟或關閉此頻道的 DSH 聊天；省略 mode 預設為 on')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((option) =>
      option
        .setName('mode')
        .setDescription('on 開啟，off 關閉；省略預設 on')
        .setRequired(false)
        .addChoices(
          { name: 'on（開啟）', value: 'on' },
          { name: 'off（關閉）', value: 'off' }
        )
    );
}

const ADMIN_COMMAND_DESCRIPTIONS: Record<AdminCommandName, string> = {
  reset: '重置此頻道的 DSH session 上下文（不刪除 DSH 的 session 資料）',
  status: '顯示此頻道的 DSH 狀態摘要（只讀）',
  silent: '開啟此頻道靜默：只記錄上下文、不回覆',
  active: '關閉此頻道靜默，恢復正常回覆'
};

export function buildAdminCommand(name: AdminCommandName) {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(ADMIN_COMMAND_DESCRIPTIONS[name])
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);
}

/** Every slash command the bridge registers, in one list for guild sync. */
export function allCommandBuilders(): Array<
  ReturnType<typeof buildAccessCommand> | ReturnType<typeof buildAdminCommand>
> {
  return [
    ...ACCESS_COMMAND_NAMES.map((name) => buildAccessCommand(name)),
    ...ADMIN_COMMAND_NAMES.map((name) => buildAdminCommand(name))
  ];
}

export function isAccessCommandName(name: string): boolean {
  return (ACCESS_COMMAND_NAMES as readonly string[]).includes(name);
}

export function isAdminCommandName(name: string): name is AdminCommandName {
  return (ADMIN_COMMAND_NAMES as readonly string[]).includes(name);
}

/** Reply for `/reset`; both cases are ephemeral. */
export function buildResetReply(hadSession: boolean): string {
  return hadSession
    ? '已重置此頻道的 DSH session 上下文；下一則訊息會建立新 session（舊 session 資料仍保留在 DSH）。'
    : '此頻道目前沒有 session；下一則訊息會建立新 session。';
}

/** Reply for `/silent` and `/active`. */
export function buildSilentReply(silent: boolean): string {
  return silent
    ? '已開啟靜默：此頻道只記錄上下文，不會回覆；貼圖與影片分析結果也不會送出。'
    : '已恢復正常：此頻道會正常回覆。';
}

export interface StatusSnapshot {
  readonly accessEnabled: boolean;
  readonly silent: boolean;
  readonly preset: string;
  /** Configured reply cooldown in milliseconds; 0 disables it. */
  readonly speechCooldownMs: number;
  readonly sessionId?: string;
  /** Current session title, if the caller could derive one. */
  readonly sessionTitle?: string;
  readonly sessionUpdatedAt?: number;
  readonly connected?: boolean;
  readonly pending?: boolean;
  readonly provider?: string;
  readonly model?: string;
  readonly reasoningEffort?: string;
  readonly lastError?: { readonly at: string; readonly message: string };
}

function formatCooldown(ms: number): string {
  if (ms <= 0) return '關閉';
  const seconds = ms / 1000;
  return Number.isInteger(seconds) ? `${seconds} 秒` : `${ms} 毫秒`;
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

/**
 * Build the ephemeral `/status` summary. Pure so the Discord handler stays a
 * thin shell around the reads and tests never need a real Discord client.
 */
export function buildStatusMessage(snapshot: StatusSnapshot): string {
  const lines: string[] = ['**此頻道 DSH 狀態**'];
  lines.push(`讀取開關：${snapshot.accessEnabled ? '開啟' : '關閉'}`);
  lines.push(`回覆模式：${snapshot.silent ? '靜默（只記錄上下文，不回覆）' : '正常'}`);

  if (snapshot.sessionId === undefined) {
    lines.push('Session：尚未建立（下一則訊息會建立）');
  } else {
    const state =
      snapshot.pending === true
        ? '回合進行中'
        : snapshot.connected === true
          ? '已連線'
          : '已記錄、尚未連線';
    lines.push(`Session：${snapshot.sessionTitle ?? '(標題未知)'}（${state}）`);
    lines.push(`Session ID：\`${snapshot.sessionId}\``);
    if (snapshot.sessionUpdatedAt !== undefined) {
      lines.push(`最後更新：${new Date(snapshot.sessionUpdatedAt).toISOString()}`);
    }
  }

  lines.push(`Preset：${snapshot.preset}`);

  const model = (snapshot.model ?? '').trim();
  if (model === '') {
    lines.push('模型：未指定（沿用 DSH 預設）');
  } else {
    const provider = (snapshot.provider ?? '').trim();
    const name = provider === '' ? model : `${provider}/${model}`;
    const effort = (snapshot.reasoningEffort ?? '').trim();
    lines.push(`模型：${name}${effort === '' ? '' : `（reasoning effort：${effort}）`}`);
  }

  lines.push(`發言冷卻：${formatCooldown(snapshot.speechCooldownMs)}`);

  if (snapshot.lastError !== undefined) {
    lines.push(
      `最近一次錯誤：${truncate(snapshot.lastError.message, 300)}（${snapshot.lastError.at}）`
    );
  }

  return lines.join('\n');
}
