import { describe, expect, it } from 'vitest';

import { classifyImageUrl, extractImageUrls } from '../src/image/links.js';

describe('classifyImageUrl', () => {
  it('accepts direct image URLs and reports the media type', () => {
    expect(classifyImageUrl('https://cdn.example.com/a.PNG?x=1')).toEqual({
      url: 'https://cdn.example.com/a.PNG?x=1',
      mediaType: 'image/png'
    });
    expect(classifyImageUrl('http://example.com/b.jpeg')?.mediaType).toBe('image/jpeg');
    expect(classifyImageUrl('https://example.com/c.webp')?.mediaType).toBe('image/webp');
    expect(classifyImageUrl('https://example.com/d.gif')?.mediaType).toBe('image/gif');
  });

  it('rejects page URLs and non-http schemes', () => {
    expect(classifyImageUrl('https://tenor.com/view/cat-gif-123')).toBeNull();
    expect(classifyImageUrl('file:///etc/passwd.png')).toBeNull();
    expect(classifyImageUrl('not a url')).toBeNull();
  });
});

describe('extractImageUrls', () => {
  it('extracts direct links, dedupes, and respects the limit', () => {
    const text =
      '看這個 https://a.example/1.png 還有 https://a.example/1.png ' +
      '以及 https://b.example/2.gif 和 https://c.example/3.jpg';
    expect(extractImageUrls(text, 2)).toEqual([
      'https://a.example/1.png',
      'https://b.example/2.gif'
    ]);
  });

  it('ignores page links and trailing punctuation', () => {
    const text = 'https://tenor.com/view/x (https://cdn.example/y.png).';
    expect(extractImageUrls(text)).toEqual(['https://cdn.example/y.png']);
  });
});
