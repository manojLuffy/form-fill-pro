import type {
  IAIFieldInfo,
  IAIFillResponse,
  IFieldMatchSettings,
  IAIProviderConfig,
} from "@/common/types";
import { callAI } from "./client";
import { FIELD_ANALYSIS_SYSTEM_PROMPT, buildFieldAnalysisMessage } from "./prompt-templates";

export async function analyzeFields(
  fields: IAIFieldInfo[],
  config: IAIProviderConfig,
  locale: string,
): Promise<IAIFillResponse> {
  const userMessage = buildFieldAnalysisMessage(fields, locale);
  const raw = await callAI(FIELD_ANALYSIS_SYSTEM_PROMPT, userMessage, config);

  // Parse JSON — strip potential markdown fences
  const cleaned = raw
    .replace(/^```(?:json)?\n?/m, "")
    .replace(/\n?```$/m, "")
    .trim();

  let parsed: IAIFillResponse;
  try {
    parsed = JSON.parse(cleaned) as IAIFillResponse;
  } catch {
    throw new Error(`Failed to parse AI response as JSON: ${cleaned.slice(0, 200)}`);
  }

  if (!Array.isArray(parsed.mappings)) {
    throw new Error("Invalid AI response: missing mappings array");
  }

  return parsed;
}

/** Extract IAIFieldInfo metadata from a DOM element. Used by the content script. */
export function extractFieldInfo(
  element: Element,
  index: number,
  fieldMatchSettings: IFieldMatchSettings,
): IAIFieldInfo {
  const el = element as HTMLInputElement;
  const tagName = element.tagName.toLowerCase();
  const inputType = tagName === "input" ? (el.type || "text").toLowerCase() : tagName;

  const label = fieldMatchSettings.matchLabel
    ? Array.from(el.labels ?? [])
        .map((item) => item.textContent?.trim())
        .join(" ")
        .slice(0, 150)
    : "";

  // Get select options
  let options: string[] | undefined;
  if (tagName === "select") {
    const selectEl = element as HTMLSelectElement;
    options = Array.from(selectEl.options).map((o) => o.value || o.text);
  }

  // Get radio options
  if (inputType === "radio" && el.name) {
    const radios = document.querySelectorAll(`input[name="${CSS.escape(el.name)}"]`);
    options = Array.from(radios).map((r) => (r as HTMLInputElement).value);
  }

  // Avoid collecting unrelated text or existing values from the page.
  return {
    index,
    tagName,
    inputType,
    name: el.name || "",
    id: el.id || "",
    placeholder: element.getAttribute("placeholder") || "",
    label,
    ariaLabel: element.getAttribute("aria-label") || "",
    autocomplete: element.getAttribute("autocomplete") || "",
    options,
    surrounding: "",
  };
}
