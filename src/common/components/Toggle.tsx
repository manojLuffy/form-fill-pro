import React from "react";
import { cn } from "@/common/cn";

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled,
}) => (
  <label
    className={cn(
      "flex items-start gap-3 py-1 select-none",
      disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer",
    )}
  >
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-900",
        checked
          ? "bg-indigo-600 dark:bg-indigo-500"
          : "bg-gray-200 dark:bg-gray-700",
        disabled && "pointer-events-none",
      )}
    >
      <span
        className={cn(
          "pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow ring-0 transition-transform duration-200",
          checked ? "translate-x-4" : "translate-x-0",
        )}
      />
    </button>
    <div className="min-w-0">
      <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{label}</span>
      {description && (
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{description}</p>
      )}
    </div>
  </label>
);
