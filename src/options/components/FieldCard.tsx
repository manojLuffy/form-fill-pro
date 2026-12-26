import React from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/common/cn";
import { Badge } from "@/common/components";
import { FIELD_TYPE_META, type FieldCategory } from "@/common/field-type-meta";
import type { ICustomField } from "@/common/types";
import { GripVertical, Pencil, Trash2 } from "lucide-react";

const CATEGORY_COLORS: Record<FieldCategory, "default" | "info" | "success" | "warning"> = {
  personal: "info",
  contact: "success",
  address: "warning",
  finance: "warning",
  internet: "info",
  text: "default",
  other: "default",
};

interface FieldCardProps {
  field: ICustomField;
  id: string;
  onEdit: () => void;
  onDelete: () => void;
}

export const FieldCard: React.FC<FieldCardProps> = ({ field, id, onEdit, onDelete }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const meta = FIELD_TYPE_META[field.type];

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2.5 dark:border-gray-700 dark:bg-gray-800",
        isDragging && "opacity-50 shadow-lg",
      )}
    >
      {/* Drag handle */}
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab touch-none rounded p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>

      {/* Info */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
            {field.name}
          </span>
          <Badge variant={CATEGORY_COLORS[meta.category]}>{meta.label}</Badge>
        </div>
        {field.match.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {field.match.map((pattern, i) => (
              <span
                key={i}
                className="inline-block rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-600 dark:bg-gray-700 dark:text-gray-400"
              >
                {pattern}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={onEdit}
          className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-700 dark:hover:text-gray-300"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={onDelete}
          className="rounded p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 dark:hover:text-red-400"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
