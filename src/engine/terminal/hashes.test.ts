import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { md5Hex, sha1Hex } from './hashes';
import { sha256Hex } from './text';

const samples = ['', 'a', 'abc', 'salom\n', 'The quick brown fox jumps over the lazy dog', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), "O'zbekiston ʻ ў 🙂", 'line\n'.repeat(500)];

describe('hashes', () => {
  it('match Node crypto for MD5, SHA-1 and SHA-256', () => {
    for (const s of samples) {
      expect(md5Hex(s), `md5 ${JSON.stringify(s.slice(0, 20))}`).toBe(createHash('md5').update(s, 'utf8').digest('hex'));
      expect(sha1Hex(s), `sha1 ${JSON.stringify(s.slice(0, 20))}`).toBe(createHash('sha1').update(s, 'utf8').digest('hex'));
      expect(sha256Hex(s)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'));
    }
  });
});
