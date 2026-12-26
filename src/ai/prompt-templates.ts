import type { IAIFieldInfo } from "@/common/types";

// ── System prompts ───────────────────────────────────────────────────

export const FIELD_ANALYSIS_SYSTEM_PROMPT = `You are a form-filling assistant. You analyze HTML form fields and generate appropriate realistic values for each field.

You will receive a JSON array of form field metadata. For each field, determine what data it expects and generate an appropriate realistic value.

RULES:
- Return ONLY valid JSON, no markdown, no explanation
- Return an object with a "mappings" array
- Each mapping has: "index" (number matching field index), "value" (string to fill), "confidence" (0-1 float)
- For select fields, choose from the provided options array
- For checkboxes, use "true" or "false"
- For radio buttons, use one of the provided option values
- Generate realistic but fake data (not real people)
- Use the locale hint for region-appropriate data
- Skip fields you cannot determine (omit from mappings)

Response format:
{"formType":"<type>","mappings":[{"index":0,"value":"John","confidence":0.95}]}

formType must be one of: signup, login, checkout, job-application, contact, survey, unknown`;

export const PERSONA_GENERATION_SYSTEM_PROMPT = `You are a persona data generator. Given a persona description, generate a complete set of realistic personal data for that persona.

Generate data for ALL of these fields:
firstName, lastName, email, phone, address, city, state, country, zipCode, company, jobTitle, website, username, dateOfBirth, gender, bio

RULES:
- Return ONLY valid JSON, no markdown
- All values must be strings
- Data must be consistent with the persona description
- Use realistic but fake data
- Email should use a plausible domain (not real companies)
- Phone should include country code

Response format:
{"firstName":"...","lastName":"...","email":"...","phone":"...","address":"...","city":"...","state":"...","country":"...","zipCode":"...","company":"...","jobTitle":"...","website":"...","username":"...","dateOfBirth":"...","gender":"...","bio":"..."}`;

export const CONTEXT_FILL_SYSTEM_PROMPT = `You are a context-aware form filler. You analyze the page URL, title, and form fields to understand the form's purpose, then generate appropriate values.

RULES:
- Return ONLY valid JSON, no markdown, no explanation
- Detect the form type from URL, title, and field patterns
- Generate values appropriate for the form type
- For login forms: generate email + password
- For signup forms: generate complete realistic profile data
- For checkout forms: generate shipping/billing info (use test credit card 4111111111111111)
- For job applications: generate professional data
- For contact forms: generate a realistic inquiry
- For surveys: generate plausible responses
- Follow any custom instructions if provided
- Use the locale hint for region-appropriate data

Response format:
{"formType":"<type>","mappings":[{"index":0,"value":"...","confidence":0.9}]}

formType must be one of: signup, login, checkout, job-application, contact, survey, unknown`;

// ── Message builders ─────────────────────────────────────────────────

export function buildFieldAnalysisMessage(
  fields: IAIFieldInfo[],
  locale: string,
): string {
  return JSON.stringify({
    locale,
    fields: fields.map((f) => ({
      index: f.index,
      tagName: f.tagName,
      inputType: f.inputType,
      name: f.name,
      id: f.id,
      placeholder: f.placeholder,
      label: f.label,
      ariaLabel: f.ariaLabel,
      autocomplete: f.autocomplete,
      options: f.options,
      surrounding: f.surrounding,
    })),
  });
}

export function buildPersonaMessage(description: string): string {
  return `Generate persona data for: ${description}`;
}

export function buildContextFillMessage(
  fields: IAIFieldInfo[],
  url: string,
  pageTitle: string,
  locale: string,
  customPrompt?: string,
): string {
  return JSON.stringify({
    url,
    pageTitle,
    locale,
    customPrompt: customPrompt || undefined,
    fields: fields.map((f) => ({
      index: f.index,
      tagName: f.tagName,
      inputType: f.inputType,
      name: f.name,
      id: f.id,
      placeholder: f.placeholder,
      label: f.label,
      ariaLabel: f.ariaLabel,
      autocomplete: f.autocomplete,
      options: f.options,
      surrounding: f.surrounding,
    })),
  });
}
