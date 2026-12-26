/**
 * TF.js engine — runs inside the offscreen document.
 * Loads Universal Sentence Encoder and matches form fields to known types
 * via cosine similarity.
 */
import * as tf from "@tensorflow/tfjs";
import * as use from "@tensorflow-models/universal-sentence-encoder";
import type { CustomFieldType } from "@/common/types";

// ── Known field type descriptions with synonyms ──────────────────────

interface FieldTypeDescriptor {
  type: CustomFieldType;
  phrases: string[];
}

const FIELD_TYPE_DESCRIPTORS: FieldTypeDescriptor[] = [
  { type: "first-name", phrases: ["first name", "given name", "forename", "fname"] },
  { type: "last-name", phrases: ["last name", "family name", "surname", "lname"] },
  { type: "middle-name", phrases: ["middle name", "middle initial"] },
  { type: "full-name", phrases: ["full name", "complete name", "your name", "name"] },
  { type: "prefix", phrases: ["title", "prefix", "salutation", "honorific", "mr mrs"] },
  { type: "gender", phrases: ["gender", "sex", "male female"] },
  { type: "date-of-birth", phrases: ["date of birth", "birthday", "birth date", "dob"] },
  { type: "username", phrases: ["username", "user name", "login name", "screen name", "user id"] },
  { type: "email", phrases: ["email address", "e-mail", "your email", "mail address", "email"] },
  { type: "telephone", phrases: ["phone number", "telephone", "mobile number", "cell phone", "tel", "phone"] },
  { type: "address", phrases: ["street address", "address line 1", "mailing address", "home address", "zip code", "postal code"] },
  { type: "secondary-address", phrases: ["address line 2", "apartment", "suite", "unit number", "apt"] },
  { type: "city", phrases: ["city", "town", "locality", "municipality"] },
  { type: "state", phrases: ["state", "province", "region", "territory"] },
  { type: "country", phrases: ["country", "nation", "country name"] },
  { type: "number", phrases: ["number", "quantity", "count", "numeric value"] },
  { type: "date", phrases: ["date", "calendar date", "select date"] },
  { type: "url", phrases: ["website", "url", "web address", "homepage", "link"] },
  { type: "organization", phrases: ["company", "organization", "employer", "business name", "company name"] },
  { type: "job-title", phrases: ["job title", "position", "occupation", "role", "designation"] },
  { type: "bio", phrases: ["bio", "about me", "introduction", "tell us about yourself"] },
  { type: "credit-card-number", phrases: ["credit card number", "card number", "cc number", "payment card"] },
  { type: "credit-card-cvv", phrases: ["cvv", "cvc", "security code", "card verification"] },
  { type: "password-faker", phrases: ["password", "secret", "passphrase", "pass"] },
  { type: "text", phrases: ["comment", "message", "notes", "text", "remarks", "feedback"] },
  { type: "price", phrases: ["price", "cost", "total", "payment amount", "amount"] },
  { type: "pin", phrases: ["pin", "personal identification number", "security pin"] },
  // Additional types
  { type: "alphanumeric", phrases: ["alphanumeric code", "reference code", "tracking number"] },
  { type: "regex", phrases: ["formatted code", "custom format", "pattern code"] },
  { type: "randomized-list", phrases: ["select option", "choose from list", "dropdown selection"] },
  { type: "uuid", phrases: ["uuid", "unique identifier", "guid"] },
  { type: "color", phrases: ["color", "colour", "color picker", "hex color"] },
  { type: "avatar-url", phrases: ["avatar", "profile picture", "profile image", "photo url"] },
  { type: "lorem-sentence", phrases: ["lorem ipsum", "sample text", "placeholder text"] },
  { type: "ip-address", phrases: ["ip address", "network address", "ip"] },
  { type: "domain-name", phrases: ["domain name", "hostname", "domain"] },
  { type: "product-name", phrases: ["product name", "item name", "product title"] },
  { type: "product-description", phrases: ["product description", "item description", "product details"] },
  { type: "company-tagline", phrases: ["tagline", "slogan", "company motto"] },
  { type: "iban", phrases: ["iban", "international bank account"] },
  { type: "account-number", phrases: ["account number", "bank account", "acct number"] },
  { type: "routing-number", phrases: ["routing number", "aba number", "bank routing"] },
];

const CONFIDENCE_THRESHOLD = 0.7;

// ── Model state ──────────────────────────────────────────────────────

let model: use.UniversalSentenceEncoder | null = null;
let typeEmbeddings: tf.Tensor2D | null = null;
let allPhrases: string[] = [];
let phraseToType: Map<string, CustomFieldType> = new Map();
let isReady = false;
let isLoading = false;
let loadError: string | null = null;

/** Shared promise so concurrent callers await the same initialization. */
let initPromise: Promise<void> | null = null;

// ── Initialization ───────────────────────────────────────────────────

async function initialize(): Promise<void> {
  if (isReady) return;
  if (initPromise) return initPromise;

  isLoading = true;
  loadError = null;

  const genAtStart = disposeGeneration;

  initPromise = (async () => {
    let loadedModel: use.UniversalSentenceEncoder | null = null;
    let loadedEmbeddings: tf.Tensor2D | null = null;
    try {
      // Load the model
      loadedModel = await use.load();

      // Build phrase list and mapping
      const phrases: string[] = [];
      const pMap = new Map<string, CustomFieldType>();
      for (const desc of FIELD_TYPE_DESCRIPTORS) {
        for (const phrase of desc.phrases) {
          // Skip duplicate phrases — first type wins
          if (!pMap.has(phrase)) {
            phrases.push(phrase);
            pMap.set(phrase, desc.type);
          }
        }
      }

      // Pre-compute embeddings for all known phrases
      loadedEmbeddings = (await loadedModel.embed(phrases)) as unknown as tf.Tensor2D;

      // If dispose() was called while we were loading, discard everything
      if (disposeGeneration !== genAtStart) {
        loadedEmbeddings.dispose();
        return;
      }

      model = loadedModel;
      allPhrases = phrases;
      phraseToType = pMap;
      typeEmbeddings = loadedEmbeddings;
      isReady = true;
    } catch (err) {
      console.error("[TF Engine] Failed to initialize:", err);
      loadError = err instanceof Error ? err.message : String(err);
      isReady = false;
      // Clean up partially loaded resources
      if (loadedEmbeddings) loadedEmbeddings.dispose();
    } finally {
      isLoading = false;
      initPromise = null;
    }
  })();

  return initPromise;
}

// ── Disposal ────────────────────────────────────────────────────────

/** Generation counter incremented on dispose to invalidate in-flight operations. */
let disposeGeneration = 0;

function dispose(): void {
  disposeGeneration++;
  if (typeEmbeddings) {
    typeEmbeddings.dispose();
    typeEmbeddings = null;
  }
  if (model) {
    // Universal Sentence Encoder doesn't expose dispose(), but we release our ref
    model = null;
  }
  allPhrases = [];
  phraseToType = new Map();
  isReady = false;
  isLoading = false;
  // If init is in-flight, we can't cancel it, but the generation check
  // will prevent it from setting state after dispose completes.
  initPromise = null;
}

// ── Field matching ───────────────────────────────────────────────────

interface FieldInput {
  index: number;
  context: string;
}

interface FieldMatch {
  index: number;
  type: CustomFieldType | null;
  confidence: number;
}

async function matchFields(fields: FieldInput[]): Promise<FieldMatch[]> {
  if (fields.length === 0) return [];

  await initialize();

  // Capture references to guard against dispose() during execution
  const currentModel = model;
  const currentTypeEmbeddings = typeEmbeddings;
  if (!currentModel || !currentTypeEmbeddings) {
    return fields.map((f) => ({ index: f.index, type: null, confidence: 0 }));
  }

  const contexts = fields.map((f) => f.context || "unknown field");
  const fieldEmbeddings = (await currentModel.embed(contexts)) as unknown as tf.Tensor2D;

  // Compute cosine similarity matrix
  const fieldNorms = tf.norm(fieldEmbeddings, 2, 1, true);
  const typeNorms = tf.norm(currentTypeEmbeddings, 2, 1, true);

  // Add epsilon to norms to avoid division by zero (produces NaN)
  const epsilon = tf.scalar(1e-8);
  const safeFieldNorms = tf.maximum(fieldNorms, epsilon);
  const safeTypeNorms = tf.maximum(typeNorms, epsilon);

  const normalizedFields = tf.div(fieldEmbeddings, safeFieldNorms);
  const normalizedTypes = tf.div(currentTypeEmbeddings, safeTypeNorms);
  const similarities = tf.matMul(normalizedFields, normalizedTypes, false, true);

  const simData = await similarities.array() as number[][];

  const results: FieldMatch[] = [];

  for (let i = 0; i < fields.length; i++) {
    const row = simData[i];
    let bestIdx = 0;
    let bestScore = -Infinity;

    for (let j = 0; j < row.length; j++) {
      const score = row[j];
      // Skip NaN values (shouldn't happen with epsilon, but be safe)
      if (isNaN(score)) continue;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = j;
      }
    }

    if (bestScore >= CONFIDENCE_THRESHOLD && isFinite(bestScore)) {
      const matchedPhrase = allPhrases[bestIdx];
      const matchedType = phraseToType.get(matchedPhrase) ?? null;
      results.push({ index: fields[i].index, type: matchedType, confidence: bestScore });
    } else {
      results.push({ index: fields[i].index, type: null, confidence: Math.max(bestScore, 0) });
    }
  }

  // Clean up tensors
  fieldEmbeddings.dispose();
  fieldNorms.dispose();
  typeNorms.dispose();
  epsilon.dispose();
  safeFieldNorms.dispose();
  safeTypeNorms.dispose();
  normalizedFields.dispose();
  normalizedTypes.dispose();
  similarities.dispose();

  return results;
}

// ── Message listener ─────────────────────────────────────────────────

chrome.runtime.onMessage.addListener(
  (message: { type: string; data?: unknown; target?: string }, _sender, sendResponse) => {
    // Only handle messages targeted at the offscreen document
    if (message.target !== "offscreen") return false;

    switch (message.type) {
      case "tf-init":
        initialize()
          .then(() => sendResponse({ ready: isReady, error: loadError }))
          .catch((err) => sendResponse({ ready: false, error: String(err) }));
        return true;

      case "tf-status":
        sendResponse({ ready: isReady, loading: isLoading, error: loadError });
        return true;

      case "tf-match-fields": {
        const fields = message.data as FieldInput[];
        matchFields(fields)
          .then((matches) => sendResponse({ matches }))
          .catch((err) => sendResponse({ error: String(err), matches: [] }));
        return true;
      }

      case "tf-dispose":
        dispose();
        sendResponse({ disposed: true });
        return true;
    }
  },
);
