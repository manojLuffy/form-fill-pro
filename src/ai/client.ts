import { getOptions, setOptions } from "@/common/storage";
import type { IAIProviderConfig } from "@/common/types";
import { PROVIDER_DEFAULTS, PROVIDER_HOST_PERMISSIONS } from "./providers";

const MAX_TOKENS = 2048;
const TIMEOUT_MS = 15_000;
const MONTHLY_LIMIT = 500;

// ── Anthropic Messages API ──────────────────────────────────────────

async function callAnthropic(
  systemPrompt: string,
  userMessage: string,
  config: IAIProviderConfig,
): Promise<string> {
  const baseUrl = config.baseUrl || PROVIDER_DEFAULTS.anthropic.baseUrl;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(baseUrl, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": config.apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: MAX_TOKENS,
        system: systemPrompt,
        messages: [{ role: "user", content: userMessage }],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const status = response.status;
      if (status === 401) throw new Error("Invalid API key");
      if (status === 429) throw new Error("Rate limit exceeded");
      throw new Error(`API error: ${status}`);
    }

    const json = await response.json();
    const text = json.content?.find((block: { type?: string }) => block.type === "text")?.text;
    if (typeof text !== "string") {
      throw new Error("Unexpected API response format");
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

// ── OpenAI-compatible Chat Completions API (used by OpenAI & Gemini) ─

async function callOpenAICompatible(
  systemPrompt: string,
  userMessage: string,
  config: IAIProviderConfig,
): Promise<string> {
  const defaultUrl = PROVIDER_DEFAULTS[config.provider].baseUrl;
  const baseUrl = config.baseUrl || defaultUrl;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(baseUrl, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: MAX_TOKENS,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const status = response.status;
      if (status === 401) throw new Error("Invalid API key");
      if (status === 429) throw new Error("Rate limit exceeded");
      throw new Error(`API error: ${status}`);
    }

    const json = await response.json();
    const text = json.choices?.[0]?.message?.content;
    if (typeof text !== "string") {
      throw new Error("Unexpected API response format");
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

// ── Unified caller ──────────────────────────────────────────────────

/**
 * Route an AI call to the appropriate provider backend.
 * Checks for host permission before making the request.
 */
export async function callAI(
  systemPrompt: string,
  userMessage: string,
  config: IAIProviderConfig,
): Promise<string> {
  if (config.baseUrl && config.baseUrl !== PROVIDER_DEFAULTS[config.provider].baseUrl) {
    throw new Error("Unexpected provider endpoint");
  }
  // Check host permission
  const originPattern = PROVIDER_HOST_PERMISSIONS[config.provider];
  const hasPermission = await chrome.permissions.contains({ origins: [originPattern] });
  if (!hasPermission) {
    throw new Error("Host permission not granted. Please configure the provider in settings.");
  }

  switch (config.provider) {
    case "anthropic":
      return callAnthropic(systemPrompt, userMessage, config);
    case "openai":
    case "gemini":
      return callOpenAICompatible(systemPrompt, userMessage, config);
    default:
      throw new Error(`Unknown provider: ${config.provider}`);
  }
}

// ── Usage tracking (unchanged) ──────────────────────────────────────

export async function incrementUsage(): Promise<void> {
  const options = await getOptions();
  const ai = options.aiSettings;

  // Reset if past reset date
  const now = new Date();
  if (new Date(ai.usageResetDate) <= now) {
    ai.usageThisMonth = 0;
    ai.usageResetDate = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();
  }

  ai.usageThisMonth += 1;
  await setOptions({ ...options, aiSettings: ai });
}

export async function getUsage(): Promise<{
  used: number;
  limit: number;
  resetDate: string;
}> {
  const options = await getOptions();
  const ai = options.aiSettings;

  // Reset if past reset date
  const now = new Date();
  if (new Date(ai.usageResetDate) <= now) {
    ai.usageThisMonth = 0;
    ai.usageResetDate = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();
    await setOptions({ ...options, aiSettings: ai });
  }

  return {
    used: ai.usageThisMonth,
    limit: MONTHLY_LIMIT,
    resetDate: ai.usageResetDate,
  };
}

export async function checkUsageLimit(): Promise<boolean> {
  const usage = await getUsage();
  return usage.used < usage.limit;
}
