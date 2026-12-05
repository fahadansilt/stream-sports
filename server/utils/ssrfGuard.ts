import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { config } from '../config.js';
import type { ChannelHeaders } from '../../shared/types.js';

export class SsrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SsrfError';
  }
}

function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map(Number);
  return (
    ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0
  );
}

function isInCidr4(ip: string, network: string, prefixLen: number): boolean {
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(network) & mask);
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  const v4Match = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Match) {
    return isPrivateOrReservedIp(v4Match[1]);
  }

  if (net.isIPv4(ip)) {
    const blockedRanges: [string, number][] = [
      ['0.0.0.0', 8],
      ['10.0.0.0', 8],
      ['100.64.0.0', 10],
      ['127.0.0.0', 8],
      ['169.254.0.0', 16],
      ['172.16.0.0', 12],
      ['192.0.0.0', 24],
      ['192.0.2.0', 24],
      ['192.168.0.0', 16],
      ['198.18.0.0', 15],
      ['198.51.100.0', 24],
      ['203.0.113.0', 24],
      ['224.0.0.0', 4],
      ['240.0.0.0', 4],
    ];
    return blockedRanges.some(([netIp, len]) => isInCidr4(ip, netIp, len));
  }

  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    // ULA fc00::/7 (fc.. or fd..)
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
    // Link-local fe80::/10 (fe80..febf)
    if (/^fe[89ab][0-9a-f]:/.test(ip)) return true;
    // Multicast ff00::/8
    if (ip.startsWith('ff')) return true;
    return false;
  }

  return true;
}

export async function assertSafeUrl(
  rawUrl: string,
  options: { skipDnsLookup?: boolean } = {}
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SsrfError('Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SsrfError(`Unsupported protocol: ${parsed.protocol}`);
  }

  if (!parsed.hostname) {
    throw new SsrfError('URL hostname is required');
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new SsrfError('Local hostnames are not permitted');
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new SsrfError('Private or reserved IP addresses are not permitted');
    }
    return parsed;
  }

  if (!options.skipDnsLookup) {
    let records: { address: string }[];
    try {
      records = await dns.lookup(host, { all: true });
    } catch {
      throw new SsrfError(`Unable to resolve host: ${host}`);
    }

    if (!records.length) {
      throw new SsrfError(`No DNS records found for host: ${host}`);
    }

    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new SsrfError('Hostname resolved to a private or reserved IP address');
      }
    }
  }

  return parsed;
}

export interface SignedAssetPayload {
  u: string;
  h?: ChannelHeaders;
  cid?: string;
  exp: number;
}

export function signAssetToken(
  url: string,
  headers?: ChannelHeaders,
  ttlMs: number = config.assetTokenTtlMs,
  channelId?: string
): string {
  const payload: SignedAssetPayload = {
    u: url,
    exp: Date.now() + ttlMs,
  };
  if (headers && (headers.userAgent || headers.referrer)) {
    payload.h = headers;
  }
  if (channelId) {
    payload.cid = channelId;
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', config.proxyHmacSecret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAssetToken(token: string): SignedAssetPayload {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new SsrfError('Malformed stream token');
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', config.proxyHmacSecret)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new SsrfError('Invalid stream token signature');
  }

  let parsed: SignedAssetPayload;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw new SsrfError('Corrupted stream token payload');
  }

  if (!parsed.u || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
    throw new SsrfError('Expired stream token');
  }

  return parsed;
}
