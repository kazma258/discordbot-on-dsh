/** 直鏈圖片 URL 的辨識；頁面 URL（tenor/giphy）刻意不解析。 */

import type { ImagePromptMediaType } from '../types.js';

export interface ImageCandidate {
  readonly url: string;
  readonly mediaType: ImagePromptMediaType;
}

const MEDIA_TYPES: Record<string, ImagePromptMediaType> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif'
};

const URL_PATTERN = /https?:\/\/[^\s<>()"'`]+/gi;

export function classifyImageUrl(value: string): ImageCandidate | null {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  const path = parsed.pathname.toLowerCase();
  const dot = path.lastIndexOf('.');
  if (dot < 0) return null;
  const mediaType = MEDIA_TYPES[path.slice(dot + 1)];
  if (mediaType === undefined) return null;
  return { url: parsed.toString(), mediaType };
}

/** 取出訊息文字中的直鏈圖片 URL，去重並限制數量。 */
export function extractImageUrls(text: string, limit = 2): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(URL_PATTERN)) {
    const raw = match[0].replace(/[.,;:!?]+$/, '');
    if (classifyImageUrl(raw) === null) continue;
    if (found.includes(raw)) continue;
    found.push(raw);
    if (found.length >= limit) break;
  }
  return found;
}
