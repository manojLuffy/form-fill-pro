import { Faker, en, de, es, fr, it, ja, ko, pt_BR, ru, zh_CN, base } from "@faker-js/faker";
import RandExp from "randexp";
import { parseISO, format, addDays, isValid } from "date-fns";

// ── State tracking for consistent data within a single fill ──────────

export interface IGeneratorState {
  previousValue: string;
  previousEmail: string;
  previousPassword: string;
  previousUsername: string;
  previousFirstName: string;
  previousLastName: string;
}

export function createGeneratorState(): IGeneratorState {
  return {
    previousValue: "",
    previousEmail: "",
    previousPassword: "",
    previousUsername: "",
    previousFirstName: "",
    previousLastName: "",
  };
}

// ── Dummy data constants ─────────────────────────────────────────────

const wordBank = [
  "lorem",
  "ipsum",
  "dolor",
  "sit",
  "amet,",
  "consectetur",
  "adipisicing",
  "elit,",
  "sed",
  "do",
  "eiusmod",
  "tempor",
  "incididunt",
  "ut",
  "labore",
  "et",
  "dolore",
  "magna",
  "aliqua.",
  "enim",
  "ad",
  "minim",
  "veniam,",
  "quis",
  "nostrud",
  "exercitation",
  "ullamco",
  "laboris",
  "nisi",
  "aliquip",
  "ex",
  "ea",
  "commodo",
  "consequat.",
  "duis",
  "aute",
  "irure",
  "dolor",
  "in",
  "reprehenderit",
  "voluptate",
  "velit",
  "esse",
  "cillum",
  "dolore",
  "eu",
  "fugiat",
  "nulla",
  "pariatur.",
  "excepteur",
  "sint",
  "occaecat",
  "cupidatat",
  "non",
  "proident,",
  "sunt",
  "culpa",
  "qui",
  "officia",
  "deserunt",
  "mollit",
  "anim",
  "id",
  "est",
  "laborum.",
];

const consonants = [
  "b",
  "c",
  "d",
  "f",
  "g",
  "h",
  "j",
  "k",
  "l",
  "m",
  "n",
  "p",
  "q",
  "r",
  "s",
  "t",
  "v",
  "w",
  "x",
  "z",
];
const vowels = ["a", "e", "i", "o", "u", "y"];
const alphabets = "abcdefghijklmnopqrstuvwxyz".split("");

// ── DataGenerator ────────────────────────────────────────────────────

export class DataGenerator {
  private faker: Faker;

  constructor(locale = "en") {
    const locales: Record<string, typeof en> = { de, es, fr, it, ja, ko, pt_BR, ru, zh_CN };
    const selected = Object.prototype.hasOwnProperty.call(locales, locale) ? locales[locale] : en;
    this.faker = new Faker({ locale: selected === en ? [en, base] : [selected, en, base] });
  }

  // ── Primitives ───────────────────────────────────────────────────

  randomNumber(start: number, end: number, decimalPlaces = 0): number {
    const min = Math.ceil(start);
    const max = Math.floor(end);
    let result = Math.random() * (max - min + 1) + min;

    if (decimalPlaces > 0) {
      result = Number(result.toFixed(decimalPlaces));
      return result > max ? max : result;
    }

    return Math.floor(result);
  }

  // ── Templates ────────────────────────────────────────────────────

  phoneNumber(template = "+1 (XxX) XxX-XxxX"): string {
    let result = "";
    for (const ch of template) {
      if (ch === "X") {
        result += this.randomNumber(1, 9);
      } else if (ch === "x") {
        result += this.randomNumber(0, 9);
      } else {
        result += ch;
      }
    }
    return result;
  }

  /**
   * Alphanumeric template processor.
   * L = uppercase letter, l = lowercase, D = random case letter,
   * C = uppercase consonant, c = lowercase consonant, E = random case consonant,
   * V = uppercase vowel, v = lowercase vowel, F = random case vowel,
   * X = 1-9, x = 0-9.  [...] = literal pass-through.
   *
   * Bug fix from old code: uses `Math.floor(Math.random() * length)` instead of
   * `Math.floor(Math.random() * (length - 1))` so the last character can be selected.
   */
  alphanumeric(template: string): string {
    let result = "";
    let ignore = false;

    for (let i = 0; i < template.length; i++) {
      const ch = template[i];

      if (ch === "]") {
        ignore = false;
        continue;
      }
      if (ch === "[") {
        ignore = true;
        continue;
      }
      if (ignore) {
        result += ch;
        continue;
      }

      const pick = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];

      switch (ch) {
        case "L":
          result += pick(alphabets).toUpperCase();
          break;
        case "l":
          result += pick(alphabets).toLowerCase();
          break;
        case "D":
          result +=
            Math.random() > 0.5 ? pick(alphabets).toUpperCase() : pick(alphabets).toLowerCase();
          break;
        case "C":
          result += pick(consonants).toUpperCase();
          break;
        case "c":
          result += pick(consonants).toLowerCase();
          break;
        case "E":
          result +=
            Math.random() > 0.5 ? pick(consonants).toUpperCase() : pick(consonants).toLowerCase();
          break;
        case "V":
          result += pick(vowels).toUpperCase();
          break;
        case "v":
          result += pick(vowels).toLowerCase();
          break;
        case "F":
          result += Math.random() > 0.5 ? pick(vowels).toUpperCase() : pick(vowels).toLowerCase();
          break;
        case "X":
          result += this.randomNumber(1, 9);
          break;
        case "x":
          result += this.randomNumber(0, 9);
          break;
        default:
          result += ch;
          break;
      }
    }

    return result;
  }

  // ── Text ─────────────────────────────────────────────────────────

  scrambledWord(minLength = 3, maxLength = 15): string {
    const wordLength = this.randomNumber(minLength, maxLength);
    let result = "";
    let odd = true;

    while (result.length < wordLength) {
      const symbol = odd
        ? consonants[Math.floor(Math.random() * consonants.length)]
        : vowels[Math.floor(Math.random() * vowels.length)];
      odd = !odd;
      result += symbol;
    }

    return result;
  }

  words(count: number, maxLength = 0): string {
    let result = "";

    for (let i = 0; i < count; i++) {
      let word = wordBank[Math.floor(Math.random() * wordBank.length)];
      const len = result.length;

      if (len === 0 || result[len - 1] === "." || result[len - 1] === "?") {
        word = word[0].toUpperCase() + word.slice(1);
      }

      result += len > 0 ? ` ${word}` : word;
    }

    if (maxLength && maxLength > 0) {
      result = result.substring(0, maxLength);
    }

    return result;
  }

  phrase(maxLength: number): string {
    const length = this.randomNumber(5, 20);
    return this.words(length, maxLength)
      .replace(/[^\w\s]|_/g, "")
      .replace(/\s+/g, " ");
  }

  paragraph(minWords: number, maxWords: number, maxLength: number): string {
    const count = this.randomNumber(minWords, maxWords);
    return this.words(count, maxLength).replace(/[?.!,;]?$/, ".");
  }

  loremSentence(): string {
    return this.faker.lorem.sentence();
  }

  // ── Names ────────────────────────────────────────────────────────

  firstName(): string {
    return this.faker.person.firstName();
  }

  lastName(): string {
    return this.faker.person.lastName();
  }

  middleName(): string {
    return this.faker.person.middleName();
  }

  prefix(): string {
    return this.faker.person.prefix();
  }

  fullName(): string {
    return this.faker.person.fullName();
  }

  gender(): string {
    return this.faker.person.sex();
  }

  // ── Internet ─────────────────────────────────────────────────────

  username(): string {
    return this.faker.internet.username();
  }

  url(): string {
    return this.faker.internet.url();
  }

  ipAddress(): string {
    return this.faker.internet.ip();
  }

  domainName(): string {
    return this.faker.internet.domainName();
  }

  avatarUrl(): string {
    return this.faker.image.avatar();
  }

  password(): string {
    return this.faker.internet.password();
  }

  // ── Address ──────────────────────────────────────────────────────

  city(): string {
    return this.faker.location.city();
  }

  state(): string {
    return this.faker.location.state();
  }

  country(): string {
    return this.faker.location.country();
  }

  streetAddress(): string {
    return this.faker.location.streetAddress();
  }

  secondaryAddress(): string {
    return this.faker.location.secondaryAddress();
  }

  // ── Finance ──────────────────────────────────────────────────────

  creditCardNumber(): string {
    return this.faker.finance.creditCardNumber();
  }

  creditCardCVV(): string {
    return this.faker.finance.creditCardCVV();
  }

  iban(): string {
    return this.faker.finance.iban();
  }

  accountNumber(): string {
    return this.faker.finance.accountNumber();
  }

  routingNumber(): string {
    try {
      return this.faker.finance.routingNumber();
    } catch {
      // routingNumber is US-only; fallback to numeric string
      return String(this.randomNumber(100000000, 999999999));
    }
  }

  price(): string {
    return this.faker.commerce.price();
  }

  pin(): string {
    return String(this.randomNumber(1000, 9999));
  }

  // ── Commerce ─────────────────────────────────────────────────────

  organization(): string {
    return this.faker.company.name();
  }

  productName(): string {
    return this.faker.commerce.productName();
  }

  productDescription(): string {
    return this.faker.commerce.productDescription();
  }

  companyTagline(): string {
    return this.faker.company.catchPhrase();
  }

  jobTitle(): string {
    return this.faker.person.jobTitle();
  }

  bio(): string {
    return this.faker.person.bio();
  }

  // ── Date / Time ──────────────────────────────────────────────────

  date(minimumDate?: Date, maximumDate?: Date): string {
    let randomYear: number;
    let randomMonth: number;
    let randomDay: number;

    // Provide a sensible default for whichever bound is missing
    const effectiveMin =
      minimumDate ?? new Date(Math.min(+new Date(1970, 0, 1), +(maximumDate ?? new Date())));
    const effectiveMax = maximumDate ?? new Date(Math.max(Date.now(), +effectiveMin));

    if (minimumDate || maximumDate) {
      const randomDate = new Date(+effectiveMin + Math.random() * (+effectiveMax - +effectiveMin));
      randomYear = randomDate.getFullYear();
      randomMonth = randomDate.getMonth() + 1;
      randomDay = randomDate.getDate();
    } else {
      randomYear = this.randomNumber(1970, new Date().getFullYear());
      randomMonth = this.randomNumber(1, 12);
      randomDay = this.randomNumber(1, 28);
    }

    const y = String(randomYear);
    const m = String(randomMonth).padStart(2, "0");
    const d = String(randomDay).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  time(): string {
    const h = String(this.randomNumber(0, 23)).padStart(2, "0");
    const m = String(this.randomNumber(0, 59)).padStart(2, "0");
    return `${h}:${m}`;
  }

  year(): string {
    return String(this.randomNumber(1970, new Date().getFullYear()));
  }

  month(): string {
    return String(this.randomNumber(1, 12)).padStart(2, "0");
  }

  weekNumber(): string {
    return String(this.randomNumber(1, 52)).padStart(2, "0");
  }

  dateOfBirth(): string {
    const now = new Date();
    const minAge = new Date(now.getFullYear() - 65, now.getMonth(), now.getDate());
    const maxAge = new Date(now.getFullYear() - 18, now.getMonth(), now.getDate());
    return this.date(minAge, maxAge);
  }

  /**
   * Format a YYYY-MM-DD date string using a template.
   * Translates moment.js tokens to date-fns tokens:
   * YYYY→yyyy, DD→dd (MM, MMM stay the same in date-fns).
   */
  formatDate(isoDate: string, template: string): string {
    const translated = template.replace(/YYYY/g, "yyyy").replace(/DD/g, "dd");

    const parsed = parseISO(isoDate);
    if (!isValid(parsed)) return isoDate;
    return format(parsed, translated);
  }

  // ── Other ────────────────────────────────────────────────────────

  uuid(): string {
    return this.faker.string.uuid();
  }

  color(): string {
    return `#${Math.floor(Math.random() * 16777215)
      .toString(16)
      .padStart(6, "0")}`;
  }

  fromRegex(pattern: string): string {
    try {
      const generator = new RandExp(pattern);
      generator.defaultRange.add(0, 65535);
      return generator.gen();
    } catch {
      return "";
    }
  }
}

// ── Date helpers used by element-filler ──────────────────────────────

export function parseDateBound(
  dateStr: string | undefined,
  relativeDays: number | undefined,
): Date | undefined {
  if (dateStr) {
    const d = parseISO(dateStr);
    if (isValid(d)) return d;
  }
  if (relativeDays !== undefined && !Number.isNaN(Number(relativeDays))) {
    return addDays(new Date(), relativeDays);
  }
  return undefined;
}
