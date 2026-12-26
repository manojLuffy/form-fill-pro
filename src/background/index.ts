import { prepare } from "@/common/prepare";
import type {
  IMessage,
  IFormFillOptions,
  FillScope,
  IAIFieldInfo,
  IAIProviderConfig,
} from "@/common/types";
import { getOptions } from "@/common/storage";
import { analyzeFields } from "@/ai/field-analyzer";
import { generatePersona, applyPersonaToFields } from "@/ai/persona-generator";
import { contextFill } from "@/ai/context-filler";
import { incrementUsage, getUsage, checkUsageLimit } from "@/ai/client";
import { PROVIDER_DEFAULTS, hasHostPermission } from "@/ai/providers";
import { getCachedResponse, setCachedResponse, buildCacheKey, clearExpiredCache } from "@/ai/cache";
import { matchFieldsWithTF, initTFEngine } from "@/ai/tf-bridge";

// Keep storage, including optional provider credentials, in trusted extension contexts.
// Injected code receives only the settings supplied by the worker.
void chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
void chrome.storage.sync.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });

// ── Profile override map ─────────────────────────────────────────────

const profileOverrides = new Map<number, string>();

// Clean up overrides when tabs are closed or navigate
chrome.tabs.onRemoved.addListener((tabId) => {
  profileOverrides.delete(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url || changeInfo.status === "loading") {
    profileOverrides.delete(tabId);
    clearProfileBadge(tabId);
  }
});

// ── Context menus ────────────────────────────────────────────────────

async function createContextMenus(enabled: boolean) {
  await chrome.contextMenus.removeAll();

  if (enabled) {
    chrome.contextMenus.create({
      id: "form-fill-pro-all",
      title: "Fill all inputs",
      contexts: ["page", "editable"],
    });

    chrome.contextMenus.create({
      id: "form-fill-pro-form",
      title: "Fill this form",
      contexts: ["editable"],
    });

    chrome.contextMenus.create({
      id: "form-fill-pro-input",
      title: "Fill this input",
      contexts: ["editable"],
    });
  }
}

// ── Execute fill in the active tab ───────────────────────────────────

async function getActiveTabId(): Promise<number | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab?.id;
}

type LocalAction = "fillAll" | "fillForm" | "fillInput" | "undoFill" | "previewSteps";
type FillResult = { count: number; error?: string; steps?: string };
const unavailable = { count: 0, error: "Open a regular web page and try again." };

async function localAction(type: LocalAction, tabId?: number): Promise<FillResult> {
  tabId ??= await getActiveTabId();
  if (tabId === undefined) return unavailable;
  try {
    await prepare(tabId);
    return (
      (await chrome.tabs.sendMessage(
        tabId,
        {
          type,
          data: { profileId: profileOverrides.get(tabId) },
        } satisfies IMessage,
        { frameId: 0 },
      )) ?? unavailable
    );
  } catch {
    return unavailable;
  }
}

function executeFill(scope: FillScope, tabId?: number) {
  return localAction(
    scope === "all" ? "fillAll" : scope === "form" ? "fillForm" : "fillInput",
    tabId,
  );
}

// ── AI fill orchestration ────────────────────────────────────────────

async function executeAIFill(
  scope: FillScope,
  customPrompt?: string,
  personaId?: string,
): Promise<FillResult> {
  const tabId = await getActiveTabId();
  if (tabId === undefined) return { count: 0 };

  const options = await getOptions();
  const ai = options.aiSettings;

  if (!ai.enabled) return { count: 0, error: "Enable AI in settings first." };
  try {
    await prepare(tabId);
  } catch {
    return unavailable;
  }

  // Use TF.js local engine if explicitly selected
  if (ai.engine === "tf-local") {
    try {
      return await executeTFLocalFill(scope, tabId);
    } catch (err) {
      return { count: 0, error: "Model unavailable. Try a regular fill." };
    }
  }

  // Cloud engine requires an API key
  if (!ai.apiKey || !(await hasHostPermission(ai.provider))) {
    return { count: 0, error: "Check your AI key and provider permission." };
  }

  // Build provider config
  const config: IAIProviderConfig = {
    provider: ai.provider || "anthropic",
    apiKey: ai.apiKey,
    model: ai.model || PROVIDER_DEFAULTS[ai.provider || "anthropic"].defaultModel,
  };

  // Check usage limit
  const withinLimit = await checkUsageLimit();
  if (!withinLimit) {
    return { count: 0, error: "AI usage limit reached. Try a regular fill." };
  }

  try {
    // 1. Collect field info from content script
    const fieldResponse = (await chrome.tabs.sendMessage(tabId, {
      type: "collectFieldInfo",
      data: { scope, profileId: profileOverrides.get(tabId) },
    } as IMessage)) as { fields: IAIFieldInfo[]; url: string; title: string; generation?: number };

    if (!fieldResponse?.fields?.length) {
      return { count: 0 };
    }

    const { fields, url, title } = fieldResponse;

    // 2. Check cache
    const cacheKey = [
      buildCacheKey(url, fields),
      ai.provider,
      ai.model,
      ai.mode,
      options.locale,
    ].join("|");
    const canCache = ai.mode === "smart-detection" && !customPrompt;
    const cached = canCache && (await getCachedResponse(cacheKey, ai.cacheTTLHours));

    let mappings;

    if (cached) {
      mappings = cached.mappings;
    } else {
      // 3. Call AI based on mode
      let aiResponse;

      if (ai.mode === "persona") {
        // Find the active persona
        const activeId = personaId || ai.activePersonaId;
        const persona = activeId ? ai.personas.find((p) => p.id === activeId) : null;

        if (persona?.generatedData) {
          // Use pre-generated persona data
          const personaMappings = applyPersonaToFields(persona.generatedData, fields);
          aiResponse = {
            formType: "unknown" as const,
            mappings: personaMappings,
            personaData: persona.generatedData,
          };
        } else if (persona) {
          // Generate persona data on-the-fly via AI, then map
          const personaData = await generatePersona(persona.description, config);
          const personaMappings = applyPersonaToFields(personaData, fields);
          aiResponse = { formType: "unknown" as const, mappings: personaMappings, personaData };
        } else {
          // No persona selected — fall back to smart detection
          aiResponse = await analyzeFields(fields, config, options.locale);
        }
      } else if (ai.mode === "context" || customPrompt) {
        const prompt = customPrompt || ai.customPrompt || undefined;
        aiResponse = await contextFill(fields, url, title, config, options.locale, prompt);
      } else {
        // smart-detection
        aiResponse = await analyzeFields(fields, config, options.locale);
      }

      // 4. Cache the response
      if (canCache) await setCachedResponse(cacheKey, aiResponse, ai.cacheTTLHours);
      mappings = aiResponse.mappings;
    }

    // 5. Apply mappings via content script
    const applyResponse = (await chrome.tabs.sendMessage(tabId, {
      type: "applyAIFill",
      data: { mappings, generation: fieldResponse.generation },
    } as IMessage)) as { count: number };

    // 6. Increment usage only for actual API calls (not cached)
    if (!cached) {
      await incrementUsage();
    }

    return applyResponse || { count: 0 };
  } catch (err) {
    return { count: 0, error: "AI fill failed. Check your provider settings." };
  }
}

// ── TF.js local fill ─────────────────────────────────────────────────

async function executeTFLocalFill(
  scope: FillScope,
  tabId: number,
): Promise<{ count: number }> {
  // 1. Collect field info from content script (also caches elements)
  const fieldResponse = (await chrome.tabs.sendMessage(tabId, {
    type: "collectFieldInfo",
    data: { scope, profileId: profileOverrides.get(tabId) },
  } as IMessage)) as { fields: IAIFieldInfo[]; url: string; title: string; generation?: number };

  if (!fieldResponse?.fields?.length) {
    return { count: 0 };
  }

  const { fields } = fieldResponse;

  // 2. Let the content script fill regex-matched fields first (respects custom fields & profiles)
  const regexResponse = (await chrome.tabs.sendMessage(tabId, {
    type: "regexFillAndReport",
  } as IMessage)) as { filledCount: number; unmatchedIndices: number[] };

  const regexFilled = regexResponse?.filledCount ?? 0;
  const unmatchedIndices = regexResponse?.unmatchedIndices ?? fields.map((_, i) => i);

  if (unmatchedIndices.length === 0) {
    return { count: regexFilled };
  }

  // 3. Build context strings for TF.js — only for unmatched fields
  const unmatchedFields = unmatchedIndices.map((i) => fields[i]);
  const tfFields = unmatchedFields.map((f) => ({
    index: f.index,
    context:
      [f.label, f.placeholder, f.name, f.ariaLabel, f.autocomplete]
        .filter(Boolean)
        .join(" ")
        .trim() || "input field",
  }));

  // 4. Initialize TF engine and match
  if (!(await initTFEngine())) throw new Error("Local model not available");
  const predictions = (await matchFieldsWithTF(tfFields)).filter((m) => m.type !== null);
  if (predictions.length === 0) {
    return { count: regexFilled };
  }

  // 5. Apply TF.js results via content script
  const applyResponse = (await chrome.tabs.sendMessage(tabId, {
    type: "applyAIFill",
    data: { predictions, generation: fieldResponse.generation },
  } as IMessage)) as { count: number };

  return { count: regexFilled + (applyResponse?.count ?? 0) };
}

// ── Badge management ─────────────────────────────────────────────────

function setProfileBadge(tabId: number, name: string): void {
  chrome.action.setBadgeText({ text: "★", tabId });
  chrome.action.setBadgeBackgroundColor({ color: "#6366f1", tabId });
  chrome.action.setTitle({ title: `Form Fill Pro — ${name}`, tabId });
}

function clearProfileBadge(tabId: number): void {
  chrome.action.setBadgeText({ text: "", tabId });
  chrome.action.setTitle({ title: "Form Fill Pro", tabId });
}

// ── Message handler ──────────────────────────────────────────────────

chrome.runtime.onMessage.addListener(
  (message: IMessage & { target?: string }, sender, sendResponse): boolean | void => {
    // Let offscreen document handle its own messages
    if ((message as { target?: string }).target === "offscreen") return;

    switch (message.type) {
      case "getOptions":
        getOptions().then((opts) =>
          sendResponse({
            ...opts,
            aiSettings: { ...opts.aiSettings, apiKey: "", personas: [], customPrompt: "" },
          }),
        );
        return true; // async

      case "undoFill":
      case "previewSteps":
        localAction(message.type).then(sendResponse);
        return true;
      case "fillAll":
        executeFill("all").then(sendResponse);
        return true;

      case "fillForm":
        executeFill("form").then(sendResponse);
        return true;

      case "fillInput":
        executeFill("input").then(sendResponse);
        return true;

      // AI fill messages
      case "aiFillAll": {
        const data = (message.data || {}) as { customPrompt?: string; personaId?: string };
        executeAIFill("all", data.customPrompt, data.personaId).then(sendResponse);
        return true;
      }

      case "aiFillForm": {
        const data = (message.data || {}) as { customPrompt?: string; personaId?: string };
        executeAIFill("form", data.customPrompt, data.personaId).then(sendResponse);
        return true;
      }

      case "aiFillInput": {
        const data = (message.data || {}) as { customPrompt?: string; personaId?: string };
        executeAIFill("input", data.customPrompt, data.personaId).then(sendResponse);
        return true;
      }

      case "aiGeneratePersona": {
        const { description } = message.data as { description: string };
        (async () => {
          try {
            const options = await getOptions();
            const ai = options.aiSettings;
            if (!ai.apiKey) {
              sendResponse({ error: "No API key configured" });
              return;
            }
            const genConfig: IAIProviderConfig = {
              provider: ai.provider || "anthropic",
              apiKey: ai.apiKey,
              model: ai.model || PROVIDER_DEFAULTS[ai.provider || "anthropic"].defaultModel,
            };
            const persona = await generatePersona(description, genConfig);
            sendResponse({ persona });
          } catch (err) {
            console.warn("[Form Fill Pro] Persona generation failed:", err);
            sendResponse({
              error: err instanceof Error ? err.message : "Persona generation failed",
            });
          }
        })();
        return true;
      }

      case "aiGetUsage":
        getUsage().then(sendResponse);
        return true;

      case "getProfileOverride": {
        const { tabId: gpoTabId } = message.data as { tabId: number };
        const overrideId = profileOverrides.get(gpoTabId) ?? null;
        sendResponse({ profileId: overrideId });
        return;
      }

      case "setProfileOverride": {
        const { tabId: spoTabId, profileId } = message.data as {
          tabId: number;
          profileId: string | null;
        };
        if (profileId) {
          profileOverrides.set(spoTabId, profileId);
        } else {
          profileOverrides.delete(spoTabId);
        }
        // Update badge
        if (profileId) {
          getOptions().then((opts) => {
            const profile = opts.profiles.find((p) => p.id === profileId);
            if (profile) {
              setProfileBadge(spoTabId, profile.name);
            } else {
              // Profile was deleted — clean up the invalid override
              profileOverrides.delete(spoTabId);
              clearProfileBadge(spoTabId);
            }
          });
        } else {
          clearProfileBadge(spoTabId);
        }
        sendResponse();
        return;
      }

      case "setProfileBadge":
        if (sender.tab?.id) {
          const { name } = message.data as { name: string };
          setProfileBadge(sender.tab.id, name);
        }
        break;

      case "clearProfileBadge":
        if (sender.tab?.id) {
          clearProfileBadge(sender.tab.id);
        }
        break;
    }
  },
);

// ── Keyboard command listener ────────────────────────────────────────

chrome.commands.onCommand.addListener((command) => {
  switch (command) {
    case "fill_all_inputs":
      executeFill("all");
      break;
    case "fill_this_form":
      executeFill("form");
      break;
    case "fill_this_input":
      executeFill("input");
      break;
  }
});

// NOTE: chrome.action.onClicked does NOT fire when a default_popup is set.
// Fill actions are triggered from the popup UI buttons instead.

// ── Context menu click ───────────────────────────────────────────────

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.frameId || !tab?.id) return;
  switch (info.menuItemId) {
    case "form-fill-pro-all":
      executeFill("all", tab.id);
      break;
    case "form-fill-pro-form":
      executeFill("form", tab.id);
      break;
    case "form-fill-pro-input":
      executeFill("input", tab.id);
      break;
  }
});

// ── Initialization ───────────────────────────────────────────────────

chrome.runtime.onInstalled.addListener(async () => {
  const options = await getOptions();
  createContextMenus(options.enableContextMenu);
  // Clear expired AI cache on install/update
  await clearExpiredCache();
});

// Rebuild menus only when needed.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local" && changes["options"]) {
    const newOptions = changes["options"].newValue as IFormFillOptions;
    if (
      newOptions &&
      newOptions.enableContextMenu !==
        (changes["options"].oldValue as IFormFillOptions | undefined)?.enableContextMenu
    ) {
      createContextMenus(newOptions.enableContextMenu);
    }
  }
  // React to sync changes (from another device)
  if (areaName === "sync" && changes["options_meta"]) {
    getOptions()
      .then((merged) => {
        createContextMenus(merged.enableContextMenu);
      })
      .catch(() => {});
  }
});
