/** Strip all non-alphanumeric characters and lowercase. Used for field matching. */
export function sanitizeText(text: string): string {
  return text.replace(/[^a-zA-Z0-9]+/g, "").toLowerCase();
}

/** Split a comma-separated string into trimmed, non-empty values. */
export function csvToArray(csv: string): string[] {
  if (!csv || csv.length === 0) return [];
  return csv
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Split a multiline string into trimmed, non-empty lines. */
export function linesToArray(text: string): string[] {
  if (!text || text.length === 0) return [];
  return text
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
