import type { Request } from 'express';

const MAX_IP_LENGTH = 45;

function normalizeIp(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const normalized = trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
  if (!normalized) return null;

  return normalized.slice(0, MAX_IP_LENGTH);
}

export function extractClientIp(req: Pick<Request, 'headers' | 'ip' | 'socket'>): string | null {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    for (const part of forwarded.split(',')) {
      const candidate = normalizeIp(part);
      if (candidate) return candidate;
    }
  } else if (Array.isArray(forwarded)) {
    for (const entry of forwarded) {
      for (const part of entry.split(',')) {
        const candidate = normalizeIp(part);
        if (candidate) return candidate;
      }
    }
  }

  if (typeof req.ip === 'string') {
    const candidate = normalizeIp(req.ip);
    if (candidate) return candidate;
  }

  if (typeof req.socket?.remoteAddress === 'string') {
    return normalizeIp(req.socket.remoteAddress);
  }

  return null;
}
