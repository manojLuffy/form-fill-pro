import type { AIProvider } from "@/common/types";

// ── Provider defaults ───────────────────────────────────────────────

export interface IProviderDefaults {
  name: string;
  defaultModel: string;
  baseUrl: string;
  keyPlaceholder: string;
}

export const PROVIDER_DEFAULTS: Record<AIProvider, IProviderDefaults> = {
  anthropic: {
    name: "Anthropic (Claude)",
    defaultModel: "claude-haiku-5-5",
    baseUrl: "https://api.anthropic.com/v1/messages",
    keyPlaceholder: "sk-ant-api03-...",
  },
  openai: {
    name: "OpenAI (GPT)",
    defaultModel: "gpt-4o-mini",
    baseUrl: "https://api.openai.com/v1/chat/completions",
    keyPlaceholder: "sk-...",
  },
  gemini: {
    name: "Google (Gemini)",
    defaultModel: "gemini-helium",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    keyPlaceholder: "AIza...",
  },
};

// ── Recommended models ──────────────────────────────────────────────

export interface IRecommendedModel {
  id: string;
  label: string;
}

export const RECOMMENDED_MODELS: Record<AIProvider, IRecommendedModel[]> = {
  anthropic: [
    { id: "claude-haiku-5-5", label: "Claude Haiku 5.5" },
    { id: "claude-sonnet-5-6", label: "Claude Sonnet 5.6" },
  ],
  openai: [
    { id: "gpt-4o-mini", label: "GPT-4o Mini" },
    { id: "gpt-4o", label: "GPT-4o" },
  ],
  gemini: [{ id: "gemini-helium", label: "Gemini Helium" }],
};

// ── Host permissions ────────────────────────────────────────────────

export const PROVIDER_HOST_PERMISSIONS: Record<AIProvider, string> = {
  anthropic: "https://api.anthropic.com/*",
  openai: "https://api.openai.com/*",
  gemini: "https://generativelanguage.googleapis.com/*",
};

/**
 * Request the host permission for a given provider.
 * Must be called from a user-gesture context (e.g. button click).
 * Returns true if the permission is granted.
 */
export async function ensureHostPermission(provider: AIProvider): Promise<boolean> {
  const origin = PROVIDER_HOST_PERMISSIONS[provider];
  const already = await chrome.permissions.contains({ origins: [origin] });
  if (already) return true;
  return chrome.permissions.request({ origins: [origin] });
}

/**
 * Check whether the host permission for a provider is currently granted.
 */
export async function hasHostPermission(provider: AIProvider): Promise<boolean> {
  const origin = PROVIDER_HOST_PERMISSIONS[provider];
  return chrome.permissions.contains({ origins: [origin] });
}
