import { fireEvents, setValue } from "./event-dispatcher";

type Value = string | boolean | string[];
interface Change {
  el: HTMLElement;
  before: Value;
  after: Value;
  kind: string;
}

function kind(el: HTMLElement) {
  return el instanceof HTMLInputElement ? el.type : el.tagName;
}

function read(el: HTMLElement): Value {
  if (el instanceof HTMLSelectElement) return Array.from(el.selectedOptions, (o) => o.value);
  if (el instanceof HTMLInputElement && ["checkbox", "radio"].includes(el.type)) return el.checked;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.value;
  return el.textContent || "";
}

function current({ el, after, kind: original }: Change) {
  return (
    el.isConnected &&
    kind(el) === original &&
    !el.matches(":disabled, [readonly]") &&
    !el.closest("[inert]") &&
    JSON.stringify(read(el)) === JSON.stringify(after)
  );
}

function restore({ el, before }: Change) {
  if (el instanceof HTMLSelectElement && Array.isArray(before)) {
    el.selectedIndex = -1;
    for (const option of el.options) option.selected = before.includes(option.value);
  } else if (el instanceof HTMLInputElement && typeof before === "boolean") el.checked = before;
  else if (typeof before === "string") {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) setValue(el, before);
    else if (!el.children.length) el.textContent = before;
  }
}

// Undo stays in memory. Manually saved answers are never exported by the code preview.
// Don't undo an edit made by the user or an application after the fill.
export class FillHistory {
  private changes: Change[] = [];
  private url = "";
  private notify = true;
  private exportable = true;

  // Snapshot each edit separately so a change handler that fills another
  // control cannot cause us to claim or revert the page's own edits.
  replay(notify: boolean, run: (apply: (el: HTMLElement, write: () => void) => void) => void) {
    const changes: Change[] = [];
    const url = location.href;
    run((el, write) => {
      const before = read(el);
      const original = kind(el);
      write();
      const after = read(el);
      if (JSON.stringify(before) === JSON.stringify(after)) return;
      changes.push({ el, before, after, kind: original });
      if (notify) fireEvents(el);
    });
    if (changes.length) {
      this.changes = changes;
      this.url = url;
      this.notify = notify;
      this.exportable = false;
    }
    return changes.length;
  }

  async record(elements: Element[], notify: boolean, run: () => Promise<number>) {
    const url = location.href;
    const snapshot = elements
      .filter(
        (el): el is HTMLElement =>
          el instanceof HTMLInputElement ||
          el instanceof HTMLSelectElement ||
          el instanceof HTMLTextAreaElement ||
          (el instanceof HTMLElement && el.isContentEditable),
      )
      .map((el) => ({ el, before: read(el), kind: kind(el) }));
    const extras = await run();
    const changes = snapshot
      .map((entry) => ({ ...entry, after: read(entry.el) }))
      .filter(({ before, after }) => JSON.stringify(before) !== JSON.stringify(after));
    if (changes.length || extras) {
      this.exportable = true;
      this.changes = changes;
      this.url = url;
      this.notify = notify;
    }
    return changes.filter((item) => item.kind !== "radio" || item.after === true).length + extras;
  }

  clear() {
    this.changes = [];
  }

  undo() {
    const changes = this.changes;
    this.clear();
    if (location.href !== this.url) return 0;
    let count = 0;
    for (const change of changes) {
      if (!current(change)) continue;
      const { el } = change;
      if (el instanceof HTMLInputElement && el.type === "radio" && el.name) {
        const root = el.getRootNode() as Document | ShadowRoot;
        const selected = Array.from(
          root.querySelectorAll<HTMLInputElement>('input[type="radio"]:checked'),
        ).find((other) => other.name === el.name && other.form === el.form);
        if (selected && !changes.some((item) => item.el === selected && item.after === true))
          continue;
      }
      restore(change);
      if (this.notify) fireEvents(el);
      count++;
    }
    return count;
  }

  preview() {
    const lines: string[] = [];
    if (this.exportable && location.href === this.url) {
      for (const change of this.changes) {
        if (!current(change)) continue;
        const { el, after } = change;
        const selector = uniqueSelector(el);
        if (!selector || sensitive(el)) continue;
        const target = "await page.locator(" + JSON.stringify(selector) + ")\n  ";
        if (typeof after === "boolean") {
          if (change.kind !== "radio" || after) lines.push(target + ".setChecked(" + after + ");");
        } else if (Array.isArray(after)) {
          lines.push(target + ".selectOption(" + JSON.stringify(after) + ");");
        } else if (change.kind !== "range" && change.kind !== "color") {
          lines.push(target + ".fill(" + JSON.stringify(after) + ");");
        }
      }
    }
    return { count: lines.length, steps: lines.join("\n") };
  }
}

export function sensitive(el: HTMLElement) {
  const identifiers = [
    "type",
    "name",
    "id",
    "placeholder",
    "autocomplete",
    "data-testid",
    "aria-label",
  ].map((attr) => el.getAttribute(attr) ?? "");
  const labels = (el as HTMLInputElement).labels;
  if (labels) for (const label of labels) identifiers.push(label.textContent ?? "");
  return /pass(word|wd|code)|token|secret|verification|one.time|otp|card|cvc|cvv|cc-|pin\b|iban|bank|routing|account|api.?key|ssn/i.test(
    identifiers.join(" "),
  );
}

function uniqueSelector(el: HTMLElement) {
  if (el.getRootNode() !== document) return;
  for (const attr of ["data-testid", "id", "name"]) {
    const value = el.getAttribute(attr);
    if (!value || !/^[a-zA-Z0-9_.:\[\]-]{1,100}$/.test(value)) continue;
    const selector =
      attr === "id" && /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(value)
        ? "#" + value
        : el.tagName.toLowerCase() + "[" + attr + "='" + value + "']";
    if (document.querySelectorAll(selector).length === 1) return selector;
  }
}
