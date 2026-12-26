import React, { useCallback, useEffect, useRef } from "react";
import { useOptionsStore } from "@/common/store";
import { Card, Toggle, TagInput, NumberInput, Select, Input, useToast } from "@/common/components";
import type { IFormFillOptions, IFieldMatchSettings } from "@/common/types";

const LOCALE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "de", label: "Deutsch" },
  { value: "es", label: "Espa\u00f1ol" },
  { value: "fr", label: "Fran\u00e7ais" },
  { value: "it", label: "Italiano" },
  { value: "ja", label: "\u65e5\u672c\u8a9e" },
  { value: "ko", label: "\ud55c\uad6d\uc5b4" },
  { value: "pt_BR", label: "Portugu\u00eas (Brasil)" },
  { value: "ru", label: "\u0420\u0443\u0441\u0441\u043a\u0438\u0439" },
  { value: "zh_CN", label: "\u4e2d\u6587 (\u7b80\u4f53)" },
];

export const GeneralSettings: React.FC = () => {
  const { options, patch } = useOptionsStore();
  const { toast } = useToast();
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Clean up debounce timer on unmount
  useEffect(() => {
    return () => clearTimeout(debounceRef.current);
  }, []);

  // autosave: updates store immediately (responsive UI) but debounces the toast
  const autosave = useCallback(
    (partial: Partial<IFormFillOptions>) => {
      patch(partial);
      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        toast("Settings saved");
      }, 400);
    },
    [patch, toast],
  );

  const patchNow = useCallback(
    async (partial: Partial<IFormFillOptions>) => {
      await patch(partial);
      toast("Settings saved");
    },
    [patch, toast],
  );

  if (!options) return null;

  const { passwordSettings, fieldMatchSettings } = options;

  const toggleMatchSetting = (key: keyof IFieldMatchSettings) => {
    patchNow({
      fieldMatchSettings: { ...fieldMatchSettings, [key]: !fieldMatchSettings[key] },
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">General Settings</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Configure how Form Fill Pro generates and fills data.
        </p>
      </div>

      {/* Password Settings */}
      <Card title="Password Settings" description="How passwords are filled in password fields.">
        <div className="space-y-3">
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="password-mode"
                checked={passwordSettings.mode === "defined"}
                onChange={() =>
                  patchNow({ passwordSettings: { ...passwordSettings, mode: "defined" } })
                }
                className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 dark:bg-gray-800"
              />
              <span className="text-sm text-gray-700 dark:text-gray-300">Use defined password</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="password-mode"
                checked={passwordSettings.mode === "random"}
                onChange={() =>
                  patchNow({ passwordSettings: { ...passwordSettings, mode: "random" } })
                }
                className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 dark:bg-gray-800"
              />
              <span className="text-sm text-gray-700 dark:text-gray-300">Random password</span>
            </label>
          </div>
          {passwordSettings.mode === "defined" && (
            <Input
              label="Password"
              type="text"
              value={passwordSettings.password}
              onChange={(e) =>
                autosave({
                  passwordSettings: { ...passwordSettings, password: e.target.value },
                })
              }
              placeholder="Enter a password"
            />
          )}
        </div>
      </Card>

      {/* Field Matching */}
      <Card
        title="Field Matching"
        description="Choose which HTML attributes are used to match form fields to custom field patterns."
      >
        <div className="space-y-1">
          <Toggle
            label="Match by name attribute"
            checked={fieldMatchSettings.matchName}
            onChange={() => toggleMatchSetting("matchName")}
          />
          <Toggle
            label="Match by id attribute"
            checked={fieldMatchSettings.matchId}
            onChange={() => toggleMatchSetting("matchId")}
          />
          <Toggle
            label="Match by class attribute"
            checked={fieldMatchSettings.matchClass}
            onChange={() => toggleMatchSetting("matchClass")}
          />
          <Toggle
            label="Match by placeholder text"
            checked={fieldMatchSettings.matchPlaceholder}
            onChange={() => toggleMatchSetting("matchPlaceholder")}
          />
          <Toggle
            label="Match by associated label"
            checked={fieldMatchSettings.matchLabel}
            onChange={() => toggleMatchSetting("matchLabel")}
          />
          <Toggle
            label="Match by aria-label"
            checked={fieldMatchSettings.matchAriaLabel}
            onChange={() => toggleMatchSetting("matchAriaLabel")}
          />
          <Toggle
            label="Match by aria-labelledby"
            checked={fieldMatchSettings.matchAriaLabelledBy}
            onChange={() => toggleMatchSetting("matchAriaLabelledBy")}
          />
          <Toggle
            label="Match by data-testid"
            checked={fieldMatchSettings.matchDataTestId}
            onChange={() => toggleMatchSetting("matchDataTestId")}
          />
          <Toggle
            label="Match by autocomplete attribute"
            checked={fieldMatchSettings.matchAutocomplete}
            onChange={() => toggleMatchSetting("matchAutocomplete")}
          />
        </div>
      </Card>

      {/* Ignore Options */}
      <Card title="Ignore Options" description="Control which fields are skipped during filling.">
        <div className="space-y-4">
          <Toggle
            label="Ignore hidden fields"
            description="Skip fields that are not visible on the page."
            checked={options.ignoreHiddenFields}
            onChange={(v) => patchNow({ ignoreHiddenFields: v })}
          />
          <Toggle
            label="Ignore fields with existing content"
            description="Skip fields that already have a value."
            checked={options.ignoreFieldsWithContent}
            onChange={(v) => patchNow({ ignoreFieldsWithContent: v })}
          />
          <TagInput
            label="Ignored field patterns"
            tags={options.ignoredFields}
            onChange={(tags) => patchNow({ ignoredFields: tags })}
            placeholder="Add pattern (e.g. captcha)"
          />
        </div>
      </Card>

      {/* Special Fields */}
      <Card title="Special Fields" description="Patterns used to detect special field types.">
        <div className="space-y-4">
          <TagInput
            label="Confirmation field patterns"
            tags={options.confirmFields}
            onChange={(tags) => patchNow({ confirmFields: tags })}
            placeholder="Add pattern (e.g. confirm)"
          />
          <TagInput
            label="Skip checkboxes matching these patterns"
            tags={options.agreeTermsFields}
            onChange={(tags) => patchNow({ agreeTermsFields: tags })}
            placeholder="Add pattern (e.g. terms)"
          />
        </div>
      </Card>

      {/* Behavior */}
      <Card title="Behavior" description="General fill behavior settings.">
        <div className="space-y-4">
          <NumberInput
            label="Default max length"
            value={options.defaultMaxLength}
            onChange={(v) => autosave({ defaultMaxLength: v })}
            min={1}
            max={1000}
          />
          <Toggle
            label="Notify the page of changes"
            description="Send input and change events when a field changes. A website may autosave."
            checked={options.triggerClickEvents}
            onChange={(v) => patchNow({ triggerClickEvents: v })}
          />
          <Toggle
            label="Enable context menu"
            description="Show Form Fill Pro options when right-clicking on form fields."
            checked={options.enableContextMenu}
            onChange={(v) => patchNow({ enableContextMenu: v })}
          />
        </div>
      </Card>

      {/* Locale */}
      <Card
        title="Locale"
        description="Choose a locale for Faker names, addresses and other localized data. Missing entries fall back to English."
      >
        <Select
          label="Data locale"
          value={options.locale}
          onChange={(v) => patchNow({ locale: v })}
          options={LOCALE_OPTIONS}
        />
      </Card>

      {/* Settings Sync */}
      <Card
        title="Settings Sync"
        description="Synchronize your settings across Chrome profiles and devices via chrome.storage.sync (100 KB limit)."
      >
        <div className="space-y-4">
          <Toggle
            label="Enable settings sync"
            description="Sync custom fields, profiles, and preferences across devices."
            checked={options.syncSettings?.enabled ?? false}
            onChange={(v) =>
              patchNow({
                syncSettings: { ...options.syncSettings, enabled: v },
              })
            }
          />
          <p className="text-xs text-gray-500">
            The API key and test password stay on this device. Only use synthetic data in profiles
            and custom fields.
          </p>
        </div>
      </Card>
    </div>
  );
};
