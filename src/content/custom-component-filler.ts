import type { ICustomSelectComponent } from "./custom-component-detector";

/** Fill a custom select component by selecting a value from its available options. */
export async function fillCustomSelect(
  component: ICustomSelectComponent,
  value?: string,
): Promise<boolean> {
  const targetValue = value || pickRandomOption(component.options);

  switch (component.type) {
    case "react-select":
      return fillReactSelect(component.container, targetValue);
    case "mui-select":
      return fillMUISelect(component.container, targetValue);
    case "ant-select":
      return fillAntSelect(component.container, targetValue);
    default:
      return false;
  }
}

function pickRandomOption(options: string[]): string | null {
  if (options.length === 0) return null;
  return options[Math.floor(Math.random() * options.length)];
}

/** Normalize text for comparison: trim + collapse internal whitespace. */
function normalizeText(text: string | null | undefined): string {
  return (text ?? "").trim().replace(/\s+/g, " ");
}

/** Check if an option element is disabled. */
function isOptionDisabled(el: Element): boolean {
  return (
    el.getAttribute("aria-disabled") === "true" ||
    el.hasAttribute("disabled") ||
    el.classList.contains("is-disabled") ||
    el.classList.contains("Mui-disabled")
  );
}

/** Safely click an element only if it's an HTMLElement. */
function safeClick(el: Element): boolean {
  if (el instanceof HTMLElement) {
    el.click();
    return true;
  }
  return false;
}

/**
 * Find a matching option by value. Falls back to clicking a random enabled option.
 * All comparisons are case-insensitive.
 */
function selectOption(options: NodeListOf<Element> | Element[], value: string | null): boolean {
  const list = Array.from(options).filter((o) => !isOptionDisabled(o));
  if (list.length === 0) return false;

  if (value) {
    const lv = value.toLowerCase();
    // Pass 1: exact match
    for (const opt of list) {
      if (normalizeText(opt.textContent).toLowerCase() === lv) {
        return safeClick(opt);
      }
    }
    // Pass 2: substring match (only if value is long enough to avoid false positives)
    if (lv.length >= 3) {
      for (const opt of list) {
        if (normalizeText(opt.textContent).toLowerCase().includes(lv)) {
          return safeClick(opt);
        }
      }
    }
  }

  // No match — pick a random enabled option
  return safeClick(list[Math.floor(Math.random() * list.length)]);
}

/**
 * Poll the DOM for an element matching `selector` within `root`.
 * Returns null after `timeoutMs` if the element never appears.
 */
async function waitForElement(
  root: Document | Element,
  selector: string,
  timeoutMs = 500,
): Promise<Element | null> {
  const start = Date.now();
  const step = 50; // poll every 50ms
  while (Date.now() - start < timeoutMs) {
    const el = root.querySelector(selector);
    if (el) return el;
    await delay(step);
  }
  return null;
}

// ── React Select ────────────────────────────────────────────────────

async function fillReactSelect(container: Element, value: string | null): Promise<boolean> {
  const control = container.querySelector('[class*="-control"], [class*="react-select__control"]');
  if (!(control instanceof HTMLElement)) return false;

  // Dispatch both mousedown and click to trigger React Select's open handler
  control.dispatchEvent(
    new MouseEvent("mousedown", { bubbles: true, cancelable: true, composed: true }),
  );
  control.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true, composed: true }),
  );

  // Wait for menu to render (poll instead of fixed delay)
  const menu = await waitForElement(container, '[class*="-menu"], [class*="react-select__menu"]');
  if (!menu) return false;

  const options = menu.querySelectorAll('[class*="-option"], [class*="react-select__option"]');
  return selectOption(options, value);
}

// ── MUI Select ──────────────────────────────────────────────────────

async function fillMUISelect(container: Element, value: string | null): Promise<boolean> {
  const trigger =
    container.querySelector('[role="combobox"]') ||
    container.querySelector('[class*="MuiSelect-select"]') ||
    container.querySelector('[class*="MuiInputBase-input"]');

  if (!(trigger instanceof HTMLElement)) return false;
  trigger.click();

  // MUI renders menus in a portal at document root.
  // Use aria-owns from the trigger to scope the lookup.
  const ownsId = trigger.getAttribute("aria-owns") || trigger.getAttribute("aria-controls");
  let listbox: Element | null = null;

  if (ownsId) {
    listbox = await waitForElement(document, `#${CSS.escape(ownsId)}`);
  }
  if (!listbox) {
    // Fallback: find the most recently added listbox
    listbox = await waitForElement(document, '[role="listbox"]');
  }
  if (!listbox) return false;

  const options = listbox.querySelectorAll('[role="option"], [class*="MuiMenuItem"]');
  return selectOption(options, value);
}

// ── Ant Design Select ───────────────────────────────────────────────

async function fillAntSelect(container: Element, value: string | null): Promise<boolean> {
  const selector = container.querySelector('.ant-select-selector, [class*="ant-select-selector"]');
  if (!(selector instanceof HTMLElement)) return false;
  selector.click();

  // Ant renders dropdown in a portal. Use aria-owns/controls for scoping.
  const combobox = container.querySelector('[role="combobox"]');
  const ownsId = combobox?.getAttribute("aria-owns") || combobox?.getAttribute("aria-controls");
  let dropdown: Element | null = null;

  if (ownsId) {
    dropdown = await waitForElement(document, `#${CSS.escape(ownsId)}`);
  }
  if (!dropdown) {
    dropdown = await waitForElement(
      document,
      ".ant-select-dropdown:not(.ant-select-dropdown-hidden)",
    );
  }
  if (!dropdown) return false;

  const options = dropdown.querySelectorAll('[class*="ant-select-item-option"]');
  return selectOption(options, value);
}

// ── Util ────────────────────────────────────────────────────────────

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
