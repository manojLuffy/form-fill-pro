/**
 * Collect elements matching `selector` from `root` and any open shadow roots
 * nested within. Limits recursion depth to avoid pathological pages.
 */
const MAX_SHADOW_DEPTH = 10;

export function collectFromShadowRoots(
  root: Document | Element | ShadowRoot,
  selector: string,
  depth = 0,
): Element[] {
  const results: Element[] = [];

  root.querySelectorAll(selector).forEach((el) => results.push(el));

  // Recurse into open shadow roots (with depth limit)
  if (depth < MAX_SHADOW_DEPTH) {
    root.querySelectorAll("*").forEach((el) => {
      if (el.shadowRoot) {
        results.push(...collectFromShadowRoots(el.shadowRoot, selector, depth + 1));
      }
    });
  }

  return results;
}
