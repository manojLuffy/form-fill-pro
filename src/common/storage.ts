import { PROVIDER_DEFAULTS } from "../ai/providers";
import type { IFormFillOptions, IAICacheEntry } from "./types";
import { getDefaultOptions, DEFAULT_AI_SETTINGS, DEFAULT_SYNC_SETTINGS } from "./constants";

const STORAGE_KEY = "options";
const AI_CACHE_KEY = "aiCache";
const SYNC_META_KEY = "options_meta";
const SYNC_CHUNK_BYTE_LIMIT = 7500; // bytes per chunk (sync quota is 8192 per item)
const SYNC_WRITE_DEBOUNCE_MS = 2000; // debounce rapid writes

// ── Sync write-loop guard ─────────────────────────────────────────────

/**
 * True while we are applying a remote sync change to local storage.
 * Prevents onOptionsChanged from re-triggering a sync write.
 */
let _applyingSync = false;

// ── Sync write debounce ───────────────────────────────────────────────

let _syncDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let _pendingSyncPayload: IFormFillOptions | null = null;

let _syncWriteInFlight = false;

function debouncedSyncWrite(options: IFormFillOptions): void {
  _pendingSyncPayload = options;
  if (_syncDebounceTimer) clearTimeout(_syncDebounceTimer);
  _syncDebounceTimer = setTimeout(async () => {
    _syncDebounceTimer = null;
    // Avoid overlapping writes — if one is in flight, reschedule
    if (_syncWriteInFlight) {
      if (_pendingSyncPayload) debouncedSyncWrite(_pendingSyncPayload);
      return;
    }
    if (_pendingSyncPayload) {
      const payload = _pendingSyncPayload;
      _pendingSyncPayload = null;
      _syncWriteInFlight = true;
      try {
        await writeSyncChunks(payload);
      } catch (err) {
        console.warn("[Form Fill Pro] Sync write failed:", err);
      } finally {
        _syncWriteInFlight = false;
      }
      // If a newer payload arrived while writing, flush it
      if (_pendingSyncPayload) {
        debouncedSyncWrite(_pendingSyncPayload);
      }
    }
  }, SYNC_WRITE_DEBOUNCE_MS);
}

// ── Public API ────────────────────────────────────────────────────────

/** Read the current options from chrome.storage.local, falling back to defaults. */
export async function getOptions(): Promise<IFormFillOptions> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  let localOpts: IFormFillOptions | null = null;

  if (result && result[STORAGE_KEY]) {
    localOpts = migrateOptions(result[STORAGE_KEY] as IFormFillOptions);
  } else {
    localOpts = getDefaultOptions();
  }

  // If sync is enabled, check for newer remote data
  if (localOpts.syncSettings?.enabled) {
    try {
      const syncOpts = await getSyncOptions();
      if (
        syncOpts &&
        (syncOpts.syncSettings?.lastModified ?? 0) > (localOpts.syncSettings?.lastModified ?? 0)
      ) {
        // Never accept AI credentials, provider choices or passwords from sync.
        const merged = {
          ...syncOpts,
          aiSettings: localOpts.aiSettings,
          passwordSettings: localOpts.passwordSettings,
          syncSettings: {
            ...localOpts.syncSettings,
            lastModified: syncOpts.syncSettings.lastModified,
          },
        };
        // Preserve device-specific locale
        merged.locale = localOpts.locale;
        return migrateOptions(merged);
      }
    } catch {
      // Sync read failed — use local
    }
  }

  return localOpts;
}

/** Write options to chrome.storage.local (and sync if enabled). */
export async function setOptions(options: IFormFillOptions): Promise<void> {
  // Stamp lastModified
  if (options.syncSettings) {
    options = {
      ...options,
      syncSettings: { ...options.syncSettings, lastModified: Date.now() },
    };
  }

  await chrome.storage.local.set({ [STORAGE_KEY]: options });

  if (options.syncSettings?.enabled) {
    // Debounce sync writes to avoid quota exhaustion on rapid edits
    debouncedSyncWrite(options);
  } else {
    if (_syncDebounceTimer) clearTimeout(_syncDebounceTimer);
    _pendingSyncPayload = null;
  }
}

/** Listen for changes to the options key in storage (local + sync). */
export function onOptionsChanged(
  callback: (newOptions: IFormFillOptions, oldOptions: IFormFillOptions | undefined) => void,
): () => void {
  const listener = (changes: { [key: string]: chrome.storage.StorageChange }, areaName: string) => {
    if (areaName === "local" && changes[STORAGE_KEY]) {
      // Skip if this local write was us applying a sync change (prevents loop)
      if (_applyingSync) return;
      callback(
        changes[STORAGE_KEY].newValue as IFormFillOptions,
        changes[STORAGE_KEY].oldValue as IFormFillOptions | undefined,
      );
    }
    // React to sync changes from another device
    if (areaName === "sync" && changes[SYNC_META_KEY]) {
      _applyingSync = true;
      getOptions()
        .then((merged) => {
          callback(merged, undefined);
        })
        .catch(() => {})
        .finally(() => {
          _applyingSync = false;
        });
    }
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

// ── Chunked sync read/write ─────────────────────────────────────────

/** Prepare a sync payload: strip local-only data. */
export function prepareSyncPayload(options: IFormFillOptions): IFormFillOptions {
  return {
    ...options,
    aiSettings: structuredClone(DEFAULT_AI_SETTINGS),
    passwordSettings: { mode: "random", password: "" },
    syncSettings: { ...options.syncSettings, syncApiKey: false },
  };
}

/** Split a string into chunks that each fit within a UTF-8 byte limit. */
function chunkByByteSize(str: string, maxBytes: number): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < str.length) {
    let end = start;
    let bytes = 0;
    while (end < str.length) {
      const code = str.codePointAt(end)!;
      const charLen = code > 0xffff ? 2 : 1;
      const charBytes = code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
      if (bytes + charBytes > maxBytes) break;
      bytes += charBytes;
      end += charLen;
    }
    if (end === start) {
      // Single character exceeds limit (shouldn't happen at 7500 bytes)
      end = start + 1;
    }
    chunks.push(str.slice(start, end));
    start = end;
  }
  return chunks;
}

/** Write options to chrome.storage.sync using chunked storage. */
async function writeSyncChunks(options: IFormFillOptions): Promise<void> {
  const payload = prepareSyncPayload(options);
  const json = JSON.stringify(payload);
  const chunks = chunkByByteSize(json, SYNC_CHUNK_BYTE_LIMIT);

  // Build a single batch: meta + all new chunks + removal of excess old chunks
  const items: Record<string, unknown> = {
    [SYNC_META_KEY]: {
      chunkCount: chunks.length,
      lastModified: options.syncSettings?.lastModified ?? Date.now(),
    },
  };

  for (let i = 0; i < chunks.length; i++) {
    items[`options_chunk_${i}`] = chunks[i];
  }

  await chrome.storage.sync.set(items);

  // Clean up old excess chunks in a single batched remove
  const allKeys = await chrome.storage.sync.get(null);
  const keysToRemove: string[] = [];
  for (const key of Object.keys(allKeys)) {
    if (key.startsWith("options_chunk_")) {
      const idx = parseInt(key.replace("options_chunk_", ""), 10);
      if (idx >= chunks.length) {
        keysToRemove.push(key);
      }
    }
  }
  if (keysToRemove.length > 0) {
    await chrome.storage.sync.remove(keysToRemove);
  }
}

/** Read options from chrome.storage.sync, assembling chunks. */
async function getSyncOptions(): Promise<IFormFillOptions | null> {
  const meta = await chrome.storage.sync.get(SYNC_META_KEY);
  const metaData = meta[SYNC_META_KEY] as { chunkCount: number; lastModified: number } | undefined;
  if (!metaData || typeof metaData.chunkCount !== "number") return null;

  const chunkKeys: string[] = [];
  for (let i = 0; i < metaData.chunkCount; i++) {
    chunkKeys.push(`options_chunk_${i}`);
  }

  const chunks = await chrome.storage.sync.get(chunkKeys);
  let json = "";
  for (let i = 0; i < metaData.chunkCount; i++) {
    const chunk = chunks[`options_chunk_${i}`];
    if (typeof chunk !== "string") {
      console.warn(`[Form Fill Pro] Sync chunk ${i} missing or invalid`);
      return null;
    }
    json += chunk;
  }

  try {
    const parsed = JSON.parse(json);
    // Structural validation — check all required top-level properties
    if (
      parsed &&
      typeof parsed === "object" &&
      Array.isArray(parsed.profiles) &&
      typeof parsed.aiSettings === "object" &&
      Array.isArray(parsed.fields) &&
      typeof parsed.fieldMatchSettings === "object" &&
      typeof parsed.passwordSettings === "object" &&
      typeof parsed.syncSettings === "object"
    ) {
      return parsed as IFormFillOptions;
    }
    console.warn("[Form Fill Pro] Sync data failed structural validation");
    return null;
  } catch {
    console.warn("[Form Fill Pro] Sync data JSON parse failed");
    return null;
  }
}

/** Remove all sync chunks and metadata. */
export async function clearSyncData(): Promise<void> {
  try {
    const allKeys = await chrome.storage.sync.get(null);
    const keysToRemove: string[] = [];
    for (const key of Object.keys(allKeys)) {
      if (key === SYNC_META_KEY || key.startsWith("options_chunk_")) {
        keysToRemove.push(key);
      }
    }
    if (keysToRemove.length > 0) {
      await chrome.storage.sync.remove(keysToRemove);
    }
  } catch (err) {
    console.warn("[Form Fill Pro] Failed to clear sync data:", err);
  }
}

// ── AI cache ─────────────────────────────────────────────────────────

/** Read all AI cache entries. */
export async function getAICache(): Promise<IAICacheEntry[]> {
  const result = await chrome.storage.local.get(AI_CACHE_KEY);
  return (result[AI_CACHE_KEY] as IAICacheEntry[] | undefined) ?? [];
}

/** Write AI cache entries. */
export async function setAICache(entries: IAICacheEntry[]): Promise<void> {
  await chrome.storage.local.set({ [AI_CACHE_KEY]: entries });
}

// ── Options migration ────────────────────────────────────────────────

/** Ensure all settings exist and have sensible defaults — handles upgrades. */
export function migrateOptions(options: IFormFillOptions): IFormFillOptions {
  let patched = false;
  let result = { ...options };

  // Backfill aiSettings
  if (!result.aiSettings) {
    result.aiSettings = structuredClone(DEFAULT_AI_SETTINGS);
    patched = true;
  } else {
    let aiPatched = false;
    const ai = { ...result.aiSettings };

    if (!ai.provider) {
      ai.provider = "anthropic";
      aiPatched = true;
    }
    if (!ai.model) {
      ai.model = PROVIDER_DEFAULTS[ai.provider]?.defaultModel ?? DEFAULT_AI_SETTINGS.model;
      aiPatched = true;
    }
    if (!ai.engine) {
      ai.engine = "tf-local";
      aiPatched = true;
    }
    if (aiPatched) {
      result = { ...result, aiSettings: ai };
      patched = true;
    }
  }

  // Backfill syncSettings
  if (!result.syncSettings) {
    result = { ...result, syncSettings: structuredClone(DEFAULT_SYNC_SETTINGS) };
    patched = true;
  }

  return patched ? result : options;
}
