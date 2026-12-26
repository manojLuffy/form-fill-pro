import React, { useState, useCallback, useEffect } from "react";
import { useOptionsStore } from "@/common/store";
import { sendMessage } from "@/common/messaging";
import {
  Card,
  Toggle,
  Input,
  Select,
  Button,
  Badge,
  Textarea,
  useToast,
} from "@/common/components";
import { clearAllCache, getCacheStats } from "@/ai/cache";
import { callAI } from "@/ai/client";
import {
  PROVIDER_DEFAULTS,
  RECOMMENDED_MODELS,
  ensureHostPermission,
  hasHostPermission,
} from "@/ai/providers";
import type { AIMode, AIEngine, AIProvider, IAIProviderConfig } from "@/common/types";
import { PersonaEditorModal } from "../components/PersonaEditorModal";
import {
  Trash2,
  Edit2,
  Plus,
  Zap,
  User,
  MessageSquare,
  AlertTriangle,
  Cpu,
  Cloud,
} from "lucide-react";

const ENGINE_OPTIONS = [
  { value: "cloud", label: "Cloud AI (requires API key)" },
  { value: "tf-local", label: "On-Device AI (TensorFlow.js, free)" },
];

const MODE_OPTIONS = [
  { value: "smart-detection", label: "Smart Detection" },
  { value: "persona", label: "Persona" },
  { value: "context", label: "Context-Aware" },
];

const PROVIDER_OPTIONS = [
  { value: "anthropic", label: PROVIDER_DEFAULTS.anthropic.name },
  { value: "openai", label: PROVIDER_DEFAULTS.openai.name },
  { value: "gemini", label: PROVIDER_DEFAULTS.gemini.name },
];

const CUSTOM_MODEL_VALUE = "__custom__";

function buildModelOptions(provider: AIProvider) {
  const models = RECOMMENDED_MODELS[provider];
  return [
    ...models.map((m) => ({ value: m.id, label: m.label })),
    { value: CUSTOM_MODEL_VALUE, label: "Custom..." },
  ];
}

export const AISettings: React.FC = () => {
  const { options, patchAISettings, removePersona, setActivePersona } = useOptionsStore();
  const { toast } = useToast();

  const [testingKey, setTestingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<"idle" | "valid" | "invalid">("idle");
  const [usage, setUsage] = useState<{ used: number; limit: number; resetDate: string } | null>(
    null,
  );
  const [cacheCount, setCacheCount] = useState(0);
  const [personaModalOpen, setPersonaModalOpen] = useState(false);
  const [editingPersonaId, setEditingPersonaId] = useState<string | null>(null);
  const [customModelInput, setCustomModelInput] = useState("");
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(false);

  const ai = options?.aiSettings;
  const provider: AIProvider = ai?.provider || "anthropic";

  // Determine whether to show custom model input
  const recommendedIds = RECOMMENDED_MODELS[provider].map((m) => m.id);
  const isCustomModel = ai?.model ? !recommendedIds.includes(ai.model) : false;

  // Load usage and cache stats
  useEffect(() => {
    sendMessage("aiGetUsage")
      .then(setUsage)
      .catch(() => {});
    getCacheStats()
      .then((s) => setCacheCount(s.count))
      .catch(() => {});
  }, []);

  // Check host permission on mount and when provider changes
  useEffect(() => {
    if (ai?.apiKey) {
      hasHostPermission(provider)
        .then((granted) => setNeedsPermission(!granted))
        .catch(() => {});
    } else {
      setNeedsPermission(false);
    }
  }, [ai?.apiKey, provider]);

  // Sync custom model input and mode when model changes
  useEffect(() => {
    if (isCustomModel && ai?.model) {
      setCustomModelInput(ai.model);
      setIsCustomMode(true);
    } else if (!isCustomModel) {
      setIsCustomMode(false);
    }
  }, [isCustomModel, ai?.model]);

  const handleProviderChange = useCallback(
    (newProvider: string) => {
      const p = newProvider as AIProvider;
      const defaults = PROVIDER_DEFAULTS[p];
      patchAISettings({
        provider: p,
        model: defaults.defaultModel,
        apiKey: "",
      });
      setKeyStatus("idle");
      setCustomModelInput("");
      setIsCustomMode(false);
    },
    [patchAISettings],
  );

  const handleModelChange = useCallback(
    (value: string) => {
      if (value === CUSTOM_MODEL_VALUE) {
        setIsCustomMode(true);
        setCustomModelInput("");
      } else {
        setIsCustomMode(false);
        patchAISettings({ model: value });
        setCustomModelInput("");
      }
    },
    [patchAISettings],
  );

  const handleCustomModelBlur = useCallback(() => {
    if (customModelInput.trim()) {
      patchAISettings({ model: customModelInput.trim() });
    }
  }, [customModelInput, patchAISettings]);

  const handleTestKey = useCallback(async () => {
    if (!ai?.apiKey) return;
    setTestingKey(true);
    setKeyStatus("idle");
    try {
      // Request host permission first (requires user gesture)
      const granted = await ensureHostPermission(provider);
      if (!granted) {
        toast("Host permission denied. Please allow API access.", "error");
        setTestingKey(false);
        return;
      }
      setNeedsPermission(false);

      const config: IAIProviderConfig = {
        provider,
        apiKey: ai.apiKey,
        model: ai.model || PROVIDER_DEFAULTS[provider].defaultModel,
      };

      await callAI("You are a test.", "Say OK.", config);
      setKeyStatus("valid");
      toast("API key is valid");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      if (msg.includes("Invalid API key") || msg.includes("401")) {
        setKeyStatus("invalid");
        toast("Invalid API key", "error");
      } else if (msg.includes("Rate limit")) {
        setKeyStatus("idle");
        toast("Rate limited. Try verifying the key later.", "error");
      } else {
        toast(`Could not validate key: ${msg}`, "error");
        setKeyStatus("idle");
      }
    } finally {
      setTestingKey(false);
    }
  }, [ai?.apiKey, ai?.model, provider, toast]);

  const handleGrantPermission = useCallback(async () => {
    try {
      const granted = await ensureHostPermission(provider);
      if (granted) {
        setNeedsPermission(false);
        toast("Permission granted");
      } else {
        toast("Permission denied", "error");
      }
    } catch {
      toast("Failed to request permission", "error");
    }
  }, [provider, toast]);

  const handleClearCache = useCallback(async () => {
    await clearAllCache();
    setCacheCount(0);
    toast("AI cache cleared");
  }, [toast]);

  if (!options || !ai) return null;

  const engine = ai.engine || "cloud";
  const isCloudEngine = engine === "cloud";
  const hasKey = ai.apiKey.length > 0;
  const showCustomInput = isCustomMode || isCustomModel;
  const selectModelValue = showCustomInput ? CUSTOM_MODEL_VALUE : ai.model;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">AI Settings</h1>
          <Badge>Optional</Badge>
        </div>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Configure AI-powered form filling.
        </p>
      </div>

      {/* AI Engine selector */}
      <Card title="AI Engine" description="Choose how AI processes form fields.">
        <div className="space-y-3">
          <Select
            label="Engine"
            value={engine}
            onChange={(v) => {
              const newEngine = v as AIEngine;
              const patch: Partial<import("@/common/types").IAISettings> = { engine: newEngine };
              // Reset to smart-detection when switching to on-device (persona/context need cloud)
              if (newEngine === "tf-local" && ai.mode !== "smart-detection") {
                patch.mode = "smart-detection";
              }
              patchAISettings(patch);
            }}
            options={ENGINE_OPTIONS}
          />
          {engine === "tf-local" && (
            <div className="flex items-start gap-2 rounded-md bg-blue-50 dark:bg-blue-900/20 p-3 text-xs text-blue-700 dark:text-blue-300">
              <Cpu className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
              <span>
                The Universal Sentence Encoder model (~30 MB) is downloaded on first use and cached
                locally when supported. Field matching runs on this device.
              </span>
            </div>
          )}
          {engine === "cloud" && (
            <div className="flex items-start gap-2 rounded-md bg-gray-50 dark:bg-gray-700/50 p-3 text-xs text-gray-600 dark:text-gray-400">
              <Cloud className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
              <span>
                Cloud fill sends field labels, names and choices to the selected provider. Context
                mode also sends the page origin, title and your prompt. Use synthetic test forms
                only. Requires an API key.
              </span>
            </div>
          )}
        </div>
      </Card>

      {/* Permission banner */}
      {isCloudEngine && needsPermission && hasKey && (
        <div className="flex items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-700 dark:bg-amber-900/20">
          <AlertTriangle className="h-5 w-5 flex-shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="flex-1 text-sm text-amber-800 dark:text-amber-200">
            API access needs authorization for {PROVIDER_DEFAULTS[provider].name}.
          </div>
          <Button variant="secondary" size="sm" onClick={handleGrantPermission}>
            Grant Access
          </Button>
        </div>
      )}

      {/* Provider selector (cloud only) */}
      {isCloudEngine && (
        <Card title="AI Provider" description="Choose which AI provider to use for form filling.">
          <Select
            label="Provider"
            value={provider}
            onChange={handleProviderChange}
            options={PROVIDER_OPTIONS}
          />
        </Card>
      )}

      {/* API Key (cloud only) */}
      {isCloudEngine && (
        <Card
          title="API Key"
          description={`Enter your ${PROVIDER_DEFAULTS[provider].name} API key to enable AI features.`}
        >
          <div className="space-y-3">
            <div className="flex gap-2">
              <div className="flex-1">
                <Input
                  type="password"
                  value={ai.apiKey}
                  onChange={(e) => {
                    const newKey = e.target.value;
                    const patch: Partial<import("@/common/types").IAISettings> = { apiKey: newKey };
                    // Auto-disable AI if key is cleared (prevents stuck toggle)
                    if (!newKey.trim() && ai.enabled) {
                      patch.enabled = false;
                    }
                    patchAISettings(patch);
                    setKeyStatus("idle");
                  }}
                  placeholder={PROVIDER_DEFAULTS[provider].keyPlaceholder}
                />
              </div>
              <Button
                variant="secondary"
                size="md"
                onClick={handleTestKey}
                loading={testingKey}
                disabled={!ai.apiKey}
              >
                Test Key
              </Button>
            </div>
            {keyStatus === "valid" && (
              <p className="text-xs text-green-600 dark:text-green-400">Key is valid</p>
            )}
            {keyStatus === "invalid" && (
              <p className="text-xs text-red-600 dark:text-red-400">Invalid key</p>
            )}
          </div>
        </Card>
      )}

      {/* Model selector (cloud only) */}
      {isCloudEngine && (
        <Card
          title="Model"
          description={`Choose which ${PROVIDER_DEFAULTS[provider].name} model to use.`}
        >
          <div className="space-y-3">
            <Select
              label="Model"
              value={selectModelValue}
              onChange={handleModelChange}
              options={buildModelOptions(provider)}
            />
            {showCustomInput && (
              <Input
                value={customModelInput}
                onChange={(e) => setCustomModelInput(e.target.value)}
                onBlur={handleCustomModelBlur}
                placeholder="Enter custom model ID..."
              />
            )}
          </div>
        </Card>
      )}

      {/* Enable AI */}
      <Card title="AI Features" description="Toggle AI-powered form filling on or off.">
        <Toggle
          label="Enable AI filling"
          description={
            !isCloudEngine
              ? "Use on-device TensorFlow.js for free AI form filling."
              : hasKey
                ? "Use AI to intelligently fill form fields."
                : "Enter an API key above to enable."
          }
          checked={ai.enabled}
          onChange={(v) => patchAISettings({ enabled: v })}
          disabled={isCloudEngine && !hasKey}
        />
      </Card>

      {/* AI Mode */}
      {ai.enabled && (isCloudEngine ? hasKey : true) && (
        <Card title="AI Mode" description="Choose how AI fills forms.">
          <div className="space-y-3">
            <Select
              label="Fill mode"
              value={ai.mode}
              onChange={(v) => patchAISettings({ mode: v as AIMode })}
              options={
                isCloudEngine
                  ? MODE_OPTIONS
                  : MODE_OPTIONS.filter((o) => o.value === "smart-detection")
              }
            />
            <div className="rounded-md bg-gray-50 dark:bg-gray-700/50 p-3 text-xs text-gray-600 dark:text-gray-400">
              {ai.mode === "smart-detection" && (
                <div className="flex items-start gap-2">
                  <Zap className="h-3.5 w-3.5 mt-0.5 text-amber-500" />
                  <span>
                    AI analyzes each field's attributes and surrounding context to determine the
                    best value. Works well for most forms.
                  </span>
                </div>
              )}
              {ai.mode === "persona" && (
                <div className="flex items-start gap-2">
                  <User className="h-3.5 w-3.5 mt-0.5 text-indigo-500" />
                  <span>
                    Fill forms using a consistent persona identity. Great for testing with specific
                    user profiles.
                  </span>
                </div>
              )}
              {ai.mode === "context" && (
                <div className="flex items-start gap-2">
                  <MessageSquare className="h-3.5 w-3.5 mt-0.5 text-purple-500" />
                  <span>
                    AI reads the page URL, title, and form structure to understand context and
                    generate appropriate values.
                  </span>
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Personas (cloud only) */}
      {isCloudEngine && ai.enabled && hasKey && ai.mode === "persona" && (
        <Card title="Personas" description="Manage AI personas for form filling.">
          <div className="space-y-3">
            {/* Active persona selector */}
            <Select
              label="Active persona"
              value={ai.activePersonaId || ""}
              onChange={(v) => setActivePersona(v || null)}
              options={[
                { value: "", label: "None selected" },
                ...ai.personas.map((p) => ({
                  value: p.id,
                  label: p.name + (p.isBuiltIn ? "" : " (custom)"),
                })),
              ]}
            />

            {/* Persona list */}
            <div className="space-y-2 mt-2">
              {ai.personas.map((persona) => (
                <div
                  key={persona.id}
                  className={`flex items-center justify-between rounded-md border px-3 py-2 text-sm ${
                    persona.id === ai.activePersonaId
                      ? "border-indigo-300 bg-indigo-50 dark:border-indigo-700 dark:bg-indigo-900/20"
                      : "border-gray-200 dark:border-gray-700"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900 dark:text-gray-100">
                        {persona.name}
                      </span>
                      {persona.isBuiltIn && (
                        <Badge variant="default" className="text-[10px]">
                          Built-in
                        </Badge>
                      )}
                      {persona.generatedData && (
                        <Badge variant="success" className="text-[10px]">
                          Generated
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                      {persona.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 ml-2">
                    <button
                      onClick={() => {
                        setEditingPersonaId(persona.id);
                        setPersonaModalOpen(true);
                      }}
                      className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-300"
                      title="Edit"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    {!persona.isBuiltIn && (
                      <button
                        onClick={() => {
                          removePersona(persona.id);
                          toast("Persona removed");
                        }}
                        className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 dark:hover:text-red-400"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditingPersonaId(null);
                setPersonaModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Create Persona
            </Button>
          </div>
        </Card>
      )}

      {/* Custom Prompt (cloud only) */}
      {isCloudEngine && ai.enabled && hasKey && ai.mode === "context" && (
        <Card
          title="Custom Prompt"
          description="Persistent instructions sent with every AI fill request in context mode."
        >
          <Textarea
            value={ai.customPrompt}
            onChange={(e) => patchAISettings({ customPrompt: e.target.value })}
            placeholder="e.g., Use a professional tone, prefer US-format dates, always use test credit card numbers..."
            rows={3}
          />
        </Card>
      )}

      {/* Usage (cloud only) */}
      {isCloudEngine && hasKey && (
        <Card title="Usage" description="Monthly AI fill usage.">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-700 dark:text-gray-300">
                {usage ? `${usage.used} / ${usage.limit}` : "Loading..."}
              </span>
              {usage && (
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  Resets {new Date(usage.resetDate).toLocaleDateString()}
                </span>
              )}
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                style={{
                  width: usage ? `${Math.min((usage.used / usage.limit) * 100, 100)}%` : "0%",
                }}
              />
            </div>
          </div>
        </Card>
      )}

      {/* Cache (cloud only) */}
      {isCloudEngine && hasKey && (
        <Card title="Cache" description="Cached AI responses for faster repeat fills.">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-700 dark:text-gray-300">
              {cacheCount} cached {cacheCount === 1 ? "response" : "responses"}
            </span>
            <Button variant="secondary" size="sm" onClick={handleClearCache}>
              Clear Cache
            </Button>
          </div>
        </Card>
      )}

      {/* Persona Editor Modal */}
      <PersonaEditorModal
        open={personaModalOpen}
        onClose={() => {
          setPersonaModalOpen(false);
          setEditingPersonaId(null);
        }}
        editingPersonaId={editingPersonaId}
      />
    </div>
  );
};
