import type { CustomFieldType } from "./types";

export type FieldCategory =
  | "personal"
  | "contact"
  | "address"
  | "finance"
  | "internet"
  | "text"
  | "other";

export interface FieldTypeMeta {
  label: string;
  category: FieldCategory;
  icon: string; // lucide icon name
  hasMin?: boolean;
  hasMax?: boolean;
  hasDecimalPlaces?: boolean;
  hasMaxLength?: boolean;
  hasTemplate?: boolean;
  hasList?: boolean;
  hasMinDate?: boolean;
  hasMaxDate?: boolean;
  hasEmailSettings?: boolean;
}

export const FIELD_TYPE_META: Record<CustomFieldType, FieldTypeMeta> = {
  // ── Personal ───────────────────────────────────────────────────────
  "first-name": { label: "First Name", category: "personal", icon: "User" },
  "last-name": { label: "Last Name", category: "personal", icon: "User" },
  "middle-name": { label: "Middle Name", category: "personal", icon: "User" },
  "full-name": { label: "Full Name", category: "personal", icon: "User" },
  prefix: { label: "Prefix / Title", category: "personal", icon: "Crown" },
  gender: { label: "Gender", category: "personal", icon: "Users" },
  "date-of-birth": { label: "Date of Birth", category: "personal", icon: "Cake" },
  username: { label: "Username", category: "personal", icon: "AtSign" },
  bio: { label: "Bio / About", category: "personal", icon: "FileText" },

  // ── Contact ────────────────────────────────────────────────────────
  email: {
    label: "Email",
    category: "contact",
    icon: "Mail",
    hasEmailSettings: true,
  },
  telephone: {
    label: "Telephone",
    category: "contact",
    icon: "Phone",
    hasTemplate: true,
  },

  // ── Address ────────────────────────────────────────────────────────
  address: { label: "Street Address", category: "address", icon: "MapPin" },
  "secondary-address": { label: "Address Line 2", category: "address", icon: "MapPin" },
  city: { label: "City", category: "address", icon: "Building2" },
  state: { label: "State / Province", category: "address", icon: "Map" },
  country: { label: "Country", category: "address", icon: "Globe" },

  // ── Finance ────────────────────────────────────────────────────────
  "credit-card-number": { label: "Credit Card Number", category: "finance", icon: "CreditCard" },
  "credit-card-cvv": { label: "Credit Card CVV", category: "finance", icon: "CreditCard" },
  iban: { label: "IBAN", category: "finance", icon: "Landmark" },
  "account-number": { label: "Account Number", category: "finance", icon: "Landmark" },
  "routing-number": { label: "Routing Number", category: "finance", icon: "Landmark" },
  price: { label: "Price", category: "finance", icon: "DollarSign" },
  pin: { label: "PIN", category: "finance", icon: "Lock" },

  // ── Internet ───────────────────────────────────────────────────────
  url: { label: "URL", category: "internet", icon: "Link" },
  "ip-address": { label: "IP Address", category: "internet", icon: "Network" },
  "domain-name": { label: "Domain Name", category: "internet", icon: "Globe" },
  "avatar-url": { label: "Avatar URL", category: "internet", icon: "Image" },
  color: { label: "Color (Hex)", category: "internet", icon: "Palette" },
  uuid: { label: "UUID", category: "internet", icon: "Hash" },
  "password-faker": { label: "Password (Random)", category: "internet", icon: "KeyRound" },

  // ── Text ───────────────────────────────────────────────────────────
  text: {
    label: "Random Text",
    category: "text",
    icon: "Type",
    hasMaxLength: true,
  },
  "lorem-sentence": { label: "Lorem Sentence", category: "text", icon: "AlignLeft" },
  number: {
    label: "Number",
    category: "text",
    icon: "Hash",
    hasMin: true,
    hasMax: true,
    hasDecimalPlaces: true,
  },
  date: {
    label: "Date",
    category: "text",
    icon: "Calendar",
    hasTemplate: true,
    hasMinDate: true,
    hasMaxDate: true,
  },
  alphanumeric: {
    label: "Alphanumeric",
    category: "text",
    icon: "Binary",
    hasTemplate: true,
  },
  regex: {
    label: "Regex Pattern",
    category: "text",
    icon: "Regex",
    hasTemplate: true,
  },
  "randomized-list": {
    label: "Randomized List",
    category: "text",
    icon: "List",
    hasList: true,
  },

  // ── Other ──────────────────────────────────────────────────────────
  organization: { label: "Organization", category: "other", icon: "Building" },
  "job-title": { label: "Job Title", category: "other", icon: "Briefcase" },
  "product-name": { label: "Product Name", category: "other", icon: "Package" },
  "product-description": { label: "Product Description", category: "other", icon: "Package" },
  "company-tagline": { label: "Company Tagline", category: "other", icon: "Quote" },
};

export const CATEGORY_LABELS: Record<FieldCategory, string> = {
  personal: "Personal",
  contact: "Contact",
  address: "Address",
  finance: "Finance",
  internet: "Internet",
  text: "Text & Data",
  other: "Other",
};

/** Get all field types grouped by category. */
export function getFieldTypesByCategory(): Record<FieldCategory, CustomFieldType[]> {
  const grouped: Record<FieldCategory, CustomFieldType[]> = {
    personal: [],
    contact: [],
    address: [],
    finance: [],
    internet: [],
    text: [],
    other: [],
  };

  for (const [type, meta] of Object.entries(FIELD_TYPE_META)) {
    grouped[meta.category].push(type as CustomFieldType);
  }

  return grouped;
}
