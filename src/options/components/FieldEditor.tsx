import React, { useState, useEffect } from "react";
import { Modal, Input, TagInput, Select, NumberInput, Textarea, Button } from "@/common/components";
import {
  FIELD_TYPE_META,
  CATEGORY_LABELS,
  getFieldTypesByCategory,
} from "@/common/field-type-meta";
import type { ICustomField, CustomFieldType, EmailHostnameType, EmailUsernameType } from "@/common/types";
import { validateCustomField, type FieldErrors } from "@/common/validation";

interface FieldEditorProps {
  open: boolean;
  onClose: () => void;
  onSave: (field: ICustomField) => void;
  initial?: ICustomField;
}

const EMAIL_USERNAME_OPTIONS = [
  { value: "random", label: "Random" },
  { value: "name", label: "Name-based" },
  { value: "username", label: "Username" },
  { value: "list", label: "From list" },
  { value: "regex", label: "From regex" },
];

const EMAIL_HOSTNAME_OPTIONS = [
  { value: "list", label: "From list" },
  { value: "random", label: "Random" },
];

function makeEmptyField(): ICustomField {
  return { type: "text", name: "", match: [] };
}

export const FieldEditor: React.FC<FieldEditorProps> = ({ open, onClose, onSave, initial }) => {
  const [field, setField] = useState<ICustomField>(initial || makeEmptyField());
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (open) {
      setField(initial ? { ...initial } : makeEmptyField());
      setErrors({});
    }
  }, [open, initial]);

  const meta = FIELD_TYPE_META[field.type];
  const grouped = getFieldTypesByCategory();

  const typeOptions = Object.entries(grouped).flatMap(([cat, types]) => {
    const catLabel = CATEGORY_LABELS[cat as keyof typeof CATEGORY_LABELS];
    return types.map((t) => ({
      value: t,
      label: `[${catLabel}] ${FIELD_TYPE_META[t].label}`,
    }));
  });

  const patch = (partial: Partial<ICustomField>) => {
    setField((f) => ({ ...f, ...partial }));
    setErrors({});
  };

  const handleSave = () => {
    const validationErrors = validateCustomField(field);
    if (validationErrors) {
      setErrors(validationErrors);
      return;
    }
    onSave(field);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={initial ? "Edit Field" : "Add Field"} size="lg">
      <div className="space-y-4">
        {/* Type selector */}
        <Select
          label="Field Type"
          value={field.type}
          onChange={(v) => {
            // Reset type-specific properties when changing type to avoid stale data
            setField((f) => ({
              type: v as CustomFieldType,
              name: f.name,
              match: f.match,
            }));
            setErrors({});
          }}
          options={typeOptions}
        />

        {/* Name */}
        <Input
          label="Field Name"
          value={field.name}
          onChange={(e) => patch({ name: e.target.value })}
          error={errors.name}
          placeholder="e.g. First Name"
        />

        {/* Match patterns */}
        <div>
          <TagInput
            label="Match Patterns"
            tags={field.match}
            onChange={(tags) => patch({ match: tags })}
            placeholder="Add pattern (e.g. firstname)"
          />
          {errors.match && (
            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.match}</p>
          )}
        </div>

        {/* ── Dynamic options based on type ────────────── */}

        {/* Number: min, max, decimal */}
        {meta.hasMin && (
          <div>
            <div className="grid grid-cols-3 gap-3">
              <NumberInput
                label="Min"
                value={field.min}
                onChange={(v) => patch({ min: v })}
              />
              <NumberInput
                label="Max"
                value={field.max}
                onChange={(v) => patch({ max: v })}
              />
              <NumberInput
                label="Decimal Places"
                value={field.decimalPlaces}
                onChange={(v) => patch({ decimalPlaces: v })}
                min={0}
                max={10}
              />
            </div>
            {errors.min && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.min}</p>
            )}
          </div>
        )}

        {/* Text: maxLength */}
        {meta.hasMaxLength && (
          <NumberInput
            label="Max Length"
            value={field.maxLength}
            onChange={(v) => patch({ maxLength: v })}
            min={1}
            max={10000}
          />
        )}

        {/* Template-based types */}
        {meta.hasTemplate && (
          <div className="space-y-2">
            <Input
              label="Template"
              value={field.template || ""}
              onChange={(e) => patch({ template: e.target.value })}
              error={errors.template}
              placeholder={
                field.type === "telephone"
                  ? "+1 (XxX) XxX-XxxX"
                  : field.type === "alphanumeric"
                    ? "Lll-DDD"
                    : field.type === "date"
                      ? "DD-MMM-YYYY"
                      : field.type === "regex"
                        ? "[A-Z]{3}-\\d{4}"
                        : ""
              }
            />
            {field.type === "alphanumeric" && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Tokens: L=A-Z, l=a-z, D=0-9, C=A-Z+0-9, c=a-z+0-9, E=A-Za-z, V=AEIOU, v=aeiou, F=consonant, X=any, x=hex
              </p>
            )}
            {field.type === "regex" && field.template && !errors.template && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Preview will be generated at fill time using this regex pattern.
              </p>
            )}
          </div>
        )}

        {/* Date: minDate, maxDate */}
        {meta.hasMinDate && (
          <div>
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Min Date"
                type="date"
                value={field.minDate || ""}
                onChange={(e) => patch({ minDate: e.target.value })}
              />
              <Input
                label="Max Date"
                type="date"
                value={field.maxDate || ""}
                onChange={(e) => patch({ maxDate: e.target.value })}
              />
            </div>
            {errors.minDate && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.minDate}</p>
            )}
          </div>
        )}

        {/* Randomized list */}
        {meta.hasList && (
          <div>
            <Textarea
              label="List Items (one per line)"
              value={(field.list || []).join("\n")}
              onChange={(e) => patch({ list: e.target.value.split("\n").filter(Boolean) })}
              rows={5}
              placeholder={"Option A\nOption B\nOption C"}
            />
            {errors.list && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.list}</p>
            )}
          </div>
        )}

        {/* Email settings */}
        {meta.hasEmailSettings && (
          <div className="space-y-3 rounded-md border border-gray-200 dark:border-gray-700 p-4">
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Email Settings
            </h4>

            <Input
              label="Email prefix"
              value={field.emailPrefix || ""}
              onChange={(e) => patch({ emailPrefix: e.target.value })}
              placeholder="Optional prefix"
            />

            <Select
              label="Username type"
              value={field.emailUsername || "random"}
              onChange={(v) => patch({ emailUsername: v as EmailUsernameType })}
              options={EMAIL_USERNAME_OPTIONS}
            />

            {field.emailUsername === "list" && (
              <div>
                <TagInput
                  label="Username list"
                  tags={field.emailUsernameList || []}
                  onChange={(tags) => patch({ emailUsernameList: tags })}
                  placeholder="Add username"
                />
                {errors.emailUsernameList && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.emailUsernameList}</p>
                )}
              </div>
            )}

            {field.emailUsername === "regex" && (
              <div>
                <Input
                  label="Username regex"
                  value={field.emailUsernameRegEx || ""}
                  onChange={(e) => patch({ emailUsernameRegEx: e.target.value })}
                  error={errors.emailUsernameRegEx}
                  placeholder="[a-z]{5,10}"
                />
              </div>
            )}

            <Select
              label="Hostname type"
              value={field.emailHostname || "list"}
              onChange={(v) => patch({ emailHostname: v as EmailHostnameType })}
              options={EMAIL_HOSTNAME_OPTIONS}
            />

            {field.emailHostname === "list" && (
              <div>
                <TagInput
                  label="Hostname list"
                  tags={field.emailHostnameList || []}
                  onChange={(tags) => patch({ emailHostnameList: tags })}
                  placeholder="Add domain (e.g. mailinator.com)"
                />
                {errors.emailHostnameList && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.emailHostnameList}</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="mt-5 flex justify-end gap-2 border-t border-gray-200 dark:border-gray-700 pt-4">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={handleSave}>{initial ? "Save Changes" : "Add Field"}</Button>
      </div>
    </Modal>
  );
};
