import {
  pageAddress,
  type SavedField,
  type ReplayRequest,
  type Review,
} from "@/common/saved-forms";
import type { IFormFillOptions } from "@/common/types";
import {
  detectFillableElements,
  clearPendingCustomSelects,
  isElementVisible,
} from "./element-detector";
import { setValue } from "./event-dispatcher";
import { sensitive, type FillHistory } from "./history";

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const allowedTypes = new Set([
  "text",
  "email",
  "tel",
  "url",
  "number",
  "date",
  "datetime-local",
  "time",
  "month",
  "week",
  "search",
  "radio",
  "checkbox",
]);
const MAX_LENGTH = 4000;

function labelFor(el: Control) {
  const label = el.labels?.[0]?.cloneNode(true) as HTMLElement | undefined;
  label?.querySelectorAll("input, textarea, select, button").forEach((item) => item.remove());
  const byId = el
    .getAttribute("aria-labelledby")
    ?.split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ")
    .trim();
  const text =
    byId ||
    el.getAttribute("aria-label") ||
    label?.textContent?.trim() ||
    el.getAttribute("placeholder") ||
    el.name ||
    el.id ||
    el.dataset.testid ||
    "";
  return text.replace(/\s+/g, " ").trim().slice(0, 100);
}

function identity(el: Control): { key: string; label: string } | undefined {
  if (
    el.getRootNode() !== document ||
    el.matches(":disabled,[readonly],[aria-disabled=true]") ||
    !isElementVisible(el) ||
    sensitive(el)
  )
    return;
  if (el instanceof HTMLInputElement && !allowedTypes.has(el.type)) return;
  // A transparent control can still have a layout box.
  for (let parent: HTMLElement | null = el; parent; parent = parent.parentElement) {
    if (getComputedStyle(parent).opacity === "0") return;
  }
  const label = labelFor(el);
  const identifiers = [label, el.autocomplete, el.name, el.id, el.getAttribute("placeholder")].join(
    " ",
  );
  if (
    !label ||
    /password|passcode|passphrase|credential|secret|private.?key|recovery.?code|security.?answer|mfa|2fa|api.?key|token|credit.?card|debit.?card|one.?time|otp|pin\b|ssn|social.?security|passport|tax.?id|captcha|verification|security.?code|auth.?code|cvc|cvv|cc-|iban|routing|bank|account.?number|aadhaar|aadhar/i.test(
      identifiers,
    )
  )
    return;
  const choice = el.type === "checkbox" || el.type === "radio";
  if (
    choice &&
    /agree|accept|terms|consent|privacy|newsletter|subscribe|opt.?in|marketing|conditions|permission|authori[sz]e/i.test(
      identifiers,
    )
  )
    return;
  // Compare inert descriptors, never selectors or scripts read from storage.
  const key = JSON.stringify([
    el.form ? el.form.id || el.form.name || "form" : null,
    el.tagName,
    el.type,
    el.name,
    el.dataset.testid || (!el.name && el.id) || "",
    label,
    choice ? el.value : null,
  ]);
  if (key.length <= 512) return { key, label };
}

function candidates(options: IFormFillOptions) {
  const controls = detectFillableElements(document, {
    ...options,
    ignoreHiddenFields: true,
    ignoreFieldsWithContent: false,
  });
  clearPendingCustomSelects();
  const unique = new Map<string, { el: Control; label: string } | null>();
  for (const el of controls) {
    if (
      !(
        el instanceof HTMLInputElement ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement
      )
    )
      continue;
    const id = identity(el);
    if (!id) continue;
    unique.set(id.key, unique.has(id.key) ? null : { el, label: id.label });
  }
  return unique;
}

function answer(el: Control, key: string, label: string): SavedField | undefined {
  if (el instanceof HTMLSelectElement) {
    const selected = Array.from(el.selectedOptions);
    if (
      !selected.length ||
      selected.some((o) => !o.value || o.disabled || o.closest("optgroup[disabled]"))
    )
      return;
    const value = selected.map((o) => o.value);
    const display = selected.map((o) => o.text).join(", ");
    if (
      value.length === new Set(value).size &&
      JSON.stringify(value).length <= MAX_LENGTH &&
      display.length <= MAX_LENGTH
    )
      return { key, label, value, display };
  } else if (el instanceof HTMLInputElement && (el.type === "radio" || el.type === "checkbox")) {
    if (el.checked)
      return { key, label, value: true, display: el.type === "radio" ? el.value : "Checked" };
  } else if (el.value.trim() && el.value.length <= MAX_LENGTH) {
    return { key, label, value: el.value, display: el.value };
  }
}

export function reviewForm(options: IFormFillOptions): Review {
  const address = pageAddress(location.href);
  const fields: SavedField[] = [];
  const active = document.activeElement;
  const focused =
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement ||
    active instanceof HTMLSelectElement
      ? active.form
      : undefined;
  const forms = new Set<HTMLFormElement | null>();
  for (const [key, item] of candidates(options)) {
    if (!item || (focused !== undefined && focused !== item.el.form)) continue;
    const field = answer(item.el, key, item.label);
    if (!field) continue;
    forms.add(item.el.form);
    fields.push(field);
  }
  if (forms.size > 1)
    return { address, fields: [], error: "Click inside the form you want to save first." };
  if (fields.length > 100)
    return { address, fields: [], error: "This form exceeds the 100-field limit." };
  return { address, fields };
}

function canRestore(el: Control, field: SavedField) {
  if (identity(el)?.key !== field.key) return false;
  if (el instanceof HTMLSelectElement) {
    const values = field.value;
    if (
      Array.from(el.selectedOptions).some((o) => o.value) ||
      !Array.isArray(values) ||
      (!el.multiple && values.length !== 1)
    )
      return false;
    const selected = Array.from(el.options).filter((o) => values.includes(o.value));
    return (
      selected.length === values.length &&
      values.every((v) => selected.some((o) => o.value === v)) &&
      selected.every((o) => o.value && !o.disabled && !o.closest("optgroup[disabled]")) &&
      selected.map((o) => o.text).join(", ") === field.display
    );
  }
  if (el instanceof HTMLInputElement && (el.type === "radio" || el.type === "checkbox")) {
    if (field.value !== true || el.checked) return false;
    if (
      el.type === "radio" &&
      el.name &&
      Array.from(document.querySelectorAll<HTMLInputElement>('input[type="radio"]:checked')).some(
        (other) => other.form === el.form && other.name === el.name,
      )
    )
      return false;
    return true;
  }
  if (
    el.value ||
    typeof field.value !== "string" ||
    !field.value ||
    (el.maxLength >= 0 && field.value.length > el.maxLength)
  )
    return false;
  const probe = el.cloneNode(false) as HTMLTextAreaElement | HTMLInputElement;
  probe.value = field.value;
  return probe.value === field.value && probe.validity.valid;
}

export function replayForm(
  request: ReplayRequest,
  options: IFormFillOptions,
  history: FillHistory,
) {
  const address = pageAddress(location.href);
  if (!address || request.address !== address)
    return { count: 0, error: "Open the original page to replay this form." };
  const unique = candidates(options);
  const count = history.replay(options.triggerClickEvents, (apply) => {
    for (const field of request.fields) {
      const el = unique.get(field.key)?.el;
      // Apps may populate or hide the next control in response to an event.
      if (!el || pageAddress(location.href) !== address || !canRestore(el, field)) continue;
      apply(el, () => {
        if (el instanceof HTMLSelectElement && Array.isArray(field.value)) {
          const values = field.value;
          for (const option of el.options) option.selected = values.includes(option.value);
        } else if (el instanceof HTMLInputElement && field.value === true) el.checked = true;
        else if (!(el instanceof HTMLSelectElement) && typeof field.value === "string")
          setValue(el, field.value);
      });
    }
  });
  return { count };
}
