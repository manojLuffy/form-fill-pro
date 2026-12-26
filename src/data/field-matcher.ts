import type { IFormFillOptions, ICustomField, CustomFieldType } from "@/common/types";
import { sanitizeText } from "@/common/utils";

/**
 * Build a normalised name for an element by concatenating attribute values
 * based on which matching strategies are enabled in settings.
 */
export function buildElementName(
  element: Element,
  settings: IFormFillOptions["fieldMatchSettings"],
): string {
  let name = "";

  const el = element as HTMLInputElement; // safe cast for .name/.id/.className

  if (settings.matchName) {
    name += ` ${sanitizeText(el.name || "")}`;
  }

  if (settings.matchId) {
    name += ` ${sanitizeText(el.id || "")}`;
  }

  if (settings.matchClass) {
    const className = el.className;
    name += ` ${sanitizeText(typeof className === "string" ? className : "")}`;
  }

  if (settings.matchPlaceholder) {
    name += ` ${sanitizeText(element.getAttribute("placeholder") || "")}`;
  }

  if (settings.matchLabel) {
    for (const label of Array.from(el.labels ?? [])) {
      name += ` ${sanitizeText(label.textContent || "")}`;
    }
  }

  if (settings.matchAriaLabel) {
    name += ` ${sanitizeText(element.getAttribute("aria-label") || "")}`;
  }

  if (settings.matchAriaLabelledBy) {
    const ids = (element.getAttribute("aria-labelledby") || "").split(" ");
    for (const id of ids) {
      if (!id) continue;
      const ref = (element.getRootNode() as Document | ShadowRoot).getElementById(id);
      if (ref) {
        name += ` ${sanitizeText(ref.textContent || "")}`;
      }
    }
  }

  if (settings.matchDataTestId) {
    name += ` ${sanitizeText(element.getAttribute("data-testid") || "")}`;
  }

  if (settings.matchAutocomplete) {
    name += ` ${sanitizeText(element.getAttribute("autocomplete") || "")}`;
  }

  // For custom component containers (divs), check nested hidden inputs for name/id
  const tagLower = element.tagName.toLowerCase();
  if (tagLower !== "input" && tagLower !== "textarea" && tagLower !== "select") {
    const nestedInput = element.querySelector(
      "input[type='hidden'], input",
    ) as HTMLInputElement | null;
    if (nestedInput) {
      if (settings.matchName && nestedInput.name) {
        name += ` ${sanitizeText(nestedInput.name)}`;
      }
      if (settings.matchId && nestedInput.id) {
        name += ` ${sanitizeText(nestedInput.id)}`;
      }
    }
  }

  return name;
}

/**
 * Test whether `haystack` matches any of the `needles` (case-insensitive regex).
 * Invalid regex patterns in needles are silently skipped.
 */
export function isAnyMatch(haystack: string, needles: string[]): boolean {
  for (const needle of needles) {
    try {
      if (new RegExp(needle, "i").test(haystack)) {
        return true;
      }
    } catch {
      // Invalid regex in user config — skip
    }
  }
  return false;
}

/**
 * Search for a matching custom field. Profile fields are checked first (if
 * profileIndex >= 0), then global fields. An optional `matchTypes` filter
 * restricts which field types can match.
 */
export function findCustomField(
  elementName: string,
  options: IFormFillOptions,
  profileIndex: number,
  matchTypes?: CustomFieldType[],
): ICustomField | undefined {
  const doMatchType = matchTypes && matchTypes.length > 0;

  const searchList = (fields: ICustomField[]): ICustomField | undefined => {
    for (const field of fields) {
      if (isAnyMatch(elementName, field.match)) {
        if (doMatchType) {
          if (matchTypes!.includes(field.type)) return field;
        } else {
          return field;
        }
      }
    }
    return undefined;
  };

  // Try profile fields first
  if (profileIndex >= 0 && options.profiles[profileIndex]) {
    const found = searchList(options.profiles[profileIndex].fields);
    if (found) return found;
  }

  // Fall back to global fields
  return searchList(options.fields);
}

/**
 * Build a human-readable context string for a form field, suitable for
 * semantic embedding (TF.js). Uses spaces between tokens for readability.
 */
export function buildFieldContext(
  element: Element,
  settings: IFormFillOptions["fieldMatchSettings"],
): string {
  const parts: string[] = [];
  const el = element as HTMLInputElement;

  if (settings.matchLabel && el.id) {
    const escapedId = CSS.escape(el.id);
    const labels = document.querySelectorAll(`label[for='${escapedId}']`);
    labels.forEach((label) => {
      const text = label.textContent?.trim();
      if (text) parts.push(text);
    });
  }

  const ariaLabel = element.getAttribute("aria-label")?.trim();
  if (ariaLabel) parts.push(ariaLabel);

  const placeholder = element.getAttribute("placeholder")?.trim();
  if (placeholder) parts.push(placeholder);

  if (el.name) parts.push(el.name.replace(/[_\-[\]]/g, " "));
  if (el.id) parts.push(el.id.replace(/[_\-[\]]/g, " "));

  const autocomplete = element.getAttribute("autocomplete")?.trim();
  if (autocomplete && autocomplete !== "off") parts.push(autocomplete);

  return parts.join(" ").trim();
}
