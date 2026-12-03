/**
 * 圖片下載：只接受 http(s) 直鏈、拒絕私有位址、限制大小與型別。
 * 不做 redirect 跟隨（最小版範圍），避免多跳 SSRF。
 */

import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';

import type { ImagePromptMediaType } from '../types.js';

const DEFAULT_MAX_BYTES = 8 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 5_000;

const MEDIA_TYPES: Record<string, ImagePromptMediaType> = {
  'image/png': 'image/png',
  'image/jpeg': 'image/jpeg',
  'image/jpg': 'image/jpeg',
  'image/webp': 'image/webp',
  'image/gif': 'image/gif'
};

export interface DownloadedImage {
  readonly bytes: Buffer;
  readonly mediaType: ImagePromptMediaType;
}

export interface DownloadOptions {
  readonly fetchImpl?: typeof fetch;
  readonly lookup?: (host: string) => Promise<string[]>;
  readonly maxBytes?: number;
  readonly timeoutMs?: number;
}

export function isPrivateAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const [a, b] = address.split('.').map(Number);
    if (a === undefined || b === undefined) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (family === 6) {
    const normalized = address.toLowerCase();
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80')) return true;
    if (normalized.startsWith('::ffff:')) return isPrivateAddress(normalized.slice(7));
    return false;
  }
  return true;
}

async function resolveAddresses(host: string): Promise<string[]> {
  const records = await dnsLookup(host, { all: true });
  return records.map((record) => record.address);
}

export async function downloadImage(
  value: string,
  options: DownloadOptions = {}
): Promise<DownloadedImage> {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('圖片網址無效');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('只支援 http(s) 圖片');
  }

  const host = parsed.hostname;
  if (isIP(host) !== 0) {
    if (isPrivateAddress(host)) throw new Error('不允許私有位址');
  } else {
    const lookup = options.lookup ?? resolveAddresses;
    const addresses = await lookup(host);
    if (addresses.length === 0) throw new Error('圖片網域無法解析');
    for (const address of addresses) {
      if (isPrivateAddress(address)) throw new Error('不允許私有位址');
    }
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const response = await fetchImpl(value, {
    redirect: 'manual',
    signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    headers: { accept: 'image/*' }
  });

  if (response.status >= 300 && response.status < 400) {
    throw new Error('不跟隨圖片重新導向');
  }
  if (!response.ok) throw new Error(`圖片請求失敗（${String(response.status)}）`);

  const contentType = (response.headers.get('content-type') ?? '')
    .split(';')[0]
    ?.trim()
    .toLowerCase() ?? '';
  const mediaType = MEDIA_TYPES[contentType];
  if (mediaType === undefined) {
    throw new Error(`不支援的圖片類型：${contentType === '' ? '未知' : contentType}`);
  }

  const declared = Number(response.headers.get('content-length') ?? '');
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new Error('圖片超過大小上限');
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength === 0) throw new Error('圖片內容為空');
  if (bytes.byteLength > maxBytes) throw new Error('圖片超過大小上限');
  return { bytes, mediaType };
}
