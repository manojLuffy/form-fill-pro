export type CustomSelectType = "react-select" | "mui-select" | "ant-select";

export interface ICustomSelectComponent {
  type: CustomSelectType;
  container: Element;
  hiddenInput: HTMLInputElement | null;
  options: string[];
}

/** Normalize text: trim and collapse internal whitespace. */
function normalizeText(text: string | null | undefined): string {
  return (text ?? "").trim().replace(/\s+/g, " ");
}

/** Detect custom select components (React Select, MUI Select, Ant Design Select) within a container. */
export function detectCustomSelectComponents(
  container: Document | Element,
): ICustomSelectComponent[] {
  const results: ICustomSelectComponent[] = [];

  // React Select
  detectReactSelect(container, results);
  // MUI Select
  detectMUISelect(container, results);
  // Ant Design Select
  detectAntSelect(container, results);

  return results;
}

function detectReactSelect(container: Document | Element, results: ICustomSelectComponent[]) {
  // React Select uses [class*="react-select"] containers with nested controls
  const candidates = container.querySelectorAll(
    '[class*="react-select"], [class*="css-"][class*="-container"]',
  );

  for (const el of Array.from(candidates)) {
    const className = el.className || "";
    if (typeof className !== "string") continue;

    // Must have a control element inside
    const control =
      el.querySelector('[class*="-control"]') ||
      el.querySelector('[class*="react-select__control"]');
    if (!control) continue;

    // Avoid duplicates — check if this is actually a React Select container
    if (
      !className.includes("react-select") &&
      !el.querySelector('[class*="react-select"]') &&
      !el.querySelector('[class*="-indicatorContainer"]')
    ) {
      continue;
    }

    const hiddenInput = el.querySelector('input[type="hidden"]') as HTMLInputElement | null;
    const options = extractReactSelectOptions(el);
    results.push({ type: "react-select", container: el, hiddenInput, options });
  }
}

function extractReactSelectOptions(container: Element): string[] {
  // Options may be in an open menu or stored in aria attributes
  const menuOptions = container.querySelectorAll('[class*="-option"]');
  if (menuOptions.length > 0) {
    return Array.from(menuOptions).map((o) => normalizeText(o.textContent));
  }

  // Check for hidden input with data attributes
  const hiddenInput = container.querySelector("input[type='hidden']") as HTMLInputElement | null;
  if (hiddenInput?.getAttribute("data-options")) {
    try {
      return JSON.parse(hiddenInput.getAttribute("data-options")!) as string[];
    } catch {
      // ignore
    }
  }

  return [];
}

function detectMUISelect(container: Document | Element, results: ICustomSelectComponent[]) {
  const candidates = container.querySelectorAll(
    '[class*="MuiSelect"], [role="combobox"][class*="Mui"]',
  );

  const containerEl = container instanceof Element ? container : null;

  for (const el of Array.from(candidates)) {
    // Find the actual select root (may be the element itself or a parent)
    // Bound by container to avoid escaping scope
    let selectRoot =
      el.closest('[class*="MuiFormControl"]') ||
      el.closest('[class*="MuiSelect-root"]') ||
      el;
    if (containerEl && selectRoot !== containerEl && !containerEl.contains(selectRoot)) {
      selectRoot = el;
    }

    // Avoid duplicates
    if (results.some((r) => r.container === selectRoot)) continue;

    const hiddenInput =
      (selectRoot.querySelector("input[type='hidden']") as HTMLInputElement) ??
      (selectRoot.querySelector("input") as HTMLInputElement) ??
      null;

    const options = extractMUISelectOptions(selectRoot);
    results.push({ type: "mui-select", container: selectRoot, hiddenInput, options });
  }
}

function extractMUISelectOptions(container: Element): string[] {
  // MUI renders options in a portal. Check for aria-owns or data attributes.
  const listboxId = container.querySelector("[aria-owns]")?.getAttribute("aria-owns");
  if (listboxId) {
    const listbox = document.getElementById(listboxId);
    if (listbox) {
      return Array.from(listbox.querySelectorAll('[role="option"]')).map(
        (o) => normalizeText(o.textContent),
      );
    }
  }

  // Fallback: check for options rendered inline
  const options = container.querySelectorAll('[role="option"], [class*="MuiMenuItem"]');
  return Array.from(options).map((o) => normalizeText(o.textContent));
}

function detectAntSelect(container: Document | Element, results: ICustomSelectComponent[]) {
  const candidates = container.querySelectorAll(
    '.ant-select, [class*="ant-select"]',
  );

  for (const el of Array.from(candidates)) {
    const className = el.className || "";
    if (typeof className !== "string") continue;
    if (!className.includes("ant-select")) continue;

    // Avoid duplicates and child elements — bound by container
    let selectRoot = el.closest(".ant-select") || el;
    const antContainerEl = container instanceof Element ? container : null;
    if (antContainerEl && selectRoot !== antContainerEl && !antContainerEl.contains(selectRoot)) {
      selectRoot = el;
    }
    if (results.some((r) => r.container === selectRoot)) continue;

    const hiddenInput = selectRoot.querySelector("input[type='hidden']") as HTMLInputElement | null;
    const options = extractAntSelectOptions(selectRoot);
    results.push({ type: "ant-select", container: selectRoot, hiddenInput, options });
  }
}

function extractAntSelectOptions(container: Element): string[] {
  // Ant Design renders dropdown in a portal. Check for aria reference.
  const combobox = container.querySelector('[role="combobox"]');
  const listboxId = combobox?.getAttribute("aria-owns") || combobox?.getAttribute("aria-controls");
  if (listboxId) {
    const listbox = document.getElementById(listboxId);
    if (listbox) {
      return Array.from(listbox.querySelectorAll('[class*="ant-select-item-option"]')).map(
        (o) => normalizeText(o.textContent),
      );
    }
  }

  return [];
}
