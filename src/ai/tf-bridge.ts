/**
 * TF.js bridge — runs in the background service worker.
 * Manages the offscreen document lifecycle and forwards messages to the TF engine.
 */
import type { CustomFieldType } from "@/common/types";

interface TFFieldInput {
  index: number;
  context: string;
}

export interface TFFieldMatch {
  index: number;
  type: CustomFieldType | null;
  confidence: number;
}

let inactivityTimeout: ReturnType<typeof setTimeout> | null = null;
const INACTIVITY_MS = 5 * 60 * 1000; // 5 minutes

/** Lock to prevent concurrent creation of the offscreen document. */
let creationPromise: Promise<void> | null = null;

/** Ensure the offscreen document exists, creating it if needed. */
async function ensureOffscreenDocument(): Promise<void> {
  // Return pending creation promise if one is in flight
  if (creationPromise) return creationPromise;

  // Check if already exists using getContexts API
  type ContextFilter = { contextTypes: string[] };
  type ContextInfo = { contextType: string };
  const getContexts = (chrome.runtime as unknown as { getContexts: (filter: ContextFilter) => Promise<ContextInfo[]> }).getContexts;
  if (getContexts) {
    const contexts = await getContexts.call(chrome.runtime, { contextTypes: ["OFFSCREEN_DOCUMENT"] });
    if (contexts.length > 0) {
      resetInactivityTimer();
      return;
    }
  }

  creationPromise = chrome.offscreen
    .createDocument({
      url: chrome.runtime.getURL("offscreen.html"),
      reasons: [chrome.offscreen.Reason.WORKERS],
      justification: "TensorFlow.js inference for on-device AI form field detection",
    })
    .then(() => {
      resetInactivityTimer();
    })
    .catch((err) => {
      // If already exists (race between check and create), that's OK
      if (err?.message?.includes("Only a single offscreen")) {
        resetInactivityTimer();
        return;
      }
      throw err;
    })
    .finally(() => {
      creationPromise = null;
    });

  return creationPromise;
}

/** Dispose the TF model, then close the offscreen document. */
async function closeOffscreenDocument(): Promise<void> {
  if (inactivityTimeout) {
    clearTimeout(inactivityTimeout);
    inactivityTimeout = null;
  }
  try {
    // Tell the engine to dispose tensors and model before closing
    await sendToOffscreen("tf-dispose");
  } catch {
    // Engine may not be initialised or doc already gone
  }
  try {
    await chrome.offscreen.closeDocument();
  } catch {
    // Already closed
  }
}

function resetInactivityTimer() {
  if (inactivityTimeout) clearTimeout(inactivityTimeout);
  inactivityTimeout = setTimeout(() => {
    closeOffscreenDocument();
  }, INACTIVITY_MS);
}

const OFFSCREEN_TIMEOUT_MS = 30_000; // 30 seconds

/** Send a message to the offscreen document and await a response. */
function sendToOffscreen<T>(type: string, data?: unknown): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Offscreen message "${type}" timed out after ${OFFSCREEN_TIMEOUT_MS}ms`));
    }, OFFSCREEN_TIMEOUT_MS);
    chrome.runtime.sendMessage({ type, data, target: "offscreen" }).then(
      (response) => {
        clearTimeout(timer);
        resolve(response);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/** Initialize the TF.js engine in the offscreen document. */
export async function initTFEngine(): Promise<boolean> {
  await ensureOffscreenDocument();
  const response = await sendToOffscreen<{ ready: boolean; error?: string }>("tf-init");
  if (response?.error) {
    console.warn("[Form Fill Pro] TF engine init error:", response.error);
  }
  return response?.ready ?? false;
}

/** Check if the TF.js engine is ready. */
export async function isTFEngineReady(): Promise<boolean> {
  try {
    await ensureOffscreenDocument();
    const response = await sendToOffscreen<{ ready: boolean; loading: boolean }>("tf-status");
    return response?.ready ?? false;
  } catch {
    return false;
  }
}

/** Match form fields using TF.js in the offscreen document. */
export async function matchFieldsWithTF(fields: TFFieldInput[]): Promise<TFFieldMatch[]> {
  await ensureOffscreenDocument();
  resetInactivityTimer();

  const response = await sendToOffscreen<{ matches: TFFieldMatch[]; error?: string }>(
    "tf-match-fields",
    fields,
  );

  if (response?.error) {
    throw new Error(response.error);
  }

  return response?.matches ?? [];
}
