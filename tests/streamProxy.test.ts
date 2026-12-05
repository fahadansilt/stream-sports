import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rewriteM3u8Playlist } from '../server/services/streamProxy.js';
import {
  SsrfError,
  assertSafeUrl,
  isPrivateOrReservedIp,
  signAssetToken,
  verifyAssetToken,
} from '../server/utils/ssrfGuard.js';

describe('ssrfGuard', () => {
  it('detects private, loopback, and cloud metadata IPs', () => {
    assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
    assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
    assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
    assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
    assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
    assert.equal(isPrivateOrReservedIp('::1'), true);
    assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
    assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
    assert.equal(isPrivateOrReservedIp('1.1.1.1'), false);
  });

  it('rejects localhost and non-http protocols', async () => {
    await assert.rejects(() => assertSafeUrl('http://localhost:8080/live.m3u8'), SsrfError);
    await assert.rejects(() => assertSafeUrl('http://169.254.169.254/latest/meta-data'), SsrfError);
    await assert.rejects(() => assertSafeUrl('file:///etc/passwd'), SsrfError);
  });

  it('signs and verifies asset tokens with custom headers', () => {
    const token = signAssetToken('https://cdn.example.com/seg01.ts', {
      userAgent: 'CustomUA/1.0',
    });
    const decoded = verifyAssetToken(token);
    assert.equal(decoded.u, 'https://cdn.example.com/seg01.ts');
    assert.equal(decoded.h?.userAgent, 'CustomUA/1.0');
    assert.throws(() => verifyAssetToken(`${token}tampered`), SsrfError);
  });
});

describe('rewriteM3u8Playlist', () => {
  it('rewrites relative segments, variant playlists, EXT-X-KEY, and EXT-X-MAP URIs', () => {
    const sampleM3u8 = `#EXTM3U
#EXT-X-VERSION:3
#EXT-X-MAP:URI="init.mp4"
#EXT-X-KEY:METHOD=AES-128,URI="https://keys.example.com/k.key"
#EXTINF:6.0,
segments/seg_001.ts
#EXT-X-STREAM-INF:BANDWIDTH=2000000
720p/index.m3u8
`;

    const rewritten = rewriteM3u8Playlist(
      sampleM3u8,
      'https://cdn.example.com/live/ch1/playlist.m3u8',
      { referrer: 'https://ref.example.com' }
    );

    const lines = rewritten.split('\n');
    assert.match(lines[2], /^#EXT-X-MAP:URI="\/api\/stream\/asset\?token=/);
    assert.match(lines[3], /^#EXT-X-KEY:METHOD=AES-128,URI="\/api\/stream\/asset\?token=/);
    assert.match(lines[5], /^\/api\/stream\/asset\?token=/);
    assert.match(lines[7], /^\/api\/stream\/asset\?token=/);

    const segToken = decodeURIComponent(lines[5].split('token=')[1]);
    const payload = verifyAssetToken(segToken);
    assert.equal(payload.u, 'https://cdn.example.com/live/ch1/segments/seg_001.ts');
    assert.equal(payload.h?.referrer, 'https://ref.example.com');
  });
});
