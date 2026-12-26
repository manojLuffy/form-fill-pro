import React from "react";
import { cn } from "@/common/cn";

interface CardProps {
  title?: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({ title, description, children, className }) => (
  <div
    className={cn(
      "rounded-lg border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-800",
      className,
    )}
  >
    {(title || description) && (
      <div className="mb-4">
        {title && (
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
        )}
        {description && (
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{description}</p>
        )}
      </div>
    )}
    {children}
  </div>
);
