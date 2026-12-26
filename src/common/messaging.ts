import type { ReplayRequest, Review } from "./saved-forms";
import type {
  IMessage,
  MessageType,
  IFormFillOptions,
  FillScope,
  IAIFieldInfo,
  IAIFieldMapping,
} from "./types";

// ── Type-safe message payloads ───────────────────────────────────────

interface MessagePayloadMap {
  isReady: undefined;
  getOptions: undefined;
  fillAll: undefined;
  fillForm: undefined;
  fillInput: undefined;
  undoFill: undefined;
  reviewForm: undefined;
  replayForm: ReplayRequest;
  previewSteps: undefined;
  fillResult: { count: number; error?: string };
  optionsUpdated: IFormFillOptions;
  setProfileBadge: { name: string };
  clearProfileBadge: undefined;

  // AI messages
  aiFillAll: { customPrompt?: string; personaId?: string } | undefined;
  aiFillForm: { customPrompt?: string; personaId?: string } | undefined;
  aiFillInput: { customPrompt?: string; personaId?: string } | undefined;
  aiGeneratePersona: { description: string };
  aiGetUsage: undefined;
  collectFieldInfo: { scope: FillScope };
  applyAIFill: { mappings: IAIFieldMapping[]; generation?: number };

  regexFillAndReport: undefined;

  // Profile override
  getProfileOverride: { tabId: number };
  setProfileOverride: { tabId: number; profileId: string | null };
  setProfileOverrideNotify: { profileId: string | null };
}

interface MessageResponseMap {
  isReady: boolean;
  getOptions: IFormFillOptions;
  fillAll: { count: number; error?: string };
  fillForm: { count: number; error?: string };
  fillInput: { count: number; error?: string };
  undoFill: { count: number; error?: string };
  reviewForm: Review;
  replayForm: { count: number; error?: string };
  previewSteps: { count: number; steps?: string; error?: string };
  fillResult: void;
  optionsUpdated: void;
  setProfileBadge: void;
  clearProfileBadge: void;

  // AI responses
  aiFillAll: { count: number; error?: string };
  aiFillForm: { count: number; error?: string };
  aiFillInput: { count: number; error?: string };
  aiGeneratePersona: { persona: Record<string, string> };
  aiGetUsage: { used: number; limit: number; resetDate: string };
  collectFieldInfo: { fields: IAIFieldInfo[]; url: string; title: string; generation: number };
  applyAIFill: { count: number; error?: string };
  regexFillAndReport: { filledCount: number; unmatchedIndices: number[] };

  // Profile override
  getProfileOverride: { profileId: string | null };
  setProfileOverride: void;
  setProfileOverrideNotify: void;
}

// ── Send a message (from content script / popup → background) ────────

export function sendMessage<T extends MessageType>(
  type: T,
  data?: MessagePayloadMap[T],
): Promise<MessageResponseMap[T]> {
  return chrome.runtime.sendMessage({ type, data } as IMessage<MessagePayloadMap[T]>);
}

// ── Send a message to a specific tab (from background → content) ─────

export function sendTabMessage<T extends MessageType>(
  tabId: number,
  type: T,
  data?: MessagePayloadMap[T],
): Promise<MessageResponseMap[T]> {
  return chrome.tabs.sendMessage(tabId, { type, data } as IMessage<MessagePayloadMap[T]>, {
    frameId: 0,
  });
}

// ── Listener helper ──────────────────────────────────────────────────

export type MessageHandler = (
  message: IMessage,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
) => boolean | void;

export function onMessage(handler: MessageHandler): () => void {
  chrome.runtime.onMessage.addListener(handler);
  return () => chrome.runtime.onMessage.removeListener(handler);
}
