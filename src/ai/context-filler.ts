import type { IAIFieldInfo, IAIFillResponse, IAIProviderConfig } from "@/common/types";
import { callAI } from "./client";
import {
  CONTEXT_FILL_SYSTEM_PROMPT,
  buildContextFillMessage,
} from "./prompt-templates";

export async function contextFill(
  fields: IAIFieldInfo[],
  url: string,
  pageTitle: string,
  config: IAIProviderConfig,
  locale: string,
  customPrompt?: string,
): Promise<IAIFillResponse> {
  const userMessage = buildContextFillMessage(fields, url, pageTitle, locale, customPrompt);
  const raw = await callAI(CONTEXT_FILL_SYSTEM_PROMPT, userMessage, config);

  const cleaned = raw.replace(/^```(?:json)?\n?/m, "").replace(/\n?```$/m, "").trim();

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
