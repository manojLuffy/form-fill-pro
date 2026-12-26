import type { IFormFillOptions, ICustomField } from "@/common/types";
import { DEFAULT_EMAIL_CUSTOM_FIELD } from "@/common/constants";
import { sanitizeText } from "@/common/utils";
import { DataGenerator, createGeneratorState, parseDateBound } from "@/data/generator";
import type { IGeneratorState } from "@/data/generator";
import { buildElementName, findCustomField, isAnyMatch } from "@/data/field-matcher";
import { fireEvents, setValue } from "./event-dispatcher";
import type { ICustomSelectComponent } from "./custom-component-detector";
import { fillCustomSelect } from "./custom-component-filler";

// ── Public API ───────────────────────────────────────────────────────

/**
 * Fill multiple detected elements. Creates a generator + fresh state,
 * then iterates calling `fillElement` for each.
 */
export async function fillElements(
  elements: Element[],
  options: IFormFillOptions,
  profileIndex: number,
  customSelects?: ICustomSelectComponent[],
): Promise<number> {
  const generator = new DataGenerator(options.locale);
  const state = createGeneratorState();
  const radioGroups = new Map<Node, Set<string>>();
  let customs = 0;
  const selectsList = customSelects ?? [];

  for (const element of elements) {
    // Check if this element is a custom select component container
    const customSelect = selectsList.find((cs) => cs.container === element);
    if (customSelect) {
      // Each component can open a shared menu. Do not open several at once.
      try {
        if (await fillCustomSelect(customSelect)) customs++;
      } catch {
        /* transient widget */
      }
      continue;
    }

    if (element instanceof HTMLInputElement && element.type === "radio") {
      const scope = element.form ?? element.getRootNode();
      const groups = radioGroups.get(scope) ?? new Set<string>();
      if (element.name && groups.has(element.name)) continue;
      groups.add(element.name);
      radioGroups.set(scope, groups);
      const group = elements.filter(
        (candidate): candidate is HTMLInputElement =>
          candidate instanceof HTMLInputElement &&
          candidate.type === "radio" &&
          (candidate === element ||
            (!!element.name &&
              candidate.name === element.name &&
              (candidate.form ?? candidate.getRootNode()) === scope)),
      );
      const field = findCustomField(
        buildElementName(element, options.fieldMatchSettings),
        options,
        profileIndex,
        ["randomized-list"],
      );
      const allowed = group.filter(
        (item) => !field?.list?.length || field.list.includes(item.value),
      );
      if (allowed.length) {
        const picked = allowed[generator.randomNumber(0, allowed.length - 1)];
        picked.checked = true;
        if (options.triggerClickEvents) fireEvents(picked);
      }
      continue;
    }
    fillElement(element, options, profileIndex, generator, state);
  }
  return customs;
}

/**
 * Fill a single element, dispatching by tag name.
 */
export function fillElement(
  element: Element,
  options: IFormFillOptions,
  profileIndex: number,
  generator: DataGenerator,
  state: IGeneratorState,
): void {
  const tagName = element.tagName.toLowerCase();

  if (tagName === "textarea") {
    fillTextArea(element as HTMLTextAreaElement, options, profileIndex, generator, state);
  } else if (tagName === "select") {
    fillSelect(element as HTMLSelectElement, options, profileIndex, generator);
  } else if ((element as HTMLElement).isContentEditable && tagName !== "input") {
    fillContentEditable(element as HTMLElement, options, generator);
  } else if (tagName === "input") {
    fillInput(element as HTMLInputElement, options, profileIndex, generator, state);
  }
}

// ── Helpers ──────────────────────────────────────────────────────────

function getMaxLength(
  element: HTMLInputElement | HTMLTextAreaElement | undefined,
  options: IFormFillOptions,
): number {
  if (element && element.maxLength && element.maxLength > 0) {
    return element.maxLength;
  }
  return options.defaultMaxLength;
}

// ── TextArea ─────────────────────────────────────────────────────────

function fillTextArea(
  element: HTMLTextAreaElement,
  options: IFormFillOptions,
  profileIndex: number,
  generator: DataGenerator,
  state: IGeneratorState,
): void {
  const elementName = buildElementName(element, options.fieldMatchSettings);
  const customField = findCustomField(elementName, options, profileIndex, [
    "text",
    "alphanumeric",
    "regex",
    "randomized-list",
    "bio",
    "lorem-sentence",
  ]);

  setValue(element, generateForCustomField(customField, element, options, generator, state));

  if (options.triggerClickEvents) {
    fireEvents(element);
  }
}

// ── Select ───────────────────────────────────────────────────────────

function fillSelect(
  element: HTMLSelectElement,
  options: IFormFillOptions,
  profileIndex: number,
  generator: DataGenerator,
): void {
  const possible = Array.from(element.options).filter(
    (option) => option.value !== "" && !option.disabled && !option.closest("optgroup[disabled]"),
  );
  if (!possible.length) return;
  const custom = findCustomField(
    buildElementName(element, options.fieldMatchSettings),
    options,
    profileIndex,
  );
  const wanted =
    custom && generateForCustomField(custom, undefined, options, generator, createGeneratorState());
  const chosen =
    possible.find((opt) => opt.value === wanted || opt.text === wanted) ??
    possible[generator.randomNumber(0, possible.length - 1)];
  if (element.multiple) {
    for (const opt of possible) opt.selected = opt === chosen;
  } else chosen.selected = true;
  if (options.triggerClickEvents) fireEvents(element);
}

// ── ContentEditable ──────────────────────────────────────────────────

function fillContentEditable(
  element: HTMLElement,
  options: IFormFillOptions,
  generator: DataGenerator,
): void {
  if (element.isContentEditable) {
    element.textContent = generator.paragraph(5, 100, options.defaultMaxLength);
    if (options.triggerClickEvents) {
      fireEvents(element);
    }
  }
}

// ── Input ────────────────────────────────────────────────────────────

function fillInput(
  element: HTMLInputElement,
  options: IFormFillOptions,
  profileIndex: number,
  generator: DataGenerator,
  state: IGeneratorState,
): void {
  const elementType = (element.type || "").toLowerCase();
  const elementName = buildElementName(element, options.fieldMatchSettings);

  switch (elementType) {
    case "checkbox": {
      if (isAnyMatch(elementName, options.agreeTermsFields)) return;
      element.checked = true;
      break;
    }

    case "date": {
      const dateCustomField = findCustomField(elementName, options, profileIndex, ["date"]);
      setValue(element, generateDateValue(dateCustomField ?? {}, element, generator));
      break;
    }

    case "datetime-local": {
      setValue(element, `${generator.date()}T${generator.time()}`);
      break;
    }

    case "time": {
      setValue(element, generator.time());
      break;
    }

    case "month": {
      setValue(element, `${generator.year()}-${generator.month()}`);
      break;
    }

    case "week": {
      setValue(element, `${generator.year()}-W${generator.weekNumber()}`);
      break;
    }

    case "email": {
      if (isAnyMatch(elementName, options.confirmFields) && state.previousEmail) {
        setValue(element, state.previousEmail);
      } else {
        let emailField = findCustomField(elementName, options, profileIndex, ["email"]);
        if (!emailField) emailField = DEFAULT_EMAIL_CUSTOM_FIELD;
        state.previousEmail = generateEmail(emailField, generator, state);
        state.previousValue = state.previousEmail;
        setValue(element, state.previousValue);
      }
      break;
    }

    case "number":
    case "range": {
      const rule = findCustomField(elementName, options, profileIndex, ["number"]);
      const htmlMin = element.min === "" ? -Infinity : Number(element.min);
      const htmlMax = element.max === "" ? Infinity : Number(element.max);
      let low = Math.max(htmlMin, rule?.min ?? Math.min(1, htmlMax));
      let high = Math.min(htmlMax, rule?.max ?? Math.max(100, low));
      if (low > high) {
        low = Number.isFinite(htmlMin) ? htmlMin : htmlMax;
        high = Number.isFinite(htmlMax) ? htmlMax : low;
      }
      const step = element.step === "any" ? 0.01 : Number(element.step) || 1;
      const origin = Number.isFinite(htmlMin) ? htmlMin : Number(element.defaultValue) || 0;
      const first = Math.ceil((low - origin) / step - 1e-8);
      const last = Math.floor((high - origin) / step + 1e-8);
      if (first > last || !Number.isFinite(first + last)) return;
      setValue(
        element,
        String(Number((origin + step * generator.randomNumber(first, last)).toPrecision(13))),
      );
      break;
    }

    case "password": {
      if (isAnyMatch(elementName, options.confirmFields) && state.previousPassword) {
        setValue(element, state.previousPassword);
      } else {
        if (options.passwordSettings.mode === "defined" && options.passwordSettings.password) {
          state.previousPassword = options.passwordSettings.password;
        } else {
          state.previousPassword = generator.password() + "Aa2!";
        }
        setValue(element, state.previousPassword);
      }
      break;
    }

    case "radio": {
      element.checked = true;
      break;
    }

    case "tel": {
      const telField = findCustomField(elementName, options, profileIndex, [
        "telephone",
        "regex",
        "randomized-list",
      ]);
      if (telField) {
        setValue(element, generateForCustomField(telField, element, options, generator, state));
      } else {
        setValue(element, generator.phoneNumber());
      }
      break;
    }

    case "url": {
      setValue(element, generator.url());
      break;
    }

    case "color": {
      setValue(element, generator.color());
      break;
    }

    case "search": {
      setValue(element, generator.words(1));
      break;
    }

    default: {
      // text and any unknown types
      if (isAnyMatch(elementName, options.confirmFields) && state.previousValue) {
        setValue(element, state.previousValue);
      } else {
        const customField = findCustomField(elementName, options, profileIndex);
        // generateForCustomField already updates state.previousFirstName,
        // previousLastName, previousUsername for their respective types
        state.previousValue = generateForCustomField(
          customField,
          element,
          options,
          generator,
          state,
        );
        setValue(element, state.previousValue);
      }
      break;
    }
  }

  if (options.triggerClickEvents) {
    fireEvents(element);
  }
}

// ── Generate value for a custom field ────────────────────────────────

function generateForCustomField(
  customField: ICustomField | undefined,
  element: HTMLInputElement | HTMLTextAreaElement | undefined,
  options: IFormFillOptions,
  generator: DataGenerator,
  state: IGeneratorState,
): string {
  if (!customField) {
    return generator.phrase(getMaxLength(element, options));
  }

  switch (customField.type) {
    case "username": {
      state.previousUsername = generator.scrambledWord(5, 10).toLowerCase();
      return state.previousUsername;
    }
    case "first-name": {
      state.previousFirstName = generator.firstName();
      return state.previousFirstName;
    }
    case "last-name": {
      state.previousLastName = generator.lastName();
      return state.previousLastName;
    }
    case "full-name": {
      state.previousFirstName = generator.firstName();
      state.previousLastName = generator.lastName();
      return `${state.previousFirstName} ${state.previousLastName}`;
    }
    case "middle-name":
      return generator.middleName();
    case "prefix":
      return generator.prefix();
    case "gender":
      return generator.gender();
    case "email":
      return generateEmail(customField, generator, state);
    case "organization":
      return generator.organization();
    case "telephone":
      return generator.phoneNumber(customField.template);
    case "number": {
      const minVal = customField.min === 0 ? 0 : customField.min || 1;
      const maxVal = customField.max || 100;
      const dec = customField.decimalPlaces || 0;
      return String(generator.randomNumber(minVal, maxVal, dec));
    }
    case "date":
      return generateDateValue(customField, element as HTMLInputElement | undefined, generator);
    case "date-of-birth":
      return generator.dateOfBirth();
    case "url":
      return generator.url();
    case "text": {
      const minW = customField.min || 10;
      const maxW = customField.max || 30;
      let maxLen = customField.maxLength || options.defaultMaxLength;
      if (element && element.maxLength && element.maxLength > 0 && element.maxLength < maxLen) {
        maxLen = element.maxLength;
      }
      return generator.paragraph(minW, maxW, maxLen);
    }
    case "alphanumeric":
      return generator.alphanumeric(customField.template || "");
    case "regex":
      return generator.fromRegex(customField.template || "");
    case "randomized-list": {
      if (customField.list && customField.list.length > 0) {
        return customField.list[generator.randomNumber(0, customField.list.length - 1)];
      }
      return "";
    }
    case "address":
      return generator.streetAddress();
    case "secondary-address":
      return generator.secondaryAddress();
    case "city":
      return generator.city();
    case "state":
      return generator.state();
    case "country":
      return generator.country();
    case "credit-card-number":
      return generator.creditCardNumber();
    case "credit-card-cvv":
      return generator.creditCardCVV();
    case "uuid":
      return generator.uuid();
    case "color":
      return generator.color();
    case "avatar-url":
      return generator.avatarUrl();
    case "lorem-sentence":
      return generator.loremSentence();
    case "job-title":
      return generator.jobTitle();
    case "bio":
      return generator.bio();
    case "ip-address":
      return generator.ipAddress();
    case "domain-name":
      return generator.domainName();
    case "password-faker":
      return generator.password();
    case "product-name":
      return generator.productName();
    case "product-description":
      return generator.productDescription();
    case "company-tagline":
      return generator.companyTagline();
    case "pin":
      return generator.pin();
    case "iban":
      return generator.iban();
    case "account-number":
      return generator.accountNumber();
    case "routing-number":
      return generator.routingNumber();
    case "price":
      return generator.price();
    default:
      return generator.phrase(getMaxLength(element, options));
  }
}

// ── Email generation ─────────────────────────────────────────────────

function generateEmail(
  field: ICustomField,
  generator: DataGenerator,
  state: IGeneratorState,
): string {
  let username = "";

  switch (field.emailUsername) {
    case "list": {
      const usernames = field.emailUsernameList || DEFAULT_EMAIL_CUSTOM_FIELD.emailUsernameList!;
      username = usernames[Math.floor(Math.random() * usernames.length)];
      break;
    }
    case "username": {
      if (state.previousUsername.length > 0) {
        username = sanitizeText(state.previousUsername);
      }
      break;
    }
    case "name": {
      if (state.previousFirstName.length > 0) {
        username = sanitizeText(state.previousFirstName);
      }
      if (state.previousLastName.length > 0) {
        username +=
          username.length > 0
            ? `.${sanitizeText(state.previousLastName)}`
            : sanitizeText(state.previousLastName);
      }
      break;
    }
    case "regex": {
      if (field.emailUsernameRegEx) {
        username = generator.fromRegex(field.emailUsernameRegEx);
      }
      break;
    }
    default:
      break;
  }

  if (!username || username.length === 0) {
    username = generator.scrambledWord(4, 10).toLowerCase();
  }

  let domain = "";

  if (field.emailHostname === "list") {
    const hostnames = field.emailHostnameList || DEFAULT_EMAIL_CUSTOM_FIELD.emailHostnameList!;
    domain = hostnames[Math.floor(Math.random() * hostnames.length)];
  }

  if (!domain || domain.length === 0) {
    domain = `${generator.scrambledWord().toLowerCase()}.com`;
  }

  if (!domain.includes("@")) {
    domain = `@${domain}`;
  }

  const prefix = field.emailPrefix || "";
  return prefix + username + domain;
}

// ── Date value generation ────────────────────────────────────────────

function generateDateValue(
  field: Partial<ICustomField>,
  element: HTMLInputElement | undefined,
  generator: DataGenerator,
): string {
  let minDate = parseDateBound(field.minDate, field.min);
  let maxDate = parseDateBound(field.maxDate, field.max);

  // For date-type inputs, always produce YYYY-MM-DD
  if (element && element.type === "date") {
    const lower = parseDateBound(element.min, undefined);
    const upper = parseDateBound(element.max, undefined);
    if (lower && upper && lower > upper) return "";
    if (lower) minDate = lower;
    if (upper) maxDate = upper;
    // A rule such as "1970 to today" must not override a future-only
    // booking form or a form for a historical date.
    if (minDate && maxDate && minDate > maxDate) {
      if (lower) maxDate = lower;
      else if (upper) minDate = upper;
    }
    return generator.date(minDate, maxDate);
  }

  // For text inputs with date field, format via template
  const isoDate = generator.date(minDate, maxDate);
  if (field.template) {
    return generator.formatDate(isoDate, field.template);
  }
  return isoDate;
}
