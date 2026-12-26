import type { IFormFillOptions } from "./types";
import { getDefaultOptions, CURRENT_SETTINGS_VERSION } from "./constants";
import { customFieldSchema } from "./validation";
import { z } from "zod";

const textList = z.array(z.string());
const flags = z.object({
  matchId: z.boolean(),
  matchClass: z.boolean(),
  matchName: z.boolean(),
  matchLabel: z.boolean(),
  matchPlaceholder: z.boolean(),
  matchAriaLabel: z.boolean(),
  matchAriaLabelledBy: z.boolean(),
  matchDataTestId: z.boolean(),
  matchAutocomplete: z.boolean(),
});
const fields = z.array(customFieldSchema);
const backupSchema = z.object({
  version: z.literal(CURRENT_SETTINGS_VERSION),
  agreeTermsFields: textList,
  confirmFields: textList,
  ignoredFields: textList,
  fieldMatchSettings: flags,
  fields,
  profiles: z.array(z.object({ id: z.string(), name: z.string(), urlMatch: z.string(), fields })),
  locale: z.string(),
  defaultMaxLength: z.number().int().min(1).max(10000),
  enableContextMenu: z.boolean(),
  ignoreFieldsWithContent: z.boolean(),
  ignoreHiddenFields: z.boolean(),
  triggerClickEvents: z.boolean(),
});

// Only portable fill rules. Old backups may contain credentials or sync flags.
// Never restore those or serialize them, even when a new setting is added.
function portable(options: IFormFillOptions) {
  return backupSchema.parse(options);
}

/** Encode options as a Base64 string. */
export function exportOptionsAsBase64(options: IFormFillOptions): string {
  const json = JSON.stringify(portable(options));
  return btoa(unescape(encodeURIComponent(json)));
}

/** Encode options as pretty-printed JSON. */
export function exportOptionsAsJson(options: IFormFillOptions): string {
  return JSON.stringify(portable(options), null, 2);
}

/** Trigger a file download in the browser. */
export function downloadAsFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Generate a timestamped backup filename. */
export function generateBackupFilename(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `form-fill-pro-${yyyy}-${mm}-${dd}.txt`;
}

/** Parse a backup file (tries Base64 first, then raw JSON). Throws on invalid data. */
export function parseBackupFile(content: string, local = getDefaultOptions()): IFormFillOptions {
  let parsed: unknown;

  // Try Base64 first
  try {
    const decoded = decodeURIComponent(escape(atob(content.trim())));
    parsed = JSON.parse(decoded);
  } catch {
    // Fall back to raw JSON
    try {
      parsed = JSON.parse(content.trim());
    } catch {
      throw new Error("Invalid backup file: not valid Base64 or JSON.");
    }
  }

  const result = backupSchema.safeParse(parsed);
  if (!result.success)
    throw new Error("Unsupported or incomplete settings. Choose a Form Fill Pro v1 backup.");
  return { ...local, ...result.data } as IFormFillOptions;
}
