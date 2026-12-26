import React from "react";
import { cn } from "@/common/cn";

type BadgeVariant = "default" | "info" | "success" | "warning" | "pro";

interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

const variantStyles: Record<BadgeVariant, string> = {
  default: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300",
  info: "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300",
  success: "bg-green-50 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  warning: "bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  pro: "bg-gradient-to-r from-indigo-500 to-purple-500 text-white",
};

export const Badge: React.FC<BadgeProps> = ({ variant = "default", children, className }) => (
  <span
    className={cn(
      "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
      variantStyles[variant],
      className,
    )}
  >
    {children}
  </span>
);
