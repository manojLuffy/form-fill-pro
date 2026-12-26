import React from "react";
import { cn } from "@/common/cn";

interface NumberInputProps {
  value: number | undefined;
  onChange: (value: number) => void;
  label?: string;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
  disabled?: boolean;
}

export const NumberInput: React.FC<NumberInputProps> = ({
  value,
  onChange,
  label,
  min,
  max,
  step = 1,
  className,
  disabled,
}) => {
  const inputId = label ? label.toLowerCase().replace(/\s+/g, "-") : undefined;

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        type="number"
        value={value ?? ""}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className={cn(
          "block w-full rounded-md border px-3 py-2 text-sm shadow-sm transition-colors duration-150",
          "border-gray-300 bg-white text-gray-900 placeholder:text-gray-400",
          "focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500",
          "dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100",
          "dark:focus:border-indigo-400 dark:focus:ring-indigo-400",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
      />
    </div>
  );
};
