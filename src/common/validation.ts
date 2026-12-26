import { FIELD_TYPE_META } from "./field-type-meta";
import { z } from "zod";
import type { ICustomField } from "./types";

/** Validate that a string is a valid RegExp pattern. */
function isValidRegex(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

export const customFieldSchema = z
  .object({
    type: z.string().refine((v) => Object.prototype.hasOwnProperty.call(FIELD_TYPE_META, v)),
    min: z.number().optional(),
    max: z.number().optional(),
    decimalPlaces: z.number().int().min(0).max(20).optional(),
    maxLength: z.number().int().positive().max(10000).optional(),
    list: z.array(z.string()).optional(),
    template: z.string().optional(),
    minDate: z.string().optional(),
    maxDate: z.string().optional(),
    emailPrefix: z.string().optional(),
    emailUsernameRegEx: z.string().optional(),
    emailHostnameList: z.array(z.string()).optional(),
    emailUsernameList: z.array(z.string()).optional(),
    emailUsername: z.enum(["list", "name", "random", "username", "regex"]).optional(),
    emailHostname: z.enum(["list", "random"]).optional(),
    name: z.string().min(1, "Field name is required."),
    match: z
      .array(z.string())
      .min(1, "At least one match pattern is required.")
      .refine(
        (patterns) => patterns.every((p) => p.trim().length > 0),
        "Match patterns cannot be empty strings.",
      )
      .refine(
        (patterns) => patterns.every((p) => isValidRegex(p)),
        "One or more match patterns contain invalid regex.",
      ),
  })

  .superRefine((field, ctx) => {
    const f = field as ICustomField;

    // number: min <= max (only number exposes min/max in the UI)
    if (f.type === "number" && f.min !== undefined && f.max !== undefined && f.min > f.max) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["min"],
        message: "Min must be less than or equal to Max.",
      });
    }

    // date: minDate <= maxDate (parse to Date for robust comparison)
    if (f.type === "date" && f.minDate && f.maxDate) {
      const minD = new Date(f.minDate);
      const maxD = new Date(f.maxDate);
      if (!isNaN(minD.getTime()) && !isNaN(maxD.getTime()) && minD > maxD) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["minDate"],
          message: "Min date must be before or equal to Max date.",
        });
      }
    }

    // randomized-list: list must be non-empty
    if (f.type === "randomized-list" && (!f.list || f.list.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["list"],
        message: "List must contain at least one item.",
      });
    }

    // regex: template must be present and a valid RegExp
    if (f.type === "regex") {
      if (!f.template) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["template"],
          message: "A regex template is required.",
        });
      } else if (!isValidRegex(f.template)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["template"],
          message: "Template is not a valid regular expression.",
        });
      }
    }

    // email + username list
    if (
      f.type === "email" &&
      f.emailUsername === "list" &&
      (!f.emailUsernameList || f.emailUsernameList.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["emailUsernameList"],
        message: "Username list must contain at least one item.",
      });
    }

    // email + username regex: must be present and valid when mode is "regex"
    if (f.type === "email" && f.emailUsername === "regex") {
      if (!f.emailUsernameRegEx) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["emailUsernameRegEx"],
          message: "A regex pattern is required when username type is 'regex'.",
        });
      } else if (!isValidRegex(f.emailUsernameRegEx)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["emailUsernameRegEx"],
          message: "Username regex pattern is invalid.",
        });
      }
    }

    // email + hostname list
    if (
      f.type === "email" &&
      f.emailHostname === "list" &&
      (!f.emailHostnameList || f.emailHostnameList.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["emailHostnameList"],
        message: "Hostname list must contain at least one item.",
      });
    }
  });

export type FieldErrors = Record<string, string>;

/** Validate a custom field. Returns null if valid, or a field-path → message map. */
export function validateCustomField(field: ICustomField): FieldErrors | null {
  const result = customFieldSchema.safeParse(field);
  if (result.success) return null;
  return getFieldErrors(result.error);
}

function getFieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_root";
    if (!errors[key]) {
      errors[key] = issue.message;
    }
  }
  return errors;
}
