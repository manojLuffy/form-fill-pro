import type { IAIFieldInfo, IAIFieldMapping, IAIProviderConfig } from "@/common/types";
import { callAI } from "./client";
import {
  PERSONA_GENERATION_SYSTEM_PROMPT,
  buildPersonaMessage,
} from "./prompt-templates";

export async function generatePersona(
  description: string,
  config: IAIProviderConfig,
): Promise<Record<string, string>> {
  const userMessage = buildPersonaMessage(description);
  const raw = await callAI(PERSONA_GENERATION_SYSTEM_PROMPT, userMessage, config);

  const cleaned = raw.replace(/^```(?:json)?\n?/m, "").replace(/\n?```$/m, "").trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error(`Failed to parse persona JSON: ${cleaned.slice(0, 200)}`);
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("Invalid persona data: expected an object");
  }

  return parsed as Record<string, string>;
}

/** Map persona key-value data to form fields using heuristic key matching. */
export function applyPersonaToFields(
  persona: Record<string, string>,
  fields: IAIFieldInfo[],
): IAIFieldMapping[] {
  const mappings: IAIFieldMapping[] = [];

  // Build a lookup of persona keys (lowercase)
  const personaLower: Record<string, string> = {};
  for (const [k, v] of Object.entries(persona)) {
    personaLower[k.toLowerCase()] = v;
  }

  // Common aliases to persona keys
  const aliases: Record<string, string[]> = {
    firstname: ["firstname", "first_name", "first-name", "fname", "givenname"],
    lastname: ["lastname", "last_name", "last-name", "lname", "surname", "familyname"],
    email: ["email", "emailaddress", "email_address", "e-mail", "mail"],
    phone: ["phone", "telephone", "phonenumber", "phone_number", "tel", "mobile"],
    address: ["address", "streetaddress", "street_address", "addressline1", "address1"],
    city: ["city", "town", "locality"],
    state: ["state", "province", "region"],
    country: ["country", "nation"],
    zipcode: ["zipcode", "zip_code", "zip", "postalcode", "postal_code", "postcode"],
    company: ["company", "organization", "organisation", "employer"],
    jobtitle: ["jobtitle", "job_title", "position", "occupation", "role", "title"],
    website: ["website", "url", "homepage", "web"],
    username: ["username", "user_name", "userid", "login"],
    dateofbirth: ["dateofbirth", "date_of_birth", "dob", "birthday", "birthdate"],
    gender: ["gender", "sex"],
    bio: ["bio", "about", "description", "summary", "introduction", "aboutme"],
  };

  // Reverse map: alias → persona key
  const aliasToKey: Record<string, string> = {};
  for (const [personaKey, aliasList] of Object.entries(aliases)) {
    for (const alias of aliasList) {
      aliasToKey[alias] = personaKey;
    }
  }

  for (const field of fields) {
    // Build a search string from field attributes
    const searchTokens = [
      field.name,
      field.id,
      field.placeholder,
      field.label,
      field.ariaLabel,
      field.autocomplete,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, " ")
      .split(/\s+/);

    let matched = false;
    for (const token of searchTokens) {
      // Direct match on persona keys
      if (personaLower[token]) {
        mappings.push({ index: field.index, value: personaLower[token], confidence: 0.85 });
        matched = true;
        break;
      }
      // Alias match
      const personaKey = aliasToKey[token];
      if (personaKey && personaLower[personaKey]) {
        mappings.push({ index: field.index, value: personaLower[personaKey], confidence: 0.8 });
        matched = true;
        break;
      }
    }

    // Try autocomplete attribute as a last resort
    if (!matched && field.autocomplete) {
      const ac = field.autocomplete.toLowerCase().replace(/-/g, "");
      if (personaLower[ac]) {
        mappings.push({ index: field.index, value: personaLower[ac], confidence: 0.7 });
      } else {
        const personaKey = aliasToKey[ac];
        if (personaKey && personaLower[personaKey]) {
          mappings.push({ index: field.index, value: personaLower[personaKey], confidence: 0.7 });
        }
      }
    }
  }

  return mappings;
}
