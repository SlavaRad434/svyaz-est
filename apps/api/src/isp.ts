import type { Request } from 'express';

// Имя сети-владельца по публичному IP (RIPEstat). Кеш в памяти: ответ RIPE не меняется часами.
const CACHE = new Map<string, string>();
const CACHE_MAX = 1000;

const PRIVATE_RE = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fc00:|fe80:)/;

export function clientIp(req: Request): string | null {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0]!.trim();
  }
  const remote = req.socket.remoteAddress;
  return remote ?? null;
}

export async function lookupIsp(ip: string | null): Promise<string | null> {
  if (!ip || PRIVATE_RE.test(ip)) {
    return null;
  }
  const cached = CACHE.get(ip);
  if (cached !== undefined) {
    return cached;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const response = await fetch(
      `https://stat.ripe.net/data/network-info/data.json?resource=${encodeURIComponent(ip)}`,
      { signal: controller.signal },
    );
    clearTimeout(timer);
    if (!response.ok) {
      return null;
    }
    const payload = (await response.json()) as { data?: { holder?: string; asns?: string[] } };
    let holder = payload.data?.holder ?? null;
    // Иногда network-info отдаёт только номер AS — имя добираем отдельным запросом.
    if (!holder && payload.data?.asns?.[0]) {
      const asnResponse = await fetch(
        `https://stat.ripe.net/data/as-overview/data.json?resource=${payload.data.asns[0]}`,
      );
      if (asnResponse.ok) {
        const asnPayload = (await asnResponse.json()) as { data?: { holder?: string } };
        holder = asnPayload.data?.holder ?? null;
      }
    }
    if (holder && CACHE.size < CACHE_MAX) {
      CACHE.set(ip, holder);
    }
    return holder;
  } catch {
    return null;
  }
}
