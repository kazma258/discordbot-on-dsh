/** GIF 只取第一幀（vision 模型對動畫支援不一）；沒有 ffmpeg 時原樣送回。 */

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { DownloadedImage } from './download.js';

function runFfmpeg(command: string, args: readonly string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, [...args], { stdio: ['ignore', 'pipe', 'ignore'] });
    const chunks: Buffer[] = [];
    child.stdout?.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(Buffer.concat(chunks));
      else reject(new Error(`ffmpeg exited with ${String(code)}`));
    });
  });
}

export async function firstGifFrame(gif: DownloadedImage): Promise<DownloadedImage> {
  if (gif.mediaType !== 'image/gif') return gif;
  const command = process.env.DSH_DISCORD_FFMPEG?.trim() || 'ffmpeg';
  const directory = mkdtempSync(join(tmpdir(), 'dsh-image-'));
  const input = join(directory, 'input.gif');
  try {
    writeFileSync(input, gif.bytes);
    const png = await runFfmpeg(command, [
      '-v',
      'error',
      '-i',
      input,
      '-frames:v',
      '1',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      '-'
    ]);
    if (png.byteLength === 0) return gif;
    return { bytes: png, mediaType: 'image/png' };
  } catch {
    return gif;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
