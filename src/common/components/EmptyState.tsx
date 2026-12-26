import React from "react";
import { cn } from "@/common/cn";

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className,
}) => (
  <div className={cn("flex flex-col items-center justify-center py-12 text-center", className)}>
    {icon && (
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400 dark:bg-gray-700 dark:text-gray-500">
        {icon}
      </div>
    )}
    <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
    {description && (
      <p className="mt-1 max-w-sm text-xs text-gray-500 dark:text-gray-400">{description}</p>
    )}
    {action && <div className="mt-4">{action}</div>}
  </div>
);
