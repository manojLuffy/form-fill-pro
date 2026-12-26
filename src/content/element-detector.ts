import type { IFormFillOptions } from "@/common/types";
import { collectFromShadowRoots } from "./shadow-dom";
import { buildElementName, isAnyMatch } from "@/data/field-matcher";
import {
  detectCustomSelectComponents,
  type ICustomSelectComponent,
} from "./custom-component-detector";

/** Custom select components detected during the last call to detectFillableElements. */
export let pendingCustomSelects: ICustomSelectComponent[] = [];

/** Clear references to prevent memory leaks. Call after filling is complete. */
export function clearPendingCustomSelects(): void {
  pendingCustomSelects = [];
}

const FILLABLE_SELECTORS = [
  "input:not(:disabled):not([readonly])",
  "textarea:not(:disabled):not([readonly])",
  "select:not(:disabled):not([readonly])",
  '[contenteditable="true"], [contenteditable=""]',
];

const IGNORED_INPUT_TYPES = new Set(["button", "submit", "reset", "file", "hidden", "image"]);

export function isElementVisible(element: Element): boolean {
  const el = element as HTMLElement;
  if (el.closest("[hidden], [inert], [aria-hidden=true]")) return false;
  if (!el.offsetHeight && !el.offsetWidth) return false;
  if (window.getComputedStyle(el).visibility === "hidden") return false;
  return true;
}

/**
 * Detect all fillable elements within `container`, applying the user's
 * ignore/filter settings. Returns elements in DOM order.
 */
export function detectFillableElements(
  container: Document | Element,
  options: IFormFillOptions,
): Element[] {
  const unique = collectFromShadowRoots(container, FILLABLE_SELECTORS.join(","));
  const seen = new Set(unique);

  // Detect custom select components (React Select, MUI, Ant Design)
  const customSelects = detectCustomSelectComponents(container);
  pendingCustomSelects = customSelects;

  // Add custom select containers to the element list (deduplicated)
  for (const cs of customSelects) {
    if (!seen.has(cs.container)) {
      seen.add(cs.container);
      unique.push(cs.container);
    }
  }

  return unique.filter((element) => {
    const el = element as HTMLInputElement;
    const tagName = element.tagName.toLowerCase();

    // Filter out non-fillable input types
    if (tagName === "input" && IGNORED_INPUT_TYPES.has((el.type || "").toLowerCase())) {
      return false;
    }

    if (el.matches(":disabled, [readonly], [aria-disabled=true]") || el.closest("[inert]"))
      return false;
    if (customSelects.some((cs) => cs.container !== element && cs.container.contains(element)))
      return false;
    // Never flatten a rich text editor or overwrite an existing password.
    if (element.hasAttribute("contenteditable") && element.children.length) return false;
    if (el.type === "password" && el.value) return false;
    if (el.autocomplete === "one-time-code" || el.autocomplete === "current-password") return false;

    // Filter out hidden elements
    if (options.ignoreHiddenFields && !isElementVisible(element)) {
      return false;
    }

    // Filter out elements matching ignored patterns
    const elementName = buildElementName(element, options.fieldMatchSettings);
    if (
      el.type === "checkbox" &&
      isAnyMatch(
        elementName + " " + (el.closest("label")?.textContent ?? ""),
        options.agreeTermsFields,
      )
    )
      return false;
    if (isAnyMatch(elementName, options.ignoredFields)) {
      return false;
    }

    // Filter out elements with existing content
    if (options.ignoreFieldsWithContent) {
      if (tagName === "input" && el.type === "radio") {
        const root = element.getRootNode() as Document | ShadowRoot;
        if (
          el.checked ||
          (el.name &&
            Array.from(root.querySelectorAll<HTMLInputElement>('input[type="radio"]:checked')).some(
              (other) => other.form === el.form && other.name === el.name,
            ))
        ) {
          return false;
        }
      } else if (el.type === "checkbox") {
        if (el.checked) return false;
      } else if (customSelects.some((cs) => cs.container === element && cs.hiddenInput?.value)) {
        return false;
      } else if (
        (element as HTMLElement).isContentEditable &&
        tagName !== "input" &&
        tagName !== "textarea" &&
        tagName !== "select"
      ) {
        if (element.textContent && element.textContent.trim().length > 0) {
          return false;
        }
      } else if (tagName !== "input" || (el.type !== "checkbox" && el.type !== "radio")) {
        if (el.value && el.value.trim().length > 0) {
          return false;
        }
      }
    }

    return true;
  });
}
