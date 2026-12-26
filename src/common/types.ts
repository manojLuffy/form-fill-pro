// ── Data type union ──────────────────────────────────────────────────
export type CustomFieldType =
  | "alphanumeric"
  | "date"
  | "email"
  | "first-name"
  | "full-name"
  | "last-name"
  | "number"
  | "organization"
  | "randomized-list"
  | "regex"
  | "telephone"
  | "text"
  | "url"
  | "username"
  // New types beyond old extension
  | "address"
  | "credit-card-number"
  | "credit-card-cvv"
  | "uuid"
  | "color"
  | "avatar-url"
  | "lorem-sentence"
  | "job-title"
  | "bio"
  // Phase 2 additions
  | "middle-name"
  | "prefix"
  | "gender"
  | "date-of-birth"
  | "city"
  | "state"
  | "country"
  | "secondary-address"
  | "ip-address"
  | "domain-name"
  | "password-faker"
  | "product-name"
  | "product-description"
  | "company-tagline"
  | "pin"
  | "iban"
  | "account-number"
  | "routing-number"
  | "price";

export type PasswordModeType = "defined" | "random";
export type EmailHostnameType = "list" | "random";
export type EmailUsernameType = "list" | "name" | "random" | "username" | "regex";

// ── Custom field ─────────────────────────────────────────────────────
export interface ICustomField {
  type: CustomFieldType;
  name: string;
  match: string[];

  // number
  min?: number;
  max?: number;
  decimalPlaces?: number;

  // text
  maxLength?: number;

  // telephone / alphanumeric / regex / date
  template?: string;

  // randomized-list
  list?: string[];

  // date
  minDate?: string;
  maxDate?: string;

  // email
  emailPrefix?: string;
  emailHostname?: EmailHostnameType;
  emailHostnameList?: string[];
  emailUsername?: EmailUsernameType;
  emailUsernameList?: string[];
  emailUsernameRegEx?: string;
}

// ── Field matching settings ──────────────────────────────────────────
export interface IFieldMatchSettings {
  matchName: boolean;
  matchId: boolean;
  matchClass: boolean;
  matchPlaceholder: boolean;
  matchLabel: boolean;
  matchAriaLabel: boolean;
  matchAriaLabelledBy: boolean;
  // New beyond old extension
  matchDataTestId: boolean;
  matchAutocomplete: boolean;
}

// ── Password settings ────────────────────────────────────────────────
export interface IPasswordSettings {
  mode: PasswordModeType;
  password: string;
}

// ── Profile ──────────────────────────────────────────────────────────
export interface IProfile {
  id: string;
  name: string;
  urlMatch: string;
  fields: ICustomField[];
}

// ── Main options ─────────────────────────────────────────────────────
export interface IFormFillOptions {
  version: number;

  agreeTermsFields: string[];
  confirmFields: string[];
  defaultMaxLength: number;
  enableContextMenu: boolean;
  fieldMatchSettings: IFieldMatchSettings;
  fields: ICustomField[];
  ignoredFields: string[];
  ignoreFieldsWithContent: boolean;
  ignoreHiddenFields: boolean;
  passwordSettings: IPasswordSettings;
  profiles: IProfile[];
  triggerClickEvents: boolean;

  // New beyond old extension
  locale: string;

  // Phase 2 — Sync settings
  syncSettings: ISyncSettings;

  // Phase 3 — AI settings
  aiSettings: IAISettings;
}

// ── Browser command ──────────────────────────────────────────────────
export type BrowserCommandName = "fill_this_form" | "fill_this_input" | "fill_all_inputs";

export interface IBrowserCommand {
  name: BrowserCommandName;
  shortcut: string;
}

// ── Sync settings ────────────────────────────────────────────────────
export interface ISyncSettings {
  enabled: boolean;
  syncApiKey: boolean;
  lastModified: number;
}

// ── AI types ─────────────────────────────────────────────────────────
export type AIEngine = "cloud" | "tf-local";
export type AIProvider = "anthropic" | "openai" | "gemini";

export interface IAIProviderConfig {
  provider: AIProvider;
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export type AIMode = "smart-detection" | "persona" | "context";
export type AIFormType =
  | "signup"
  | "login"
  | "checkout"
  | "job-application"
  | "contact"
  | "survey"
  | "unknown";

export interface IAIPersona {
  id: string;
  name: string;
  description: string;
  isBuiltIn: boolean;
  generatedData: Record<string, string> | null;
  createdAt: number;
}

export interface IAISettings {
  enabled: boolean;
  engine: AIEngine;
  apiKey: string;
  provider: AIProvider;
  model: string;
  mode: AIMode;
  activePersonaId: string | null;
  personas: IAIPersona[];
  customPrompt: string;
  usageThisMonth: number;
  usageResetDate: string;
  cacheTTLHours: number;
}

export interface IAIFieldInfo {
  index: number;
  tagName: string;
  inputType: string;
  name: string;
  id: string;
  placeholder: string;
  label: string;
  ariaLabel: string;
  autocomplete: string;
  options?: string[];
  surrounding: string;
}

export interface IAIFieldMapping {
  index: number;
  value: string;
  confidence: number;
}

export interface IAIFillResponse {
  formType: AIFormType;
  mappings: IAIFieldMapping[];
  personaData?: Record<string, string>;
}

export interface IAICacheEntry {
  key: string;
  response: IAIFillResponse;
  timestamp: number;
  expiresAt: number;
}

// ── Messages ─────────────────────────────────────────────────────────
export type MessageType =
  | "isReady"
  | "getOptions"
  | "fillAll"
  | "fillForm"
  | "fillInput"
  | "undoFill"
  | "reviewForm"
  | "replayForm"
  | "previewSteps"
  | "fillResult"
  | "optionsUpdated"
  | "setProfileBadge"
  | "clearProfileBadge"
  | "aiFillAll"
  | "aiFillForm"
  | "aiFillInput"
  | "aiGeneratePersona"
  | "aiGetUsage"
  | "collectFieldInfo"
  | "applyAIFill"
  | "regexFillAndReport"
  | "getProfileOverride"
  | "setProfileOverride"
  | "setProfileOverrideNotify";

export interface IMessage<T = unknown> {
  type: MessageType;
  data?: T;
}

// ── Fill scope (used by content script) ──────────────────────────────
export type FillScope = "all" | "form" | "input";
