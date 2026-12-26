import type { IAIFillResponse, IAIFieldInfo } from "@/common/types";
import { getAICache, setAICache } from "@/common/storage";

export async function getCachedResponse(
  cacheKey: string,
  ttlHours: number,
): Promise<IAIFillResponse | null> {
  const entries = await getAICache();
  const now = Date.now();
  const entry = entries.find((e) => e.key === cacheKey && e.expiresAt > now);
  if (!entry) return null;

  // Check TTL (user might have changed it)
  const maxAge = ttlHours * 60 * 60 * 1000;
  if (now - entry.timestamp > maxAge) return null;

  return entry.response;
}

const MAX_CACHE_ENTRIES = 200;

export async function setCachedResponse(
  cacheKey: string,
  response: IAIFillResponse,
  ttlHours: number,
): Promise<void> {
  const entries = await getAICache();
  const now = Date.now();
  const expiresAt = now + ttlHours * 60 * 60 * 1000;

  // Remove expired entries and the entry being replaced
  let filtered = entries.filter((e) => e.key !== cacheKey && e.expiresAt > now);

  // Enforce size limit — evict oldest first
  if (filtered.length >= MAX_CACHE_ENTRIES) {
    filtered.sort((a, b) => a.timestamp - b.timestamp);
    filtered = filtered.slice(filtered.length - MAX_CACHE_ENTRIES + 1);
  }

  filtered.push({ key: cacheKey, response, timestamp: now, expiresAt });

  await setAICache(filtered);
}

export function buildCacheKey(url: string, fields: IAIFieldInfo[]): string {
  // Different test sites on the same host can have distinct schemes or ports.
  let domain: string;
  try {
    domain = new URL(url).origin;
  } catch {
    domain = url;
  }

  const fieldSignature = JSON.stringify(fields);

  return `${domain}::${simpleHash(fieldSignature)}`;
}

export async function clearExpiredCache(): Promise<void> {
  const entries = await getAICache();
  const now = Date.now();
  const valid = entries.filter((e) => e.expiresAt > now);
  if (valid.length !== entries.length) {
    await setAICache(valid);
  }
}

export async function getCacheStats(): Promise<{ count: number }> {
  const entries = await getAICache();
  const now = Date.now();
  const valid = entries.filter((e) => e.expiresAt > now);
  return { count: valid.length };
}

export async function clearAllCache(): Promise<void> {
  await setAICache([]);
}

function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const chr = str.charCodeAt(i);
    hash = ((hash << 5) - hash + chr) | 0;
  }
  return Math.abs(hash).toString(36);
}
