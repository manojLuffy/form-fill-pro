import type { IMessage, IFormFillOptions, IAIFieldMapping, FillScope } from "@/common/types";
import { sendMessage } from "@/common/messaging";
import {
  detectFillableElements,
  pendingCustomSelects,
  clearPendingCustomSelects,
} from "./element-detector";
import { buildElementName, findCustomField } from "@/data/field-matcher";
import { extractFieldInfo } from "@/ai/field-analyzer";
import { fireEvents, setValue } from "./event-dispatcher";

import { DataGenerator, createGeneratorState, fillElement, fillElements } from "./fill-module";
import type { TFFieldMatch } from "@/ai/tf-bridge";
import { generateValueForType } from "@/data/prediction";
import { reviewForm, replayForm } from "./replay";
import type { ReplayRequest } from "@/common/saved-forms";
import { FillHistory } from "./history";

let pendingAIElements: Element[] = [];
let pendingAIGeneration = 0;
let profileOverrideId: string | null = null;
const history = new FillHistory();

function focusedControl(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

// ── Profile matching ─────────────────────────────────────────────────

function getProfileIndex(options: IFormFillOptions): number {
  // Check manual override first
  if (profileOverrideId) {
    const idx = options.profiles.findIndex((p) => p.id === profileOverrideId);
    if (idx >= 0) return idx;
    // Override references a deleted profile — clear it
    profileOverrideId = null;
  }

  const url = window.location.href;
  for (let i = 0; i < options.profiles.length; i++) {
    try {
      if (options.profiles[i].urlMatch && new RegExp(options.profiles[i].urlMatch, "i").test(url)) {
        return i;
      }
    } catch {
      // Invalid regex — skip
    }
  }
  return -1;
}

function collect(scope: FillScope, options: IFormFillOptions) {
  const active = focusedControl();
  if (scope === "form") {
    const form = (active as HTMLInputElement | null)?.form ?? active?.closest("form");
    return form ? detectFillableElements(form, options) : [];
  }
  const all = detectFillableElements(document, options);
  return scope === "input" ? all.filter((el) => el === active) : all;
}

async function localFill(scope: FillScope, opts: IFormFillOptions) {
  pendingAIGeneration++;
  pendingAIElements = [];
  const elements = collect(scope, opts);
  const widgets = [...pendingCustomSelects];
  clearPendingCustomSelects();
  if (!elements.length) return { count: 0 };
  const count = await history.record(elements, opts.triggerClickEvents, () =>
    fillElements(elements, opts, getProfileIndex(opts), widgets),
  );
  return { count };
}

function applyValueToElement(element: Element, value: string, triggerEvents: boolean): boolean {
  const tagName = element.tagName.toLowerCase();
  const el = element as HTMLInputElement;

  if (tagName === "select") {
    const selectEl = element as HTMLSelectElement;
    // Find option by value or text
    const option = Array.from(selectEl.options).find(
      (o) => o.value === value || o.text.toLowerCase() === value.toLowerCase(),
    );
    if (option && !option.disabled && !option.closest("optgroup[disabled]")) {
      selectEl.value = option.value;
    } else {
      return false;
    }
  } else if (tagName === "input" && el.type === "checkbox") {
    const shouldCheck = value === "true" || value === "1" || value === "yes";
    if (el.checked !== shouldCheck) {
      el.checked = shouldCheck;
    }
  } else if (tagName === "input" && el.type === "radio") {
    if (el.value !== value) return false;
    el.checked = true;
  } else if (
    (element as HTMLElement).isContentEditable &&
    tagName !== "input" &&
    tagName !== "textarea"
  ) {
    element.textContent = value;
  } else {
    setValue(el, value);
  }

  if (triggerEvents) {
    fireEvents(element);
  }
  return true;
}

let busy = false;
async function handle(message: IMessage) {
  if (message.type === "previewSteps") return history.preview();
  if (busy) return { count: 0, error: "A fill is already running." };
  busy = true;
  try {
    if (message.type === "undoFill") {
      pendingAIGeneration++;
      pendingAIElements = [];
      return { count: history.undo() };
    }
    const opts = await sendMessage("getOptions");
    if (!opts) throw new Error("Missing settings");
    profileOverrideId = (message.data as { profileId?: string } | undefined)?.profileId ?? null;
    switch (message.type) {
      case "reviewForm":
        return reviewForm(opts);
      case "replayForm":
        pendingAIGeneration++;
        pendingAIElements = [];
        return replayForm(message.data as ReplayRequest, opts, history);
      case "fillAll":
        return await localFill("all", opts);
      case "fillForm":
        return await localFill("form", opts);
      case "fillInput":
        return await localFill("input", opts);
      case "collectFieldInfo": {
        history.clear();
        const { scope } = message.data as { scope: FillScope };
        pendingAIElements = collect(scope, opts).filter(
          (el) =>
            el.matches("input, textarea, select") &&
            !el.matches('[type="password"], [autocomplete^="cc-"]'),
        );
        clearPendingCustomSelects();
        const fields = pendingAIElements.map((el, i) =>
          extractFieldInfo(el, i, opts.fieldMatchSettings),
        );
        return {
          fields,
          url: location.origin,
          title: document.title,
          generation: ++pendingAIGeneration,
        };
      }
      case "applyAIFill": {
        const { mappings, predictions, generation } = message.data as {
          mappings?: IAIFieldMapping[];
          predictions?: TFFieldMatch[];
          generation: number;
        };
        if (generation !== pendingAIGeneration) return { count: 0 };
        const allowed = new Set(detectFillableElements(document, opts));
        clearPendingCustomSelects();
        let count = 0;
        const values = [...(mappings ?? [])];
        if (predictions) {
          const generator = new DataGenerator(opts.locale);
          const state = createGeneratorState();
          for (const { index, type, confidence } of predictions) {
            if (type)
              values.push({
                index,
                value: generateValueForType(type, generator, state),
                confidence,
              });
          }
        }
        for (const mapping of values) {
          const el = pendingAIElements[mapping.index];
          if (
            el &&
            allowed.delete(el) &&
            typeof mapping.value === "string" &&
            mapping.value &&
            applyValueToElement(el, mapping.value, opts.triggerClickEvents)
          )
            count++;
        }
        pendingAIElements = [];
        return { count };
      }
      case "regexFillAndReport": {
        const generator = new DataGenerator(opts.locale);
        const state = createGeneratorState();
        const unmatchedIndices: number[] = [];
        let filledCount = 0;
        const profile = getProfileIndex(opts);
        for (let i = 0; i < pendingAIElements.length; i++) {
          const el = pendingAIElements[i];
          if (findCustomField(buildElementName(el, opts.fieldMatchSettings), opts, profile)) {
            fillElement(el, opts, profile, generator, state);
            filledCount++;
          } else unmatchedIndices.push(i);
        }
        return { filledCount, unmatchedIndices };
      }
      default:
        return { count: 0 };
    }
  } finally {
    busy = false;
  }
}

// Repeated activeTab injections share the extension's isolated world.
const state = globalThis as typeof globalThis & { formFillProInstalled?: boolean };
if (!state.formFillProInstalled) {
  state.formFillProInstalled = true;
  addEventListener("pagehide", () => {
    history.clear();
    pendingAIElements = [];
    pendingAIGeneration++;
  });
  chrome.runtime.onMessage.addListener((message: IMessage, _sender, respond) => {
    if (message.type === "isReady") {
      respond(true);
      return;
    }
    handle(message).then(respond, () =>
      respond({ count: 0, error: "Unable to fill this page. Try reloading it." }),
    );
    return true;
  });
}
