import { describe, expect, it } from 'vitest';

import { downloadImage, isPrivateAddress } from '../src/image/download.js';

function response(body: Uint8Array, contentType: string, init: { status?: number; headers?: Record<string, string> } = {}) {
  return new Response(body, {
    status: init.status ?? 200,
    headers: { 'content-type': contentType, ...(init.headers ?? {}) }
  });
}

const OK_LOOKUP = async () => ['93.184.216.34'];

describe('isPrivateAddress', () => {
  it('detects private and loopback ranges', () => {
    expect(isPrivateAddress('127.0.0.1')).toBe(true);
    expect(isPrivateAddress('10.0.0.5')).toBe(true);
    expect(isPrivateAddress('172.16.3.4')).toBe(true);
    expect(isPrivateAddress('192.168.1.1')).toBe(true);
    expect(isPrivateAddress('169.254.1.1')).toBe(true);
    expect(isPrivateAddress('100.64.0.1')).toBe(true);
    expect(isPrivateAddress('::1')).toBe(true);
    expect(isPrivateAddress('fd00::1')).toBe(true);
    expect(isPrivateAddress('93.184.216.34')).toBe(false);
  });
});

describe('downloadImage', () => {
  it('rejects non-http URLs', async () => {
    await expect(downloadImage('file:///tmp/a.png')).rejects.toThrow(/http/);
  });

  it('rejects hosts that resolve to private addresses', async () => {
    await expect(
      downloadImage('https://evil.example/a.png', { lookup: async () => ['127.0.0.1'] })
    ).rejects.toThrow(/私有位址/);
  });

  it('rejects redirects and non-image content types', async () => {
    await expect(
      downloadImage('https://example.com/a.png', {
        lookup: OK_LOOKUP,
        fetchImpl: async () => new Response(null, { status: 302, headers: { location: '/b.png' } })
      })
    ).rejects.toThrow(/重新導向/);

    await expect(
      downloadImage('https://example.com/a.png', {
        lookup: OK_LOOKUP,
        fetchImpl: async () => response(new Uint8Array([1]), 'text/html')
      })
    ).rejects.toThrow(/不支援的圖片類型/);
  });

  it('rejects bodies over the size limit', async () => {
    await expect(
      downloadImage('https://example.com/a.png', {
        lookup: OK_LOOKUP,
        maxBytes: 4,
        fetchImpl: async () => response(new Uint8Array([1, 2, 3, 4, 5]), 'image/png')
      })
    ).rejects.toThrow(/大小上限/);
  });

  it('returns bytes and media type on success', async () => {
    const result = await downloadImage('https://example.com/a.png', {
      lookup: OK_LOOKUP,
      fetchImpl: async () => response(new Uint8Array([1, 2, 3]), 'image/png; charset=binary')
    });
    expect(result.mediaType).toBe('image/png');
    expect(result.bytes.byteLength).toBe(3);
  });
});
